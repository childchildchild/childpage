import {createServer, request} from 'node:http';
import {isNewYearRoute} from './content/seasonal.mjs';
import {createReadStream} from 'node:fs';
import {access, cp, mkdir, readFile, rm, stat, writeFile} from 'node:fs/promises';
import {dirname, extname, join, relative, resolve, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';

const root = dirname(fileURLToPath(import.meta.url));
export const previewPort = 4174;
const exists = path => access(path).then(() => true, () => false);
const json = (file, value) => writeFile(file, JSON.stringify(value, null, 2) + '\n');

// Inherit OS settings only; never inherit production credentials or configuration.
function workerEnv(dataDir) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(path|systemroot|windir|temp|tmp|home|userprofile|localappdata|appdata)$/i.test(key)));
  return {...env, KIDSPAGE_DATA_DIR: dataDir, CONTENT_FILE: join(dataDir, 'content.json'),
    ADMIN_USER_ONE: 'localadmin', ADMIN_PASSWORD_ONE: 'LocalPreview2026!',
    ADMIN_SESSION_SECRET: randomBytes(48).toString('hex')};
}

async function runNode(args, options) {
  const child = spawn(process.execPath, args, {...options, stdio: 'inherit', windowsHide: true});
  const [code] = await once(child, 'exit');
  if (code !== 0) throw new Error(`Локальная сборка завершилась с кодом ${code}.`);
}

