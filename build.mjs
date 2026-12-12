import { readFile, writeFile, mkdir, readdir, rename, unlink } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeRichBlocks, renderRichBody } from './content/rich-content.mjs';
import { assignAutomaticNewBadges } from './content/card-status.mjs';
import { materialType, relatedMaterials } from './content/related-content.mjs';
import { normalizeTags } from './content/tags.mjs';
import { assignSlugs } from './content/slugs.mjs';
import { gameUrl } from './content/game-url.mjs';
import { normalizeEpisodeIds, playlistEpisodes } from './content/playlists.mjs';
import { normalizeCartoonEpisodes } from './content/cartoons.mjs';
import { renderCartoonPage } from './content/cartoon-page.mjs';
import { withPageLoader } from './content/page-loader.mjs';
import { writeSeo } from './content/seo.mjs';
import { withImageHints } from './content/image-hints.mjs';
import { withAccessibilityHints } from './content/accessibility-hints.mjs';
import { withPublicCsp } from './content/public-csp.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, 'dist');
const source = JSON.parse(await readFile(process.env.CONTENT_FILE || join(root, 'content', 'content.json'), 'utf8'));
await writeFile(join(dist, 'text-palette.js'), await readFile(join(root, 'content', 'text-palette.mjs'), 'utf8'));
await writeFile(join(dist, 'content-tags.js'), await readFile(join(root, 'content', 'tags.mjs'), 'utf8'));
await writeFile(join(dist, 'content-slugs.js'), await readFile(join(root, 'content', 'slugs.mjs'), 'utf8'));
await writeFile(join(dist, 'tag-suggestions.js'), (await readFile(join(root, 'content', 'tag-suggestions.mjs'), 'utf8')).replace("from './tags.mjs'", "from './content-tags.js?v=20261127-1'"));
await writeFile(join(dist, 'cartoon-page.js'), await readFile(join(root, 'content', 'cartoon-page.mjs'), 'utf8'));
const optimizedImages = JSON.parse(await readFile(join(root, 'content', 'optimized-images.json'), 'utf8'));
if (source.version !== 1 || !Array.isArray(source.items)) throw new Error('Invalid content/content.json');
source.items = assignSlugs(source.items);
for (const item of source.items) {
  if (item.status === 'planned') item.status = 'draft';
  item.gameUrl = gameUrl(item.gameUrl);
  if (item.category === 'comics') item.category = 'creativity';
}

const types = new Set(['article', 'story', 'video', 'playlist', 'cartoon', 'audio', 'game']);
const statuses = new Set(['draft', 'scheduled', 'published', 'trashed']);
const cardTypes = new Set(['video', 'article', 'cartoon', 'tale', 'game', 'audio']);
const cardStatuses = new Set(['new', 'interesting', 'recommended']);
const ids = new Set();
for (const item of source.items) {
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(item.id) || ids.has(item.id)) throw new Error(`Invalid or duplicate id: ${item.id}`);
  ids.add(item.id);
  if (!types.has(item.type) || !statuses.has(item.status) || typeof item.title !== 'string') throw new Error(`Invalid item: ${item.id}`);
  if (item.cardType && !cardTypes.has(item.cardType)) throw new Error(`Invalid card type: ${item.id}`);
  if (item.cardStatus && !cardStatuses.has(item.cardStatus)) throw new Error(`Invalid card status: ${item.id}`);
  item.tags = normalizeTags(item.tags);
  if (item.status === 'published' && !Number.isFinite(Date.parse(item.publishedAt))) throw new Error(`Published item needs a date: ${item.id}`);
  if (item.bodyBlocks !== undefined) item.bodyBlocks = normalizeRichBlocks(item.bodyBlocks);
  if (item.type === 'playlist') item.episodeIds = normalizeEpisodeIds(item.episodeIds);
  if (item.type === 'cartoon') { item.episodes = normalizeCartoonEpisodes(item.episodes, item.status === 'published'); item.category = 'cartoons'; }
}
source.items = assignAutomaticNewBadges(source.items);

