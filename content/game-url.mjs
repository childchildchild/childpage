export function gameUrl(value) {
  return String(value || '').replace(/^(assets\/games\/[a-z0-9-]+)\.html$/, '$1');
}