export async function preparePreview({projectRoot = root, dataRoot = join(root, 'local-data'), refresh = false} = {}) {
  const input = join(dataRoot, 'content.json');
  if (!await exists(input)) throw new Error('Нет local-data/content.json. Сначала скопируйте данные с сервера.');
  const incoming = JSON.parse(await readFile(input, 'utf8'));
  if (incoming.version !== 1 || !Array.isArray(incoming.items)) throw new Error('Некорректный local-data/content.json.');
  const app = join(dataRoot, 'runtime', 'app'), data = join(dataRoot, 'runtime', 'data');
  await mkdir(data, {recursive: true});
  const importUploads = refresh || !await exists(join(data, 'content.json'));
  // Validate the exact target before replacing the generated app on Windows.
  if (relative(resolve(dataRoot), resolve(app)) !== join('runtime', 'app')) throw new Error('Invalid local preview app path.');
  await rm(app, {recursive:true, force:true});
  // Use fresh code on every start, but retain local edits unless --refresh is supplied.
  for (const directory of ['dist', 'content', 'api', 'selfhost']) {
    await cp(join(projectRoot, directory), join(app, directory), {recursive: true, dereference: true,
      filter: file => !/^(?:admin\.env|users\.json|\.env(?:\..*)?)$/i.test(file.split(/[\\/]/).at(-1))});
  }
  await cp(join(projectRoot, 'build.mjs'), join(app, 'build.mjs'));
  await cp(join(projectRoot, 'package.json'), join(app, 'package.json'));
  // Copy a strict allowlist, never users.json, environment files or sessions.
  for (const name of ['content.json', 'revisions.json', 'activity.jsonl']) {
    if (refresh || !await exists(join(data, name))) {
      if (await exists(join(dataRoot, name))) await cp(join(dataRoot, name), join(data, name));
      else if (name === 'activity.jsonl') await writeFile(join(data, name), '');
      else if (name === 'revisions.json') await json(join(data, name), {});
    }
  }
  if (importUploads && await exists(join(dataRoot, 'assets', 'uploads'))) {
    await cp(join(dataRoot, 'assets', 'uploads'), join(data, 'assets', 'uploads'), {recursive: true});
  }
  const content = JSON.parse(await readFile(join(data, 'content.json'), 'utf8'));
  const mediaPaths = new Set();
  function collectMedia(value) {
    if (typeof value === 'string') {
      for (const match of value.matchAll(/assets\/[A-Za-z0-9_./-]+/g)) mediaPaths.add(match[0]);
    } else if (value && typeof value === 'object') Object.values(value).forEach(collectMedia);
  }
  collectMedia(content);
  const missingMedia = [];
  for (const path of mediaPaths) {
    const file = join(path.startsWith('assets/uploads/') ? data : join(app, 'dist'), path);
    if (!await exists(file) && !await exists(file + '.html')) missingMedia.push(path);
  }
  await json(join(dataRoot, 'missing-media.json'), missingMedia);
  // Replace production URLs with local paths, and neutralize other remote resources.
  const replacementFile = join(dataRoot, 'external-resources.json');
  const replacements = new Set(!refresh && await exists(replacementFile) ? JSON.parse(await readFile(replacementFile, 'utf8')) : []);
  function localize(value, field = '') {
    if (Array.isArray(value)) return value.map(item => localize(item, field));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localize(item, key)]));
    if (typeof value !== 'string') return value;
    return value.replace(/(?:https?:)?\/\/[^\s<>"'\)]+/g, raw => {
      let url;
      try { url = new URL(raw.startsWith('//') ? 'https:' + raw : raw); } catch { return ''; }
      if (['kidspage.ru', 'www.kidspage.ru', 'admin.kidspage.ru'].includes(url.hostname)) {
        return (field !== 'href' && url.pathname.startsWith('/assets/') ? url.pathname.slice(1) : url.pathname) + url.search + url.hash;
      }
      replacements.add(raw);
      return field === 'href' ? '/' : 'assets/optimized/flower_find.png.webp';
    });
  }
  await json(join(data, 'content.json'), localize(content));
  await json(join(data, 'revisions.json'), localize(JSON.parse(await readFile(join(data, 'revisions.json'), 'utf8'))));
  // Always seed artificial data; production analytics is never read or imported.
  const demo = {demonstration:true, days: {}, devices: {}, startedAt: new Date(Date.now() - 29 * 86400000).toISOString(), siteAnalyticsStartedAt: new Date(Date.now() - 29 * 86400000).toISOString()};
  for (let offset = 0; offset < 30; offset++) {
    const day = new Date(Date.now() + 10800000 - offset * 86400000).toISOString().slice(0, 10);
    demo.days[day] = Object.fromEntries(content.items.filter(item => item.status === 'published').map((item, index) => [item.id, {
      views: 10 + (index * 7 + offset * 3) % 80,
      videoStarts: ['video', 'cartoon', 'playlist', 'story'].includes(item.type) ? 3 + (index + offset) % 12 : 0,
      storyClicks: item.type === 'story' && item.linkedId ? 2 + offset % 5 : 0,
    }]));
    for (const [index,item] of content.items.entries()) {
      const counts=demo.days[day][item.id];if(!counts)continue;
      for (const block of item.bodyBlocks||[]) {
        if(!['poll','quiz'].includes(block.type)||!block.options?.length)continue;
        const total=Math.max(1,Math.floor(counts.views/3)),weights=block.options.map((option,optionIndex)=>1+(index+offset+optionIndex)%5),weightTotal=weights.reduce((sum,value)=>sum+value,0);
        const votes=weights.map(value=>Math.floor(total*value/weightTotal));votes[0]+=total-votes.reduce((sum,value)=>sum+value,0);
        const options=Object.fromEntries(block.options.map((option,optionIndex)=>[option.id,votes[optionIndex]]));
        counts.interactions||={};counts.interactions[block.id]={total,correct:block.type==='quiz'?options[block.correctOptionId]||0:0,options};
      }
    }
    const pageTotal=Object.values(demo.days[day]).reduce((sum,counts)=>sum+counts.views,20),mobile=Math.floor(pageTotal*.6),desktop=Math.floor(pageTotal*.3),tablet=Math.floor(pageTotal*.09);
    demo.devices[day] = {
      'mobile:Android:Chrome':{type:'mobile',os:'Android',browser:'Chrome',count:mobile},
      'desktop:Windows:Chrome':{type:'desktop',os:'Windows',browser:'Chrome',count:desktop},
      'tablet:iPadOS:Safari':{type:'tablet',os:'iPadOS',browser:'Safari',count:tablet},
      'other:Other:Other':{type:'other',os:'Other',browser:'Other',count:pageTotal-mobile-desktop-tablet},
    };
  }
  await json(join(data, 'analytics.json'), demo);
  await json(replacementFile, [...replacements]);
  console.log(`Отсутствующих медиа: ${missingMedia.length}; внешних ссылок и ресурсов заменено: ${replacements.size}. Списки — в local-data.`);
  const env = workerEnv(data);
  // The API invokes build.mjs after saves; carry the guard into those children too.
  env.NODE_OPTIONS = '--import=' + pathToFileURL(join(app, 'selfhost', 'local-network-guard.mjs')).href;
  await runNode(['--import', pathToFileURL(join(app, 'selfhost', 'local-network-guard.mjs')).href, join(app, 'build.mjs')], {cwd: app, env});
  return {app, data, env, dataRoot};
}

