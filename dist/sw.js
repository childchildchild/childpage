const CACHE_NAME = 'childpage-shell-20261205-webp1';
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
  'latest.js',
  'card-badges.js',
  'card-badges.css',
  'content-data.js',
  'content-slugs.js',
  'articles-data.js',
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

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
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
  if (!shellPaths.has(path)) return;
  event.respondWith(
    fetch(event.request).then(async response => {
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(new Request(new URL(path, self.location.origin)), response.clone());
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(new Request(new URL(path, self.location.origin)));
      return cached || Response.error();
    })
  );
});
