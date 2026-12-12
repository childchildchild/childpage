(() => {
  const newYear = {
    stylesheet: '/new-year.css?v=20261212-winter-background',
    artwork: {
      'assets/optimized/planet.webp': '/assets/optimized/christmas-earth.webp',
      'assets/optimized/age-baby.webp': '/assets/optimized/age-baby-winter.webp?v=3',
      'assets/optimized/age-girl.webp': '/assets/optimized/age-girl-winter.webp?v=2',
      'assets/optimized/age-teens.webp': '/assets/optimized/age-teens-winter.webp?v=2',
    },
    homeCategory: {category: 'new_year', title: 'Новый год', image: '/assets/optimized/new-year-category.webp'},
    decorate: decorateNewYear,
    countdownYear: 2027,
  };

  const style = document.createElement('link');
  style.rel = 'stylesheet';
  const illustrations = new Map();
  function currentIllustrations() {
    for (const image of document.querySelectorAll('.first-screen .hero .planet, .age-card .age-art img, #age-landing-portrait')) {
      if (!illustrations.has(image)) illustrations.set(image, image.getAttribute('src'));
    }
    return illustrations;
  }
  let currentEvent;
  let decoration;
  let timer;
  let season;
  const menuCategory = document.querySelector('.menu-categories [data-category="new_year"]');
  const onNewYearPage = /^\/sections\/new_year(\.html)?\/?$/i.test(location.pathname) ||
    (/^\/catalog(\.html)?\/?$/i.test(location.pathname) && new URLSearchParams(location.search).getAll('category').includes('new_year'));
  let loading = false;

  async function loadSettings() {
    if (loading) return;
    loading = true;
    let timeout;
    try {
      const response = await Promise.race([
        fetch('/api/admin?action=seasonal-status', {credentials: 'omit', cache: 'no-store'}),
        new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('Seasonal status unavailable')), 3000); }),
      ]);
      if (response.ok) {
        const {enabled, startsAt, endsAt, now} = await response.json();
        if (typeof now === 'number') {
          season = {enabled:enabled === true, start:Date.parse(startsAt), end:Date.parse(endsAt), offset:now - Date.now()};
        }
      }
    } catch {
      // Preserve the last successful setting if the connection drops.
    } finally {
      clearTimeout(timeout);
      loading = false;
      try { await refresh(); }
      finally { document.documentElement.removeAttribute('data-season-pending'); }
    }
  }

  function decorateNewYear(event) {
    const snow = createSnow();
    const restoreCategory = showNewYearCategory(event.homeCategory);
    const removeCountdown = createCountdown(event.countdownYear);
    if (snow) setWinterHome(true);
    return () => {
      snow?.remove();
      restoreCategory?.();
      removeCountdown?.();
      if (snow) setWinterHome(false);
    };
  }

  function setWinterHome(enabled) {
    const root = document.documentElement;
    root.toggleAttribute('data-winter-home', enabled);
    const token = enabled ? '--color-surface-soft' : '--color-surface-lavender';
    const color = getComputedStyle(root).getPropertyValue(token).trim();
    document.dispatchEvent(new CustomEvent('childpage:home-theme-change', {detail: color}));
  }

  function showNewYearCategory(replacement) {
    const tile = document.querySelector('.first-screen .content-tile[data-category="tales"]');
    if (!tile) return;

    const image = tile.querySelector('.tile-art img');
    const label = tile.lastElementChild;
    const original = {
      category: tile.dataset.category,
      title: label.textContent,
      image: image.getAttribute('src'),
    };
    function show(section) {
      tile.dataset.category = section.category;
      label.textContent = section.title;
      image.setAttribute('src', section.image);
    }
    show(replacement);
    return () => show(original);
  }

  function createCountdown(year) {
    const headers = document.querySelectorAll(
      '.article-header, .catalog-header, .age-landing-header, .cartoon-landing:not(.is-watching) .cartoon-header',
    );
    if (!headers.length) return;

    const dialog = document.createElement('dialog');
    dialog.className = 'new-year-countdown';
    dialog.id = 'new-year-countdown';
    dialog.setAttribute('aria-labelledby', 'new-year-countdown-title');
    dialog.innerHTML = `
      <div class="new-year-countdown-body">
        <header class="new-year-countdown-header">
          <h2 id="new-year-countdown-title">
            <span class="new-year-title-emoji" aria-hidden="true">🎄</span>
            <span data-countdown-title>До Нового года</span>
            <span class="new-year-title-emoji" aria-hidden="true">❄️</span>
          </h2>
          <form method="dialog">
            <button type="submit" class="new-year-close" aria-label="Закрыть" autofocus>
              <i class="ph-bold ph-x" aria-hidden="true"></i>
            </button>
          </form>
        </header>
        <div class="new-year-countdown-clock" role="timer">
          <span><strong></strong><small>Дни</small></span>
          <span><strong></strong><small>Часы</small></span>
          <span><strong></strong><small>Минуты</small></span>
          <span><strong></strong><small>Секунды</small></span>
        </div>
        <p class="new-year-countdown-message"></p>
      </div>`;
    document.body.append(dialog);

    const clock = dialog.querySelector('[role="timer"]');
    const digits = clock.querySelectorAll('strong');
    const title = dialog.querySelector('[data-countdown-title]');
    const units = [86400, 3600, 60, 1];
    const message = dialog.querySelector('.new-year-countdown-message');
    const phrases = [
      'Дед Мороз уже спешит!',
      'Не забудь отправить письмо!',
      'Уже запрягаем оленей!',
      'Снегурочка готовит подарки!',
      'Самое время нарядить ёлку!',
      'Мандарины уже на столе!',
      'Сани готовы к вылету!',
      'Придумай желание к полуночи!',
    ];
    let unusedPhrases = [...phrases];
    let tick;
    let animation;

    function updateClock() {
      const remaining = Math.max(0, new Date(year, 0, 1).getTime() - Date.now());
      clock.hidden = remaining === 0;
      message.hidden = remaining === 0;
      if (!remaining) {
        title.textContent = 'С Новым годом!';
        return;
      }
      title.textContent = 'До Нового года';

      let seconds = Math.ceil(remaining / 1000);
      digits.forEach((digit, index) => {
        digit.textContent = String(Math.floor(seconds / units[index])).padStart(2, '0');
        seconds %= units[index];
      });
      tick = setTimeout(updateClock, remaining % 1000 || 1000);
    }

    const triggers = Array.from(headers, header => {
      const slot = document.createElement('span');
      slot.className = 'new-year-trigger';
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', 'Открыть отсчёт до Нового года');
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', dialog.id);
      button.innerHTML = '<i class="ph-fill ph-snowflake" aria-hidden="true"></i>';
      button.addEventListener('click', () => {
        if (dialog.open) return;
        clearTimeout(tick);
        updateClock();
        if (!message.hidden) {
          if (!unusedPhrases.length) unusedPhrases = [...phrases];
          const choices = unusedPhrases.filter(phrase => phrase !== message.textContent);
          const phrase = choices[Math.floor(Math.random() * choices.length)];
          unusedPhrases.splice(unusedPhrases.indexOf(phrase), 1);
          message.textContent = phrase;
        }
        dialog.showModal();
        animation = window.childpageSheet?.animate(dialog);
      });
      slot.append(button);
      header.append(slot);
      return slot;
    });
    dialog.addEventListener('close', () => {
      if (!dialog.open) {
        clearTimeout(tick);
        animation?.cancel();
      }
    });
    async function closeCountdown() {
      if (!dialog.open || dialog.classList.contains('is-closing')) return;
      dialog.classList.add('is-closing');
      animation?.cancel();
      animation = window.childpageSheet?.animate(dialog, true);
      if (animation) await animation.finished.catch(() => {});
      if (dialog.open) dialog.close();
      dialog.classList.remove('is-closing');
    }

    window.childpageSheet?.swipeToClose(dialog.querySelector('.new-year-countdown-header'), closeCountdown);
    dialog.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      closeCountdown();
    });
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      closeCountdown();
    });
    dialog.addEventListener('click', event => {
      if (event.target === dialog) closeCountdown();
    });

    return () => {
      clearTimeout(tick);
      animation?.cancel();
      if (dialog.open) dialog.close();
      dialog.remove();
      triggers.forEach(slot => slot.remove());
    };
  }

  function createSnow() {
    const hero = document.querySelector('.first-screen .hero');
    if (!hero) return;

    const snow = document.createElement('div');
    snow.className = 'new-year-snow';
    snow.setAttribute('aria-hidden', 'true');

    const count = 14;
    for (let index = 0; index < count; index += 1) {
      const flake = document.createElement('span');
      const size = Math.random();
      const progress = (index + Math.random()) / count;
      flake.style.setProperty('--flake-x', `${Math.random() * 100}%`);
      flake.style.setProperty('--flake-y', `${progress * 100}%`);
      flake.style.setProperty('--flake-size', 0.4 + size * 0.85);
      flake.style.setProperty('--flake-opacity', 0.34 + size * 0.54);
      snow.append(flake);
    }

    hero.append(snow);
    return snow;
  }

  function refresh() {
    clearTimeout(timer);
    const now = Date.now() + (season?.offset ?? 0);
    const active = season?.enabled && season.start <= now && now < season.end ? newYear : undefined;
    const artworkReady = [];
    let styleReady = Promise.resolve();
    if (menuCategory) menuCategory.hidden = !active;
    if (!active && onNewYearPage && season) location.replace('/404');
    if (active !== currentEvent) {
      decoration?.();
      decoration = active?.decorate?.(active);
      currentEvent = active;
    }
    for (const [image, original] of currentIllustrations()) {
      const replacement = active?.artwork?.[original];
      if (!replacement) {
        if (image.getAttribute('src') !== original) image.setAttribute('src', original);
        continue;
      }
      if (image.src === new URL(replacement, location.href).href) continue;
      const artwork = new Image();
      artwork.fetchPriority = image.fetchPriority === 'high' ? 'high' : 'low';
      let decoded;
      if (typeof artwork.decode === 'function') {
        artwork.src = replacement;
        decoded = artwork.decode();
      } else {
        decoded = new Promise((resolve, reject) => {
          artwork.onload = resolve;
          artwork.onerror = reject;
        });
        artwork.src = replacement;
      }
      // Keep the existing artwork visible until the replacement has decoded.
      artworkReady.push(decoded.then(() => {
        if (currentEvent === active) image.src = artwork.src;
      }, () => {}));
    }
    if (active) {
      if (!style.isConnected || style.getAttribute('href') !== active.stylesheet) {
        styleReady = new Promise(resolve => {
          style.addEventListener('load', resolve, {once:true});
          style.addEventListener('error', resolve, {once:true});
        });
        style.setAttribute('href', active.stylesheet);
      }
      if (!style.isConnected) document.head.append(style);
    } else {
      style.remove();
    }

    if (season?.enabled) {
      const next = [season.start, season.end].find(time => time > now);
      if (next !== undefined) timer = setTimeout(refresh, Math.min(next - now, 2147483647));
    }
    return Promise.all([styleReady, ...artworkReady]);
  }

  loadSettings();
  document.addEventListener('childpage:age-portrait-ready', () => { if (season) refresh(); });
  window.addEventListener('pageshow', event => {
    if (event.persisted) loadSettings();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) loadSettings();
  });
})();
