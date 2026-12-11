(() => {
  const root = document.documentElement;
  root.classList.add('is-loading');
  let ready = false;
  const listSkeleton = location.pathname === '/' || location.pathname === '/index.html' ? setTimeout(() => {
    const grid = document.querySelector('.latest-grid');
    if (!root.classList.contains('is-loading') || !grid || grid.children.length) return;
    const cards = document.createDocumentFragment();
    for (let index = 0; index < 4; index += 1) {
      const card = document.createElement('article');
      card.className = 'latest-card is-skeleton is-skeleton-placeholder';
      card.setAttribute('aria-hidden', 'true');
      card.innerHTML = '<div class="latest-visual"></div><h3>&nbsp;</h3><p>&nbsp;</p>';
      cards.append(card);
    }
    grid.append(cards);
    root.classList.add('is-list-skeleton');
  }, 150) : 0;
  const clearArrival = () => root.classList.remove('page-arriving', 'page-from-history');
  const showArrival = (fromHistory = false) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || root.dataset.reduceMotion === 'true') return;
    root.classList.toggle('page-from-history', fromHistory);
    root.classList.add('page-arriving');
  };
  const finish = () => {
    if (ready) return;
    ready = true;
    clearTimeout(listSkeleton);
    document.querySelectorAll('.is-skeleton-placeholder').forEach(card => card.remove());
    root.classList.remove('is-list-skeleton');
    root.classList.remove('is-loading');
    const navigationType = performance.getEntriesByType('navigation')[0]?.type;
    if (navigationType === 'back_forward') showArrival(true);
    else if (navigationType === 'navigate' && document.referrer.startsWith(location.origin + '/')) showArrival();
  };
  // A failed asset or a stalled page must never leave the site blocked.
  const limit = setTimeout(finish, 800);
  addEventListener('pageshow', event => {
    if (event.persisted) { clearTimeout(limit); finish(); showArrival(true); }
  });
  addEventListener('pagehide', clearArrival);
  document.addEventListener('animationend', event => {
    if (event.animationName === 'page-arrival') clearArrival();
  });
  document.addEventListener('childpage-preferences-change', event => {
    if (event.detail.effectiveReduceMotion) clearArrival();
  });
  const showPage = () => {
    // Показываем готовую разметку, не дожидаясь картинок и шрифтов.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      clearTimeout(limit);
      finish();
    }));
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', showPage, {once:true});
  else showPage();
})();
