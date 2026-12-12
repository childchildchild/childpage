function startAmbientMotion() {
  if (!('IntersectionObserver' in window)) return;

  const root = document.documentElement;
  const hero = document.querySelector('.first-screen .hero');
  const heroTitle = hero?.querySelector('#page-title');
  const ages = [...document.querySelectorAll('.age-card')];
  const badgeSelector = '.card-status-new, .card-status-interesting';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const contrast = matchMedia('(prefers-contrast: more), (forced-colors: active)');
  const touch = matchMedia('(hover: none) and (pointer: coarse)');
  const visible = new Set();
  const observedBadges = new WeakSet();
  const revealed = new WeakSet();
  const activeGlints = new Set();
  const timing = getComputedStyle(root);
  const cycle = parseFloat(timing.getPropertyValue('--motion-glint-cycle')) * 1000;
  if (!cycle) return;
  let glintTimer = 0;
  let enabled = false;

  function stopGlint(badge) {
    badge.classList.remove('ambient-glint');
    badge.style.removeProperty('--ambient-glint-delay');
    activeGlints.delete(badge);
  }

  function showGlints() {
    glintTimer = 0;
    const badges = [...visible].filter(element => element.isConnected && element.matches(badgeSelector));
    for (const [index, badge] of badges.slice(0, touch.matches ? 1 : 2).entries()) {
      if (index) badge.style.setProperty('--ambient-glint-delay', 'var(--motion-glint-delay)');
      badge.classList.add('ambient-glint');
      activeGlints.add(badge);
      visible.delete(badge);
      visible.add(badge);
    }
    if (badges.length) glintTimer = setTimeout(showGlints, cycle);
  }

  function syncMotion() {
    enabled = !document.hidden && !reduced.matches && root.dataset.reduceMotion !== 'true';
    root.toggleAttribute('data-ambient-ready', enabled);
    const heroVisible = enabled && visible.has(hero);
    hero?.toggleAttribute('data-ambient-visible', heroVisible);
    heroTitle?.toggleAttribute('data-title-visible', enabled && visible.has(heroTitle));

    const canGlint = enabled && !heroVisible && !contrast.matches &&
      [...visible].some(element => element.isConnected && element.matches(badgeSelector));
    if (canGlint && !glintTimer) glintTimer = setTimeout(showGlints, cycle);
    if (!canGlint) {
      clearTimeout(glintTimer);
      glintTimer = 0;
      for (const badge of activeGlints) stopGlint(badge);
    }

    if (!enabled) for (const card of ages) card.classList.remove('ambient-reveal');
  }

  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting, intersectionRatio} of entries) {
      if (isIntersecting && intersectionRatio > 0) {
        visible.add(target);
        if (enabled && target.matches('.age-card') && !revealed.has(target)) {
          revealed.add(target);
          target.classList.add('ambient-reveal');
        }
      } else {
        visible.delete(target);
        stopGlint(target);
        target.classList.remove('ambient-reveal');
      }
    }
    syncMotion();
  }, {threshold: .05});

  function observeBadges(container) {
    for (const badge of container.querySelectorAll(badgeSelector)) {
      if (observedBadges.has(badge)) continue;
      observedBadges.add(badge);
      observer.observe(badge);
    }
  }

  if (hero) observer.observe(hero);
  if (heroTitle) observer.observe(heroTitle);
  for (const card of ages) observer.observe(card);
  for (const list of document.querySelectorAll('.latest-grid, .catalog-grid, .related-track, #search-results')) {
    observeBadges(list);
    new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.removedNodes) {
          if (node.nodeType !== 1) continue;
          for (const badge of node.querySelectorAll(badgeSelector)) {
            observer.unobserve(badge);
            observedBadges.delete(badge);
            visible.delete(badge);
            stopGlint(badge);
          }
        }
      }
      observeBadges(list);
      syncMotion();
    }).observe(list, {childList: true, subtree: true});
  }
  document.addEventListener('animationend', event => {
    if (event.animationName === 'ambient-glint') stopGlint(event.target);
    if (event.animationName === 'ambient-reveal') event.target.classList.remove('ambient-reveal');
  });
  document.addEventListener('visibilitychange', syncMotion);
  document.addEventListener('childpage-preferences-change', syncMotion);
  reduced.addEventListener?.('change', syncMotion);
  contrast.addEventListener?.('change', syncMotion);
  syncMotion();
}

if (document.readyState === 'complete') startAmbientMotion();
else addEventListener('load', startAmbientMotion, {once: true});
