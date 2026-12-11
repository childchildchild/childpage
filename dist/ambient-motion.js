function startAmbientMotion() {
  if (!('IntersectionObserver' in window)) return;

  const root = document.documentElement;
  const hero = document.querySelector('.first-screen .hero');
  const ages = [...document.querySelectorAll('.age-card')];
  const badgeSelector = '.card-status-new, .card-status-interesting';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const contrast = matchMedia('(prefers-contrast: more), (forced-colors: active)');
  const visible = new Set();
  const observedBadges = new WeakSet();
  const revealed = new WeakSet();
  const activeGlints = new Set();
  const timing = getComputedStyle(root);
  const cycle = parseFloat(timing.getPropertyValue('--motion-float')) * 1000;
  const raysCycle = parseFloat(timing.getPropertyValue('--motion-rays')) * 1000;
  if (!cycle || !raysCycle) return;
  let phaseIndex = 0;
  let phaseTimer = 0;
  let glintTimer = 0;
  let frame = 0;
  let scrolling = false;
  let enabled = false;

  function updateParallax() {
    frame = 0;
    const height = innerHeight;
    const offsets = [];
    if (visible.has(hero)) offsets.push([hero, Math.max(0, -hero.getBoundingClientRect().top) * .1]);
    for (const card of ages) {
      if (!visible.has(card)) continue;
      const {top, height: cardHeight} = card.getBoundingClientRect();
      const offset = (height / 2 - top - cardHeight / 2) * .07;
      offsets.push([card, Math.max(-8, Math.min(8, offset))]);
    }
    for (const [element, offset] of offsets) element.style.setProperty('--ambient-scroll', `${offset}px`);
  }

  function scheduleParallax() {
    if (!frame) frame = requestAnimationFrame(updateParallax);
  }

  function nextHeroPhase() {
    const winter = Boolean(hero.querySelector('.new-year-snow'));
    const phases = contrast.matches ? ['stickers'] : winter ? ['top', 'bottom', 'rays'] : ['stickers', 'rays'];
    const phase = phases[phaseIndex++ % phases.length];
    hero.dataset.ambientPhase = phase;
    phaseTimer = setTimeout(nextHeroPhase, phase === 'rays' ? raysCycle : cycle);
  }

  function stopGlint(badge) {
    badge.classList.remove('ambient-glint');
    badge.style.removeProperty('--ambient-glint-delay');
    activeGlints.delete(badge);
  }

  function showGlints() {
    glintTimer = 0;
    const badges = [...visible].filter(element => element.isConnected && element.matches(badgeSelector));
    for (const [index, badge] of badges.slice(0, 2).entries()) {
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
    if (heroVisible && !phaseTimer) {
      if (hero.dataset.ambientPhase) {
        phaseTimer = setTimeout(nextHeroPhase, hero.dataset.ambientPhase === 'rays' ? raysCycle : cycle);
      } else {
        nextHeroPhase();
      }
    }
    if (!heroVisible && hero) {
      clearTimeout(phaseTimer);
      phaseTimer = 0;
      if (!enabled) delete hero.dataset.ambientPhase;
      hero.style.removeProperty('--ambient-scroll');
    }

    const canGlint = enabled && !heroVisible && !contrast.matches &&
      [...visible].some(element => element.isConnected && element.matches(badgeSelector));
    if (canGlint && !glintTimer) glintTimer = setTimeout(showGlints, cycle);
    if (!canGlint) {
      clearTimeout(glintTimer);
      glintTimer = 0;
      for (const badge of activeGlints) stopGlint(badge);
    }

    const needsScroll = enabled && (heroVisible || ages.some(card => visible.has(card)));
    if (needsScroll !== scrolling) {
      scrolling = needsScroll;
      if (scrolling) {
        addEventListener('scroll', scheduleParallax, {passive: true});
        addEventListener('resize', scheduleParallax);
      } else {
        removeEventListener('scroll', scheduleParallax);
        removeEventListener('resize', scheduleParallax);
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }
    if (scrolling) scheduleParallax();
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
        target.style.removeProperty('--ambient-scroll');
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
