(() => {
  const root = document.documentElement;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let running;

  function prepare(transition, activation) {
    if (!transition) return;
    if (root.dataset.reduceMotion === 'true' || reducedMotion.matches || activation?.navigationType === 'reload') {
      transition.skipTransition();
      return;
    }

    const from = activation?.from?.index;
    const to = activation?.entry?.index;
    root.toggleAttribute('data-slide-back', activation?.navigationType === 'traverse' && to >= 0 && to < from);
    root.setAttribute('data-page-sliding', '');
    running = transition;

    const clear = () => {
      if (running !== transition) return;
      root.removeAttribute('data-slide-back');
      root.removeAttribute('data-page-sliding');
      running = undefined;
    };
    transition.finished.then(clear, clear);
  }

  addEventListener('pageswap', event => prepare(event.viewTransition, event.activation));
  addEventListener('pagereveal', event => prepare(event.viewTransition, window.navigation?.activation));
  reducedMotion.addEventListener?.('change', () => {
    if (reducedMotion.matches) running?.skipTransition();
  });
  document.addEventListener('childpage-preferences-change', event => {
    if (event.detail.effectiveReduceMotion) running?.skipTransition();
  });
})();
