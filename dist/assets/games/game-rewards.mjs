export function createGameRewards(page) {
  const document = page.ownerDocument;
  const view = document.defaultView;
  const notice = document.createElement('div');
  notice.className = 'game-reward';
  notice.hidden = true;
  notice.setAttribute('aria-hidden', 'true');
  const icon = document.createElement('i');
  const label = document.createElement('span');
  const effect = document.createElement('div');
  effect.className = 'game-reward-effect';
  effect.append(icon, label);
  notice.append(effect);
  page.append(notice);
  let timeout;

  function clear() {
    view.clearTimeout(timeout);
    notice.hidden = true;
  }

  function show(text, symbol = 'star', anchor = page) {
    if (document.hidden || !notice.hidden) return;
    const bounds = anchor.getBoundingClientRect?.();
    const x = bounds ? bounds.left + bounds.width / 2 : anchor.x;
    const y = bounds ? bounds.top + bounds.height / 2 : anchor.y;
    notice.style.setProperty('--reward-x', `${x}px`);
    notice.style.setProperty('--reward-y', `${y}px`);
    icon.className = `ph-bold ph-${symbol}`;
    label.textContent = text;
    notice.hidden = false;
    timeout = view.setTimeout(clear, 1200);
  }

  view.addEventListener('pagehide', clear);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clear();
  });
  return {show, clear};
}
