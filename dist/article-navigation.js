(() => {
  const storageKey = 'childpage-article-transition';
  const historyKey = 'childpage-material-history-v1';
  const historyLimit = 20;
  const reduceMotion = () => window.childpagePreferences?.prefersReducedMotion() ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const currentPath = location.pathname;
  let backTarget;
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
      const next = [snapshot, ...history.filter(entry => entry?.url !== snapshot.url)].slice(0, historyLimit);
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
      if (from.origin !== location.origin || ![home.pathname, new URL('./', home).pathname, new URL('index.html', home).pathname, catalog.pathname].includes(from.pathname)) return;
      backTarget = from;
      link.href = from.href;
      link.setAttribute('aria-label', from.pathname === catalog.pathname ? 'Вернуться к подборке' : 'Вернуться на главную');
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
        if (document.querySelector('.article-page, .catalog-page, .cartoon-page')) {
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
