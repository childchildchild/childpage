if (Array.isArray(window.siteContent)) {
const params = new URLSearchParams(location.search);
const sectionPath = location.pathname.match(/^\/sections\/([a-z_]+)(?:\.html)?$/);
const agePath = location.pathname.match(/^\/ages\/(0-3|4-12|teens)(?:\.html)?$/);
if (sectionPath) params.set('category', sectionPath[1]);
if (agePath) params.set('age', agePath[1] === 'teens' ? '13+' : agePath[1]);
let category = params.get('category') || 'all';
if (category === 'comics') category = 'creativity';
const names = { cartoons: 'Мультики', games: 'Игры', for_all: 'Интересно всем', tales: 'Сказки на ночь', new_year: 'Новый год', medicine: 'Медицина', creativity: 'Творчество', help_ideas: 'Полезные советы', techno: 'Технологии', space: 'Космос', history_russia: 'История России', music: 'Музыка', logic: 'Логика', animals: 'Животные', more: 'Больше' };
if (!Object.hasOwn(names, category)) category = 'all';
const isCategoryPage = category !== 'all' && category !== 'more';

document.querySelector('#catalog-empty').classList.toggle('is-category-empty', isCategoryPage);
const ageNames = { '0-3': 'Для малышей 0–3 лет', '4-12': 'Для детей 4–12 лет', '13+': 'Для подростков 13+' };
const ageLanding = {
  '0-3': {title:'Первые шаги',label:'0–3 ГОДА',theme:'orange',portrait:'age-baby.webp'},
  '4-12': {title:'Учебная пора',label:'4–12 ЛЕТ',theme:'blue',portrait:'age-girl.webp'},
  '13+': {title:'Время решений',label:'13+ ЛЕТ',theme:'red',portrait:'age-teens.webp'},
};
const hero = document.createElement('section'); hero.className = 'age-landing-hero'; hero.setAttribute('aria-labelledby','age-landing-title');
hero.innerHTML = '<div class="age-landing-rays" aria-hidden="true"></div><header class="age-landing-header"><a href="/#ages-title" aria-label="К возрастам"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 5 5 20l15 15M6 20h30"/></svg></a><h1 id="age-landing-title"></h1></header><div class="age-landing-art"><div class="age-landing-circle" aria-hidden="true"></div><div class="age-portrait-mask"><img id="age-landing-portrait" alt=""></div><span id="age-landing-label"></span></div>';
document.querySelector('.catalog-page').prepend(hero);
const ageToolbar = document.createElement('div'); ageToolbar.className = 'age-content-toolbar content-toolbar'; ageToolbar.id = 'content-toolbar';
ageToolbar.innerHTML = '<button class="icon-button" id="age-format-trigger" type="button" aria-label="Выбрать формат" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-controls="age-format-popover"><i class="ph-bold ph-sliders-horizontal" aria-hidden="true"></i></button><h2>Контент</h2><button class="icon-button" type="button" aria-label="Открыть поиск"><i class="ph-bold ph-magnifying-glass" aria-hidden="true"></i></button><div class="age-format-popover select-menu" id="age-format-popover" role="listbox" aria-label="Выбор формата" hidden><strong>Формат</strong><div class="age-format-options" role="group" aria-label="Формат материалов"></div></div>';
document.querySelector('.catalog-content').prepend(ageToolbar);
const age = !isCategoryPage && Object.hasOwn(ageLanding, params.get('age')) ? params.get('age') : 'all';
if (!isCategoryPage && age === 'all') location.replace('/');
let selectedFormat = 'all';
const formats = [
  ['all', 'Все форматы'], ['article', 'Статьи'], ['video', 'Видео'], ['audio', 'Аудио'], ['game', 'Игры'],
  ...['creativity', 'help_ideas', 'techno', 'space', 'history_russia', 'music', 'logic', 'animals'].map(key => [`category:${key}`, names[key]]),
];
if (!isCategoryPage && formats.some(([value]) => value === params.get('type'))) selectedFormat = params.get('type');
function matchesFormat(item, format) {
  if (format === 'all') return true;
  if (format.startsWith('category:')) return item.category === format.slice('category:'.length);
  return item.type === format || (format === 'video' && ['playlist','cartoon'].includes(item.type));
}
const formatTrigger = document.querySelector('#age-format-trigger');
const formatPopover = document.querySelector('#age-format-popover');
const formatOptions = formatPopover.querySelector('.age-format-options');
function closeAgeFormat() {
  formatPopover.hidden = true;
  formatTrigger.setAttribute('aria-expanded', 'false');
}
for (const [value, label] of formats) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'select-option';
  button.setAttribute('role', 'option');
  button.dataset.format = value;
  const text = document.createElement('span');
  text.textContent = label;
  const check = document.createElement('i');
  check.className = 'ph-bold ph-check';
  check.setAttribute('aria-hidden', 'true');
  button.append(text, check);
  button.addEventListener('click', () => {
    selectedFormat = value;
    render();
    closeAgeFormat();
    formatTrigger.focus({preventScroll:true});
  });
  formatOptions.append(button);
}
function syncAgeFormat() {
  formatTrigger.setAttribute('aria-label', `Выбрать формат: ${formats.find(([value]) => value === selectedFormat)[1]}`);
  for (const button of formatOptions.children) button.setAttribute('aria-selected', String(button.dataset.format === selectedFormat));
}
formatTrigger.addEventListener('click', () => {
  formatPopover.hidden = !formatPopover.hidden;
  formatTrigger.setAttribute('aria-expanded', String(!formatPopover.hidden));
  if (!formatPopover.hidden) {
    formatPopover.style.maxHeight = `${Math.max(88, innerHeight - formatPopover.getBoundingClientRect().top - 12)}px`;
    formatOptions.querySelector('[aria-selected="true"]')?.focus({preventScroll:true});
  }
});
document.addEventListener('pointerdown', event => { if (!ageToolbar.contains(event.target)) closeAgeFormat(); });
document.addEventListener('keydown', event => {
  if (formatPopover.hidden) return;
  if (event.key === 'Escape' || event.key === 'Tab') {
    closeAgeFormat();
    if (event.key === 'Escape') { event.preventDefault(); formatTrigger.focus({preventScroll:true}); }
    return;
  }
  const options = [...formatOptions.children].filter(button => !button.hidden);
  const current = options.indexOf(document.activeElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : event.key === 'ArrowDown' ? Math.min(current + 1, options.length - 1) : event.key === 'ArrowUp' ? Math.max(current - 1, 0) : -1;
  if (next >= 0) { event.preventDefault(); options[next]?.focus({preventScroll:true}); }
});
const grid = document.querySelector('#catalog-grid');
const agePanelColors = {orange:'#5b382d', blue:'#202d49', red:'#4b2022'};
function updateAgeChrome() {
  const theme = document.documentElement.dataset.agePage;
  const belowToolbar = Boolean(theme && ageToolbar.getBoundingClientRect().bottom < 10);
  document.documentElement.classList.toggle('browser-bottom-white', belowToolbar);
  document.querySelector('meta[name="theme-color"]').content = belowToolbar ? '#fffdfb' : agePanelColors[theme] || '#cbcced';
  const statusBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (statusBar) statusBar.content = belowToolbar ? 'default' : 'black-translucent';
}
let ageChromeFrame = 0;
window.addEventListener('scroll', () => {
  if (ageChromeFrame) return;
  ageChromeFrame = requestAnimationFrame(() => { ageChromeFrame = 0; updateAgeChrome(); });
}, {passive:true});
window.addEventListener('resize', updateAgeChrome);
window.addEventListener('pageshow', updateAgeChrome);
function render() {
  const renderedCards = document.createDocumentFragment();
  const type = selectedFormat;
  const landing = (category === 'all' || category === 'more') ? ageLanding[age] : null;
  syncAgeFormat();
  if (landing) document.documentElement.dataset.agePage = landing.theme;
  else { document.documentElement.removeAttribute('data-age-page'); closeAgeFormat(); }
  document.querySelector('#search-back').setAttribute('aria-label', landing ? 'Вернуться к материалам по возрасту' : 'Вернуться к материалам');
  if (landing) {
    hero.querySelector('#age-landing-title').textContent = landing.title;
    hero.querySelector('#age-landing-portrait').src = `assets/optimized/${landing.portrait}`;
    hero.querySelector('#age-landing-portrait').alt = age === '0-3' ? 'Малыш' : age === '4-12' ? 'Ребёнок школьного возраста' : 'Подростки';
    document.dispatchEvent(new Event('childpage:age-portrait-ready'));
    hero.querySelector('#age-landing-label').textContent = landing.label;
    document.querySelector('.catalog-content').setAttribute('aria-labelledby','age-landing-title');
  } else document.querySelector('.catalog-content').setAttribute('aria-labelledby','catalog-title');
  const title = (category === 'all' || category === 'more') && ageNames[age] ? ageNames[age] : names[category] || '';
  document.querySelector('#catalog-title').textContent = title;
  document.title = `${title} — Детская страница`;
  // В документе остаётся один h1, в том числе у скрытой возрастной шапки.
  for (const [id, tag] of [['age-landing-title', landing ? 'h1' : 'h2'], ['catalog-title', landing ? 'h2' : 'h1']]) {
    const old = document.getElementById(id);
    if (old.tagName.toLowerCase() !== tag) {
      const heading = document.createElement(tag);
      for (const attribute of old.attributes) heading.setAttribute(attribute.name, attribute.value);
      heading.replaceChildren(...old.childNodes);
      old.replaceWith(heading);
    }
  }
  const canonicalPath = isCategoryPage ? `/sections/${category}` : `/ages/${age === '13+' ? 'teens' : age}`;
  const canonical = new URL(canonicalPath, 'https://kidspage.ru').href;
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonical);
  document.querySelector('meta[name="robots"]')?.remove();
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', canonical);
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', document.title);
  document.querySelector('meta[name="description"]')?.setAttribute('content', `${title}: игры, статьи, видео и занятия для детей и родителей.`);
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', document.querySelector('meta[name="description"]')?.content || '');
  const url = new URL(location.href);
  for (const [key, value] of [['age', age], ['type', type]]) {
    if (value === 'all') url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  history.replaceState(null, '', url);
  const available = (window.siteContent || []).filter(item => item.status === 'published' && item.type !== 'story' && (category === 'all' || category === 'more' || item.category === category));
  const items = available.filter(item => (age === 'all' || !item.ages?.length || item.ages.includes(age)) && matchesFormat(item, type)).sort((a, b) => Number(Boolean(b.pinOrder)) - Number(Boolean(a.pinOrder)) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  for (const item of items) {
    const card = document.createElement('article'); card.className = 'catalog-card';
    const link = document.createElement('a'); link.href = item.url;
    const visual = document.createElement('div'); visual.className = 'catalog-image';
    if (item.image) { const image = document.createElement('img'); image.src = item.image; image.alt = ''; image.loading = 'lazy'; visual.append(image); }
    else visual.textContent = 'Ожидается изображение';
    window.childpageCardBadges?.decorate(visual, item);
    const title = document.createElement('h2'); title.textContent = item.title;
    const description = document.createElement('p'); description.textContent = item.description;
    link.append(visual, title, description); card.append(link); renderedCards.append(card);
  }
  grid.replaceChildren(renderedCards);
  document.querySelector('#catalog-empty').hidden = items.length > 0;
  document.querySelector('#catalog-empty-message').textContent = isCategoryPage
    ? 'Загляни немного позже'
    : available.length
      ? 'Для этого возраста и формата пока нет материалов. Попробуйте другой выбор.'
      : 'В этом разделе пока нет материалов. В других разделах уже есть что почитать и посмотреть.';
  document.querySelector('#catalog-reset').hidden = !available.length || type === 'all';
  updateAgeChrome();
  document.documentElement.removeAttribute('data-catalog-pending');
}
document.querySelector('#catalog-reset').addEventListener('click', () => {
  selectedFormat = 'all';
  render();
  formatTrigger.focus();
});
if (isCategoryPage || age !== 'all') render();
} else {
  // Готовые карточки из HTML остаются доступны при отказе файла данных.
  document.documentElement.removeAttribute('data-catalog-pending');
  document.documentElement.removeAttribute('data-age-page');
  const title=document.querySelector('#catalog-title');
  if (title && !title.textContent.trim()) title.textContent='Материалы';
  if (!document.querySelector('#catalog-grid .catalog-card')) {
    document.querySelector('#catalog-empty').hidden=false;
    document.querySelector('#catalog-empty-message').textContent='Не удалось загрузить список. Вернитесь на главную и попробуйте ещё раз.';
  }
}
