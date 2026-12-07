"""Собрать значения публичных стилей без изменения сайта."""
from collections import Counter
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
groups = {
    'Цвета': ('color', 'background', 'background-color', 'border-color'),
    'Размеры шрифта': ('font-size',),
    'Жирность': ('font-weight',),
    'Отступы': ('margin', 'padding', 'gap', 'margin-top', 'margin-bottom', 'padding-inline'),
    'Скругления': ('border-radius',),
    'Тени': ('box-shadow',),
}
prefixes = ['color', 'font-size', 'font-weight', 'space', 'radius', 'shadow']
styles = sorted((root / 'dist').glob('*.css'))
rows = []
draft = ['/* Черновик: не подключать к сайту. Значения из публичных CSS. */', ':root {']
tokens = (root / 'dist/tokens.css').read_text(encoding='utf-8-sig')
draft.extend('  ' + name + ': ' + value.strip() + ';' for name, value in re.findall(r'(--[\w-]+)\s*:\s*([^;]+);', tokens))
for (label, props), prefix in zip(groups.items(), prefixes):
    found = Counter()
    sources = {}
    for path in styles:
        for prop, value in re.findall(r'([\w-]+)\s*:\s*([^;{}]+)(?=[;}])', path.read_text(encoding='utf-8-sig')):
            value = value.strip()
            if prop in props and value not in ('inherit', 'initial', 'unset', 'none', 'transparent', 'currentColor') and 'var(' not in value:
                found[value] += 1
                sources.setdefault(value, path.name)
    for i, (value, count) in enumerate(found.most_common(), 1):
        draft.append(f'  --draft-{prefix}-{i}: {value};')
        rows.append(f'| {label} | `{value}` | {count} | `dist/{sources[value]}` |')
draft.append('}')
(root / 'tokens-draft.css').write_text('\n'.join(draft) + '\n', encoding='utf-8')
design = root / 'DESIGN.md'
marker = '\n## Инвентаризация ночной проверки'
original = design.read_text(encoding='utf-8-sig').split(marker)[0]
addition = '''
## Инвентаризация ночной проверки

Проверены публичные `dist/*.css` 7 декабря 2026 года. Таблица ниже содержит явные значения: число — количество объявлений, файл — первый пример. Составные значения сохранены целиком. Значения через var() описаны выше; служебные значения вроде inherit пропущены. Игры и админка имеют отдельные стили и не включены в эту таблицу. Это инвентаризация исходников, а не вычисленные браузером стили.

`tokens-draft.css` содержит существующие токены и найденные явные значения как переменные. Он не подключён к сайту. Автоматические имена черновика не следует использовать как утверждённые семантические токены. Повторный запуск `python scripts/design-inventory.py` обновляет только эту инвентаризацию и черновик.

### Расхождения

- Кнопки действий используют общую основу, но размеры и фон задаются отдельно в content-page.css, cartoon.css и menu-pages.css.
- В video-player.css у кнопок встречаются 28, 40, 44 и 48 px; при узком контейнере 40 px перекрывает мобильный минимум.
- Светлые поверхности представлены #f4f4f4, #efefef и #f5f5f5. Они уже разделены токенами; объединять без проверки назначения нельзя.
- В styles.css, stories.css и video-player.css остаются явные размеры и цвета рядом с токенами.
- Компоненты задают focus-visible, но tokens.css глобально отменяет outline через !important. Правило проекта запрещает новую обводку; решение требует согласования.
- Переключатель настроек и значки карточек переиспользуются; игровые контролы и админка имеют собственные варианты, их нельзя автоматически считать одним компонентом.

### Явные значения публичных стилей

| Группа | Значение | Объявлений | Пример |
|---|---|---:|---|
'''
design.write_text(original + addition + '\n'.join(rows) + '\n', encoding='utf-8')
print('Значений:', len(rows))
