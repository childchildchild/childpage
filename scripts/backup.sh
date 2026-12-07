#!/usr/bin/env bash
# Заготовка для Linux. Не запускалась и не подключена к расписанию.
set -euo pipefail
umask 077
die() { printf '%s\n' "$1" >&2; exit 1; }
[[ ${BACKUP_WRITES_PAUSED:-} == yes ]] || die 'Сначала остановите запись материалов и загрузок; подтвердите BACKUP_WRITES_PAUSED=yes.'
data_dir=$(realpath -e -- "${BACKUP_DATA_DIR:-/home/kidspage/site-data}")
backup_dir=${BACKUP_DIR:-/home/kidspage/backups}
mkdir -p -- "$backup_dir"
backup_dir=$(realpath -e -- "$backup_dir")
[[ $backup_dir != / && $backup_dir != "$data_dir" && $backup_dir != "$data_dir/"* ]] || die 'Копии должны находиться вне каталога данных.'
exec 9>"$backup_dir/.kidspage-backup.lock"
flock -n 9 || die 'Другая копия уже создаётся.'
[[ -f $data_dir/content.json && ! -L $data_dir/content.json ]] || die 'Не найден обычный файл материалов.'
[[ -d $data_dir/assets/uploads && ! -L $data_dir/assets && ! -L $data_dir/assets/uploads ]] || die 'Не найден обычный каталог загрузок.'
[[ -z $(find "$data_dir/assets/uploads" -type l -print -quit) ]] || die 'В загрузках есть символическая ссылка; нужна ручная проверка.'
parts=(content.json assets/uploads)
if [[ -e $data_dir/revisions.json ]]; then
  [[ -f $data_dir/revisions.json && ! -L $data_dir/revisions.json ]] || die 'История версий должна быть обычным файлом.'
  parts+=(revisions.json)
fi
bytes=$(du -sb -- "${parts[@]/#/$data_dir/}" | awk '{sum += $1} END {printf "%.0f",sum}')
free=$(df -PB1 -- "$backup_dir" | awk 'END {print $4}')
[[ $bytes =~ ^[0-9]+$ && $free =~ ^[0-9]+$ ]] || die 'Не удалось определить свободное место.'
(( free >= bytes * 2 + 536870912 )) || die 'Недостаточно места: нужен двойной размер источника и резерв 512 МиБ.'
work_dir=$(mktemp -d -- "$backup_dir/.kidspage-copy.XXXXXXXX")
cleanup() { rm -f -- "$work_dir/archive.tar.gz" "$work_dir/checksum"; rmdir -- "$work_dir"; }
trap cleanup EXIT
tar -czf "$work_dir/archive.tar.gz" -C "$data_dir" -- "${parts[@]}"
gzip -t -- "$work_dir/archive.tar.gz"
name="kidspage-$(date -u +%Y%m%dT%H%M%SZ)-$$.tar.gz"
[[ ! -e $backup_dir/$name ]] || die 'Имя копии уже занято.'
mv -- "$work_dir/archive.tar.gz" "$backup_dir/$name"
(cd "$backup_dir" && sha256sum -- "$name" > "$work_dir/checksum")
mv -- "$work_dir/checksum" "$backup_dir/$name.sha256"
# Удаляются только архивы этого скрипта в проверенном каталоге, после успешной новой копии.
mapfile -t copies < <(find "$backup_dir" -maxdepth 1 -type f -printf '%f\n' | LC_ALL=C sort -r | grep -E '^kidspage-[0-9]{8}T[0-9]{6}Z-[0-9]+\.tar\.gz$')
for ((i=7; i<${#copies[@]}; i++)); do
  rm -f -- "$backup_dir/${copies[i]}" "$backup_dir/${copies[i]}.sha256"
done
printf 'Копия создана. Сохранено не более семи архивов.\n'
