const toolbar = document.querySelector('#floating-toolbar');
const backToTop = document.querySelector('#back-to-top');
const prefersLessMotion = () => window.childpagePreferences?.prefersReducedMotion() ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const sourceToolbar = document.querySelector('#content-toolbar');
let catalogReturnUrl = null;
let toolbarFrame = 0;

const updateFloatingToolbar = () => {
  if (!toolbar || !backToTop || !sourceToolbar) return;
  const revealProgress = prefersLessMotion()
    ? (window.scrollY > 8 ? 1 : 0)
    : Math.min(1, Math.max(0, window.scrollY - 8) / 56);
  document.documentElement.style.setProperty('--details-opacity', String(revealProgress));
  const shouldShow = sourceToolbar.getBoundingClientRect().bottom < 10;
  document.documentElement.classList.toggle('browser-bottom-white', shouldShow);
  document.querySelector('meta[name="theme-color"]').content = shouldShow ? '#fffdfb' : '#cbcced';
  toolbar.classList.toggle('visible', shouldShow);
  toolbar.setAttribute('aria-hidden', String(!shouldShow));
  toolbar.inert = !shouldShow;
  backToTop.classList.toggle('visible', shouldShow);
  backToTop.setAttribute('aria-hidden', String(!shouldShow));
  backToTop.inert = !shouldShow;
};

window.addEventListener('scroll', () => {
  if (toolbarFrame) return;
  toolbarFrame = requestAnimationFrame(() => { toolbarFrame = 0; updateFloatingToolbar(); });
}, { passive: true });
window.addEventListener('resize', updateFloatingToolbar);
window.addEventListener('pageshow', updateFloatingToolbar);
updateFloatingToolbar();
document.documentElement.classList.add('scroll-reveal');
backToTop?.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: prefersLessMotion() ? 'instant' : 'smooth' });
});

const searchScreen = document.querySelector('#search-screen');
if (document.querySelector('[data-cartoon]')) document.querySelector('#search-back').setAttribute('aria-label','Вернуться к мультфильму');
const searchInput = document.querySelector('#search-input');
const sharedSearchForm = document.querySelector('.search-form');
const searchClear = document.querySelector('#search-clear');
const menuSearchSlot = document.querySelector('#menu-search');
const searchSlot = document.querySelector('#search-slot');
const searchResults = document.querySelector('#search-results');
const searchEmpty = document.querySelector('#search-empty');
const searchHistoryPanel = document.querySelector('#search-history');
const searchHistoryList = document.querySelector('#search-history-list');
let searchTrigger;
let searchFromMenu = false;
let searchAnimations = [];
let searchClosing = false;

function animateMenuToSearch(source) {
  const header = searchScreen.querySelector('.search-header');
  const field = searchScreen.querySelector('.search-form');
  const targetField = field.getBoundingClientRect();
  const targetHeader = header.getBoundingClientRect();
  const offset = source.panel.top - searchScreen.getBoundingClientRect().top;
  const motion = { duration: 340, easing: 'cubic-bezier(.22,.61,.36,1)', fill: 'both' };
  const contentMotion = { duration: 220, delay: 120, fill: 'both' };
  searchAnimations = [
    searchScreen.animate([
      { transform: `translateY(${offset}px)`, borderRadius: '44px 44px 0 0' },
      { transform: 'translateY(0)', borderRadius: '0px' },
    ], motion),
    field.animate([
      { transform: `translateY(${source.field.top - targetField.top - offset}px)` },
      { transform: 'translateY(0)' },
    ], motion),
    header.animate([
      { transform: `translateY(${source.header.top + source.header.height / 2 - targetHeader.top - targetHeader.height / 2 - offset}px)` },
      { transform: 'translateY(0)' },
    ], motion),
    searchEmpty.animate([{ opacity: 0 }, { opacity: 1 }], contentMotion),
    searchHistoryPanel.animate([{ opacity: 0 }, { opacity: 1 }], contentMotion),
    searchResults.animate([{ opacity: 0 }, { opacity: 1 }], contentMotion),
  ];
  return searchAnimations[0];
}

const normalizeSearch = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
const searchableItems = (window.siteContent || []).filter(item => item.status === 'published' && item.type !== 'story').map(item => ({
  id: `content:${item.id}`,
  image: item.image?.startsWith('assets/') ? `/${item.image}` : item.image || '',
  kind: item.cardType === 'tale' ? 'Сказка' : ({article:'Статья', story:'Сторис', video:'Видео',playlist:'Плейлист',cartoon:'Мультфильм', audio:'Аудио', game:'Игра'}[item.type] || 'Материал'),
  type: item.type,
  cardType: item.cardType,
  category: item.category,
  title: item.title,
  description: item.description,
  text: normalizeSearch(`${item.title} ${item.description}`),
  url: item.type === 'story' ? `/?story=${encodeURIComponent(item.id)}` : item.url ? new URL(item.url, location.origin + '/').href : '',
}));

