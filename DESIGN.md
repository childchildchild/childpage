# Дизайн-система

Публичные стили находятся в `dist/`; административная часть не входит в эту систему. [tokens.css](dist/tokens.css) подключён как общий источник значений. Компоненты переводятся на токены поэтапно с сохранением существующего вида; общая основа кнопок действий — первый обновлённый компонент.

## Токены

| Токен | Значение | Назначение |
|---|---:|---|
| `--color-accent` | `#315dca` | Синий акцент |
| `--color-accent-soft` | `#e5eafa` | Светло-синяя подсветка контролов |
| `--color-accent-purple` | `var(--color-accent)` | Совместимый алиас синего акцента для старых компонентов |
| `--color-danger` | `#ff3034` | Красные статусы |
| `--color-page` | `#fffdfb` | Основной фон страниц |
| `--color-surface` | `#f4f4f4` | Светлая подложка и карточки |
| `--color-surface-control` | `#efefef` | Светлая подложка кнопок действий |
| `--color-surface-lavender` | `#cbcced` | Лавандовая подложка |
| `--color-surface-soft` | `#efedfb` | Мягкий лавандовый фон |
| `--color-surface-tile` | `#f5f5f5` | Подложка кнопки мультфильма на широком экране |
| `--color-text` | `#050505` | Основной текст |
| `--color-text-muted` | `#595959` | Вторичный текст |
| `--color-white`, `--color-black` | `#fff`, `#000` | Контрастные поверхности и оверлеи |
| `--font-family-body` | `Roboto, Arial, sans-serif` | Основной текст; шрифт хранится локально |
| `--font-family-display` | `Arco, sans-serif` | Акцентные заголовки; шрифт хранится локально |
| `--font-size-caption` | `0.8125rem` | Мелкая подпись |
| `--font-size-small` | `0.875rem` | Малый текст |
| `--font-size-label` | `0.9375rem` | Подпись/метка |
| `--font-size-body` | `1rem` | Основной размер |
| `--font-size-body-small` | `1.0625rem` | Увеличенный основной текст |
| `--font-size-body-large` | `1.125rem` | Крупный основной текст и кнопки |
| `--font-size-button` | `1.1875rem` | Крупная кнопка |
| `--font-size-lead` | `1.25rem` | Вводный текст |
| `--font-size-title-small` | `1.375rem` | Малый заголовок |
| `--font-size-title` | `1.75rem` | Заголовок секции |
| `--font-size-title-large` | `2rem` | Крупный заголовок |
| `--font-size-display` | `2.625rem` | Дисплейный заголовок |
| `--font-weight-regular`, `--font-weight-medium` | `400`, `500` | Обычное и среднее начертание |
| `--font-weight-semibold`, `--font-weight-bold` | `600`, `700` | Полужирное и жирное начертание |
| `--line-height-button` | `1.2` | Межстрочный интервал кнопок действий |
| `--space-1` | `0.25rem` (4 px) | Минимальный отступ |
| `--space-2` | `0.375rem` (6 px) | Малый отступ |
| `--space-3` | `0.5rem` (8 px) | Компактный отступ |
| `--space-4` | `0.625rem` (10 px) | Малый промежуток |
| `--space-5` | `0.75rem` (12 px) | Внутренний отступ |
| `--space-6` | `0.875rem` (14 px) | Средний промежуток |
| `--space-7` | `1rem` (16 px) | Базовый отступ |
| `--space-8` | `1.125rem` (18 px) | Увеличенный внутренний отступ |
| `--space-9` | `1.25rem` (20 px) | Крупный промежуток |
| `--space-10` | `1.5rem` (24 px) | Большой отступ |
| `--space-11` | `1.75rem` (28 px) | Большой промежуток |
| `--space-12` | `2rem` (32 px) | Максимальный базовый отступ |
| `--space-13` | `2.25rem` (36 px) | Отступ перед кнопкой возврата |
| `--radius-control` | `12px` | Компактные элементы |
| `--radius-card-small`, `--radius-card` | `18px`, `20px` | Небольшие карточки |
| `--radius-card-large`, `--radius-panel` | `24px`, `28px` | Крупные карточки и панели |
| `--radius-dialog` | `32px` | Диалоги |
| `--radius-pill`, `--radius-circle` | `999px`, `50%` | Таблетки и круглые элементы |
| `--shadow-overlay` | `0 0 34px rgba(0, 0, 0, 0.12)` | Мягкая тень слоя |
| `--shadow-floating` | `0 8px 28px rgba(0, 0, 0, 0.16)` | Плавающие элементы |
| `--shadow-control` | `0 1px 4px #0005` | Небольшой рельеф контролов |
| `--tap-target-min` | `44px` | Минимальная зона нажатия |
| `--control-height-compact`, `--control-height-standard` | `2.75rem`, `3rem` | Компактная и стандартная кнопка |
| `--control-height-button`, `--control-height-large` | `3.375rem`, `4rem` | Кнопки обычного и крупного размера |
| `--control-height-return` | `3.75rem` | Кнопка возврата |
| `--control-width-reset`, `--control-width-return` | `20rem`, `13.75rem` | Ограничение ширины кнопок |
| `--control-width-wide` | `360px` | Широкая кнопка мультфильма |
| `--control-offset-cartoon-watch` | `42px` | Положение кнопки мультфильма на обложке |
| `--content-width-settings` | `760px` | Максимальная ширина настроек на планшете и ПК |

