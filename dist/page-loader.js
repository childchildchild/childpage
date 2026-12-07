(() => {
  const root = document.documentElement;
  root.classList.add('is-loading');
  let readySent = false;
  const signalReady = () => {
    if (readySent) return;
    readySent = true;
    dispatchEvent(new Event('childpage:transition-ready'));
  };
  const finish = () => {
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
