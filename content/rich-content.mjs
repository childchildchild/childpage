import { textPalette } from './text-palette.mjs';
const colors = new Set(textPalette.map(color => color.value));
const marks = new Set(['bold', 'italic', 'underline', 'strike']);
const blockTypes = new Set(['paragraph', 'heading', 'quote', 'list', 'image', 'carousel', 'video']);

function boundedText(value, maxLength) {
  if (typeof value !== 'string' || value.length > maxLength) throw new Error('Проверьте текст статьи.');
  return value;
}

function safeMediaSource(value) {
  const source = boundedText(value, 1000);
  const parts = source.split('/');
  if (parts[0] === 'assets' && parts.length > 1 && parts.slice(1).every(part => part && part !== '.' && part !== '..' && /^[A-Za-z0-9._-]+$/.test(part))) return source;
  try {
    if (new URL(source).protocol === 'https:') return source;
  } catch {}
  throw new Error('В статье разрешены только HTTPS-ссылки и файлы из assets/.');
}

function safeLink(value) {
  const href = boundedText(value, 1000);
  try {
    if (new URL(href).protocol === 'https:') return href;
  } catch {}
  if (/^\/(?!\/)[A-Za-z0-9/_?&=.%#-]*$/.test(href)) return href;
  throw new Error('Ссылка в статье должна вести на HTTPS-адрес или страницу сайта.');
}

function normalizeRuns(value, total) {
  if (!Array.isArray(value) || value.length > 1000) throw new Error('Проверьте формат текста статьи.');
  return value.map(run => {
    const text = boundedText(run?.text, 5000);
    total.value += text.length;
    if (total.value > 30000) throw new Error('Текст статьи слишком большой.');
    const normalized = { text };
    if (run.marks !== undefined) {
      if (!Array.isArray(run.marks) || run.marks.some(mark => !marks.has(mark))) throw new Error('Проверьте форматирование текста статьи.');
      normalized.marks = [...new Set(run.marks)];
    }
    if (run.color !== undefined) {
      if (!colors.has(run.color)) throw new Error('Выберите цвет текста из палитры.');
      normalized.color = run.color;
    }
    if (run.href !== undefined) normalized.href = safeLink(run.href);
    return normalized;
  }).filter(run => run.text.length > 0);
}

export function normalizeRichBlocks(value) {
  if (!Array.isArray(value) || value.length > 500) throw new Error('Проверьте блоки статьи.');
  const total = { value: 0 };
  return value.map(block => {
    if (!blockTypes.has(block?.type)) throw new Error('Неизвестный блок статьи.');
    if (block.type === 'video') {
      if (typeof block.videoId !== 'string' || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(block.videoId)) throw new Error('Выберите видео для статьи.');
      return { type: 'video', videoId: block.videoId };
    }
    if (block.type === 'paragraph' || block.type === 'heading' || block.type === 'quote') {
      return { type: block.type, runs: normalizeRuns(block.runs, total) };
    }
    if (block.type === 'list') {
      if (typeof block.ordered !== 'boolean' || !Array.isArray(block.items) || block.items.length > 100) throw new Error('Проверьте список статьи.');
      return { type: 'list', ordered: block.ordered, items: block.items.map(item => normalizeRuns(item, total)) };
    }
    if (block.type === 'image') {
      const alt = boundedText(block.alt || '', 200);
      total.value += alt.length;
      if (total.value > 30000) throw new Error('Текст статьи слишком большой.');
      return { type: 'image', src: safeMediaSource(block.src), alt };
    }
    if (!Array.isArray(block.images) || block.images.length < 2 || block.images.length > 12) throw new Error('В карусели должно быть от 2 до 12 изображений.');
    const images = block.images.map(image => {
      const alt = boundedText(image?.alt || '', 200);
      total.value += alt.length;
      if (total.value > 30000) throw new Error('Текст статьи слишком большой.');
      return { src: safeMediaSource(image?.src), alt };
    });
    return { type: 'carousel', images };
  });
}

export function hasRichText(blocks) {
  return blocks.some(block => {
    const runs = block.type === 'list' ? block.items.flat() : block.runs || [];
    return runs.some(run => run.text.trim().length > 0);
  });
}

export const richTextColors = [...colors];

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function renderRuns(runs) {
  return runs.map(run => {
    let html = escapeHtml(run.text);
    if (run.marks?.includes('bold')) html = `<strong>${html}</strong>`;
    if (run.marks?.includes('italic')) html = `<em>${html}</em>`;
    if (run.marks?.includes('underline')) html = `<u>${html}</u>`;
    if (run.marks?.includes('strike')) html = `<s>${html}</s>`;
    if (run.color) html = `<span style="color:${run.color}">${html}</span>`;
    if (run.href) html = `<a href="${escapeHtml(run.href)}" target="_blank" rel="noopener noreferrer">${html}</a>`;
    return html;
  }).join('');
}

export function renderRichBody(blocks, prefix = '', videos = []) {
  return normalizeRichBlocks(blocks).map(block => {
    if (block.type === 'video') {
      const video = videos.find(item => item.id === block.videoId && ['video', 'playlist', 'cartoon'].includes(item.type) && item.status === 'published');
      if (!video) return '';
      const url = safeLink(video.url);
      const poster = video.image ? safeMediaSource(video.image) : '';
      const src = poster.startsWith('assets/') ? prefix + poster : poster;
      return `<figure class="article-video"><a class="article-video-link" href="${escapeHtml(url)}#video-player" aria-label="Смотреть видео: ${escapeHtml(video.title)}"><span class="article-video-poster">${src ? `<img src="${escapeHtml(src)}" alt="" loading="lazy">` : ''}<span class="article-video-play" aria-hidden="true"><i class="ph-fill ph-play" aria-hidden="true"></i></span></span><span class="article-video-title">${escapeHtml(video.title)}</span><span class="article-video-description">${escapeHtml(video.description || '')}</span></a></figure>`;
    }
    if (block.type === 'paragraph') return `<p>${renderRuns(block.runs)}</p>`;
    if (block.type === 'heading') return `<h2>${renderRuns(block.runs)}</h2>`;
    if (block.type === 'quote') return `<blockquote>${renderRuns(block.runs).replace(/\n/g, '<br>')}</blockquote>`;
    if (block.type === 'list') {
      const tag = block.ordered ? 'ol' : 'ul';
      return `<${tag}>${block.items.map(item => `<li>${renderRuns(item)}</li>`).join('')}</${tag}>`;
    }
    if (block.type === 'image') {
      const src = block.src.startsWith('assets/') ? `${prefix}${block.src}` : block.src;
      return `<figure class="article-media"><img src="${escapeHtml(src)}" alt="${escapeHtml(block.alt)}"></figure>`;
    }
    const images = block.images.map(image => {
      const src = image.src.startsWith('assets/') ? `${prefix}${image.src}` : image.src;
      return `<figure class="article-carousel-slide"><div class="article-carousel-frame"><img src="${escapeHtml(src)}" alt="${escapeHtml(image.alt)}" loading="lazy" decoding="async"></div></figure>`;
    }).join('');
    return `<section class="article-carousel" data-carousel aria-label="Фотографии"><div class="article-carousel-track" tabindex="0" aria-label="Листать фотографии">${images}</div><div class="article-carousel-controls"><button type="button" class="article-carousel-arrow previous" data-carousel-previous aria-label="Предыдущее фото"><i class="ph-bold ph-caret-left" aria-hidden="true"></i></button><p class="article-carousel-count" role="status" aria-live="polite" aria-atomic="true">1 из ${block.images.length}</p><button type="button" class="article-carousel-arrow next" data-carousel-next aria-label="Следующее фото"><i class="ph-bold ph-caret-right" aria-hidden="true"></i></button></div></section>`;
  }).join('');
}
