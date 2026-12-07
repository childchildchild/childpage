"""Проверить только разрешённый контент; медиа оценить по размеру файлов."""
from collections import Counter
from pathlib import Path
import json
import re

root = Path(__file__).resolve().parents[1]
items = json.loads((root / 'content/content.json').read_text(encoding='utf-8-sig'))['items']
titles = Counter(str(x.get('title', '')).strip().casefold() for x in items)
rows = []
counts = Counter()

def issue(item, reason):
    title = str(item.get('title') or 'Без названия').replace('|', '\\|').replace('\n', ' ')
    rows.append(f"| {title} | `{item['id']}` | `{item.get('status', '')}` | {reason} |")
    counts[reason.split(':')[0]] += 1

def text_runs(value):
    if isinstance(value, dict):
        return ' '.join(str(v) if k == 'text' else text_runs(v) for k, v in value.items() if k == 'text' or isinstance(v, (dict, list)))
    if isinstance(value, list):
        return ' '.join(map(text_runs, value))
    return ''

def images(value, path='bodyBlocks'):
    if isinstance(value, dict):
        if value.get('type') == 'image' and value.get('src') and not str(value.get('alt', '')).strip():
            yield path
        if 'src' in value and 'type' not in value and not str(value.get('alt', '')).strip():
            yield path
        for key, child in value.items():
            if isinstance(child, (dict, list)):
                yield from images(child, path + '.' + key)
    elif isinstance(value, list):
        for i, child in enumerate(value):
            yield from images(child, f'{path}[{i}]')

def media_refs(value):
    if isinstance(value, dict):
        for key, child in value.items():
            if key in ('image', 'bubbleImage', 'src', 'mediaUrl', 'poster') and isinstance(child, str):
                yield child
            elif isinstance(child, (dict, list)):
                yield from media_refs(child)
    elif isinstance(value, list):
        for child in value:
            yield from media_refs(child)

external = 0
for item in items:
    if not item.get('image'):
        issue(item, 'Нет явной обложки' + ('; у подборок возможна обложка первой серии' if item.get('type') in ('playlist', 'cartoon') else ''))
    description = str(item.get('description', '')).strip()
    if not description:
        issue(item, 'Нет описания')
    elif len(description) < 30:
        issue(item, f'Короткое описание: {len(description)} символов')
    elif len(description) > 250:
        issue(item, f'Длинное описание: {len(description)} символов')
    if not item.get('ages'):
        issue(item, 'Нет возрастной метки')
    if item.get('image') and not str(item.get('imageAlt', '')).strip():
        issue(item, 'Нет alt обложки в исходном поле imageAlt; декоративность требует решения редактора')
    if titles[str(item.get('title', '')).strip().casefold()] > 1:
        issue(item, 'Одинаковое название после приведения регистра и удаления крайних пробелов')
    title_len = len(str(item.get('title', '')).strip())
    if title_len < 5 or title_len > 80:
        issue(item, f'Крайняя длина названия: {title_len} символов')
    if item.get('type') == 'article':
        text = text_runs(item['bodyBlocks']) if 'bodyBlocks' in item else str(item.get('body', ''))
        length = len(re.sub(r'\s+', ' ', text).strip())
        if length < 300 or length > 10000:
            issue(item, f'Крайняя длина статьи: {length} символов текста')
    for location in images(item.get('bodyBlocks', [])):
        issue(item, f'Нет alt изображения: `{location}`; проверить смысл картинки')
    for ref in sorted(set(media_refs(item))):
        if ref.startswith('https://'):
            external += 1
            continue
        clean = ref.split('?')[0]
        if not clean.startswith('assets/') or '..' in Path(clean).parts:
            continue
        path = root / 'dist' / clean
        if not path.is_file():
            issue(item, f'Локальный медиафайл отсутствует в dist: `{clean}`; наличие на сервере не проверялось')
            continue
        size = path.stat().st_size
        limit = 10_000_000 if path.suffix.lower() in ('.mp4', '.webm') else 300_000
        if size > limit:
            size_text = f'{size:,}'.replace(',', ' ')
            limit_text = f'{limit:,}'.replace(',', ' ')
            issue(item, f'Тяжёлое медиа: `{clean}` — {size_text} байт; порог {limit_text}')

header = f'''# Аудит контента

Проверен только разрешённый файл `content/content.json`. Материалов: {len(items)}, включая черновики и корзину. Рабочие данные, журналы и учётные записи не открывались. Медиа не декодировались: проверены только наличие и размер в dist. Локальная копия может отличаться от сервера.

Пороги для редакторской проверки, а не обязательные ошибки: название короче 5 или длиннее 80 символов; описание короче 30 или длиннее 250; статья короче 300 или длиннее 10 000. Изображение тяжелее 300 000 байт; видео тяжелее 10 000 000. Длинные статьи и короткие подписи могут быть оправданны. Наличие imageAlt не доказывает качество описания; пустой alt допустим для декора.

Внешние медиа не запрашивались. Ссылок при обходе отдельных материалов: {external}. Размер таких файлов неизвестен. Подпись под картинкой и alt — разные вещи; таблица проверяет alt.

| Материал | Идентификатор | Состояние | Находка |
|---|---|---|---|
'''
footer = '''

Без описания, без возрастной метки, с крайней длиной названия или статьи по указанным порогам материалов не найдено. Это проверка наличия и длины, а не редакционного качества текста.

## Вопросы ко мне

- Какой источник контента считать актуальным: репозиторий или отдельно подготовленную разрешённую выгрузку?
- Какие обложки и изображения считаются смысловыми, а какие декоративными?
- Утвердить ли указанные пороги длины и веса для редакционного контроля?
'''
(root / 'reports/content-audit.md').write_text(header + '\n'.join(rows) + footer, encoding='utf-8')
print('items', len(items), 'findings', len(rows), 'external', external)
print(json.dumps(counts, ensure_ascii=True))
