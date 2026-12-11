// Поисковые метаданные публичных страниц. Админка и исходные данные не изменяются.
import {readFile, writeFile, mkdir, readdir} from 'node:fs/promises';
import {join, relative} from 'node:path';

const origin = 'https://kidspage.ru';
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
export const sections = {
  cartoons:'Мультики', games:'Игры', for_all:'Интересно всем', tales:'Сказки на ночь', new_year:'Новый год', medicine:'Медицина',
  creativity:'Творчество', help_ideas:'Полезные советы', techno:'Технологии', space:'Космос',
  history_russia:'История России', music:'Музыка', logic:'Логика', animals:'Животные',
};
export const ages = {'0-3':'Для малышей от 0 до 3 лет', '4-12':'Для детей от 4 до 12 лет', teens:'Для подростков от 13 лет'};

export function withCatalogRecovery(html) {
  const clean = html.replace(/<script\b(?=[^>]*data-catalog-recovery)[^>]*>[\s\S]*?<\/script>\s*/gi,'')
    .replace(/<script>\s*document\.documentElement\.setAttribute\(["']data-catalog-pending["'],\s*["']["']\);?\s*<\/script>/gi,'');
  const bootstrap = '<script data-catalog-recovery>(()=>{const root=document.documentElement;root.setAttribute("data-catalog-pending","");const reveal=()=>{if(root.hasAttribute("data-catalog-pending")){root.removeAttribute("data-catalog-pending");if(!document.querySelector("#age-landing-title")?.textContent.trim())root.removeAttribute("data-age-page")}};setTimeout(reveal,3500);addEventListener("error",event=>{if(event.target?.tagName==="SCRIPT")reveal()},true);addEventListener("pageshow",event=>{if(event.persisted)reveal()})})()</script>';
  return clean.replace(/<head\b[^>]*>/i, head=>head+bootstrap);
}

// Описания составлены после просмотра местных изображений. Исходные материалы не меняются.
const imageDescriptions = {
  'assets/optimized/uploads--1795321356032-tuxq3ntz.webp':'Овчарка стоит передними лапами на каменном парапете у воды.',
  'assets/uploads/1795793723468-3975uv49.webp':'Две морские выдры лежат на спине в воде с закрытыми глазами.',
  'assets/uploads/1795794304105-o6f1qfto.webp':'Плитки шоколада, шоколадные батончики и конфеты в разноцветных упаковках.',
  'assets/uploads/1795794779599-xcykiwwz.webp':'Взрослый жираф держит во рту ветку с листьями, рядом стоит детёныш.',
};

export function withImageDescriptions(html) {
  return html.replace(/<figure\b[^>]*class=["']article-(?:media|carousel-slide)["'][^>]*>[\s\S]*?<\/figure>/gi, figure =>
    figure.replace(/<img\b[^>]*>/gi, tag => {
      const source = tag.match(/\bsrc=["']([^"']+)["']/i)?.[1].replace(/^(?:\.\.\/|\.\/|\/)+/, '');
      const description = imageDescriptions[source];
      if (!description || !/\balt=(["'])\s*\1/i.test(tag)) return tag;
      return tag.replace(/\balt=(["'])\s*\1/i, () => `alt="${escape(description)}"`);
    }));
}

export function withMetadata(html, {title, description, path, image = '/assets/icon-512.png', type = 'website', noindex = false}) {
  const imageUrl = new URL(image, origin + '/').href;
  const canonical = new URL(path, origin).href;
  html = html.replace(/\b(catalog|article-navigation|script|latest)\.js\?v=[^"'\s]+/g, (_,name) => `${name}.js?v=${name === 'catalog' ? '20261211-portrait1' : name === 'script' ? '20261210-sheet' : name === 'latest' || name === 'article-navigation' ? '20261211-motion2' : '20261207-fixes3'}`);
  html = html.replace(/<title\b[^>]*>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta\b(?=[^>]*(?:name|property)\s*=\s*["'](?:description|robots|og:[^"']+|twitter:[^"']+)["'])[^>]*>\s*/gi, '')
    .replace(/<link\b(?=[^>]*rel\s*=\s*["'](?:canonical|icon|shortcut icon)["'])[^>]*>\s*/gi, '');
  const head = [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}">`,
    `<link rel="canonical" href="${escape(canonical)}">`,
    '<link rel="icon" href="/favicon.ico" type="image/x-icon">',
    ...(noindex ? ['<meta name="robots" content="noindex, nofollow">'] : []),
    ...Object.entries({'og:title':title, 'og:description':description, 'og:url':canonical, 'og:image':imageUrl, 'og:type':type, 'og:locale':'ru_RU', 'og:site_name':'Детская страница'})
      .map(([name,value]) => `<meta property="${name}" content="${escape(value)}">`),
  ].join('\n');
  return html.replace(/(<head\b[^>]*>)([\s\S]*?)(<\/head>)/i, (_, start, body, end) =>
    start + body.replace(/^[ \t]+$/gm, '').trimEnd() + '\n' + head + '\n' + end);
}

const safeGamePath = value => /^assets\/games\/[a-z0-9-]+(?:\.html)?$/.test(value || '') ? '/' + value.replace(/\.html$/, '') : '';
const materialPath = item => item.type === 'game' ? safeGamePath(item.gameUrl) : item.id === 'handwashing' ? '/handwashing' : /^[a-z0-9-]+$/.test(item.slug || '') ? `/read/${item.slug}` : '';

export function withHomeMetadata(html) {
  html = html.replace(/styles\.css\?v=[^"'\s]+/g,'styles.css?v=20261210-sheet');
  html = html.replace(/(<div\b[^>]*class="hero-visual")([^>]*>)/i, (_, start, end) => start + (end.includes('data-nosnippet') ? end : ' data-nosnippet' + end));
  html = html.replace(/(<dialog\b[^>]*id="install-screen"[^>]*>[\s\S]*?<div\b[^>]*class="info-scroll")([^>]*>)/i, (_, start, end) => start + (end.includes('data-nosnippet') ? end : ' data-nosnippet' + end));
  return withMetadata(html, {title:'Детская страница — сказки, игры и мультфильмы для детей', description:'Сказки, игры, мультфильмы и познавательные статьи для детей. Выбирайте материалы по возрасту и проводите время вместе.', path:'/'});
}

const coverFor = (item, items) => item.image || (item.type === 'playlist' ? items.find(candidate => candidate.id === item.episodeIds?.[0])?.image : item.type === 'cartoon' ? item.episodes?.[0]?.image : '') || '';
function safeImage(value) {
  if (/^assets\/[a-zA-Z0-9/_.,-]+$/.test(value) && !value.split('/').includes('..')) return '/' + value;
  try {const url = new URL(value);if (url.protocol === 'https:' && !url.username && !url.password) return url.href;} catch {}
  return '';
}

export function withInitialCards(html, items, allItems = items) {
  const cards = [...items].filter(item => item.status === 'published' && item.type !== 'story' && materialPath(item))
    .sort((a,b) => Number(Boolean(b.pinOrder))-Number(Boolean(a.pinOrder)) || Date.parse(b.publishedAt)-Date.parse(a.publishedAt))
    .map(item => {
      const image = safeImage(coverFor(item,allItems));
      const visual = image ? `<img src="${escape(image)}" alt="" loading="lazy" decoding="async">` : 'Ожидается изображение';
      return `<article class="catalog-card"><a href="${escape(materialPath(item))}"><div class="catalog-image">${visual}</div><h2>${escape(item.title)}</h2><p>${escape(item.description || '')}</p></a></article>`;
    }).join('');
  const grid = /(<div\b[^>]*id=["']catalog-grid["'][^>]*>)[\s\S]*?(<\/div>\s*<div\b[^>]*id=["']catalog-empty["'])/i;
  if (!grid.test(html)) throw new Error('В шаблоне каталога не найден список материалов.');
  return html.replace(grid, (_,start,end) => start + cards + end)
    .replace(/<div\b[^>]*id=["']catalog-empty["'][^>]*>/i, tag => {
      const clean = tag.replace(/\s+hidden(?:=["'][^"']*["'])?/i, '');
      return cards ? clean.replace(/>$/, ' hidden>') : clean;
    });
}

export async function writeSeo(dist, items, {skipPaths = [], newYearPage} = {}) {
  const skipped = new Set(skipPaths);
  const published = items.filter(item => item.status === 'published' && item.type !== 'story');
  const urls = new Set(['/']);
  const home = join(dist, 'index.html');
  let homeHtml = await readFile(home, 'utf8');
  homeHtml = homeHtml.replace(/\/catalog\?age=0-3/g, '/ages/0-3').replace(/\/catalog\?age=4-12/g, '/ages/4-12').replace(/\/catalog\?age=13%2B/gi, '/ages/teens');
  await writeFile(home, withHomeMetadata(homeHtml));
  const catalogFile = join(dist, 'catalog.html');
  const catalog = withCatalogRecovery(await readFile(catalogFile, 'utf8'));
  await writeFile(catalogFile, withMetadata(catalog, {title:'Каталог материалов — Детская страница', description:'Разделы, игры, сказки и занятия для детей разных возрастов.', path:'/catalog', noindex:true}));
  for (const [folder, entries] of [['sections',sections], ['ages',ages]]) {
    await mkdir(join(dist, folder), {recursive:true});
    for (const [key,label] of Object.entries(entries)) {
      const seasonal = folder === 'sections' && key === 'new_year';
      if (seasonal && !newYearPage) continue;
      const path = `/${folder}/${key}`;
      let html = catalog.replace(/<base\b[^>]*>/gi, '').replace(/<head\b[^>]*>/i, '$&<base href="/">');
      html = html.replace(/(<h1\b[^>]*id=["']catalog-title["'][^>]*>)[\s\S]*?(<\/h1>)/i, `$1${escape(label)}$2`);
      const chosen = published.filter(item => folder === 'sections' ? item.category === key : !item.ages?.length || item.ages.includes(key === 'teens' ? '13+' : key));
      html = withInitialCards(html, chosen, published);
      html = withMetadata(html, {title:`${label} — Детская страница`, description:`${label}: игры, статьи, видео и занятия для детей и родителей. Выбирайте материалы в этой подборке.`, path, noindex:seasonal});
      await writeFile(seasonal ? newYearPage : join(dist, folder, key + '.html'), html);
      if (!seasonal) urls.add(path);
    }
  }
  const titleCounts = new Map(), descriptionCounts = new Map();
  const types = {article:'Статья', video:'Видео', audio:'Аудио', game:'Игра', playlist:'Плейлист', cartoon:'Мультфильм'};
  for (const item of published) {
    const path = materialPath(item);
    if (!path) continue;
    const baseTitle = `${item.title} — ${types[item.type] || 'Материал'}`;
    const number = (titleCounts.get(baseTitle) || 0) + 1;
    titleCounts.set(baseTitle, number);
    const title = `${baseTitle}${number > 1 ? ` № ${number}` : ''} — Детская страница`;
    const rawDescription = item.description || `${types[item.type] || 'Материал'} «${item.title}» на Детской странице.`;
    const descriptionNumber = (descriptionCounts.get(rawDescription) || 0) + 1;
    descriptionCounts.set(rawDescription, descriptionNumber);
    const description = rawDescription + (descriptionNumber > 1 ? ` Материал «${item.title}», № ${descriptionNumber}.` : '');
    const paths = [path, ...(item.type === 'cartoon' ? [`/watch/${item.slug}`] : [])];
    for (const current of paths) {
      const filename = current.slice(1) + '.html';
      if (!skipped.has(filename)) {
        const file = join(dist, filename);
        let html;
        try { html = await readFile(file, 'utf8'); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
        const watch = current.startsWith('/watch/');
        html = withMetadata(html, {title:watch ? `Смотреть: ${title}` : title, description:watch ? `Смотрите мультфильм. ${description}` : description, path:current, image:safeImage(coverFor(item,published)) || '/assets/icon-512.png', type:item.type === 'article' ? 'article' : 'website'});
        // Для обложки описываем её назначение; смысл неизвестных иллюстраций не придумываем.
        html = html.replace(/<img\b[^>]*>/gi, tag => /\balt\s*=/.test(tag) ? tag : tag.replace(/>$/, ' alt="">'));
        html = html.replace(/(<img\b[^>]*class="article-photo[^>]*\balt=")("[^>]*>)/g, (_, before, after) => before + escape(item.imageAlt || `Обложка: ${item.title}`) + after);
        html = withImageDescriptions(html);
        await writeFile(file, html);
      }
      urls.add(current);
    }
  }
  // Служебные переходы по прежним адресам остаются доступны, но не индексируются.
  async function markRedirects(directory) {
    for (const entry of await readdir(directory, {withFileTypes:true})) {
      if (entry.name === 'admin') continue;
      const file = join(directory, entry.name);
      if (entry.isDirectory()) await markRedirects(file);
      else if (entry.name.endsWith('.html') && !skipped.has(relative(dist, file).replaceAll('\\', '/'))) {
        const html = await readFile(file, 'utf8');
        if (/http-equiv=["']refresh["']/i.test(html) && !/name=["']robots["']/i.test(html)) {
          await writeFile(file, html.replace(/<\/head>/i, '<meta name="robots" content="noindex, follow"></head>'));
        }
      }
    }
  }
  await markRedirects(dist);
  const locations = [...urls].sort().map(path => `<url><loc>${escape(origin + path)}</loc></url>`).join('\n');
  await writeFile(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locations}\n</urlset>\n`);
  await writeFile(join(dist, 'robots.txt'), `User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /404\nDisallow: /error\nDisallow: /sw.js\nSitemap: ${origin}/sitemap.xml\n`);
  return [...urls];
}