const csp = "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-src 'self' blob:; worker-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.avif':'image/avif','.svg':'image/svg+xml','.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.wav':'audio/wav','.woff':'font/woff','.woff2':'font/woff2'};
const browserGuard = `(() => {
  const local = value => { try { const u = new URL(value, location.href); return u.origin === location.origin || ['blob:', 'data:'].includes(u.protocol); } catch { return false; } };
  const sanitize = root => {
    for (const node of root.querySelectorAll('a[href],form[action]')) {
      const attr = node.tagName === 'FORM' ? 'action' : 'href';
      if (!local(node.getAttribute(attr))) node.setAttribute(attr, '#');
    }
  };
  new MutationObserver(() => sanitize(document)).observe(document.documentElement, {childList:true, subtree:true, attributes:true, attributeFilter:['href','action']});
  addEventListener('DOMContentLoaded', () => sanitize(document));
  const open = window.open; window.open = (url, ...args) => local(url) ? open.call(window, url, ...args) : null;
})();`;

export function createPreviewServer({app, data}, backendPort) {
  const withLocalGuard = html => html.replace(/<head([^>]*)>/i, '<head$1><script src="/__local/guard.js"></script>');
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      if (req.headers.host !== `127.0.0.1:${previewPort}` && req.headers.host !== `localhost:${previewPort}`) { res.writeHead(403); res.end(); return; }
      const url = new URL(req.url, `http://127.0.0.1:${previewPort}`);
      if (url.pathname === '/__local/guard.js') { res.setHeader('Content-Type', types['.js']); res.end(browserGuard); return; }
      if (url.pathname === '/sw.js') { res.writeHead(404); res.end(); return; }
      const seasonalPage = isNewYearRoute(url);
      if (url.pathname === '/api/admin' || seasonalPage) {
        if (url.searchParams.get('action') === 'image-source') { res.writeHead(403, {'Content-Type': types['.json']}); res.end(JSON.stringify({error:'Загрузка внешних фото отключена в локальной копии.'})); return; }
        const proxy = request({hostname:'127.0.0.1', port:backendPort, path:req.url, method:req.method, headers:{...req.headers, host:req.headers.host}}, upstream => {
          const headers = {...upstream.headers};
          if (headers['set-cookie']) headers['set-cookie'] = headers['set-cookie'].map(value => value.replace(/; Secure/gi, ''));
          if (seasonalPage && req.method === 'GET' && headers['content-type']?.startsWith('text/html')) {
            delete headers['content-length'];
            upstream.setEncoding('utf8');
            let html = '';
            upstream.on('data', chunk => { html += chunk; });
            upstream.on('end', () => {
              res.writeHead(upstream.statusCode, headers);
              res.end(withLocalGuard(html));
            });
            upstream.on('error', () => res.destroy());
          } else {
            res.writeHead(upstream.statusCode, headers);
            upstream.pipe(res);
          }
        });
        proxy.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end('Локальный API недоступен.'); });
        req.pipe(proxy); return;
      }
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === '/__local/missing') pathname = '/assets/optimized/flower_find.png.webp';
      const uploads = pathname.startsWith('/assets/uploads/');
      const base = uploads ? join(data, 'assets', 'uploads') : join(app, 'dist');
      let file = resolve(base, uploads ? pathname.slice('/assets/uploads/'.length) : '.' + pathname);
      const within = relative(base, file);
      if (within.startsWith('..' + sep) || within === '..' || resolve(file) === resolve(base) && uploads) { res.writeHead(403); res.end(); return; }
      if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
      if (!await exists(file) && !extname(file)) file += '.html';
      if (!await exists(file)) {
        if (/\.(png|jpe?g|webp|gif|avif|svg)$/i.test(pathname)) file = join(app, 'dist', 'assets', 'optimized', 'flower_find.png.webp');
        else { res.writeHead(404); res.end('Файл отсутствует в локальной копии.'); return; }
      }
      res.setHeader('Content-Type', types[extname(file).toLowerCase()] || 'application/octet-stream');
      if (extname(file) === '.html') {
        const html = await readFile(file, 'utf8');
        res.end(withLocalGuard(html)); return;
      }
      const info = await stat(file);
      const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
      if (range) {
        const start = Number(range[1]), end = range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
        if (start > end || start >= info.size) { res.writeHead(416, {'Content-Range':`bytes */${info.size}`}); res.end(); return; }
        res.writeHead(206, {'Content-Range':`bytes ${start}-${end}/${info.size}`, 'Content-Length':end-start+1, 'Accept-Ranges':'bytes'});
        createReadStream(file, {start, end}).pipe(res);
      } else {
        res.setHeader('Content-Length', info.size); res.setHeader('Accept-Ranges', 'bytes'); createReadStream(file).pipe(res);
      }
    } catch { if (!res.headersSent) res.writeHead(500); res.end('Ошибка локального предпросмотра.'); }
  });
}

