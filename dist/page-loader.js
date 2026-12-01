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
  const limit = setTimeout(finish, 3500);
  addEventListener('pageshow', event => {
    if (event.persisted) { clearTimeout(limit); finish(); }
  });
  addEventListener('DOMContentLoaded', () => {
    const images = [...document.images].filter(image => {
      const box = image.getBoundingClientRect();
      // An image may have zero height until its intrinsic size arrives.
      return !image.closest('dialog') && box.width > 0 && box.top < innerHeight && box.bottom >= 0;
    }).map(image => {
      image.loading = 'eager';
      return image.decode().catch(() => {});
    });
    Promise.race([
      Promise.allSettled([...images, document.fonts?.ready]),
      new Promise(resolve => setTimeout(resolve, 2200)),
    ]).then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
      clearTimeout(limit);
      finish();
    })));
  }, {once: true});
})();
