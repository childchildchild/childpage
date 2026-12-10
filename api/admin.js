import { lookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { gameUrl } from '../content/game-url.mjs';
import { normalizeEpisodeIds } from '../content/playlists.mjs';
import { normalizeCartoonEpisodes } from '../content/cartoons.mjs';

const kinds = new Set(['article', 'story', 'video', 'playlist', 'cartoon', 'audio', 'game']);
const cardTypes = new Set(['video', 'article', 'cartoon', 'tale', 'game', 'audio']);
const cardStatuses = new Set(['new', 'interesting', 'recommended']);
const activeStatuses = new Set(['draft', 'scheduled', 'published']);
const statuses = new Set([...activeStatuses, 'trashed']);
const categories = new Set(['cartoons', 'games', 'for_all', 'tales', 'new_year', 'medicine', 'creativity', 'help_ideas', 'techno', 'space', 'history_russia', 'music', 'logic', 'animals', 'more']);
const ages = new Set(['0-3', '4-12', '13+']);
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);
const maxImageBytes = 2_500_000;
const imageByteLimit = mime => mime === 'image/gif' ? 7_000_000 : maxImageBytes;

export function validImageBytes(mime, bytes) {
  if (bytes.length === 0 || bytes.length > imageByteLimit(mime)) return false;
  if (mime === 'image/jpeg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === 'image/gif') return ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6));
  if (mime === 'image/webp') return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (mime === 'image/avif') {
    if (bytes.toString('ascii', 4, 8) !== 'ftyp') return false;
    const brands = bytes.toString('ascii', 8, Math.min(bytes.length, 40)).match(/.{4}/g) || [];
    return brands.includes('avif') || brands.includes('avis');
  }
  return false;
}

export function validVideoBytes(mime, bytes, limit = 100_000_000) {
  if (!bytes.length || bytes.length > limit) return false;
  if (mime === 'video/mp4') return bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp' && ['isom','iso2','mp41','mp42','avc1','M4V ','MSNV'].includes(bytes.toString('ascii', 8, 12));
  if (mime !== 'video/webm' || bytes.length < 5 || bytes.readUInt32BE(0) !== 0x1a45dfa3) return false;
  const vint = (at, id = false) => {
    if (at >= bytes.length || !bytes[at]) return null;
    let width = 1, mask = 128;
    while (!(bytes[at] & mask)) { width++; mask >>= 1; }
    if (width > 4 || at + width > bytes.length) return null;
    let value = id ? bytes[at] : bytes[at] & (mask - 1);
    for (let i = 1; i < width; i++) value = value * 256 + bytes[at + i];
    return {value, end: at + width};
  };
  const header = vint(4);
  if (!header || header.value > 4096 || header.end + header.value > bytes.length) return false;
  const end = header.end + header.value;
  let webm = false;
  for (let at = header.end; at < end;) {
    const id = vint(at, true), size = id && vint(id.end);
    if (!size || size.end + size.value > end) return false;
    if (id.value === 0x4282) {
      if (webm || size.value !== 4 || bytes.toString('ascii', size.end, size.end + size.value) !== 'webm') return false;
      webm = true;
    }
    at = size.end + size.value;
  }
  return webm;
}
export function validStoryVideoBytes(mime, bytes) {
  return validVideoBytes(mime, bytes, maxImageBytes);
}

function publicIPv4(address) {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)));
}
export async function fetchImage(rawUrl, redirects = 0) {
  if (redirects > 3) throw new Error('Слишком много перенаправлений у ссылки на фото.');
  let url;
  try { url = new URL(rawUrl); } catch { throw new Error('Укажите корректную HTTPS-ссылку на фото.'); }
  if (rawUrl.length > 1000 || url.protocol !== 'https:' || (url.port && url.port !== '443') || url.username || url.password || isIP(url.hostname) || url.hostname.startsWith('[') || url.hostname === 'localhost' || url.hostname.endsWith('.local')) throw new Error('Разрешены только публичные HTTPS-ссылки на фото.');
  const addresses = await lookup(url.hostname, { family: 4, all: true });
  const address = addresses.find(entry => publicIPv4(entry.address));
  if (!address) throw new Error('Не удалось открыть публичный адрес фото.');
  return new Promise((resolve, reject) => {
    const request = httpsRequest(url, {
      timeout: 8000,
      lookup: (hostname, options, callback) => {
        if (typeof options === 'function') { callback = options; options = {}; }
        if (options.all) callback(null, [{ address: address.address, family: 4 }]);
        else callback(null, address.address, 4);
      },
      headers: { Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif', 'User-Agent': 'ChildPageAdmin/1.0' },
    }, response => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
        response.resume();
        fetchImage(new URL(response.headers.location, url).href, redirects + 1).then(resolve, reject);
        return;
      }
      const mime = String(response.headers['content-type'] || '').split(';')[0].toLowerCase();
      if (response.statusCode !== 200 || !imageTypes.has(mime)) { response.resume(); reject(new Error('Ссылка не ведёт на поддерживаемое изображение.')); return; }
      const maxBytes=imageByteLimit(mime), sizeError=mime==='image/gif'?'GIF по ссылке больше 7 МБ.':'Фото по ссылке больше 2,5 МБ.';
      if (Number(response.headers['content-length']) > maxBytes) { response.destroy(); reject(new Error(sizeError)); return; }
      const chunks = [];
      let size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > maxBytes) { response.destroy(); reject(new Error(sizeError)); }
        else chunks.push(chunk);
      });
      response.on('end', () => resolve({ mime, base64: Buffer.concat(chunks).toString('base64') }));
      response.on('error', reject);
    });
    request.on('timeout', () => request.destroy(new Error('Фото по ссылке загружается слишком долго.')));
    request.on('error', reject);
    request.end();
  });
}

