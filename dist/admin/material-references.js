// Shared by the editor and API. Match complete local paths, including old URLs.
export function findReferences(items, target, origins = []) {
  const paths = new Set([`/read/${target.id}`, `/read/${target.slug || target.id}`, ...(target.type === 'cartoon' ? [`/watch/${target.slug || target.id}`] : []), ...(target.id === 'handwashing' ? ['/handwashing'] : []), ...(target.gameUrl ? [`/${target.gameUrl.replace(/^\//, '')}`] : [])]);
  const hosts = new Set(['kidspage.ru', 'www.kidspage.ru', 'localhost', '127.0.0.1', ...origins]);
  const matches = href => {
    try {
      const url = new URL(href, 'https://kidspage.ru');
      if (!hosts.has(url.hostname)) return false;
      const path = decodeURIComponent(url.pathname).replace(/\.html$/, '').replace(/\/$/, '');
      return paths.has(path) || (target.type === 'story' && url.searchParams.get('story') === target.id);
    } catch { return false; }
  };
  const walk = value => {
    if (!value || typeof value !== 'object') return false;
    if (value.videoId === target.id || (typeof value.href === 'string' && matches(value.href))) return true;
    return Object.values(value).some(child => typeof child === 'object' && walk(child));
  };
  return items.filter(item => item.id !== target.id && (
    item.linkedId === target.id || item.episodeIds?.includes(target.id) || walk(item.bodyBlocks) ||
    [...(item.body || '').matchAll(/(?:https?:\/\/[^\s<>"')]+|\/(?:read\/)?[^\s<>"')]+)/g)].some(match => matches(match[0]))
  ));
}