export async function startPreview(options = {}) {
  const prepared = await preparePreview(options);
  const reservation = createServer();
  reservation.listen(0, '127.0.0.1'); await once(reservation, 'listening');
  const backendPort = reservation.address().port;
  await new Promise(done => reservation.close(done));
  const worker = spawn(process.execPath, ['--import', pathToFileURL(join(prepared.app, 'selfhost', 'local-network-guard.mjs')).href, join(prepared.app, 'selfhost', 'server.mjs')], {
    cwd:prepared.app, env:{...prepared.env, PORT:String(backendPort)}, stdio:['ignore','pipe','inherit'], windowsHide:true,
  });
  const server = createPreviewServer(prepared, backendPort);
  try {
    await new Promise((done, reject) => {
      const timer = setTimeout(() => reject(new Error('Локальный API не запустился.')), 15000);
      worker.stdout.on('data', chunk => { if (chunk.toString().includes('Admin API listening')) { clearTimeout(timer); done(); } });
      worker.once('exit', () => { clearTimeout(timer); reject(new Error('Локальный API завершился.')); });
      worker.once('error', error => { clearTimeout(timer); reject(error); });
    });
    server.listen(previewPort, '127.0.0.1'); await once(server, 'listening');
  } catch (error) { worker.kill(); throw error; }
  const stop = () => { worker.kill(); server.close(); };
  process.once('exit', () => worker.kill());
  process.once('SIGINT', () => { stop(); process.exit(0); });
  process.once('SIGTERM', () => { stop(); process.exit(0); });
  worker.once('exit', () => server.close());
  console.log(`Сайт: http://127.0.0.1:${previewPort}/\nАдминка: http://127.0.0.1:${previewPort}/admin/\nТолько локальные данные. Статистика тестовая. Для остановки: Ctrl+C.`);
  return {server, worker, ...prepared};
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  startPreview({refresh:process.argv.includes('--refresh')}).catch(error => { console.error(error.message); process.exitCode = 1; });
}