const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const safePath = value => {
  const path = String(value || '');
  if (/^assets\/[a-zA-Z0-9/_\-.]+$/.test(path)) return optimizedImages[path] || path;
  if (/^https:\/\//.test(path)) return path;
  return '';
};
const imageFor = item => item.image || (['playlist','cartoon'].includes(item.type) ? playlistEpisodes(item, source.items)[0]?.image || '' : '');
const urlFor = item => item.id === 'handwashing' ? 'handwashing' : `read/${item.slug}`;
// Game cards link straight to the game; games have no separate material page.
const publicUrlFor = item => item.type === 'game' ? safePath(item.gameUrl) : urlFor(item);
const published = source.items.filter(item => item.status === 'published');
const publicItems = source.items.filter(item => item.status === 'published').map(item => ({
  id: item.id,
  slug: item.slug,
  type: item.type,
  cardType: item.cardType || (['playlist','cartoon'].includes(item.type) ? 'video' : item.type === 'article' && item.category === 'tales' ? 'tale' : cardTypes.has(item.type) ? item.type : 'article'),
  cardStatus: item.cardStatus || '',
  status: item.status,
  pinOrder: item.pinOrder || 0,
  title: item.title,
  description: item.description || '',
  category: item.category || 'more',
  ages: item.ages || [],
  tags: item.tags,
  image: safePath(imageFor(item)),
  bubbleImage: item.type === 'story' ? safePath(item.bubbleImage) : '',
  mediaUrl: item.type === 'story' ? safePath(item.mediaUrl) : '',
  ...(item.type === 'story' ? {} : {label: item.label || ''}),
  linkedId: item.linkedId || '',
  publishedAt: item.publishedAt || '',
  url: item.type === 'story' ? '' : item.status === 'published' ? publicUrlFor(item) : '',
}));

const linked = new Map(publicItems.filter(item => item.status === 'published').map(item => [item.id, item]));
for (const item of publicItems.filter(item => item.type === 'story')) {
  item.link = linked.get(item.linkedId)?.url || '';
}

const cards = publicItems.filter(item => item.status === 'published' && item.type !== 'story').sort((a, b) => Number(Boolean(b.pinOrder)) - Number(Boolean(a.pinOrder)) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
const jsonScript = (name, value) => `window.${name} = ${JSON.stringify(value, null, 2).replace(/</g, '\\u003c')};\n`;
await writeFile(join(dist, 'content-data.js'), jsonScript('siteContent', publicItems));
await unlink(join(dist, 'articles-data.js')).catch(error => { if (error.code !== 'ENOENT') throw error; });

const inline = text => escape(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
function renderBody(markdown) {
  const lines = String(markdown || '').replace(/\r/g, '').split('\n');
  let html = '';
  let list = '';
  const closeList = () => { if (list) { html += `</${list}>`; list = ''; } };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { closeList(); continue; }
    if (line.startsWith('## ')) { closeList(); html += `<h2>${inline(line.slice(3))}</h2>`; continue; }
    const numbered = line.match(/^\d+\. (.+)$/);
    const bullet = line.match(/^[-*] (.+)$/);
    if (numbered || bullet) {
      const kind = numbered ? 'ol' : 'ul';
      if (list !== kind) { closeList(); html += `<${kind}>`; list = kind; }
      html += `<li>${inline((numbered || bullet)[1])}</li>`;
      continue;
    }
    closeList();
    html += `<p>${inline(line)}</p>`;
  }
  closeList();
  return html;
}

function renderRelated(item, prefix) {
  const matches = relatedMaterials(source.items, item);
  if (!matches.length) return '';
  const types = {article:['Статья','article'],tale:['Сказка','book-open'],video:['Видео','play-circle'],cartoon:['Мультик','film-strip'],audio:['Слушать','headphones'],game:['Игра','puzzle-piece']};
  const cards = matches.map(candidate => {
    const image = safePath(candidate.image);
    const [label, icon] = types[materialType(candidate)] || types.article;
    const status = candidate.cardStatus === 'new' ? ['Новое','sparkle'] : candidate.cardStatus === 'interesting' ? ['Интересно','fire'] : candidate.cardStatus === 'recommended' ? ['Советуем','thumbs-up'] : null;
    return `<li class="related-card"><a href="${prefix}${escape(publicUrlFor(candidate))}"><div class="related-image card-visual">${image ? `<img src="${escape(image.startsWith('assets/') ? prefix + image : image)}" alt="" loading="lazy" decoding="async">` : ''}<span class="card-type-badge"><i class="ph-bold ph-${icon}" aria-hidden="true"></i><span>${label}</span></span>${status ? `<span class="card-status-badge card-status-${candidate.cardStatus}"><i class="ph-bold ph-${status[1]}" aria-hidden="true"></i><span>${status[0]}</span></span>` : ''}</div><h3>${escape(candidate.title)}</h3><p>${escape(candidate.description || '')}</p></a></li>`;
  }).join('');
  return `<section class="related-section" aria-labelledby="related-title"><header class="related-heading"><h2 id="related-title">Похожее</h2><div class="related-controls" hidden><button type="button" class="carousel-button" data-related-previous aria-label="Предыдущие материалы" aria-controls="related-track"><i class="ph-bold ph-caret-left" aria-hidden="true"></i></button><button type="button" class="carousel-button" data-related-next aria-label="Следующие материалы" aria-controls="related-track"><i class="ph-bold ph-caret-right" aria-hidden="true"></i></button></div></header><ul class="related-track" id="related-track" tabindex="0" aria-label="Похожие материалы">${cards}</ul></section>`;
}

function renderCartoon(item, prefix, watch = false) {
  const path = value => { const url = safePath(value); return url.startsWith('assets/') ? prefix + url : url; };
  return renderCartoonPage(item, {episodes:playlistEpisodes(item, source.items), cover:safePath(imageFor(item)), path, related:renderRelated(item, prefix), watch, watchUrl:`/watch/${item.slug}`, detailUrl:`/${urlFor(item)}`});
}

function renderPlaylist(item, prefix, heading) {
  const episodes = playlistEpisodes(item, source.items);
  if (!episodes.length) return heading + '<p class="playlist-unavailable">Серии скоро появятся.</p>';
  const mediaPath = value => { const path = safePath(value); return path.startsWith('assets/') ? prefix + path : path; };
  const first = episodes[0];
  const rows = episodes.map((episode, index) => `<li><button type="button" class="playlist-episode" data-episode-id="${escape(episode.id)}" data-src="${escape(mediaPath(episode.mediaUrl))}" data-poster="${escape(mediaPath(episode.image))}" data-title="${escape(episode.title)}" data-description="${escape(episode.description || '')}" ${index === 0 ? 'aria-current="true"' : ''}><span class="playlist-number">${index + 1}</span><span><strong>${escape(episode.title)}</strong><small>${escape(episode.description || '')}</small></span><span aria-hidden="true">▶</span></button></li>`).join('');
  return `<section class="playlist-player" data-playlist aria-label="Просмотр серий"><video id="video-player" class="content-player" playsinline preload="metadata" poster="${escape(mediaPath(first.image))}" src="${escape(mediaPath(first.mediaUrl))}"></video>${heading}<div class="playlist-now" aria-live="polite"><p data-episode-count>Серия 1 из ${episodes.length}</p><h2 data-episode-title>${escape(first.title)}</h2><p data-episode-description>${escape(first.description || '')}</p></div><div class="playlist-navigation"><button type="button" data-episode-prev disabled>← Предыдущая</button><button type="button" data-episode-next ${episodes.length === 1 ? 'disabled' : ''}>Следующая →</button></div><h2>Все серии</h2><ol class="playlist-episodes">${rows}</ol><p data-playlist-message role="status"></p></section>`;
}

function renderPage(item, watch = false) {
  const kind = { article: 'Статья', video: 'Видео', playlist: 'Плейлист', cartoon: 'Мультфильм', audio: 'Аудио' }[item.type];
  const title = escape(item.title);
  const image = safePath(imageFor(item));
  const media = safePath(item.mediaUrl);
  const prefix = item.id === 'handwashing' ? '' : '../';
  const imageUrl = image.startsWith('assets/') ? prefix + image : image;
  const blocks = item.bodyBlocks?.map(block => block.type === 'image'
    ? { ...block, src: safePath(block.src) }
    : block.type === 'carousel' ? { ...block, images: block.images.map(image => ({ ...image, src: safePath(image.src) })) } : block);
  const body = Array.isArray(blocks) ? renderRichBody(blocks, prefix, published.filter(video => ['video', 'playlist', 'cartoon'].includes(video.type)).map(video => ({...video, image:safePath(imageFor(video)), url:`/${urlFor(video)}`}))) : renderBody(item.body);
  const photo = image && !['video', 'playlist', 'cartoon'].includes(item.type) ? `<img class="article-photo${item.id === 'planned-kolobok' ? ' article-photo--kolobok' : ''}" src="${escape(imageUrl)}" alt="${escape(item.imageAlt || '')}">` : '';
  const photoCredit = item.image === 'assets/articles/kolobok.jpg'
    ? '<p class="article-photo-credit">Фото: <a href="https://commons.wikimedia.org/wiki/File:Kolobok_(Gingerbreadman)_and_Fox.jpg" target="_blank" rel="noopener noreferrer">Oleksiy M</a>, <a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noopener noreferrer">CC BY 2.0</a></p>'
    : '';
  const heading = `<h1>${title}</h1><p class="article-intro">${escape(item.description || '')}</p>`;
  let player = '';
  if (item.type === 'video' && media) player = `<video id="video-player" class="content-player" playsinline preload="metadata" ${image ? `poster="${escape(imageUrl)}"` : ''} src="${escape(media.startsWith('assets/') ? prefix + media : media)}"></video>`;
  if (item.type === 'playlist') player = renderPlaylist(item, prefix, heading);
  if (item.type === 'audio' && media) player = `<audio class="content-audio" controls preload="metadata" src="${escape(media.startsWith('assets/') ? prefix + media : media)}"></audio>`;
  return `<!doctype html>
<html lang="ru"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover"><meta name="color-scheme" content="light"><meta name="theme-color" content="#cbcced"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Детская"><link rel="manifest" href="${prefix}manifest.webmanifest"><link rel="apple-touch-icon" href="${prefix}assets/apple-touch-icon.png?v=20261129-icon1"><link rel="icon" type="image/png" sizes="192x192" href="${prefix}assets/icon-192.png?v=20261129-icon1"><link rel="icon" type="image/svg+xml" sizes="any" href="${prefix}assets/icon.svg?v=20261129-icon1"><script defer src="/sheet-dialog.js?v=20261210-sheet"></script><script defer src="/seasonal.js?v=20261211-seasonal-category"></script><script src="${prefix}preferences.js?v=20261210-sheet"></script><script src="${prefix}article-navigation.js?v=20261211-cartoon-back"></script>
<meta name="article:published" content="${escape(item.publishedAt)}"><meta name="article:title" content="${title}"><meta name="article:description" content="${escape(item.description || '')}"><meta name="article:image" content="${escape(image)}">
<title>${title} — Детская страница</title>${item.type === 'cartoon' ? `<link rel="stylesheet" href="${prefix}styles.css?v=20261210-sheet">` : ''}<link rel="stylesheet" href="${prefix}tokens.css?v=20261210-sheet"><link rel="stylesheet" href="${prefix}action-buttons.css?v=20261202-action-buttons1"><link rel="stylesheet" href="${prefix}content-page.css?v=20261203-interactions2"><link rel="stylesheet" href="${prefix}video-card.css?v=20261201-video-card3"><link rel="stylesheet" href="${prefix}playlist.css?v=20261202-blue-controls1"><link rel="stylesheet" href="${prefix}cartoon.css?v=20261206-toggle1"><link rel="stylesheet" href="${prefix}video-player.css?v=20261130-clean-seek1"><link rel="stylesheet" href="${prefix}preferences.css?v=20261202-highcontrast-remove1"><link rel="stylesheet" href="${prefix}assets/phosphor/bold/style.css"><link rel="stylesheet" href="${prefix}assets/phosphor/fill/style.css"><link rel="stylesheet" href="${prefix}card-badges.css?v=20261202-recommended1"><link rel="stylesheet" href="${prefix}page-header.css?v=20261201-nav2"></head>
<body data-material-id="${escape(item.id)}"><script src="${prefix}analytics.js?v=20261204-site-insights2"></script>${item.type === 'cartoon' ? renderCartoon(item, prefix, watch) : `<main class="article-page"><header class="article-header"><a class="article-back" href="/" aria-label="На главную"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 5 5 20l15 15M6 20h30"/></svg></a><span>${escape(item.label || kind)}</span></header>
<article>${photo}${photoCredit}<div class="article-body">${['playlist','cartoon'].includes(item.type) ? player : item.type === 'video' ? player + heading : heading + player}<div class="article-text">${body}</div><a class="article-home article-home--return action-button" href="/">На главную</a>${renderRelated(item, prefix)}</div></article></main>`}<script src="${prefix}video-player.js?v=20261130-clean-seek1" type="module"></script><script src="${prefix}playlist-player.js?v=20261206-toggle1" type="module"></script><script src="${prefix}article-carousel.js?v=20261127-2" type="module"></script><script src="${prefix}related-content.js?v=20261127-1" type="module"></script><script src="${prefix}article-interactions.js?v=20261203-interactions2" defer></script></body></html>`;
}

await mkdir(join(dist, 'read'), { recursive: true });
for (const filename of await readdir(join(dist, 'read'))) {
  if (filename.endsWith('.html')) await unlink(join(dist, 'read', filename));
}
await mkdir(join(dist, 'watch'), {recursive:true});
for (const filename of await readdir(join(dist, 'watch'))) {
  if (filename.endsWith('.html')) await unlink(join(dist, 'watch', filename));
}
await unlink(join(dist, 'handwashing.html')).catch(error => { if (error.code !== 'ENOENT') throw error; });
for (const item of published.filter(item => !['story','game'].includes(item.type))) {
  await writeFile(join(dist, `${urlFor(item)}.html`), renderPage(item));
  if (item.type === 'cartoon') await writeFile(join(dist, 'watch', `${item.slug}.html`), renderPage(item, true));
  if (item.id !== item.slug && item.id !== 'handwashing') {
    const target = `./${escape(item.slug)}`;
    await writeFile(join(dist, 'read', `${item.id}.html`), `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${target}"><link rel="stylesheet" href="../tokens.css?v=20261210-sheet"><link rel="canonical" href="${target}"><script>location.replace(${JSON.stringify(target)}+location.search+location.hash)</script><title>Переход к материалу</title></head><body><a href="${target}">Открыть материал</a></body></html>`);
  }
}
// Keep the catalog's menu, search, and information dialogs identical to the home page.
const catalogFile = join(dist, 'catalog.html');
const withAnalytics = html => html.replace(/script\.js\?v=[^"\s]+/g,'script.js?v=20261207-seo1').replace(/<script src="analytics\.js[^"]*"><\/script>/g, '').replace('</body>', '<script src="analytics.js?v=20261204-site-insights2"></script></body>');
const catalogHtml = withAnalytics(await readFile(catalogFile, 'utf8'));
const homeHtml = withAnalytics(await readFile(join(dist, 'index.html'), 'utf8'));
await writeFile(join(dist, 'index.html'), homeHtml);
const catalogWithCurrentMenuStyles = catalogHtml
  .replace(/menu-pages\.css\?v=[^"\s]+/g, 'menu-pages.css?v=20261206-about-rights1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('menu-pages.css?v=20261202-blue-controls1', 'menu-pages.css?v=20261202-blue-controls1')
  .replace('styles.css?v=20261202-menu-motion4', 'styles.css?v=20261202-panel-layout3')
  .replace('styles.css?v=20261202-panel-layout1', 'styles.css?v=20261202-panel-layout3')
  .replace('styles.css?v=20261202-panel-layout2', 'styles.css?v=20261202-panel-layout3')
  .replace('styles.css?v=20261202-panel-layout3', 'styles.css?v=20261202-search-back1')
  .replace('article-navigation.js?v=20261201-page-entry1', 'article-navigation.js?v=20261202-history-content3');
if (!catalogWithCurrentMenuStyles.includes('menu-pages.css?v=20261206-about-rights1')) {
  throw new Error('Catalog menu stylesheet link not found');
}
const catalogWithCurrentMenuScript = catalogWithCurrentMenuStyles.replace(
  'menu-pages.js?v=20261202-settings-redesign1',
  'menu-pages.js?v=20261202-motion-toggle1'
).replace('script.js?v=20261202-menu-motion2', 'script.js?v=20261207-seo1')
  .replace('styles.css?v=20261202-menu-motion3', 'styles.css?v=20261202-menu-motion4')
  .replace('menu-pages.js?v=20261202-motion-toggle1', 'menu-pages.js?v=20261202-info-transitions1')
  .replace('menu-pages.js?v=20261202-history1', 'menu-pages.js?v=20261202-info-transitions1');
if (!catalogWithCurrentMenuScript.includes('menu-pages.js?v=20261202-white-info1')) {
  throw new Error('Catalog menu script link not found');
}
const actionButtonsLink = '<link rel="stylesheet" href="action-buttons.css?v=20261202-action-buttons1">';
const actionButtonsStylesheet = /<link\b[^>]*\bhref="action-buttons\.css(?:\?[^"\s]*)?"[^>]*>/i;
const tokensStylesheet = /<link\b[^>]*\bhref="tokens\.css(?:\?[^"\s]*)?"[^>]*>/i;
const catalogWithActionButtons = actionButtonsStylesheet.test(catalogWithCurrentMenuScript)
  ? catalogWithCurrentMenuScript
  : catalogWithCurrentMenuScript.replace(tokensStylesheet, link => link + actionButtonsLink);
if (!actionButtonsStylesheet.test(catalogWithActionButtons)) throw new Error('Catalog action-button stylesheet link not found');
const panelsStart = homeHtml.indexOf('  <dialog class="menu-sheet"');
const panelsEnd = homeHtml.indexOf('  <dialog class="story-screen"', panelsStart);
const startMarker = '<!-- shared-panels:start -->';
const endMarker = '<!-- shared-panels:end -->';
const slotStart = catalogWithActionButtons.indexOf(startMarker);
const slotEnd = catalogWithActionButtons.indexOf(endMarker, slotStart);
if (panelsStart < 0 || panelsEnd < 0 || slotStart < 0 || slotEnd < 0) throw new Error('Shared panel markup not found');
await writeFile(catalogFile, catalogWithActionButtons.slice(0, slotStart + startMarker.length) + '\n' + homeHtml.slice(panelsStart, panelsEnd) + catalogWithActionButtons.slice(slotEnd));
// Resolve the seasonal theme before revealing any public page that uses it.
const seasonGate = '<script data-season-gate>document.documentElement.setAttribute("data-season-pending","");setTimeout(()=>document.documentElement.removeAttribute("data-season-pending"),3500)</script><style>html[data-season-pending] body{visibility:hidden}</style>';
const motionBootstrap = '<script data-motion-bootstrap>(()=>{let saved={};try{saved=JSON.parse(localStorage.getItem("childpage-preferences")||"{}")||{}}catch{}if(matchMedia("(prefers-reduced-motion: reduce)").matches||saved.reduceMotion===true)document.documentElement.dataset.reduceMotion="true"})()</script>';
const transitionScript = await readFile(join(dist, 'page-transition.js'), 'utf8');
const updatedPublicAssets = new Map([
  ['tokens.css', '20261211-simple-motion'], ['action-buttons.css', '20261212-mobile-motion'],
  ['styles.css', '20261212-mobile-motion'], ['card-badges.css', '20261212-mobile-motion'],
  ['article-navigation.js', '20261211-cartoon-back'], ['preferences.js', '20261211-motion2'],
  ['latest.js', '20261211-motion2'], ['age-landing.css', '20261212-catalog-grid'],
  ['content-page.css', '20261211-simple-motion'], ['cartoon.css', '20261211-simple-motion'],
  ['catalog.css', '20261211-simple-motion'],
  ['video-player.css', '20261211-simple-motion'], ['video-player.js', '20261211-menus1'],
  ['games.css', '20261211-game-sparks'], ['puzzles.js', '20261211-game-sparks'],
  ['bird.js', '20261211-bird-label'], ['tower.js', '20261211-game-sparks'], ['tower.css', '20261211-game-rewards'],
  ['balloons.js', '20261211-balloon-streaks2'], ['memory.js', '20261211-game-sparks'], ['words.js', '20261211-game-sparks'],
]);
// Cover static pages, games, and generated materials with the same loader.
async function addPageLoaders(directory) {
  for (const entry of await readdir(directory, {withFileTypes:true})) {
    const file = join(directory, entry.name);
    if (entry.isDirectory() && entry.name !== 'uploads') await addPageLoaders(file);
    else if (entry.isFile() && entry.name.endsWith('.html')) {
      const depth = relative(dist, directory).split(sep).filter(Boolean).length;
      const html = await readFile(file, 'utf8');
      const seasonal = html.includes('seasonal.js?v=')
        ? html.replace(/seasonal\.js\?v=[^"\s]+/g, 'seasonal.js?v=20261212-winter-background')
          .replace(/\/ambient-motion\.(css|js)\?v=[^"\s]+/g, '/ambient-motion.$1?v=20261212-title-sheen4')
          .replace('<head>', html.includes('/ambient-motion.js') ? '<head>' : '<head><link rel="stylesheet" href="/ambient-motion.css?v=20261212-title-sheen4"><script defer src="/ambient-motion.js?v=20261212-title-sheen4"></script>')
          .replace(/catalog\.js\?v=[^"\s]+/g, 'catalog.js?v=20261211-portrait1')
          .replace('<head>', `<head>${html.includes('data-season-gate') ? '' : seasonGate}`)
        : html;
      const prepared = seasonal.includes('preferences.js?v=') && !seasonal.includes('data-motion-bootstrap')
        ? seasonal.replace('<head>', `<head>${motionBootstrap}`)
        : seasonal;
      const versioned = relative(dist, file).split(sep)[0] === 'admin' ? prepared : prepared.replace(/([a-z-]+\.(?:css|js))\?v=[^"'\s]+/g, (reference, name) => {
        const version = updatedPublicAssets.get(name);
        return version ? `${name}?v=${version}` : reference;
      });
      const game = published.find(item => item.type === 'game' && item.gameUrl === relative(dist, file).split(sep).join('/').replace(/\.html$/, ''));
      const tracked = game ? versioned.replace(/<script src="(?:\.\.\/)*analytics\.js[^"]*"><\/script>/g, '').replace(/<body([^>]*)>/, (_, attributes) => `<body${attributes.replace(/\sdata-material-id="[^"]*"/g, '')} data-material-id="${escape(game.id)}"><script src="${'../'.repeat(depth)}analytics.js?v=20261204-site-insights2"></script>`) : versioned;
      const isAdmin = relative(dist, file).split(sep)[0] === 'admin';
      const updated = withPageLoader(tracked, '../'.repeat(depth), {transitionScript: isAdmin ? '' : transitionScript});
      if (updated !== html) await writeFile(file, updated);
    }
  }
}
await addPageLoaders(dist);
const yearPage = join(root, 'selfhost', 'generated-new-year.html');
await mkdir(dirname(yearPage), {recursive:true});
const yearTemporary = yearPage + '.' + process.pid + '.tmp';
try {
  await writeSeo(dist, source.items, {newYearPage:yearTemporary});
  const html = withPageLoader(await readFile(yearTemporary, 'utf8'), '../', {transitionScript});
  const updated = await withImageHints(html, dist, join(dist, 'sections', 'new_year.html'));
  await writeFile(yearTemporary, withPublicCsp(withAccessibilityHints(updated)));
  await rename(yearTemporary, yearPage);
} finally {
  await unlink(yearTemporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
async function addImageHints(directory) {
  for(const entry of await readdir(directory,{withFileTypes:true})){
    const file=join(directory,entry.name);
    if(entry.isDirectory()&&entry.name!=='uploads')await addImageHints(file);
    else if(entry.isFile()&&entry.name.endsWith('.html')){
      const html=await readFile(file,'utf8');
      let updated=withAccessibilityHints(await withImageHints(html,dist,file));
      if(!relative(dist,file).split(sep).includes('admin'))updated=withPublicCsp(updated);
      if(updated!==html)await writeFile(file,updated);
    }
  }
}
await addImageHints(dist);
console.log(`Built ${cards.length} published item(s), ${published.filter(item => item.type === 'story').length} story/stories.`);