// Store only IDs of opened results; resolve current names, images and links from site data.
const searchItemsById = new Map(searchableItems.map(item => [item.id, item]));
const searchHistoryKey = 'childpage-search-history-v2';
const searchHistoryLimit = 10;
function loadSearchHistory() {
  try {
    localStorage.removeItem('childpage-search-history-v1');
    const stored = JSON.parse(localStorage.getItem(searchHistoryKey) || '[]');
    if (!Array.isArray(stored)) return [];
    return [...new Set(stored.filter(id => typeof id === 'string' && searchItemsById.has(id)))].slice(0, searchHistoryLimit);
  } catch { return []; }
}
let searchHistory = loadSearchHistory();
function persistSearchHistory() {
  try {
    if (searchHistory.length) localStorage.setItem(searchHistoryKey, JSON.stringify(searchHistory));
    else localStorage.removeItem(searchHistoryKey);
  } catch { /* Keep in-memory history available when storage is blocked. */ }
}
function openSearchResult(item) {
  flushSearchAnalytics();
  searchHistory = [item.id, ...searchHistory.filter(id => id !== item.id)].slice(0, searchHistoryLimit);
  persistSearchHistory();
  closeSearch();
  window.childpageArticleNavigation.go(item.url);
}
function createSearchEntry(item, className) {
    const open = document.createElement('button'); open.type = 'button'; open.className = `search-entry ${className}`;
    const visual = document.createElement('span'); visual.className = 'search-history-thumb';
    const fallback = document.createElement('i'); fallback.className = 'ph-bold ph-article'; fallback.setAttribute('aria-hidden', 'true'); visual.append(fallback);
    if (item.image) {
      const image = document.createElement('img'); image.src = item.image; image.alt = ''; image.loading = 'lazy'; image.decoding = 'async';
      image.addEventListener('error', () => image.remove(), {once:true}); visual.append(image);
    }
    const text = document.createElement('span'); text.className = 'search-history-info';
    const title = document.createElement('strong'); title.textContent = item.title;
    text.append(title);
    if (className === 'search-result') {
      window.childpageCardBadges.decorate(visual, item);
    } else {
      const kind = document.createElement('small'); kind.textContent = item.kind; text.append(kind);
    }
    if (className === 'search-result' && item.description) {
      const description = document.createElement('span'); description.className = 'search-result-description'; description.textContent = item.description; text.append(description);
    }
    open.append(visual, text);
    open.addEventListener('click', () => openSearchResult(item));
    return open;
}
function renderSearchHistory() {
  searchHistoryList.replaceChildren();
  for (const id of searchHistory) {
    const item = searchItemsById.get(id);
    const row = document.createElement('li');
    row.append(createSearchEntry(item, 'search-result'));
    searchHistoryList.append(row);
  }
}

function restoreSharedSearch() {
  searchAnimations.forEach(animation => animation.cancel());
  searchAnimations = [];
  searchInput.blur();
  searchInput.readOnly = true;
  menuSearchSlot.append(sharedSearchForm);
}

function closeSearch() {
  if (searchFromMenu && menuSheet.open) {
    menuSheet.close();
    menuSheet.classList.remove('is-open');
    document.body.classList.remove('menu-open');
    searchTrigger = menuTrigger;
  }
  searchFromMenu = false;
  restoreSharedSearch();
  searchScreen.close();
}

function openSearch(trigger, fromMenu = false) {
  const source = fromMenu ? {
    panel: menuSheet.getBoundingClientRect(),
    field: trigger.getBoundingClientRect(),
    header: menuSheet.querySelector('.menu-header').getBoundingClientRect(),
  } : null;
  searchTrigger = trigger;
  searchFromMenu = fromMenu;
  searchSlot.append(sharedSearchForm);
  searchInput.value = '';
  searchInput.readOnly = false;
  searchScreen.classList.toggle('from-menu', fromMenu);
  document.body.classList.add('search-open');
  document.documentElement.classList.add('search-open');
  const embedded = fromMenu && window.childpageMenuPanels?.open(searchScreen, backFromSearch);
  if (!embedded) searchScreen.showModal();
  renderSearch();
  if (source && !embedded && !prefersLessMotion()) {
    animateMenuToSearch(source);
  }
  searchInput.focus({ preventScroll: true });
}

