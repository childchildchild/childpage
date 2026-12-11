(() => {
  const root = document.documentElement;
  root.classList.add('is-loading');
  let readySent = false;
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
  const signalReady = () => {
    if (readySent) return;
    readySent = true;
    dispatchEvent(new Event('childpage:transition-ready'));
  };
  const finish = () => {
    clearTimeout(listSkeleton);
    document.querySelectorAll('.is-skeleton-placeholder').forEach(card => card.remove());
    root.classList.remove('is-list-skeleton');
    root.classList.remove('is-loading');
    signalReady();
  };
  // A failed asset or a stalled page must never leave the site blocked.
  const limit = setTimeout(finish, 800);
  addEventListener('pageshow', event => {
    if (event.persisted) { clearTimeout(limit); finish(); }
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