Кнопки и акцентные подписи используют `--color-accent`; текст на синей кнопке — `--color-white`, светлая подсветка контролов — `--color-accent-soft`. Лавандовые `--color-surface-lavender` и `--color-surface-soft` сохраняются для фонов и декораций. Старый `--color-accent-purple` оставлен как алиас синего акцента. Оттенок `#f5f5f5` сохранён отдельным токеном для кнопки мультфильма. Отступы `0.3125rem` и `0.375rem` сведены к `--space-2`, а `0.6875rem` и `0.625rem` — к `--space-4`. Специфические цвета иллюстраций и игровые эффекты остаются локальными.

## Существующие компоненты

| Компонент | Где находится | Вид и подключение |
|---|---|---|
| Разделы и плитки главной | `dist/styles.css`: `.content-tile`, `.latest-card` | Сетка плиток с иллюстрацией/подписью и карточки последних материалов; stylesheet подключён на главной и каталоге |
| Бейджи карточек | `dist/card-badges.css`: `.card-type-badge`, `.card-status-badge` | Полупрозрачная скруглённая метка типа и цветная наклонная плашка статуса; подключаются страницами каталога |
| Кнопки действий | `dist/action-buttons.css`: `.action-button` | Общие шрифт, жирность, цвет, выравнивание и поведение; подключается на главной, каталоге и страницах материалов |
| Настройки и переключатели | `dist/menu-pages.css`: `.settings-card`, `.setting-row`, `.setting-switch`, `.settings-reset` | Серые сгруппированные карточки и синий тумблер; кнопка сброса использует `.action-button` |
| Кнопка просмотра мультфильма | `dist/cartoon.css`: `.cartoon-watch` | Кнопка с локальной Phosphor-иконкой play и общей основой `.action-button` |
| Кнопка возврата к главной | `dist/content-page.css`: `.article-home--return` | Центрированная светлая pill-кнопка под текстом статьи с общей основой `.action-button`; HTML создаёт `build.mjs` |
| Заголовки страниц | `dist/page-header.css` | Общие размеры и положение шапки статьи, мультфильма и каталога |
| Загрузчик страницы | `dist/page-loader.css`: `.site-loader` | Полноэкранный слой с индикатором загрузки; HTML и stylesheet подключены публичным шаблоном |
| Дополнительные поля админки | `dist/admin/admin-workspace.css`: `.editor-options` | Раскрывающийся блок на основе `details`; собирает связанные поля, использует общие токены и локальную иконку caret-down |
| Выбор фотографий карусели | `dist/admin/carousel-selection.js`, `dist/admin/admin-workspace.css`: `.carousel-selection` | Миниатюры с заменой по нажатию, удалением и кнопкой добавления; общие токены и локальные Phosphor Icons |
| Выбор строк админки | `dist/admin/workspace-ui.js`, `dist/admin/admin-workspace.css`: `.selection-box` | Флажок с полным и частичным выбором; появляется в списке после нажатия «Выбрать», использует общие токены и локальные иконки |
| Выбор даты и времени | `dist/admin/schedule-calendar.js`, `dist/admin/schedule-calendar.css` | Русский календарь с понедельника и временем в формате 24 часа по Москве; поле использует `.select-trigger`, действия — `.action-button` |
| Календарь публикаций и статистика | `dist/admin/publication-workspace.js`, `dist/admin/publication-workspace.css` | Общие кнопки `.action-button`, переключатели `.stats`, поверхности и размеры из токенов; дни фиксированной высоты с прокруткой, на телефоне — список дат и статистика в карточках |
| Круговые диаграммы статистики | `dist/admin/statistics-pie.js`, `dist/admin/publication-workspace.css`: `.statistics-pie` | Кольцевая диаграмма с итогом в центре и полной легендой: название, количество и доля; цвета и размеры из токенов. Для устройств учитывает период и фильтры, для ответов раскрывается отдельной кнопкой у каждого вопроса |
| Связанные материалы | `dist/admin/ui.js`, `dist/admin/publication-workspace.css`: `.reference-list` | Список перед удалением с иконками форматов, названиями и состояниями; выбор строки открывает материал, отменяя удаление |