function backFromSearch() {
  if (searchClosing) return;
  if (!searchFromMenu && catalogReturnUrl) { location.assign(catalogReturnUrl); return; }
  if (searchFromMenu) {
    const finish = () => {
      searchFromMenu = false;
      restoreSharedSearch();
      searchScreen.close();
    };
    if (prefersLessMotion() || !searchAnimations.length) {
      finish();
      return;
    }
    searchClosing = true;
    searchScreen.classList.add('returning-to-menu');
    searchAnimations.forEach(animation => animation.reverse());
    Promise.all(searchAnimations.map(animation => animation.finished)).then(finish, () => {});
  } else {
    closeSearch();
  }
}

let searchAnalyticsTimer=0,lastSearchAnalytics='',pendingSearchAnalytics=null;
function flushSearchAnalytics(){
  clearTimeout(searchAnalyticsTimer);if(!pendingSearchAnalytics)return;
  const {query,results}=pendingSearchAnalytics;if(lastSearchAnalytics===query)return;
  lastSearchAnalytics=query;window.childpageSearchTrack?.(query,results);
}
function queueSearchAnalytics(query,results){
  clearTimeout(searchAnalyticsTimer);
  const normalized=query.trim().replace(/\s+/g,' ').toLocaleLowerCase('ru-RU');
  if(normalized.length<2||normalized.length>160)return;
  pendingSearchAnalytics={query:normalized,results};
  searchAnalyticsTimer=setTimeout(()=>{if(searchScreen.open&&searchInput.value.trim().replace(/\s+/g,' ').toLocaleLowerCase('ru-RU')===normalized)flushSearchAnalytics();},900);
}
function renderSearch() {
  clearTimeout(searchAnalyticsTimer);
  pendingSearchAnalytics=null;
  const words = normalizeSearch(searchInput.value).split(/\s+/).filter(Boolean);
  const searchWords = words.filter(word => word.length >= 2);
  searchClear.hidden = !searchInput.value;
  searchResults.replaceChildren();
  searchEmpty.hidden = searchWords.length > 0 || (!words.length && searchHistory.length > 0);
  searchHistoryPanel.hidden = words.length > 0 || searchHistory.length === 0;
  if (!words.length) renderSearchHistory();
  if (!words.length) return;

  if (!searchWords.length) return;

  const matches = searchableItems.filter(item => searchWords.every(word => item.text.includes(word)));
  queueSearchAnalytics(searchInput.value,matches.length);
  if (!matches.length) {
    const message = document.createElement('div');
    message.className = 'search-no-results';
    const flower = document.createElement('img');
    flower.className = 'search-no-results-flower';
    flower.src = 'assets/flower_find.png';
    flower.alt = '';
    flower.setAttribute('aria-hidden', 'true');
    const title = document.createElement('h2');
    title.textContent = 'Ничего не найдено';
    message.append(flower, title);
    searchResults.append(message);
    return;
  }

  for (const item of matches) {
    searchResults.append(createSearchEntry(item, 'search-result'));
  }
}

document.querySelectorAll('button[aria-label="Открыть поиск"]').forEach(button => {
  button.addEventListener('click', () => openSearch(button));
});
document.querySelector('#search-back').addEventListener('click', backFromSearch);
searchScreen.addEventListener('cancel', event => {
  event.preventDefault();
  backFromSearch();
});
searchScreen.addEventListener('close', () => {
  flushSearchAnalytics();pendingSearchAnalytics=null;lastSearchAnalytics='';
  restoreSharedSearch();
  searchClosing = false;
  searchScreen.classList.remove('from-menu', 'returning-to-menu');
  document.body.classList.remove('search-open');
  document.documentElement.classList.remove('search-open');
  searchTrigger?.focus({ preventScroll: true });
});
window.addEventListener('pagehide', flushSearchAnalytics);
searchInput.addEventListener('input', renderSearch);
searchClear.addEventListener('click', () => {
  searchInput.value = '';
  renderSearch();
  searchInput.focus({ preventScroll: true });
});
sharedSearchForm.addEventListener('submit', event => {
  event.preventDefault();
  if (!searchScreen.open) {
    openSearch(menuSearchSlot, true);
    return;
  }
  renderSearch();
  flushSearchAnalytics();
  searchInput.blur();
});

const menuSheet = document.querySelector('#menu-sheet');
let menuTrigger;
let menuClosing = false;
let menuTouchStart;
let menuAnimation = null;
let menuBackdropAnimation = null;

