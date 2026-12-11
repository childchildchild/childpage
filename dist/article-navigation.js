(() => {
  const storageKey = 'childpage-article-transition';
  const coverTransitionKey = 'childpage-cover-transition';
  const historyKey = 'childpage-material-history-v1';
  const historyLimit = 20;
  const reduceMotion = () => window.childpagePreferences?.prefersReducedMotion() ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const currentPath = location.pathname;
  let backTarget;
  let leavingCover;
  let coverTransitionActive = false;

  // Cross-document view transitions keep the source and destination cover paired.
  addEventListener('pageswap', event => {
    if (!event.viewTransition) return;
    if (reduceMotion()) { event.viewTransition.skipTransition(); return; }
    if (leavingCover) leavingCover.style.viewTransitionName = 'material-cover';
  });
  addEventListener('pagereveal', event => {
    if (!event.viewTransition) return;
    if (reduceMotion()) { event.viewTransition.skipTransition(); return; }
    let pending;
    try {
      pending = JSON.parse(sessionStorage.getItem(coverTransitionKey) || 'null');
      sessionStorage.removeItem(coverTransitionKey);
    } catch { return; }
    if (pending?.path !== currentPath || Date.now() - pending.at > 10000) return;
    const cover = document.querySelector('.article-photo, .cartoon-cover');
    if (!cover) return;
    coverTransitionActive = true;
    document.documentElement.classList.remove('article-entering');
    cover.style.viewTransitionName = 'material-cover';
    document.documentElement.classList.add('cover-transition-active');
    const cleanupCover = () => {
      cover.style.viewTransitionName = '';
      document.documentElement.classList.remove('cover-transition-active');
    };
    event.viewTransition.finished.then(cleanupCover, cleanupCover);
  });
  function materialPath(entry) {
    try { return new URL(entry.url, location.origin + '/').pathname.replace(/\.html$/i, '').replace(/\/+$/, '') || '/'; }
    catch { return ''; }
  }
  function materialContentKey(entry) {
    const normalize = value => String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru');
    const title = normalize(entry.title);
    const description = normalize(entry.description);
    return title && description ? `${title}\n${description}` : '';
  }
  function rememberMaterial(url) {
    if (url.origin !== location.origin) return;
    let item = window.siteContent?.find(candidate => candidate.url && (
      url.pathname === '/' + String(candidate.url).replace(/^\/+/, '') ||
      url.pathname === '/' + String(candidate.url).replace(/^\/+/, '').replace(/\.html$/, '') ||
      url.pathname.endsWith('/' + String(candidate.url).replace(/^\/+/, ''))
    ));
    const metaTitle = document.querySelector('meta[name="article:title"]')?.content;
    const title = item?.title || metaTitle;
    if (!title) return;
    const snapshot = {
      id: item?.id || '',
      title,
      description: item?.description || document.querySelector('meta[name="article:description"]')?.content || '',
      image: item?.image || document.querySelector('meta[name="article:image"]')?.content || '',
      url: item?.url || url.pathname,
    };
    try {
      const stored = JSON.parse(localStorage.getItem(historyKey) || '[]');
      const history = Array.isArray(stored) ? stored : [];
      const next = [];
      const seenIds = new Set();
      const seenPaths = new Set();
      const seenContent = new Set();
      for (const entry of [snapshot, ...history]) {
        if (!entry?.url || !entry?.title) continue;
        const path = materialPath(entry);
        const contentKey = materialContentKey(entry);
        if (!path || seenPaths.has(path) || (entry.id && seenIds.has(entry.id)) || (contentKey && seenContent.has(contentKey))) continue;
        next.push(entry);
        seenPaths.add(path);
        if (entry.id) seenIds.add(entry.id);
        if (contentKey) seenContent.add(contentKey);
        if (next.length === historyLimit) break;
      }
      localStorage.setItem(historyKey, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('childpage-history-change'));
    } catch {}
  }
  function recordCurrentMaterial() {
    if (document.querySelector('meta[name="article:title"]') || document.querySelector('.game-page')) {
      rememberMaterial(location);
    }
  }
  // This file also runs in <head>; configure the return link once markup exists.
  function configureBackLink() {
    const link = document.querySelector('.article-back, [data-article-back]');
    if (!link || !document.referrer) return;
    try {
      const from = new URL(document.referrer);
      const home = new URL(link.href);
      const catalog = new URL('/catalog', home);
      const fromCatalog = from.pathname === catalog.pathname || /^\/(?:sections|ages)\/[a-z0-9_-]+(?:\.html)?$/.test(from.pathname);
      if (from.origin !== location.origin || (!fromCatalog && ![home.pathname, new URL('./', home).pathname, new URL('index.html', home).pathname].includes(from.pathname))) return;
      backTarget = from;
      link.href = from.href;
      link.setAttribute('aria-label', fromCatalog ? 'Вернуться к подборке' : 'Вернуться на главную');
    } catch {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', configureBackLink, { once: true });
  else configureBackLink();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', recordCurrentMaterial, { once: true });
  else recordCurrentMaterial();

  function remember(url) {
    if (reduceMotion() || url.origin !== location.origin) return;
    try { sessionStorage.setItem(storageKey, JSON.stringify({ path: url.pathname, at: Date.now() })); } catch {}
  }

  try {
    const pending = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
    sessionStorage.removeItem(storageKey);
    if (pending?.path === currentPath && Date.now() - pending.at < 10000 && !reduceMotion()) {
      const startEntering = () => {
        if (!coverTransitionActive && document.querySelector('.article-page, .catalog-page, .cartoon-page')) {
          document.documentElement.classList.add('article-entering');
        }
      };
      if (document.documentElement.classList.contains('is-loading')) {
        addEventListener('childpage:transition-ready', startEntering, { once: true });
      } else {
        startEntering();
      }
    }
  } catch {}

  window.childpageArticleNavigation = {
    go(href) {
      const url = new URL(href, location.href);
      remember(url);
      location.assign(url.href);
    },
  };

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target && link.target !== '_self' || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin) return;
    const card = link.closest('.latest-card, .catalog-card, .related-card');
    const cover = card?.querySelector('.latest-visual img, .catalog-image img, .related-image img');
    if (cover && !reduceMotion()) {
      leavingCover = cover;
      try { sessionStorage.setItem(coverTransitionKey, JSON.stringify({path:url.pathname,at:Date.now()})); } catch {}
    }
    rememberMaterial(url);
    const page = document.querySelector('.article-page, .cartoon-page');
    const isBackLink = link.matches('.article-back, [data-article-back]');
    const returnToSource = page && isBackLink && backTarget && history.length > 1;
    const navigate = () => returnToSource ? history.back() : location.assign(url.href);
    if (page && link.closest('.article-page') && (isBackLink || link.classList.contains('article-home')) && !reduceMotion()) {
      event.preventDefault();
      document.documentElement.classList.remove('article-entering');
      page.classList.add('article-leaving');
      setTimeout(navigate, 280);
      return;
    }
    if (returnToSource) {
      event.preventDefault();
      navigate();
      return;
    }
    remember(url);
  });

  addEventListener('pageshow', event => {
    if (event.persisted) {
      document.documentElement.classList.remove('article-entering');
      document.querySelector('.article-page')?.classList.remove('article-leaving');
    }
  });
})();
