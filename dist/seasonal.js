(() => {
  const events = [
    {
      stylesheet: '/new-year.css?v=20261210-snow2',
      artwork: {
        'assets/optimized/planet.webp': '/assets/optimized/christmas-earth.webp',
        'assets/optimized/age-baby.webp': '/assets/optimized/age-baby-winter.webp?v=2',
        'assets/optimized/age-girl.webp': '/assets/optimized/age-girl-winter.webp?v=2',
        'assets/optimized/age-teens.webp': '/assets/optimized/age-teens-winter.webp?v=2',
      },
      decorate: createSnow,
      start: '2026-12-10T00:00:00+03:00',
      end: '2027-01-15T00:00:00+03:00',
    },
  ];

  const style = document.createElement('link');
  style.rel = 'stylesheet';
  const illustrations = Array.from(
    document.querySelectorAll('.first-screen .hero .planet, .age-card .age-art img'),
    image => ({image, original: image.getAttribute('src')}),
  );
  let currentEvent;
  let decoration;
  let timer;
  let siteEnabled = false;
  let loading = false;

  async function loadSettings() {
    if (loading) return;
    loading = true;
    try {
      const response = await fetch('/api/admin?action=seasonal-status', {credentials: 'omit', cache: 'no-store'});
      if (response.ok) siteEnabled = (await response.json()).enabled === true;
    } catch {
      // Preserve the last successful setting if the connection drops.
    } finally {
      loading = false;
      refresh();
    }
  }

  function createSnow() {
    const hero = document.querySelector('.first-screen .hero');
    if (!hero) return;

    const snow = document.createElement('div');
    snow.className = 'new-year-snow';
    snow.setAttribute('aria-hidden', 'true');

    const count = 48;
    for (let index = 0; index < count; index += 1) {
      const flake = document.createElement('span');
      const size = Math.random();
      const duration = 17 - size * 6 + Math.random() * 4;
      const progress = (index + Math.random()) / count;
      flake.style.setProperty('--flake-x', `${Math.random() * 100}%`);
      flake.style.setProperty('--flake-y', `${progress * 100}%`);
      flake.style.setProperty('--flake-size', 0.4 + size * 0.85);
      flake.style.setProperty('--flake-opacity', 0.34 + size * 0.54);
      flake.style.setProperty('--flake-duration', `${duration}s`);
      flake.style.setProperty('--flake-delay', `${-progress * duration}s`);
      flake.style.setProperty('--flake-sway', Math.random() * 2 - 1);
      flake.style.setProperty('--flake-sway-duration', `${3 + Math.random() * 4}s`);
      flake.style.setProperty('--flake-sway-delay', `${-Math.random() * 7}s`);
      snow.append(flake);
    }

    hero.append(snow);
    return snow;
  }

  function refresh() {
    clearTimeout(timer);
    const now = Date.now();
    const enabled = siteEnabled ? events : [];
    const active = enabled.find(event => Date.parse(event.start) <= now && now < Date.parse(event.end));
    if (active !== currentEvent) {
      decoration?.remove();
      decoration = active?.decorate?.();
      currentEvent = active;
      for (const {image, original} of illustrations) {
        const replacement = active?.artwork?.[original];
        if (!replacement) {
          if (image.getAttribute('src') !== original) image.setAttribute('src', original);
          continue;
        }
        const artwork = new Image();
        artwork.fetchPriority = image.fetchPriority === 'high' ? 'high' : 'low';
        artwork.src = replacement;
        // Keep the existing artwork visible until the replacement has decoded.
        artwork.decode().then(() => {
          if (currentEvent === active) image.src = artwork.src;
        }, () => {});
      }
    }
    if (active) {
      if (style.getAttribute('href') !== active.stylesheet) {
        style.setAttribute('href', active.stylesheet);
      }
      if (!style.isConnected) document.head.append(style);
    } else {
      style.remove();
    }

    const boundaries = enabled.flatMap(event => [Date.parse(event.start), Date.parse(event.end)]);
    const next = Math.min(...boundaries.filter(time => time > now));
    if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(next - now, 2147483647));
  }

  loadSettings();
  window.addEventListener('pageshow', event => {
    if (event.persisted) loadSettings();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadSettings();
  });
})();
