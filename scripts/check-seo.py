"""Проверить карту и метаданные готовых страниц без сети."""
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
import argparse
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[1]
dist = root / 'dist'
args = argparse.ArgumentParser()
args.add_argument('--skip', action='append', default=[], help='Путь внутри dist, который нельзя проверять сейчас')
args.add_argument('--strict', action='store_true', help='Код выхода 1 при найденных ошибках')
options = args.parse_args()
skips = set(options.skip)
issues, checked, deferred = [], [], []

class Metadata(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.titles, self.headings, self.meta, self.canonicals = [], [], {}, []
        self.in_title = self.in_h1 = False
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'title':
            self.in_title = True
            self.titles.append('')
        if tag == 'h1':
            self.in_h1 = True
            self.headings.append('')
        if tag == 'meta':
            key = attrs.get('name') or attrs.get('property')
            if key:
                self.meta.setdefault(key, []).append(attrs.get('content', ''))
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.canonicals.append(attrs.get('href', ''))
    def handle_endtag(self, tag):
        if tag == 'title': self.in_title = False
        if tag == 'h1': self.in_h1 = False
    def handle_data(self, text):
        if self.in_title: self.titles[-1] += text
        if self.in_h1: self.headings[-1] += text

robots = RobotFileParser()
robots.parse((dist / 'robots.txt').read_text(encoding='utf-8-sig').splitlines())
urls = [node.text for node in ET.parse(dist / 'sitemap.xml').findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
for url,count in Counter(urls).items():
    if count > 1: issues.append((url,'Адрес повторяется в карте'))
titles, descriptions = {}, {}
for url in urls:
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or parsed.netloc != 'kidspage.ru' or parsed.query or parsed.fragment:
        issues.append((url,'Неверный публичный адрес в карте'))
        continue
    name = 'index.html' if parsed.path == '/' else parsed.path.lstrip('/') + '.html'
    file = (dist / name).resolve()
    if not file.is_relative_to(dist.resolve()):
        issues.append((url,'Путь выходит за публичную папку'))
        continue
    if name in skips:
        deferred.append(name)
        continue
    if not file.is_file():
        issues.append((url,'Не найден файл страницы'))
        continue
    doc = Metadata()
    doc.feed(file.read_text(encoding='utf-8-sig'))
    checked.append(name)
    if len(doc.titles) != 1 or not doc.titles[0].strip(): issues.append((name,'Нужен один непустой title'))
    if len(doc.headings) != 1 or not doc.headings[0].strip(): issues.append((name,'Нужен один непустой h1'))
    if doc.canonicals != [url]: issues.append((name,'Canonical должен совпадать с адресом карты'))
    description = doc.meta.get('description', [])
    if len(description) != 1 or not description[0].strip(): issues.append((name,'Нужно одно непустое описание'))
    if any('noindex' in text.lower() for text in doc.meta.get('robots', [])): issues.append((name,'Страница карты закрыта от индексации'))
    if not robots.can_fetch('*',url): issues.append((name,'Страница карты запрещена robots.txt'))
    for key in ('og:title','og:description','og:url','og:image','og:type'):
        values = doc.meta.get(key, [])
        if len(values) != 1 or not values[0].strip(): issues.append((name,'Нужно одно значение ' + key))
    if doc.meta.get('og:url') != [url]: issues.append((name,'Open Graph содержит другой адрес'))
    if doc.titles and doc.meta.get('og:title') != doc.titles: issues.append((name,'Open Graph и title различаются'))
    if description and doc.meta.get('og:description') != description: issues.append((name,'Open Graph и описание различаются'))
    for image in doc.meta.get('og:image', []):
        image_url = urlsplit(image)
        if image_url.scheme != 'https' or not image_url.netloc or image_url.username or image_url.password:
            issues.append((name,'Небезопасный или неполный адрес картинки Open Graph'))
        elif image_url.netloc == 'kidspage.ru' and not (dist / image_url.path.lstrip('/')).is_file():
            issues.append((name,'Картинка Open Graph отсутствует локально'))
    for value,seen,label in [(doc.titles[0] if doc.titles else '',titles,'title'),(description[0] if description else '',descriptions,'описание')]:
        if value in seen: issues.append((name,f'Повторяется {label}: {seen[value]}'))
        else: seen[value] = name

for path in ('/catalog.js','/styles.css','/content-data.js','/assets/phosphor/bold/Phosphor-Bold.woff2'):
    if not robots.can_fetch('*','https://kidspage.ru'+path): issues.append(('robots.txt','Заблокирован нужный публичный ресурс: '+path))
for path in ('/admin/','/api/admin'):
    if robots.can_fetch('*','https://kidspage.ru'+path): issues.append(('robots.txt','Не закрыт служебный адрес: '+path))
for name in ('404.html','error.html'):
    doc = Metadata()
    doc.feed((dist/name).read_text(encoding='utf-8-sig'))
    if not any('noindex' in text for text in doc.meta.get('robots', [])): issues.append((name,'Страница ошибки должна иметь noindex'))

report = f'''# Проверка готовых метаданных

Проверка без сети и внешних валидаторов. Адресов в sitemap.xml: {len(urls)}. Проверено страниц: {len(checked)}. Отложено по явному параметру: {len(deferred)}. Ошибок: {len(issues)}.

Проверены существование файлов, непустые уникальные title и description, один непустой h1, совпадение canonical и Open Graph с картой, безопасные адреса картинок, наличие местных картинок Open Graph, правила robots.txt и noindex страниц ошибок. Страницы админки и рабочие данные не читаются. Картинки проверяются только на наличие; внешние изображения не запрашиваются.

| Файл или адрес | Результат |
|---|---|
'''
report += '\n'.join(f'| `{path}` | {reason} |' for path,reason in issues) if issues else '| — | Ошибок по указанным проверкам не найдено |'
report += '\n\n## Отложенные страницы\n\n'
report += '\n'.join(f'- `{name}` — явно исключена параметром --skip.' for name in deferred) or 'Нет.'
if 'assets/games/puzzles.html' in deferred:
    report += '\n\nВ текущей проверке «Пазлы» пропущены из-за исходных изменений владельца проекта. Их генерация проверена отдельно на изолированной копии, но перед выпуском проверку нужно повторить без исключения. Пропущенная страница не считается проверенной.\n'
report += '''

## Повторный запуск

`python scripts/check-seo.py --strict` — проверка без исключений. Код выхода 1 означает найденные ошибки. Для промежуточного прогона с исходными правками игры использован параметр `--skip assets/games/puzzles.html`. Скрипт обновляет только этот отчёт.

## Границы проверки

Успешный результат не гарантирует индексацию и красивый показ в конкретном мессенджере. Реальные HTTP-статусы, сертификаты, поведение Caddy и внешний индекс не проверяются.
'''
(root / 'reports/seo-validation.md').write_text(report,encoding='utf-8')
print('sitemap',len(urls),'checked',len(checked),'deferred',len(deferred),'issues',len(issues))
if options.strict and issues:
    raise SystemExit(1)