function text(value, max = 20000) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
export function validMaterialUrl(value, mp4 = false) {
  if (/^assets\//.test(value)) {
    const parts = value.slice(7).split('/');
    return parts.every(part => part && part !== '.' && part !== '..' && /^[a-zA-Z0-9_.-]+$/.test(part)) && (!mp4 || /\.(?:mp4|webm)$/i.test(value));
  }
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}
export function assertNoNewGames(content, previous) {
  const existingGames = new Set(previous.items.filter(item => item.type === 'game').map(item => item.id));
  if (content.items.some(item => item.type === 'game' && !existingGames.has(item.id))) {
    throw Object.assign(new Error('Добавлять игры через админку нельзя.'), {status: 400});
  }
}

export async function validate(input) {
  const { hasRichText, normalizeRichBlocks } = await import('../content/rich-content.mjs');
  const { normalizeTags } = await import('../content/tags.mjs');
  const { assignSlugs } = await import('../content/slugs.mjs');
  if (!input || input.version !== 1 || !Array.isArray(input.items) || input.items.length > 500) throw new Error('Неверный формат материалов.');
  const seen = new Set();
  const items = input.items.map(rawItem => {
    const item = { ...rawItem, status: rawItem.status === 'planned' ? 'draft' : rawItem.status, ...(rawItem.previousStatus === 'planned' ? { previousStatus: 'draft' } : {}) };
    if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(item.id) || seen.has(item.id)) throw new Error('Повторяется или неверно указан идентификатор материала.');
    seen.add(item.id);
    if (!kinds.has(item.type) || !statuses.has(item.status)) throw new Error(`Проверьте тип и состояние: ${item.id}`);
    const publicationReady = ['published', 'scheduled'].includes(item.status);
    if (item.cardType && !cardTypes.has(item.cardType)) throw new Error(`Выберите тип значка карточки: ${item.id}`);
    if (item.cardStatus && !cardStatuses.has(item.cardStatus)) throw new Error(`Выберите одну наклейку карточки: ${item.id}`);
    const normalized = {
      id: item.id,
      slug: typeof item.slug === 'string' ? item.slug : '',
      type: item.type,
      cardType: item.cardType || '',
      cardStatus: item.cardStatus || '',
      status: item.status,
      pinOrder: Number.isInteger(item.pinOrder) && item.pinOrder > 0 && item.pinOrder <= 500 ? item.pinOrder : 0,
      title: text(item.title, 160),
      description: text(item.description, 400),
      category: item.category === 'comics' ? 'creativity' : categories.has(item.category) ? item.category : 'more',
      ages: Array.isArray(item.ages) ? item.ages.filter(age => ages.has(age)) : [],
      tags: normalizeTags(item.tags),
      image: text(item.image, 500),
      bubbleImage: item.type === 'story' ? text(item.bubbleImage, 500) : '',
      imageAlt: text(item.imageAlt, 200),
      ...(item.type === 'story' ? {} : {label: text(item.label, 80)}),
      body: text(item.body, 30000),
      mediaUrl: text(item.mediaUrl, 500),
      gameUrl: gameUrl(text(item.gameUrl, 500)),
      linkedId: text(item.linkedId, 64),
      publishedAt: text(item.publishedAt, 40),
      updatedAt: text(item.updatedAt, 40),
      scheduledAt: item.status === 'scheduled' || item.status === 'trashed' ? text(item.scheduledAt, 40) : '',
      unpublishAt: item.type === 'story' && ['published', 'scheduled', 'trashed'].includes(item.status) ? text(item.unpublishAt, 40) : '',
    };
    if (item.status === 'scheduled' && !Number.isFinite(Date.parse(normalized.scheduledAt))) throw new Error(`Укажите дату публикации по расписанию: ${item.id}`);
    if (normalized.unpublishAt && (!Number.isFinite(Date.parse(normalized.unpublishAt)) || (item.status === 'scheduled' && Date.parse(normalized.unpublishAt) <= Date.parse(normalized.scheduledAt)))) throw new Error(`Снятие сторис должно быть позже публикации: ${item.id}`);
    if (item.status === 'trashed') {
      const deletedAt = text(item.deletedAt, 40);
      if (!activeStatuses.has(item.previousStatus) || !Number.isFinite(Date.parse(deletedAt))) throw new Error(`Проверьте данные корзины: ${item.id}`);
      normalized.deletedAt = deletedAt;
      normalized.previousStatus = item.previousStatus;
    }
    if (item.bodyBlocks !== undefined) normalized.bodyBlocks = normalizeRichBlocks(item.bodyBlocks);
    if (item.type === 'playlist') {
      normalized.episodeIds = normalizeEpisodeIds(item.episodeIds);
      if (publicationReady && !normalized.episodeIds.length) throw new Error(`Добавьте серии в плейлист: ${item.id}`);
    }
    if (item.type === 'cartoon') {
      normalized.category = 'cartoons';
      normalized.episodes = normalizeCartoonEpisodes(item.episodes, publicationReady);
    }
    if (publicationReady && (!normalized.title || !normalized.description)) throw new Error(`Заполните название и описание: ${item.id}`);
    if (publicationReady && normalized.image && !validMaterialUrl(normalized.image)) throw new Error(`Проверьте HTTPS-ссылку или путь обложки: ${item.id}`);
    if (item.status === 'published' && !Number.isFinite(Date.parse(item.publishedAt))) throw new Error(`Укажите дату публикации: ${item.id}`);
    if (publicationReady && item.type === 'article' && !(item.bodyBlocks !== undefined ? hasRichText(normalized.bodyBlocks) : normalized.body)) throw new Error(`Добавьте текст статьи: ${item.id}`);
    if (publicationReady && item.type === 'story' && !normalized.image && !normalized.mediaUrl) throw new Error(`Загрузите фото или видео сторис: ${item.id}`);
    if (publicationReady && item.type === 'story' && normalized.mediaUrl && !validMaterialUrl(normalized.mediaUrl, true)) throw new Error(`Укажите ссылку на MP4 или WebM для сторис: ${item.id}`);
    if (publicationReady && ['video', 'audio'].includes(item.type) && !validMaterialUrl(normalized.mediaUrl)) throw new Error(`Добавьте ссылку на медиафайл: ${item.id}`);
    if (publicationReady && item.type === 'game' && !validMaterialUrl(normalized.gameUrl)) throw new Error(`Добавьте ссылку на игру: ${item.id}`);
    return normalized;
  });
  return { version: 1, items: assignSlugs(items) };
}
