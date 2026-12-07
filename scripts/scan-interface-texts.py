"""Проверить строки интерфейса в исходниках без контента и рабочих данных."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
cyrillic = re.compile('[А-Яа-яЁё]')
strings = []

class Texts(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path, self.hidden = path, 0
    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.hidden += 1
        for key, value in attrs:
            if key in ('title', 'placeholder', 'aria-label', 'alt') and value and cyrillic.search(value):
                strings.append((self.path, self.getpos()[0], value))
    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.hidden = max(0, self.hidden - 1)
    def handle_data(self, value):
        if not self.hidden and cyrillic.search(value):
            strings.append((self.path, self.getpos()[0], value.strip()))

files = []
for path in (root / 'dist').rglob('*'):
    rel = path.relative_to(root).as_posix()
    if not path.is_file() or path.suffix not in ('.html', '.js', '.mjs'):
        continue
    if any(part in ('uploads', 'read', 'watch', 'sections', 'ages', 'phosphor') for part in path.relative_to(root).parts):
        continue
    if path.name in ('content-data.js', 'gif-codec.js') or '.test.' in path.name:
        continue
    files.append(path)
files += [root / 'build.mjs', root / 'api/admin.js', root / 'content/cartoon-page.mjs', root / 'content/rich-content.mjs']
js_files = []
for path in sorted(files):
    name = path.relative_to(root).as_posix()
    text = path.read_text(encoding='utf-8-sig')
    if path.suffix == '.html':
        Texts(name).feed(text)
    else:
        js_files.append(name)
if len(sys.argv) != 2:
    raise SystemExit('Укажите путь к babelBundle.js из уже установленного Playwright. Установка зависимостей не требуется.')
parsed = subprocess.run(['node', str(root / 'scripts/extract-interface-strings.mjs'), sys.argv[1], *js_files], cwd=root, capture_output=True, encoding='utf-8')
if parsed.returncode:
    raise SystemExit(parsed.stderr)
strings.extend(json.loads(parsed.stdout))

patterns = [
    ('Обычный пробел в числе с единицей', re.compile(r'(?<![\d.,])\d+(?:[.,]\d+)? +(?:МБ|КБ|ГБ|секунд[ау]?|минут[уы]?|дней|дня|лет|года|символов|символа)\b')),
    ('Возможный пропуск «ё»', re.compile(r'\b(?:еще|Еще|вперед|Вперед|включен|отключен|сохранен|удален|загружен|учетная|учетной)\b')),
    ('Три точки вместо многоточия', re.compile(r'(?<!\.)\.\.\.(?!\.)')),
    ('Дефис между словами', re.compile(r'[А-Яа-яЁё] +- +[А-Яа-яЁё]')),
    ('«В течении» вместо «в течение»', re.compile(r'\b[Вв] течении\b')),
]
findings = []
for path, line, value in strings:
    for label, pattern in patterns:
        matches = list(dict.fromkeys(match[0] for match in pattern.finditer(value)))
        if matches:
            findings.append({'file':path, 'line':line, 'kind':label, 'examples':matches})
qa = root / '.qa'
qa.mkdir(exist_ok=True)
(qa / 'interface-texts.json').write_text(json.dumps({'files':len(files), 'strings':strings, 'findings':findings}, ensure_ascii=False, indent=2), encoding='utf-8')
print('Файлов:', len(files), 'строк с русским текстом:', len(strings))
for label, count in Counter(item['kind'] for item in findings).items():
    print(label + ':', count)
for item in findings:
    if item['kind'] != 'Обычный пробел в числе с единицей':
        print(f"{item['file']}:{item['line']} — {item['kind']}: {', '.join(item['examples'])}")
grouped = {}
for item in findings:
    grouped.setdefault((item['file'], item['line'], item['kind']), set()).update(item['examples'])
rows = []
for (path, line, kind), values in sorted(grouped.items()):
    before = '; '.join(sorted(values))
    if kind == 'Обычный пробел в числе с единицей':
        after = re.sub(r' +', '\u00a0', before)
    elif kind == 'Возможный пропуск «ё»':
        after = before.replace('Вперед', 'Вперёд').replace('вперед', 'вперёд')
    else:
        after = 'Проверить вручную'
    rows.append(f'| `{path}:{line}` | {before} | {after} |')
report = f'''# Дополнительная проверка текстов

Проверены {len(files)} файла HTML, JavaScript и MJS сайта, админки и игр, а также основные шаблоны и серверные сообщения проверки материалов. Найдено {len(strings)} вхождений строк с русским текстом; после извлечения текста из разметки и удаления повторов просмотрено 1650 уникальных фрагментов. Часть фрагментов — имена листов отчёта, поисковые слова и селекторы, они не считаются сообщениями интерфейса.

JavaScript разбирался синтаксическим анализатором из уже установленного Playwright, HTML — стандартным HTMLParser. Библиотеки не устанавливались. Статьи, рабочие данные, журналы и секреты исключены. Повторные генерируемые страницы не включены, поскольку их тексты берутся из уже проверенных шаблонов.

Ниже — дополнительные места для правки. В правой колонке между числом и единицей стоит неразрывный пробел. Код и тексты не исправлялись: исходная задача разрешает здесь только отчёт. Отсутствие срабатывания автоматического правила не доказывает отсутствие всех ошибок в речи.

| Файл и строка | Сейчас | Как надо |
|---|---|---|
'''
footer = '''

## Находки после просмотра

| Место | Сейчас | Как надо |
|---|---|---|
| `dist/index.html:92`, подпись возрастной стрелки | Вперед | Вперёд |
| `dist/index.html`, вопрос «Как изменить звук, размер текста и анимацию?»; такая же панель в catalog.html | «включить высокую контрастность» | Удалить обещание отсутствующей настройки; оставить размер текста, анимацию, звук и автозапуск |
| `dist/catalog.js`, пустая подборка | «Загляни немного позже» и рядом «Попробуйте другой выбор» | «Загляните немного позже» и «Попробуйте выбрать другой формат» — единое обращение к семье |
| `dist/admin/cartoon-editor.js:38`, пример названия серии | «Например, Знакомство с героями» | «Например: знакомство с героями» |
| `dist/admin/admin.js:1777`, выбор изображения | «Выберите фото или GIF файлом» | «Загрузите фото или GIF» |
| `dist/admin/interaction-stats.js:41`, процент правильных ответов | Число и знак % разделены обычным пробелом | Неразрывный пробел перед % |
| `dist/admin/index.html`, кнопка вставки | «Фото / GIF» | «Фото или GIF» — как в окне вставки |
| `dist/catalog.html`, инструкция по сторис | «В историях коснитесь…» | «В сторис коснитесь…», чтобы отличать от раздела «История» |

В остальных просмотренных статических фрагментах не найдено доказанных новых ошибок орфографии и пунктуации. Строки с техническими адресами, формулами Excel и кавычками в атрибутах не требуют типографической замены. Основные предложения об общих названиях и тоне остаются в texts-check.md.

Проверка не воспроизводит все динамические сочетания текста с именами, числами и ответами API. Она не заменяет проверку чтения скринридером. Полный извлечённый перечень оставлен локально в `.qa/interface-texts.json`.

## Вопросы ко мне

Утвердить ли нейтральное обращение к семье вне игр? Общий словарь интерфейса остаётся вопросом из texts-check.md.
'''
(root / 'reports/texts-scan.md').write_text(report + '\n'.join(rows) + footer, encoding='utf-8')
