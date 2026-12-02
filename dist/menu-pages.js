const settingsScreen = document.querySelector('#settings-screen');
const historyScreen = document.querySelector('#history-screen');
const aboutScreen = document.querySelector('#about-screen');
const supportScreen = document.querySelector('#support-screen');
const installScreen = document.querySelector('#install-screen');
const settingsFeedback = document.querySelector('#settings-feedback');
const infoScreens = [historyScreen, settingsScreen, aboutScreen, supportScreen, installScreen];

const menuPanelHost = document.querySelector('#menu-sheet');
let embeddedMenuPanel = null;

function restoreMenuPanel(screen) {
  if (embeddedMenuPanel?.screen !== screen) return;
  const { placeholder, inactive } = embeddedMenuPanel;
  embeddedMenuPanel = null;
  placeholder.replaceWith(screen);
  screen.classList.remove('menu-panel');
  menuPanelHost.classList.remove('has-menu-panel');
  inactive.forEach(({ element, inert }) => { element.inert = inert; });
}

window.childpageMenuPanels = {
  open(screen, back) {
    if (!matchMedia('(min-width:600px)').matches || !menuPanelHost.open || embeddedMenuPanel) return false;
    const placeholder = document.createComment('menu-panel-position');
    const inactive = [...menuPanelHost.children].map(element => ({ element, inert: element.inert }));
    screen.before(placeholder);
    menuPanelHost.append(screen);
    screen.classList.add('menu-panel');
    menuPanelHost.classList.add('has-menu-panel');
    inactive.forEach(({ element }) => { element.inert = true; });
    embeddedMenuPanel = { screen, placeholder, inactive, back };
    screen.show();
    return true;
  },
};

for (const screen of [...infoScreens, document.querySelector('#search-screen')]) {
  screen.addEventListener('close', () => restoreMenuPanel(screen), { capture: true });
}
menuPanelHost.addEventListener('cancel', event => {
  if (!embeddedMenuPanel) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  embeddedMenuPanel.back();
}, { capture: true });
menuPanelHost.addEventListener('close', event => {
  if (event.target !== menuPanelHost || !embeddedMenuPanel) return;
  const { screen } = embeddedMenuPanel;
  screen.close();
  restoreMenuPanel(screen);
}, { capture: true });

