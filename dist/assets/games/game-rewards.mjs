export function createGameRewards(page) {
  const document = page.ownerDocument;
  const view = document.defaultView;
  const notice = document.createElement('div');
  notice.className = 'game-reward';
  notice.hidden = true;
  notice.setAttribute('aria-hidden', 'true');
  const icon = document.createElement('i');
  const label = document.createElement('span');
  notice.append(icon, label);
  page.append(notice);
  let timeout;

  function clear() {
    view.clearTimeout(timeout);
    notice.hidden = true;
  }

  function show(text, symbol = 'star') {
    if (document.hidden || !notice.hidden) return;
    icon.className = `ph-bold ph-${symbol}`;
    label.textContent = text;
    notice.hidden = false;
    timeout = view.setTimeout(clear, 1450);
  }

  view.addEventListener('pagehide', clear);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clear();
  });
  return {show, clear};
}