function closeMenu(afterClose) {
  if (!menuSheet.open || menuClosing) return;
  menuClosing = true;
  menuSheet.classList.remove('is-open');
  menuSheet.classList.add('is-closing');
  menuAnimation?.cancel();
  const desktop = matchMedia('(min-width:600px)').matches;
  const closingFrames = desktop
    ? [{ opacity: 1, transform: 'translateY(0) scale(1)' }, { opacity: 0, transform: 'translateY(16px) scale(.985)' }]
    : [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(100%)' }];
  const finishClose = () => {
    menuSheet.close();
    menuClosing = false;
    menuSheet.classList.remove('is-closing');
    if (afterClose) afterClose();
    else if (catalogReturnUrl) location.assign(catalogReturnUrl);
  };
  if (prefersLessMotion()) {
    finishClose();
    return;
  }
  menuAnimation = menuSheet.animate(closingFrames, {
    duration: 280,
    easing: 'cubic-bezier(.22,.61,.36,1)',
    fill: 'forwards',
  });
  menuAnimation.finished.then(finishClose).catch(() => {});
}

function openMenu(trigger) {
  menuTrigger = trigger;
  document.body.classList.add('menu-open');
  menuSheet.classList.remove('is-closing');
  menuSheet.showModal();
  menuAnimation?.cancel();
  menuSheet.classList.add('is-open');
  if (prefersLessMotion()) return;
  const desktop = matchMedia('(min-width:600px)').matches;
  const openingFrames = desktop
    ? [{ opacity: 0, transform: 'translateY(16px) scale(.985)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }]
    : [{ opacity: 0, transform: 'translateY(100%)' }, { opacity: 1, transform: 'translateY(0)' }];
  menuAnimation = menuSheet.animate(openingFrames, {
    duration: 280,
    easing: 'cubic-bezier(.22,.61,.36,1)',
    fill: 'both',
  });
}

document.querySelectorAll('button[aria-label="Открыть меню"]').forEach(button => {
  button.addEventListener('click', () => openMenu(button));
});
document.querySelector('#menu-back').addEventListener('click', () => closeMenu());
menuSheet.addEventListener('cancel', event => {
  event.preventDefault();
  closeMenu();
});
menuSheet.addEventListener('click', event => {
  if (event.target === menuSheet && event.clientY < menuSheet.getBoundingClientRect().top) closeMenu();
});
menuSheet.addEventListener('close', () => {
  menuAnimation?.cancel();
  menuAnimation = null;
  document.body.classList.remove('menu-open');
  menuSheet.classList.remove('is-open');
  menuSheet.classList.remove('is-closing');
  if (!searchScreen.open) menuTrigger?.focus({ preventScroll: true });
});
menuSearchSlot.addEventListener('click', () => {
  if (menuClosing || searchScreen.open) return;
  openSearch(menuSearchSlot, true);
});
document.querySelectorAll('[data-menu-target]').forEach(button => {
  button.addEventListener('click', () => {
    const target = document.querySelector(button.dataset.menuTarget);
    if (!target) { window.location.href = '/#latest-title'; return; }
    closeMenu(() => {
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 110);
      window.scrollTo({ top, behavior: prefersLessMotion() ? 'instant' : 'smooth' });
      updateFloatingToolbar();
    });
  });
});
document.querySelectorAll('[data-category]').forEach(button => {
  button.addEventListener('click', () => {
    const url = `/catalog?category=${encodeURIComponent(button.dataset.category)}`;
    if (window.childpageArticleNavigation) window.childpageArticleNavigation.go(url);
    else window.location.assign(url);
  });
});
document.querySelectorAll('[data-open-menu]').forEach(button => {
  button.addEventListener('click', () => openMenu(button));
});
const menuHeader = document.querySelector('.menu-header');
menuHeader.addEventListener('touchstart', event => {
  menuTouchStart = event.touches[0].clientY;
}, { passive: true });
menuHeader.addEventListener('touchend', event => {
  if (menuTouchStart !== undefined && event.changedTouches[0].clientY - menuTouchStart > 60) closeMenu();
  menuTouchStart = undefined;
}, { passive: true });
const panelParams = new URLSearchParams(location.search);
const requestedPanel = panelParams.get('open');
if (requestedPanel === 'menu' || requestedPanel === 'search') {
  try {
    const target = new URL(panelParams.get('return') || '', location.href);
    if (target.origin === location.origin && target.pathname === '/catalog' && target.searchParams.has('age')) catalogReturnUrl = target.href;
  } catch {}
  const cleanUrl = new URL(location.href); cleanUrl.searchParams.delete('open'); cleanUrl.searchParams.delete('return');
  history.replaceState(history.state, '', cleanUrl);
  if (requestedPanel === 'menu') openMenu(document.querySelector('#content-toolbar button[aria-label="Открыть меню"]'));
  else openSearch(document.querySelector('#content-toolbar button[aria-label="Открыть поиск"]'));
}