function lessMotion() {
  return window.childpagePreferences?.prefersReducedMotion() ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function openInfo(screen, trigger) {
  if (screen.open) return;
  screen.returnFocus = trigger;
  screen.querySelector('.info-scroll').scrollTop = 0;
  document.documentElement.classList.add('info-open');
  document.body.classList.add('info-open');
  if (!window.childpageMenuPanels.open(screen, () => closeInfo(screen))) screen.showModal();
  const heading = screen.querySelector('.info-header h2');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

async function closeInfo(screen) {
  if (!screen.open || screen.closing) return;
  screen.closing = true;
  if (!lessMotion()) {
    if (screen.classList.contains('menu-panel')) screen.classList.add('info-panel-closing');
    screen.getAnimations().forEach(animation => animation.cancel());
    const frames = screen.classList.contains('menu-panel')
      ? [{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: 'translateX(16px)' }]
      : [{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }];
    await screen.animate(frames, {
      duration: screen.classList.contains('menu-panel') ? 240 : 240,
      easing: 'cubic-bezier(.22,.61,.36,1)',
      fill: 'forwards',
    }).finished.catch(() => {});
  }
  screen.classList.remove('info-panel-closing');
  screen.close();
}

for (const screen of infoScreens) {
  screen.querySelector('.info-back').addEventListener('click', () => closeInfo(screen));
  screen.addEventListener('cancel', event => { event.preventDefault(); closeInfo(screen); });
  screen.addEventListener('close', () => {
    screen.closing = false;
    screen.classList.remove('motion-preference-updated');
    screen.getAnimations().forEach(animation => animation.cancel());
    if (!infoScreens.some(item => item.open)) {
      document.documentElement.classList.remove('info-open');
      document.body.classList.remove('info-open');
    }
    screen.returnFocus?.focus({ preventScroll: true });
  });
}

document.querySelector('#open-settings').addEventListener('click', event => openInfo(settingsScreen, event.currentTarget));
const historyKey = 'childpage-material-history-v1';
function loadMaterialHistory() {
  try {
    const stored = JSON.parse(localStorage.getItem(historyKey) || '[]');
    return Array.isArray(stored) ? stored.filter(item => item && item.url && item.title).slice(0, 20) : [];
  } catch {
    return [];
  }
}
function renderMaterialHistory() {
  const grid = historyScreen.querySelector('#history-grid');
  const empty = historyScreen.querySelector('#history-empty');
  const clear = historyScreen.querySelector('#history-clear');
  const history = loadMaterialHistory();
  grid.replaceChildren();
  empty.hidden = history.length > 0;
  clear.hidden = history.length === 0;
  for (const item of history) {
    const card = document.createElement('article');
    card.className = 'history-card';
    const link = document.createElement('a');
    link.href = item.url;
    const visual = document.createElement('div');
    visual.className = 'history-card-visual';
    if (item.image) {
      const image = document.createElement('img');
      image.src = item.image.startsWith('/') ? item.image : item.image;
      image.alt = '';
      visual.append(image);
    }
    const title = document.createElement('h3');
    title.textContent = item.title;
    const description = document.createElement('p');
    description.textContent = item.description || '';
    link.append(visual, title, description);
    card.append(link);
    grid.append(card);
  }
}
historyScreen.querySelector('#history-clear').addEventListener('click', () => {
  try { localStorage.removeItem(historyKey); } catch {}
  renderMaterialHistory();
});
window.addEventListener('childpage-history-change', renderMaterialHistory);
document.querySelector('#open-history').addEventListener('click', event => {
  renderMaterialHistory();
  openInfo(historyScreen, event.currentTarget);
});
document.querySelector('#open-about').addEventListener('click', event => openInfo(aboutScreen, event.currentTarget));
document.querySelector('#open-support').addEventListener('click', event => openInfo(supportScreen, event.currentTarget));
document.querySelector('#open-install').addEventListener('click', event => {
  updateInstallScreen();
  openInfo(installScreen, event.currentTarget);
});

const installPromptButton = document.querySelector('#install-prompt-button');
const installFeedback = document.querySelector('#install-feedback');
let pendingInstallPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function updateInstallScreen() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const desktop = !ios && !android;
  document.querySelector('#install-ios').hidden = false;
  document.querySelector('#install-android').hidden = ios;
  if (android) {
    document.querySelector('#install-ios').hidden = true;
  }
  installPromptButton.hidden = isStandalone() || !pendingInstallPrompt;
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  pendingInstallPrompt = event;
  updateInstallScreen();
});
window.addEventListener('appinstalled', () => {
  pendingInstallPrompt = null;
  installFeedback.textContent = 'Ярлык добавлен. Найдите «Детскую страницу» на экране телефона.';
  updateInstallScreen();
});
installPromptButton.addEventListener('click', async () => {
  if (!pendingInstallPrompt) return;
  const prompt = pendingInstallPrompt;
  pendingInstallPrompt = null;
  installPromptButton.hidden = true;
  try {
    await prompt.prompt();
    const result = await prompt.userChoice;
    if (result.outcome === 'dismissed') installFeedback.textContent = 'Установку можно повторить через меню браузера.';
  } catch {
    installFeedback.textContent = 'Откройте меню браузера и выберите установку на главный экран.';
  }
});
document.querySelector('#install-copy-button').addEventListener('click', async () => {
  const address = new URL('/', document.baseURI).href;
  const button = document.querySelector('#install-copy-button');
  const copyIcon = button.querySelector('i');
  const copyText = button.querySelector('span');
  const showCopied = () => {
    copyText.textContent = 'Адрес скопирован';
    copyIcon.className = 'ph-bold ph-check-circle';
    window.setTimeout(() => {
      copyText.textContent = 'Скопировать адрес';
      copyIcon.className = 'ph-bold ph-copy';
    }, 2000);
  };
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(address);
    showCopied();
  } catch {
    const field = document.createElement('textarea');
    field.value = address;
    field.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    if (copied) showCopied();
    else installFeedback.textContent = `Адрес сайта: ${address}`;
  }
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

const settingSwitches = [
  ['#setting-reduce-motion', 'reduceMotion'],
  ['#setting-sound', 'sound'],
  ['#setting-autoplay-video', 'autoplayVideo'],
];
let lastEffectiveReduceMotion = window.childpagePreferences.get().effectiveReduceMotion;
function syncSettings() {
  const state = window.childpagePreferences.get();
  if (settingsScreen.open && state.effectiveReduceMotion !== lastEffectiveReduceMotion) {
    settingsScreen.classList.add('motion-preference-updated');
  }
  lastEffectiveReduceMotion = state.effectiveReduceMotion;
  for (const [selector, name] of settingSwitches) {
    const enabled = name === 'reduceMotion' ? !state.effectiveReduceMotion : state[name];
    document.querySelector(selector).setAttribute('aria-checked', String(enabled));
  }
  document.querySelectorAll('[data-text-size]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.textSize === state.textSize)));
}
function showSaveResult(saved) {
  settingsFeedback.hidden = saved;
  if (!saved) settingsFeedback.textContent = 'Настройка действует сейчас, но браузер не разрешил её сохранить.';
}
for (const [selector, name] of settingSwitches) {
  const button = document.querySelector(selector);
  button.addEventListener('click', () => {
    const enabled = button.getAttribute('aria-checked') !== 'true';
    const value = name === 'reduceMotion' ? !enabled : enabled;
    showSaveResult(window.childpagePreferences.set(name, value));
  });
}
document.querySelectorAll('[data-text-size]').forEach(button => button.addEventListener('click', () => showSaveResult(window.childpagePreferences.set('textSize', button.dataset.textSize))));
document.addEventListener('childpage-preferences-change', syncSettings);
syncSettings();
const resetConfirm = document.querySelector('#settings-reset-confirm');
document.querySelector('#settings-reset').addEventListener('click', () => resetConfirm.showModal());
document.querySelector('#settings-reset-cancel').addEventListener('click', () => resetConfirm.close());
document.querySelector('#settings-reset-apply').addEventListener('click', () => { showSaveResult(window.childpagePreferences.reset()); resetConfirm.close(); });
