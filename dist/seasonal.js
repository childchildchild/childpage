(() => {
  // Для досрочного отключения установите enabled: false.
  const events = [
    {
      enabled: true,
      stylesheet: '/new-year.css',
      start: '2026-12-10T00:00:00+03:00',
      end: '2027-01-15T00:00:00+03:00',
    },
  ];

  const style = document.createElement('link');
  style.rel = 'stylesheet';
  let timer;

  function refresh() {
    clearTimeout(timer);
    const now = Date.now();
    const enabled = events.filter(event => event.enabled);
    const active = enabled.find(event => Date.parse(event.start) <= now && now < Date.parse(event.end));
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

  refresh();
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
})();