Подключай `tokens.css` раньше тематических таблиц стилей. Существующие компоненты продолжат использовать свои правила до отдельного согласованного этапа унификации.

## Правила

- Минимальная интерактивная зона — `44 × 44` CSS px или больше.
- Для клавиатуры сохраняй видимый `:focus-visible` с существующими токенами. По прямой просьбе владельца в части 3 прежний запрет обводки отменён. Обычный вид, цвета и размеры контролов не меняй.
- Пиши тексты по правилам русского языка: используй «ёлочки», корректные тире и орфографию.
- Используй локальные Phosphor Icons (`bold` или `fill`) и локальные шрифты; внешние ресурсы не подключай.
- Сохраняй текущую адаптивность и внешний вид, если пользователь явно не просит изменить дизайн.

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
| Цвета | `#595959` | 19 | `dist/cartoon.css` |
| Цвета | `#fff` | 14 | `dist/card-badges.css` |
| Цвета | `white` | 13 | `dist/age-landing.css` |
| Цвета | `#f4f4f4` | 10 | `dist/content-page.css` |
| Цвета | `#050505` | 9 | `dist/age-landing.css` |
| Цвета | `#fffdfb` | 4 | `dist/age-landing.css` |
| Цвета | `#000` | 4 | `dist/content-page.css` |
| Цвета | `#454454` | 4 | `dist/menu-pages.css` |
| Цвета | `#202d49` | 3 | `dist/age-landing.css` |
| Цвета | `#0009` | 3 | `dist/cartoon.css` |
| Цвета | `#777` | 3 | `dist/catalog.css` |
| Цвета | `#315dca` | 3 | `dist/menu-pages.css` |
| Цвета | `#d7d7d7` | 3 | `dist/menu-pages.css` |
| Цвета | `#e3e3ed` | 3 | `dist/styles.css` |
| Цвета | `#101010` | 3 | `dist/video-player.css` |
| Цвета | `#171717` | 2 | `dist/card-badges.css` |
| Цвета | `#ff3034` | 2 | `dist/card-badges.css` |
| Цвета | `#f3f3f3` | 2 | `dist/catalog.css` |
| Цвета | `#555` | 2 | `dist/catalog.css` |
| Цвета | `#111` | 2 | `dist/content-page.css` |
| Цвета | `#080808` | 2 | `dist/stories.css` |
| Цвета | `rgba(0,0,0,.32)` | 2 | `dist/stories.css` |
| Цвета | `#4d4d4d` | 2 | `dist/styles.css` |
| Цвета | `rgba(20,18,40,.22)` | 2 | `dist/styles.css` |
| Цвета | `#646464` | 2 | `dist/styles.css` |
| Цвета | `#ff315b` | 2 | `dist/video-player.css` |
| Цвета | `#5b382d` | 1 | `dist/age-landing.css` |
| Цвета | `#4b2022` | 1 | `dist/age-landing.css` |
| Цвета | `rgba(255,255,255,.84)` | 1 | `dist/card-badges.css` |
| Цвета | `#ff752b` | 1 | `dist/card-badges.css` |
| Цвета | `linear-gradient(to bottom,#0004 0%,#0001 27%,transparent 42%,transparent 62%,#0001 78%,#0004 100%)` | 1 | `dist/cartoon.css` |
| Цвета | `#686572` | 1 | `dist/cartoon.css` |
| Цвета | `#e7e5ed` | 1 | `dist/cartoon.css` |
| Цвета | `#eeebf8` | 1 | `dist/cartoon.css` |
| Цвета | `#aa2632` | 1 | `dist/cartoon.css` |
| Цвета | `#151515` | 1 | `dist/cartoon.css` |
| Цвета | `#888` | 1 | `dist/catalog.css` |
| Цвета | `#333` | 1 | `dist/content-page.css` |
| Цвета | `rgba(20,18,40,.16)` | 1 | `dist/menu-pages.css` |
| Цвета | `#626262` | 1 | `dist/menu-pages.css` |
| Цвета | `#686868` | 1 | `dist/menu-pages.css` |
| Цвета | `#a12727` | 1 | `dist/menu-pages.css` |
| Цвета | `#f5f5f5` | 1 | `dist/menu-pages.css` |
| Цвета | `#1118` | 1 | `dist/menu-pages.css` |
| Цвета | `#4a4a4a` | 1 | `dist/menu-pages.css` |
| Цвета | `#080808 center/cover no-repeat` | 1 | `dist/stories.css` |
| Цвета | `linear-gradient(to bottom,rgba(0,0,0,.5) 0%,transparent 25%,transparent 43%,rgba(0,0,0,.48) 67%,rgba(0,0,0,.82) 100%)` | 1 | `dist/stories.css` |
| Цвета | `rgba(255,255,255,.48)` | 1 | `dist/stories.css` |
| Цвета | `radial-gradient(circle,#fff 0%,rgba(255,255,255,.9) 36%,rgba(255,255,255,.4) 54%,rgba(255,255,255,0) 73%)` | 1 | `dist/styles.css` |
| Цвета | `#d4d4d4 center/cover no-repeat` | 1 | `dist/styles.css` |
| Цвета | `#747474` | 1 | `dist/styles.css` |
| Цвета | `rgba(20,18,40,0)` | 1 | `dist/styles.css` |
| Цвета | `#e8eefa` | 1 | `dist/styles.css` |
| Цвета | `linear-gradient(135deg,#ded9f2,#b9c9ec)` | 1 | `dist/video-card.css` |
| Цвета | `#ffffff20` | 1 | `dist/video-player.css` |
| Цвета | `linear-gradient(transparent,#000b)` | 1 | `dist/video-player.css` |
| Цвета | `#d0d0d0` | 1 | `dist/video-player.css` |
| Цвета | `#202020f5` | 1 | `dist/video-player.css` |
| Цвета | `#ffffff0d` | 1 | `dist/video-player.css` |
| Цвета | `#111e` | 1 | `dist/video-player.css` |
| Цвета | `#ffe8b4` | 1 | `dist/video-player.css` |
| Цвета | `#0007` | 1 | `dist/video-player.css` |
| Размеры шрифта | `1rem` | 18 | `dist/age-landing.css` |
| Размеры шрифта | `0.875rem` | 18 | `dist/cartoon.css` |
| Размеры шрифта | `1.75rem` | 15 | `dist/age-landing.css` |
| Размеры шрифта | `1.125rem` | 14 | `dist/cartoon.css` |
| Размеры шрифта | `2rem` | 13 | `dist/age-landing.css` |
| Размеры шрифта | `1.0625rem` | 13 | `dist/card-badges.css` |
| Размеры шрифта | `1.25rem` | 13 | `dist/catalog.css` |
| Размеры шрифта | `2.125rem` | 11 | `dist/cartoon.css` |
| Размеры шрифта | `1.875rem` | 8 | `dist/age-landing.css` |
| Размеры шрифта | `0.8125rem` | 8 | `dist/cartoon.css` |
| Размеры шрифта | `1.1875rem` | 6 | `dist/catalog.css` |
| Размеры шрифта | `1.375rem` | 6 | `dist/content-page.css` |
| Размеры шрифта | `1.625rem` | 5 | `dist/cartoon.css` |
| Размеры шрифта | `1.5rem` | 5 | `dist/content-page.css` |
| Размеры шрифта | `0.9375rem` | 4 | `dist/card-badges.css` |
| Размеры шрифта | `0.75rem` | 4 | `dist/catalog.css` |
| Размеры шрифта | `2.25rem` | 3 | `dist/age-landing.css` |
| Размеры шрифта | `2.4375rem` | 3 | `dist/content-page.css` |
| Размеры шрифта | `1.4375rem` | 3 | `dist/playlist.css` |
| Размеры шрифта | `0.6875rem` | 2 | `dist/content-page.css` |
| Размеры шрифта | `2.3125rem` | 2 | `dist/styles.css` |
| Размеры шрифта | `0` | 2 | `dist/styles.css` |
| Размеры шрифта | `1.3125rem` | 1 | `dist/catalog.css` |
| Размеры шрифта | `2.875rem` | 1 | `dist/content-page.css` |
| Размеры шрифта | `1.9375rem` | 1 | `dist/menu-pages.css` |
| Размеры шрифта | `.9375rem` | 1 | `dist/menu-pages.css` |
| Размеры шрифта | `1em` | 1 | `dist/menu-pages.css` |
| Размеры шрифта | `16px` | 1 | `dist/preferences.css` |
| Размеры шрифта | `19px` | 1 | `dist/preferences.css` |
| Размеры шрифта | `2.625rem` | 1 | `dist/styles.css` |
| Жирность | `700` | 29 | `dist/age-landing.css` |
| Жирность | `500` | 14 | `dist/cartoon.css` |
| Жирность | `600` | 6 | `dist/cartoon.css` |
| Жирность | `100 900` | 1 | `dist/menu-pages.css` |
| Жирность | `400` | 1 | `dist/styles.css` |
| Отступы | `0` | 137 | `dist/age-landing.css` |
| Отступы | `0.75rem` | 20 | `dist/cartoon.css` |
| Отступы | `0.5rem` | 15 | `dist/cartoon.css` |
| Отступы | `0.625rem` | 15 | `dist/cartoon.css` |
| Отступы | `1rem` | 13 | `dist/cartoon.css` |
| Отступы | `1.5rem` | 11 | `dist/content-page.css` |
| Отступы | `0 auto` | 10 | `dist/cartoon.css` |
| Отступы | `1.75rem` | 9 | `dist/age-landing.css` |
| Отступы | `auto` | 8 | `dist/cartoon.css` |
| Отступы | `0.25rem` | 7 | `dist/card-badges.css` |
| Отступы | `0.875rem` | 6 | `dist/age-landing.css` |
| Отступы | `0.75rem 0` | 5 | `dist/cartoon.css` |
| Отступы | `0.375rem` | 5 | `dist/styles.css` |
| Отступы | `0.3125rem` | 4 | `dist/card-badges.css` |
| Отступы | `0 3.625rem` | 4 | `dist/cartoon.css` |
| Отступы | `1.5rem 0` | 4 | `dist/catalog.css` |
| Отступы | `1.125rem` | 4 | `dist/content-page.css` |
| Отступы | `-21px` | 3 | `dist/age-landing.css` |
| Отступы | `0 0 0.5rem` | 3 | `dist/age-landing.css` |
| Отступы | `0.625rem 0.75rem` | 3 | `dist/age-landing.css` |
| Отступы | `1rem 0 0` | 3 | `dist/cartoon.css` |
| Отступы | `2rem` | 3 | `dist/cartoon.css` |
| Отступы | `1.25rem` | 3 | `dist/cartoon.css` |
| Отступы | `0 0 1.125rem` | 3 | `dist/content-page.css` |
| Отступы | `2.25rem` | 3 | `dist/content-page.css` |
| Отступы | `.75rem` | 3 | `dist/menu-pages.css` |
| Отступы | `2rem 3.75rem 0` | 2 | `dist/age-landing.css` |
| Отступы | `2rem 1.5625rem 3.75rem` | 2 | `dist/age-landing.css` |
| Отступы | `1.5rem 4rem 0` | 2 | `dist/age-landing.css` |
| Отступы | `1.75rem 0 4rem` | 2 | `dist/age-landing.css` |
| Отступы | `0 0 0.375rem` | 2 | `dist/cartoon.css` |
| Отступы | `0 1.125rem` | 2 | `dist/cartoon.css` |
| Отступы | `1.125rem 0` | 2 | `dist/cartoon.css` |
| Отступы | `0.4375rem` | 2 | `dist/cartoon.css` |
| Отступы | `2rem 0 1.125rem` | 2 | `dist/cartoon.css` |
| Отступы | `0 0 1.25rem` | 2 | `dist/catalog.css` |
| Отступы | `0.75rem 1rem` | 2 | `dist/catalog.css` |
| Отступы | `2.5rem` | 2 | `dist/catalog.css` |
| Отступы | `0 0 .5rem` | 2 | `dist/catalog.css` |
| Отступы | `1.5rem 0 2rem` | 2 | `dist/catalog.css` |
| Отступы | `2.25rem 1.5rem` | 2 | `dist/catalog.css` |
| Отступы | `1.75rem 1.25rem` | 2 | `dist/catalog.css` |
| Отступы | `1.75rem 0` | 2 | `dist/content-page.css` |
| Отступы | `0.625rem 0 0.3125rem` | 2 | `dist/content-page.css` |
| Отступы | `2.25rem auto 0` | 2 | `dist/content-page.css` |
| Отступы | `0 0 0.75rem` | 2 | `dist/menu-pages.css` |
| Отступы | `.875rem` | 2 | `dist/menu-pages.css` |
| Отступы | `.25rem` | 2 | `dist/menu-pages.css` |
| Отступы | `.625rem` | 2 | `dist/menu-pages.css` |
| Отступы | `1.5rem 2rem 2rem` | 2 | `dist/menu-pages.css` |
| Отступы | `0 0 1rem` | 2 | `dist/styles.css` |
| Отступы | `0.25rem 0.5rem` | 2 | `dist/styles.css` |
| Отступы | `0 1.5rem 1.5rem` | 2 | `dist/styles.css` |
| Отступы | `1rem 0 1rem 1.25rem` | 2 | `dist/styles.css` |
| Отступы | `1.5cqw 2.7cqw 1.2cqw` | 1 | `dist/age-landing.css` |
| Отступы | `0.1875rem` | 1 | `dist/age-landing.css` |
| Отступы | `0.625rem 1.125rem 0.5rem` | 1 | `dist/age-landing.css` |
| Отступы | `0.25rem 0.4375rem` | 1 | `dist/card-badges.css` |
| Отступы | `0.375rem 0.5rem 0.3125rem` | 1 | `dist/card-badges.css` |
| Отступы | `0 0 1.75rem` | 1 | `dist/cartoon.css` |
| Отступы | `0.3125rem 0.75rem` | 1 | `dist/cartoon.css` |
| Отступы | `0.5rem 0` | 1 | `dist/cartoon.css` |
| Отступы | `1.75rem 0 1rem` | 1 | `dist/cartoon.css` |
| Отступы | `0 -25px` | 1 | `dist/cartoon.css` |
| Отступы | `0 1.5625rem 0.625rem` | 1 | `dist/cartoon.css` |
| Отступы | `0 -18px` | 1 | `dist/cartoon.css` |
| Отступы | `1.375rem 0.4375rem 0` | 1 | `dist/cartoon.css` |
| Отступы | `2rem auto 1.125rem` | 1 | `dist/cartoon.css` |
| Отступы | `0.625rem 0` | 1 | `dist/cartoon.css` |
| Отступы | `1.75rem 0 0` | 1 | `dist/cartoon.css` |
| Отступы | `2.75rem 1.125rem 1.375rem` | 1 | `dist/catalog.css` |
| Отступы | `0 3.25rem` | 1 | `dist/catalog.css` |
| Отступы | `0 1.125rem 3.75rem` | 1 | `dist/catalog.css` |
| Отступы | `1.5625rem 0.875rem` | 1 | `dist/catalog.css` |
| Отступы | `0.5625rem 0 0.25rem` | 1 | `dist/catalog.css` |
| Отступы | `0 0 0.3125rem` | 1 | `dist/catalog.css` |
| Отступы | `1.875rem 0.625rem` | 1 | `dist/catalog.css` |
| Отступы | `4rem auto 0` | 1 | `dist/catalog.css` |
| Отступы | `0 0 4rem` | 1 | `dist/catalog.css` |
| Отступы | `3rem auto` | 1 | `dist/catalog.css` |
| Отступы | `0.75rem 1.125rem 0` | 1 | `dist/content-page.css` |
| Отступы | `0.3125rem 1.25rem 0` | 1 | `dist/content-page.css` |
| Отступы | `1.625rem 1.375rem max(2.25rem,env(safe-area-inset-bottom,0rem))` | 1 | `dist/content-page.css` |
| Отступы | `1.125rem 0 1.875rem` | 1 | `dist/content-page.css` |
| Отступы | `1.875rem 0 0.875rem` | 1 | `dist/content-page.css` |
| Отступы | `0.5rem 0.875rem` | 1 | `dist/content-page.css` |
| Отступы | `2.75rem` | 1 | `dist/content-page.css` |
| Отступы | `0 -22px` | 1 | `dist/content-page.css` |
| Отступы | `0 1.375rem 0.625rem` | 1 | `dist/content-page.css` |
| Отступы | `2.25rem 1.25rem 4rem` | 1 | `dist/content-page.css` |
| Отступы | `1.5rem 0 2.25rem` | 1 | `dist/content-page.css` |
| Отступы | `2rem auto` | 1 | `dist/content-page.css` |
| Отступы | `0 auto 2rem` | 1 | `dist/content-page.css` |
| Отступы | `3.5rem auto 0` | 1 | `dist/content-page.css` |
| Отступы | `1.75rem 0.75rem 3rem` | 1 | `dist/content-page.css` |
| Отступы | `0.5rem 0 0` | 1 | `dist/content-page.css` |
| Отступы | `1.125rem 0 0` | 1 | `dist/content-page.css` |
| Отступы | `2rem 0 1.75rem` | 1 | `dist/content-page.css` |
| Отступы | `2rem 0` | 1 | `dist/content-page.css` |
| Отступы | `max(2.75rem,env(safe-area-inset-top,0rem)) 1.125rem max(1.125rem,env(safe-area-inset-bottom,0rem))` | 1 | `dist/menu-pages.css` |
| Отступы | `1.375rem` | 1 | `dist/menu-pages.css` |
| Отступы | `1.75rem 0.125rem max(1.5rem,env(safe-area-inset-bottom,0rem))` | 1 | `dist/menu-pages.css` |
| Отступы | `0.5rem 0 0.5rem` | 1 | `dist/menu-pages.css` |
| Отступы | `1.75rem 0 .5rem` | 1 | `dist/menu-pages.css` |
| Отступы | `.5rem .75rem` | 1 | `dist/menu-pages.css` |
| Отступы | `.375rem 0` | 1 | `dist/menu-pages.css` |
| Отступы | `.375rem` | 1 | `dist/menu-pages.css` |
| Отступы | `.1875rem` | 1 | `dist/menu-pages.css` |
| Отступы | `auto 0` | 1 | `dist/menu-pages.css` |
| Отступы | `1.25rem .875rem` | 1 | `dist/menu-pages.css` |
| Отступы | `.625rem 0 .3125rem` | 1 | `dist/menu-pages.css` |
| Отступы | `1.5rem 0.25rem 0` | 1 | `dist/menu-pages.css` |
| Отступы | `0.75rem 0.25rem 0` | 1 | `dist/menu-pages.css` |
| Отступы | `0.5625rem` | 1 | `dist/menu-pages.css` |
| Отступы | `1.0625rem` | 1 | `dist/menu-pages.css` |
| Отступы | `0 1.0625rem 1.0625rem` | 1 | `dist/menu-pages.css` |
| Отступы | `0 0 0.625rem` | 1 | `dist/menu-pages.css` |
| Отступы | `1.5rem 2.25rem 2rem` | 1 | `dist/menu-pages.css` |
| Отступы | `1.5rem 1rem` | 1 | `dist/menu-pages.css` |
| Отступы | `24px 32px 28px` | 1 | `dist/menu-pages.css` |
| Отступы | `0.375rem 0 0.625rem` | 1 | `dist/playlist.css` |
| Отступы | `1.25rem 0 2rem` | 1 | `dist/playlist.css` |
| Отступы | `0.9375rem` | 1 | `dist/playlist.css` |
| Отступы | `max(1.125rem,env(safe-area-inset-top,0rem)) max(1.125rem,env(safe-area-inset-left,0rem)) max(1.125rem,env(safe-area-inset-bottom,0rem)) max(1.125rem,env(safe-area-inset-right,0rem))` | 1 | `dist/stories.css` |
| Отступы | `0 0.25rem max(2.125rem,calc(env(safe-area-inset-bottom,0rem) + 0.75rem))` | 1 | `dist/stories.css` |
| Отступы | `0 0 0.25rem` | 1 | `dist/stories.css` |
| Отступы | `0.5rem 0 0.75rem` | 1 | `dist/stories.css` |
| Отступы | `1.5rem 0 0` | 1 | `dist/stories.css` |
| Отступы | `0.75rem max(1.125rem,env(safe-area-inset-left,0rem)) 0.75rem max(1.125rem,env(safe-area-inset-right,0rem))` | 1 | `dist/stories.css` |
| Отступы | `0 0.25rem 0.5rem` | 1 | `dist/stories.css` |
| Отступы | `0.375rem 0 0.5rem` | 1 | `dist/stories.css` |
| Отступы | `2rem 1.5625rem 1rem` | 1 | `dist/styles.css` |
| Отступы | `0.4375rem 0.75rem` | 1 | `dist/styles.css` |
| Отступы | `2.8125rem 1rem 0` | 1 | `dist/styles.css` |
| Отступы | `0 0 1.875rem` | 1 | `dist/styles.css` |
| Отступы | `4cqw` | 1 | `dist/styles.css` |
| Отступы | `4.8cqw 0 4.2cqw 5.8cqw` | 1 | `dist/styles.css` |
| Отступы | `1.3cqw 2.3cqw 1.1cqw` | 1 | `dist/styles.css` |
| Отступы | `0 0 1.9cqw` | 1 | `dist/styles.css` |
| Отступы | `1.75rem 0.875rem` | 1 | `dist/styles.css` |
| Отступы | `0 1.125rem max(2rem,env(safe-area-inset-bottom,0rem))` | 1 | `dist/styles.css` |
| Отступы | `0 1.25rem` | 1 | `dist/styles.css` |
| Отступы | `11.5625rem` | 1 | `dist/styles.css` |
| Отступы | `0.5rem 0 0.5rem 0.75rem` | 1 | `dist/styles.css` |
| Отступы | `0.75rem 0.5rem 0.75rem 0.75rem` | 1 | `dist/styles.css` |
| Отступы | `0.9375rem 0 1.375rem` | 1 | `dist/styles.css` |
| Отступы | `0.5625rem 0.75rem` | 1 | `dist/styles.css` |
| Отступы | `0.5rem 0.625rem` | 1 | `dist/styles.css` |
| Отступы | `6.25rem` | 1 | `dist/styles.css` |
| Отступы | `2.25rem 0 0` | 1 | `dist/styles.css` |
| Отступы | `1.25rem 0 1.125rem 1.25rem` | 1 | `dist/styles.css` |
| Отступы | `1.5rem 1.75rem` | 1 | `dist/styles.css` |
| Отступы | `0 2rem 2rem` | 1 | `dist/styles.css` |
| Отступы | `0 2.5rem 2.5rem` | 1 | `dist/styles.css` |
| Отступы | `4rem` | 1 | `dist/styles.css` |
| Отступы | `0.375rem 0.625rem` | 1 | `dist/styles.css` |
| Отступы | `1rem 0` | 1 | `dist/styles.css` |
| Отступы | `-24px` | 1 | `dist/styles.css` |
| Отступы | `2.25rem 1.5rem 1rem` | 1 | `dist/styles.css` |
| Отступы | `1rem 0 1rem 1rem` | 1 | `dist/styles.css` |
| Отступы | `1.75rem 1rem` | 1 | `dist/styles.css` |
| Отступы | `0.75rem 0 0` | 1 | `dist/styles.css` |
| Отступы | `0.3125rem 0.5rem 0.1875rem` | 1 | `dist/styles.css` |
| Отступы | `1.5rem auto 0` | 1 | `dist/styles.css` |
| Отступы | `-1px` | 1 | `dist/styles.css` |
| Отступы | `0.875rem 0` | 1 | `dist/styles.css` |
| Отступы | `1rem 1.125rem 0.375rem` | 1 | `dist/video-card.css` |
| Отступы | `0 1.125rem 1.75rem` | 1 | `dist/video-card.css` |
| Отступы | `0 0 1.5rem` | 1 | `dist/video-player.css` |
| Отступы | `1.25rem 0.75rem 0.375rem` | 1 | `dist/video-player.css` |
| Отступы | `0.125rem` | 1 | `dist/video-player.css` |
| Отступы | `0 0.5rem` | 1 | `dist/video-player.css` |
| Отступы | `-21px 0 0 -21px` | 1 | `dist/video-player.css` |
| Отступы | `0.875rem 0.5rem 0.25rem` | 1 | `dist/video-player.css` |
| Скругления | `50%` | 24 | `dist/cartoon.css` |
| Скругления | `0` | 19 | `dist/age-landing.css` |
| Скругления | `24px` | 9 | `dist/age-landing.css` |
| Скругления | `28px` | 9 | `dist/age-landing.css` |
| Скругления | `20px` | 9 | `dist/cartoon.css` |
| Скругления | `12px` | 8 | `dist/cartoon.css` |
| Скругления | `32px` | 7 | `dist/age-landing.css` |
| Скругления | `999px` | 7 | `dist/card-badges.css` |
| Скругления | `18px` | 6 | `dist/age-landing.css` |
| Скругления | `16px` | 6 | `dist/menu-pages.css` |
| Скругления | `min(22px,5.1cqw)` | 4 | `dist/menu-pages.css` |
| Скругления | `min(34px,8cqw) min(34px,8cqw) 0 0` | 3 | `dist/age-landing.css` |
| Скругления | `12px 3px 12px 3px` | 2 | `dist/card-badges.css` |
| Скругления | `14px` | 2 | `dist/playlist.css` |
| Скругления | `5px` | 2 | `dist/stories.css` |
| Скругления | `22px` | 2 | `dist/styles.css` |
| Скругления | `3.5cqw 3px 3.5cqw 3px` | 1 | `dist/age-landing.css` |
| Скругления | `11px` | 1 | `dist/age-landing.css` |
| Скругления | `7px` | 1 | `dist/cartoon.css` |
| Скругления | `min(20px,4.7cqw)` | 1 | `dist/catalog.css` |
| Скругления | `min(26px,6vw)` | 1 | `dist/content-page.css` |
| Скругления | `min(20px,5vw)` | 1 | `dist/content-page.css` |
| Скругления | `min(18px,4.2cqw)` | 1 | `dist/menu-pages.css` |
| Скругления | `26px` | 1 | `dist/menu-pages.css` |
| Скругления | `min(18px,5.3cqw)` | 1 | `dist/styles.css` |
| Скругления | `36px` | 1 | `dist/styles.css` |
| Скругления | `6.5cqw` | 1 | `dist/styles.css` |
| Скругления | `0 0 6.5cqw 6.5cqw` | 1 | `dist/styles.css` |
| Скругления | `4cqw 3px 4cqw 3px` | 1 | `dist/styles.css` |
| Скругления | `30px` | 1 | `dist/styles.css` |
| Скругления | `min(44px,10vw) min(44px,10vw) 0 0` | 1 | `dist/styles.css` |
| Скругления | `0 0 28px 28px` | 1 | `dist/styles.css` |
| Скругления | `18px 3px 18px 3px` | 1 | `dist/styles.css` |
| Скругления | `28px 28px 0 0` | 1 | `dist/styles.css` |
| Скругления | `3px` | 1 | `dist/video-player.css` |
| Скругления | `9px` | 1 | `dist/video-player.css` |
| Скругления | `10px` | 1 | `dist/video-player.css` |
| Тени | `0 0 34px rgba(0,0,0,.12)` | 2 | `dist/age-landing.css` |
| Тени | `0 1px 4px #0005` | 2 | `dist/video-player.css` |
| Тени | `0 12px 32px #1b1b3440` | 1 | `dist/age-landing.css` |
| Тени | `0 1px 5px #00000012` | 1 | `dist/card-badges.css` |
| Тени | `0 2px 5px #00000012` | 1 | `dist/card-badges.css` |
| Тени | `0 2px 5px #0003` | 1 | `dist/menu-pages.css` |
| Тени | `0 8px 28px rgba(0,0,0,.16)` | 1 | `dist/styles.css` |
| Тени | `0 4px 18px #0002` | 1 | `dist/styles.css` |
| Тени | `0 -10px 35px #0003` | 1 | `dist/styles.css` |
| Тени | `0 0 0 10px transparent` | 1 | `dist/video-player.css` |
| Тени | `0 8px 30px #0006` | 1 | `dist/video-player.css` |
