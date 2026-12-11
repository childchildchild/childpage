(() => {
  const historyKey = 'childpage-material-history-v1';
  const historyLimit = 20;
  let backTarget;
  let returning = false;
  function materialPath(entry) {
    try { return new URL(entry.url, location.origin + '/').pathname.replace(/\.html$/i, '').replace(/\/+$/, '') || '/'; }
    catch { return ''; }
  }
  const currentPath = materialPath({url: location.href});
  const isWatchPage = currentPath.startsWith('/watch/');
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
    if (isWatchPage) return;
    if (document.querySelector('meta[name="article:title"]') || document.querySelector('.game-page')) {
      rememberMaterial(location);
    }
  }
  // This file also runs in <head>; configure the return link once markup exists.
  function configureBackLink() {
    const link = document.querySelector('a.article-back[href], a[data-article-back][href]');
    if (!link || !document.referrer) return;
    try {
      const from = new URL(document.referrer);
      const path = materialPath({url: from.href});
      if (from.origin !== location.origin || path === currentPath) return;

      if (isWatchPage) {
        // Use the existing detail entry when playback was opened from it.
        if (path === materialPath({url: link.href})) {
          backTarget = from;
          link.href = from.href;
        }
        return;
      }

      // Following the playback page's fallback link must not create a loop.
      if (currentPath.startsWith('/read/') && path === currentPath.replace('/read/', '/watch/')) return;
      const fromCatalog = path === '/catalog' || /^\/(?:sections|ages)\//.test(path);
      const fromMaterial = /^\/(?:read|watch)\//.test(path) || path === '/handwashing';
      const fromHome = path === '/' || path === '/index';
      if (!fromCatalog && !fromHome && !fromMaterial) return;
      backTarget = from;
      link.href = from.href;
      link.setAttribute('aria-label', fromMaterial ? 'Вернуться к материалу' : fromCatalog ? 'Вернуться к подборке' : 'Вернуться на главную');
    } catch {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', configureBackLink, { once: true });
  else configureBackLink();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', recordCurrentMaterial, { once: true });
  else recordCurrentMaterial();

  window.childpageArticleNavigation = {
    go(href) {
      location.assign(href);
    },
  };

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target && link.target !== '_self' || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin) return;
    if (!isWatchPage) rememberMaterial(url);
    if (!backTarget || url.href !== backTarget.href || !link.matches('.article-back, [data-article-back]')) return;
    const navigation = window.navigation;
    if (navigation?.currentEntry) {
      const previous = navigation.entries()[navigation.currentEntry.index - 1];
      if (!previous?.url || previous.url.split('#')[0] !== backTarget.href) return;
    } else if (history.length <= 1) {
      return;
    }
    event.preventDefault();
    if (returning) return;
    returning = true;
    history.back();
  });
  addEventListener('pageshow', () => { returning = false; });

  // Keep the real card geometry while a visible cover is still loading.
  function watchCoverImages() {
    const selector = '.latest-visual img, .catalog-image img, .related-image img, .search-result .search-history-thumb img, .article-photo, .cartoon-cover';
    const seen = new WeakSet();
    const imageObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        imageObserver.unobserve(entry.target);
        startLoading(entry.target);
      }
    }) : null;

    function startLoading(image, owner) {
      if (image.complete) return;
      const card = owner || image.closest('.latest-card, .catalog-card, .related-card, .search-result, .cartoon-page') || image.closest('.article-page article');
      if (!card) return;
      const timer = setTimeout(() => { if (!image.complete) card.classList.add('is-skeleton'); }, 150);
      const finish = () => {
        clearTimeout(timer);
        card.classList.remove('is-skeleton');
      };
      image.addEventListener('load', finish, {once:true});
      image.addEventListener('error', finish, {once:true});
    }

    function scan(root) {
      for (const image of root.querySelectorAll(selector)) {
        if (seen.has(image)) continue;
        seen.add(image);
        if (image.loading === 'lazy' && imageObserver) imageObserver.observe(image);
        else if (image.loading !== 'lazy') startLoading(image);
      }
    }

    scan(document);
    const player = document.querySelector('.article-page article .content-player[poster]');
    if (player && !document.querySelector('.article-photo')) {
      const poster = new Image();
      poster.src = player.poster;
      startLoading(poster, player.closest('article'));
    }
    if ('MutationObserver' in window) {
      const observer = new MutationObserver(records => {
        for (const record of records) {
          for (const node of record.addedNodes) if (node.nodeType === 1) scan(node);
        }
      });
      for (const selector of ['.latest-grid', '#catalog-grid', '.related-track', '#search-results']) {
        const container = document.querySelector(selector);
        if (container) observer.observe(container, {childList:true, subtree:true});
      }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchCoverImages, {once:true});
  else watchCoverImages();
})();
