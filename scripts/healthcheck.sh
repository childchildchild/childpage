#!/usr/bin/env bash
# Заготовка. По умолчанию сетевые проверки отключены; в эту смену не запускалась.
set -euo pipefail
[[ ${HEALTHCHECK_ENABLED:-} == yes ]] || { printf 'Проверка отключена. Для согласованного запуска задайте HEALTHCHECK_ENABLED=yes.\n' >&2; exit 2; }
base_url=${HEALTHCHECK_BASE_URL:-https://kidspage.ru}
base_url=${base_url%/}
[[ $base_url =~ ^https?://[a-zA-Z0-9.-]+(:[0-9]+)?$ ]] || { printf 'Нужен адрес сайта без пароля, пути и параметров.\n' >&2; exit 2; }
max_seconds=${HEALTHCHECK_MAX_SECONDS:-3}
min_free_mb=${HEALTHCHECK_MIN_FREE_MB:-512}
disk_path=${HEALTHCHECK_DISK_PATH:-/home/kidspage/site-data}
[[ $max_seconds =~ ^[0-9]+([.][0-9]+)?$ && $min_free_mb =~ ^[0-9]+$ ]] || { printf 'Проверьте числовые пороги.\n' >&2; exit 2; }
awk -v t="$max_seconds" 'BEGIN {exit !(t > 0 && t <= 120)}' || { printf 'Время должно быть больше нуля и не больше 120 секунд.\n' >&2; exit 2; }
failed=0
for path in / /sections/games /ages/0-3 /assets/games/words; do
  if metrics=$(curl --silent --output /dev/null --write-out '%{http_code} %{time_total}' --connect-timeout "$max_seconds" --max-time "$max_seconds" --max-redirs 0 --proto '=https,http' -- "$base_url$path"); then
    read -r status elapsed <<< "$metrics"
    if [[ $status == 200 ]] && awk -v t="$elapsed" -v limit="$max_seconds" 'BEGIN {exit !(t <= limit)}'; then
      printf 'Доступно: %s; %s с.\n' "$path" "$elapsed"
    else
      printf 'Ошибка или медленный ответ: %s; статус %s; %s с.\n' "$path" "$status" "$elapsed" >&2
      failed=1
    fi
  else
    printf 'Нет своевременного ответа: %s.\n' "$path" >&2
    failed=1
  fi
done
if free_kb=$(df -Pk -- "$disk_path" | awk 'END {print $4}') && [[ $free_kb =~ ^[0-9]+$ ]]; then
  if (( free_kb < min_free_mb * 1024 )); then
    printf 'Мало места на диске: меньше %s МиБ.\n' "$min_free_mb" >&2
    failed=1
  else
    printf 'Свободного места достаточно: %s КиБ.\n' "$free_kb"
  fi
else
  printf 'Не удалось проверить диск.\n' >&2
  failed=1
fi
exit "$failed"
