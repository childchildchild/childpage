(() => {
  const root = document.documentElement;
  const touchScreen = matchMedia('(hover: none) and (pointer: coarse)');
  root.toggleAttribute('data-touch-input', touchScreen.matches);
  document.addEventListener('pointerdown', event => {
    root.toggleAttribute('data-touch-input', event.pointerType === 'touch');
  }, {capture:true, passive:true});
  document.addEventListener('keydown', event => {
    if (!event.metaKey && !event.altKey && !event.ctrlKey) root.removeAttribute('data-touch-input');
  }, true);

  const key = 'childpage-preferences';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch {}
  const state = {
    textSize: ['normal', 'large'].includes(saved.textSize) ? saved.textSize : saved.textSize === 'largest' || saved.largeText ? 'large' : 'normal',
    reduceMotion: typeof saved.reduceMotion === 'boolean' ? saved.reduceMotion : null,
    sound: typeof saved.sound === 'boolean' ? saved.sound : true,
    autoplayVideo: saved.autoplayVideo === true,
  };
  const systemMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => state.reduceMotion === null ? systemMotion.matches : state.reduceMotion;
  function apply() {
    root.dataset.readingSize = state.textSize;
    root.dataset.reduceMotion = String(reduced());
    root.dataset.sound = String(state.sound);
    root.dataset.autoplayVideo = String(state.autoplayVideo);
    document.dispatchEvent(new CustomEvent('childpage-preferences-change', { detail: { ...state, effectiveReduceMotion: reduced() } }));
  }
  function persist() { try { localStorage.setItem(key, JSON.stringify(state)); return true; } catch { return false; } }
  systemMotion.addEventListener?.('change', () => { if (state.reduceMotion === null) apply(); });
  apply();
  window.childpagePreferences = {
    get: () => ({ ...state, effectiveReduceMotion: reduced() }),
    set(name, value) {
      if (!(name in state)) return false;
      state[name] = name === 'textSize' ? (value === 'large' ? 'large' : 'normal') : Boolean(value);
      apply();
      return persist();
    },
    reset() {
      Object.assign(state, { textSize: 'normal', reduceMotion: null, sound: true, autoplayVideo: false });
      apply();
      try { localStorage.removeItem(key); return true; } catch { return false; }
    },
    prefersReducedMotion: reduced,
  };
})();
