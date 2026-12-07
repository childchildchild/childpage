"""Проверить местные ссылки публичного сайта без сети и чтения рабочих данных."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
import json
import re
import sys

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
origin = 'https://kidspage.ru'
documents = {}
issues = set()
external = Counter()
checked = set()
queue = []

class Document(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.path, self.refs, self.ids, self.duplicates = path, [], set(), set()
        self.base = None
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get('id'):
            if attrs['id'] in self.ids:
                self.duplicates.add(attrs['id'])
            self.ids.add(attrs['id'])
        if tag == 'base':
            self.base = attrs.get('href')
        keys = {'a':('href',), 'img':('src',), 'script':('src',), 'video':('src','poster'), 'audio':('src',), 'source':('src',), 'link':('href',)}.get(tag, ())
        if tag == 'link' and attrs.get('rel') not in ('stylesheet','icon','apple-touch-icon','manifest','preload','modulepreload'):
            keys = ()
        for key in keys:
            if attrs.get(key):
                self.refs.append((self.getpos()[0], attrs[key], tag + '/' + key))
        if tag in ('source','img') and attrs.get('srcset') and not attrs['srcset'].startswith('data:'):
            for entry in attrs['srcset'].split(','):
                if entry.strip():
                    self.refs.append((self.getpos()[0],entry.strip().split()[0],tag+'/srcset'))

def load_document(path):
    if path not in documents:
        parser = Document(path)
        parser.feed(path.read_text(encoding='utf-8-sig'))
        documents[path] = parser
    return documents[path]

for path in sorted(dist.rglob('*.html')):
    if any(part in ('admin','uploads') for part in path.relative_to(dist).parts):
        continue
    doc = load_document(path)
    url = origin + '/' + path.relative_to(dist).as_posix()
    base = urljoin(url, doc.base) if doc.base else url
    queue.extend((path,line,urljoin(base,ref),kind) for line,ref,kind in doc.refs)
    for duplicate in doc.duplicates:
        issues.add((path.relative_to(root).as_posix(),0,duplicate,'Повторяется id в документе'))

def issue(source, line, target, reason):
    issues.add((source.relative_to(root).as_posix(),line,target,reason))

def locate(path):
    decoded = unquote(path)
    candidate = (dist / decoded.lstrip('/')).resolve()
    if not candidate.is_relative_to(dist.resolve()):
        return None
    if decoded.endswith('/'):
        candidate = candidate / 'index.html'
    if candidate.is_file():
        return candidate
    html = Path(str(candidate) + '.html')
    if not candidate.suffix and html.is_file():
        return html
    return candidate

offset = 0
while offset < len(queue):
    source,line,url,kind = queue[offset]
    offset += 1
    parsed = urlsplit(url)
    if parsed.scheme in ('data','blob','mailto','tel'):
        continue
    if parsed.scheme not in ('http','https'):
        issue(source,line,'', 'Неподдерживаемая схема ссылки: ' + parsed.scheme)
        continue
    if parsed.netloc != 'kidspage.ru':
        external[parsed.hostname or 'Без домена'] += 1
        continue
    if parsed.path.startswith('/api/') or parsed.path.startswith('/admin'):
        continue
    target = locate(parsed.path)
    if target is None:
        issue(source,line,parsed.path,'Путь выходит за публичную папку')
        continue
    if not target.is_file():
        issue(source,line,parsed.path,'Местный файл не найден')
        continue
    if parsed.fragment and target.suffix == '.html' and 'uploads' not in target.relative_to(dist).parts:
        target_doc = load_document(target)
        if unquote(parsed.fragment) not in target_doc.ids:
            issue(source,line,parsed.path + '#' + parsed.fragment,'Якорь отсутствует в исходной разметке; может создаваться скриптом')
    if target in checked or target.suffix not in ('.css','.js','.mjs','.webmanifest'):
        continue
    checked.add(target)
    text = target.read_text(encoding='utf-8-sig')
    target_url = origin + '/' + target.relative_to(dist).as_posix()
    if target.suffix == '.css':
        for match in re.finditer(r'''url\(\s*['"]?([^'"()\s]+)['"]?\s*\)''',text):
            queue.append((target,text.count('\n',0,match.start())+1,urljoin(target_url,match[1]),'CSS/url'))
    elif target.suffix in ('.js','.mjs'):
        imports = list(re.finditer(r'''\b(?:import|export)\s+(?:[^;'"\n]*?\s+from\s*)?['"](\.[^'"]+)['"]''',text))
        imports += list(re.finditer(r'''\bimport\(\s*['"](\.[^'"]+)['"]''',text))
        for match in imports:
            queue.append((target,text.count('\n',0,match.start())+1,urljoin(target_url,match[1]),'JS/import'))
    else:
        manifest = json.loads(text)
        for icon in manifest.get('icons',[]):
            queue.append((target,0,urljoin(target_url,icon['src']),'manifest/icon'))
        if manifest.get('start_url'):
            queue.append((target,0,urljoin(target_url,manifest['start_url']),'manifest/start_url'))

rows = [f'| `{path}:{line}` | `{url.replace("|", "%7C")}` | {reason} |' for path,line,url,reason in sorted(issues)]
report = f'''# Ссылки и ресурсы публичного сайта

Проверка без сети. Публичных страниц: {len(documents)}. Связанных файлов CSS, JavaScript и manifest: {len(checked)}. Обработано ссылок и ссылок на ресурсы, включая повторения: {len(queue)}. Проверены пути, шрифты из CSS, статические импорты модулей, значки приложения, повторяющиеся id и якоря. Проверяется текущая рабочая папка, включая исходные изменения игры «Пазлы»; файлы игры не изменяются.

Файлы медиа проверяются только на наличие. Содержимое загруженных файлов, рабочие данные, окружение и журналы не читаются. Файлы админки не обходятся. Ссылки на API не выполняются. Внешние адреса не запрашиваются; их доступность и перенаправления неизвестны.

Найдено замечаний: {len(issues)}. Отсутствующий якорь может создаваться JavaScript; это требует проверки, а не автоматического удаления ссылки. Произвольные вычисляемые пути JavaScript и содержимое внешних страниц не проверены.

| Источник | Путь | Результат |
|---|---|---|
'''
report += '\n'.join(rows) if rows else '| — | — | Отсутствующих файлов, якорей и повторяющихся id не найдено |'
if issues and all('/assets/phosphor/' in target and target.endswith(('.woff','.ttf','.svg')) for _,_,target,_ in issues):
    report += '\n\nВсе замечания текущего прогона относятся к запасным форматам шрифтов Phosphor. Основные WOFF2 присутствуют; при успешной загрузке браузер не обращается к следующим вариантам списка. Срочность низкая. Перед удалением запасных ссылок нужно определить поддержку старых браузеров. Остальных отсутствующих местных ресурсов и повторяющихся id не найдено.\n'
report += '\n\n## Внешние ресурсы\n\nДомены перечислены без параметров адресов; обращения не выполнялись.\n\n'
report += '\n'.join(f'- `{domain}`: упоминаний — {count}.' for domain,count in sorted(external.items())) or 'Внешних ресурсов не найдено.'
report += '\n\n## Повторная проверка\n\nЗапуск: `python scripts/check-public-links.py`. Новые библиотеки и сервер не нужны. Скрипт обновляет только этот отчёт.\n\n## Вопросы ко мне\n\nПроверку внешних ресурсов и реально опубликованной версии нужно отдельно разрешить; в эту смену она запрещена.\n'
(root / 'reports/public-links.md').write_text(report,encoding='utf-8')
print('pages',len(documents),'related_files',len(checked),'references',len(queue),'issues',len(issues),'external_domains',len(external))
if '--details' in sys.argv:
    for item in sorted(issues):
        print(json.dumps(item,ensure_ascii=True))
