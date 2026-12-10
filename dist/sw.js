const CACHE_NAME = 'childpage-shell-20261211-seasonal-category';
const SHELL = [
  './',
  'catalog',
  'page-loader.js',
  'page-loader.css',
  'catalog.js',
  'catalog.css',
  'video-card.css',
  'playlist.css',
  'cartoon.css',
  'playlist-player.js',
  'video-player.js',
  'video-player.css',
  'age-landing.css',
  'assets/games/tower',
  'assets/games/tower.js',
  'assets/games/tower-world.mjs',
  'assets/games/tower.css',
  'assets/games/tower-cover.svg',
  'assets/games/blocks',
  'assets/games/blocks.js',
  'assets/games/blocks-world.mjs',
  'assets/games/blocks.css',
  'assets/games/blocks-cover.svg',
  'assets/games/words',
  'assets/games/words.js',
  'assets/games/words-world.mjs',
  'assets/games/words-data.json',
  'assets/games/words.css',
  'assets/games/words-cover.svg',
  'assets/games/balloons',
  'assets/games/balloons.js',
  'assets/games/balloons-world.mjs',
  'assets/games/balloons.css',
  'assets/games/balloons-cover.svg',
  'assets/games/memory',
  'assets/games/memory.js',
  'assets/games/memory-world.mjs',
  'assets/games/memory.css',
  'assets/games/memory-cover.svg',
  'assets/games/bird',
  'assets/games/bird.js',
  'assets/games/game-audio.mjs',
  'assets/games/game-tutorial.mjs',
  'assets/games/game-tutorial-art.mjs',
  'assets/games/tower-art.mjs',
  'assets/games/bird-world.mjs',
  'assets/games/pixel-art.mjs',
  'assets/games/pixel-bird.svg',
  'assets/games/pixel-star.svg',
  'assets/games/games.css',
  'assets/games/bird-cover.svg',
  'styles.css',
  'tokens.css',
  'action-buttons.css',
  'menu-pages.css',
  'menu-pages.js',
  'script.js',
  'sheet-dialog.js',
  'latest.js',
  'card-badges.js',
  'card-badges.css',
  'content-data.js',
  'content-slugs.js',
  'stories.css',
  'stories.js',
  'preferences.css',
  'preferences.js',
  'article-navigation.js',
  'article-carousel.js',
  'related-content.js',
  'carousel-drag.js',
  'manifest.webmanifest',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/apple-touch-icon.png',
  'assets/optimized/planet.webp',
  'assets/under_planet.svg',
  'assets/optimized/cartoons.webp',
  'assets/optimized/games.webp',
  'assets/optimized/for_all.webp',
  'assets/optimized/for_all-desktop.webp',
  'assets/optimized/storytales.webp',
  'assets/optimized/creativity.webp',
  'assets/optimized/help_ideas.webp',
  'assets/optimized/techno.webp',
  'assets/optimized/space.webp',
  'assets/optimized/history_russia.webp',
  'assets/optimized/music.webp',
  'assets/optimized/logic.webp',
  'assets/optimized/animals.webp',
  'assets/optimized/medicine.webp',
  'assets/optimized/more.webp',
  'assets/optimized/age-baby.webp',
  'assets/optimized/age-girl.webp',
  'assets/optimized/age-teens.webp',
  'assets/optimized/flower_find.png.webp',
  'assets/optimized/story_hands.webp',
  'assets/optimized/story_tale.webp',
  'assets/optimized/story_stars.webp',
  'assets/phosphor/bold/style.css',
  'assets/phosphor/bold/Phosphor-Bold.woff2',
  'assets/phosphor/fill/style.css',
  'assets/phosphor/fill/Phosphor-Fill.woff2',
  'assets/arco.ttf',
  'assets/Roboto.ttf'
];
const shellPaths = new Set(SHELL.map(path => new URL(path, self.registration.scope).pathname));
// Игры и дополнительные картинки сохраняются при открытии, не при первом входе.
const PRECACHE = SHELL.filter(path => [
  './', 'catalog', 'page-loader.js', 'page-loader.css', 'styles.css', 'tokens.css',
  'action-buttons.css', 'preferences.js', 'preferences.css', 'article-navigation.js',
  'script.js', 'sheet-dialog.js', 'latest.js', 'content-data.js', 'card-badges.js', 'card-badges.css',
  'catalog.js', 'catalog.css', 'menu-pages.js', 'menu-pages.css', 'stories.js', 'stories.css',
  'assets/optimized/planet.webp', 'assets/arco.ttf', 'assets/Roboto.ttf',
  'assets/phosphor/bold/style.css', 'assets/phosphor/bold/Phosphor-Bold.woff2',
  'assets/phosphor/fill/style.css', 'assets/phosphor/fill/Phosphor-Fill.woff2',
].includes(path));

async function precache(cache, path) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const request = new Request(new URL(path, self.registration.scope), {cache:'reload'});
    const response = await fetch(request, {signal:controller.signal});
    if (!response.ok) throw new Error('Не удалось сохранить страницу');
    await cache.put(request, response.clone());
    return response;
  } finally { clearTimeout(timer); }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Если главная недоступна, оставляем предыдущий рабочий кеш и обработчик.
    const home = await precache(cache, './');
    const versions = new Map();
    for (const match of (await home.text()).matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
      const url = new URL(match[1], self.registration.scope);
      if (url.origin === self.location.origin && shellPaths.has(url.pathname)) versions.set(url.pathname, url.href);
    }
    const remaining = PRECACHE.filter(path => path !== './').map(path => versions.get(new URL(path, self.registration.scope).pathname) || path);
    await Promise.all(Array.from({length:4}, async () => {
      while (remaining.length) {
        const path = remaining.shift();
        try { await precache(cache, path); } catch {}
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('childpage-shell-') && key !== CACHE_NAME).map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (path === '/catalog' && url.searchParams.getAll('category').includes('new_year')) return;
  if (!shellPaths.has(path)) return;
  const key = new Request(url.href);
  const readCache = async () => {
    try { return await (await caches.open(CACHE_NAME)).match(key); } catch { return undefined; }
  };
  // Запись кеша не задерживает ответ и не превращает ошибку квоты в ошибку сети.
  const save = async response => {
    if (!response.ok || response.redirected) return;
    try { await (await caches.open(CACHE_NAME)).put(key, response); } catch {}
  };
  if (event.request.mode === 'navigate' || path.endsWith('/content-data.js')) {
    event.respondWith((async () => {
      const cached = await readCache();
      const controller = new AbortController();
      let timer;
      const network = fetch(event.request, {signal:controller.signal}).then(response => {
        if (cached && response.status >= 500) return cached;
        return response;
      }).catch(() => cached || Response.error()).finally(() => clearTimeout(timer));
      event.waitUntil(network.then(response => save(response.clone())));
      if (!cached) return network;
      // Свежая страница предпочтительна, но сохранённая открывается при зависании сети.
      return Promise.race([network, new Promise(resolve => {
        timer = setTimeout(() => { controller.abort(); resolve(cached); }, 2500);
      })]);
    })());
  } else {
    event.respondWith((async () => {
      const cached = await readCache();
      if (cached) return cached;
      // Полный адрес с версией: новый файл не подменяется старой версией из кеша.
      const network = fetch(event.request);
      event.waitUntil(network.then(response => save(response.clone())).catch(() => {}));
      return network.catch(() => Response.error());
    })());
  }
});
