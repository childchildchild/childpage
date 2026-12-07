// Изолированная сборка и проверки браузером. Без снимков экрана и рабочих данных.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile, writeFile, mkdir, readdir, copyFile, mkdtemp} from 'node:fs/promises';
import {resolve, join, relative, dirname, extname, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const options = Object.fromEntries(process.argv.slice(2).map(value => value.replace(/^--/, '').split(/=(.*)/s).slice(0, 2)));
const run = promisify(execFile);
const qa = join(root, '.qa');
const games = [['words','Собери слово'],['puzzles','Зверо-пазлы'],['balloons','Лопай шарики'],['bird','Птичка-летунья'],['blocks','Блок Бласт'],['memory','Найди пару'],['tower','Собирай столб']];
await mkdir(qa, {recursive:true});
const work = await mkdtemp(join(qa, 'public-check-'));
const copied = new Set();
async function copyCode(name) {
  if (copied.has(name)) return;
  assert.ok(/\.(?:mjs|js)$/.test(name));
  const source = resolve(root, name);
  assert.ok(source.startsWith(root + sep));
  copied.add(name);
  const code = await readFile(source, 'utf8');
  const target = join(work, name);
  await mkdir(dirname(target), {recursive:true});
  await writeFile(target, code);
  const imports = [...code.matchAll(/\b(?:import|export)\s+(?:[^;'"\n]*?\s+from\s*)?['"](\.[^'"]+)['"]/g), ...code.matchAll(/\bimport\(\s*['"](\.[^'"]+)['"]/g)];
  for (const match of imports) await copyCode(relative(root, resolve(dirname(source), match[1])));
}
await copyCode('build.mjs');
await copyCode('content/text-palette.mjs');
await copyCode('content/tag-suggestions.mjs');
await mkdir(join(work, 'dist/assets/games'), {recursive:true});
for (const entry of await readdir(join(root, 'dist'), {withFileTypes:true})) {
  if (entry.isFile() && /\.(?:html|css|js)$/.test(entry.name) && entry.name !== 'content-data.js') {
    await copyFile(join(root, 'dist', entry.name), join(work, 'dist', entry.name));
  }
}
for (const [id] of games) await copyFile(join(root, 'dist/assets/games', id+'.html'), join(work, 'dist/assets/games', id+'.html'));
await writeFile(join(work, 'package.json'), '{"type":"module"}');
await writeFile(join(work, 'content/optimized-images.json'), '{}');
const fixture = {version:1, items:[
  {id:'check-article',slug:'proverka-stati',type:'article',status:'published',title:'Проверочная статья',description:'Материал для проверки сборки.',bodyBlocks:[{type:'paragraph',runs:[{text:'Тестовый текст.'}]},{type:'image',src:'assets/optimized/uploads--1795321356032-tuxq3ntz.webp',alt:''}],image:'assets/optimized/space.webp',imageAlt:'Ракета',ages:['4-12'],category:'space',publishedAt:'2026-12-01T10:00:00Z'},
  {id:'check-draft',slug:'skrytyj-material',type:'article',status:'draft',title:'Закрытый тестовый черновик',description:'Не должен попасть в публичную выдачу.',body:'Закрытый тестовый текст.'},
  {id:'check-scheduled',slug:'budushchij-material',type:'article',status:'scheduled',title:'Запланированный тестовый материал',description:'Не должен попасть в публичную выдачу.',body:'Тестовый текст.',scheduledAt:'2099-12-01T10:00:00Z'},
  {id:'check-trashed',slug:'udalennyj-material',type:'article',status:'trashed',title:'Тестовый материал в корзине',description:'Не должен попасть в публичную выдачу.',body:'Тестовый текст.',previousStatus:'published',deletedAt:'2026-12-01T10:00:00Z'},
  {id:'check-story',slug:'testovaya-storis',type:'story',status:'published',title:'Тестовая сторис',description:'Проверочная подпись.',image:'assets/optimized/space.webp',publishedAt:'2026-12-01T10:00:00Z'},
  ...games.map(([id,title]) => ({id,slug:id,type:'game',status:'published',title,description:`Проверочная игра «${title}».`,gameUrl:`assets/games/${id}`,image:'assets/optimized/games.webp',ages:['4-12'],category:'games',publishedAt:'2026-12-01T10:00:00Z'})),
]};
await writeFile(join(work, 'content/content.json'), JSON.stringify(fixture));
const buildEnv = {PATH:process.env.PATH, SystemRoot:process.env.SystemRoot, CONTENT_FILE:join(work,'content/content.json')};
await run(process.execPath, ['build.mjs'], {cwd:work, env:buildEnv, timeout:30000});
const snapshot = await readFile(join(work,'dist/sections/games.html'),'utf8');
await run(process.execPath, ['build.mjs'], {cwd:work, env:buildEnv, timeout:30000});
assert.equal(await readFile(join(work,'dist/sections/games.html'),'utf8'), snapshot, 'Повторная сборка изменила страницу');
const sitemap = await readFile(join(work,'dist/sitemap.xml'),'utf8');
assert.ok(sitemap.includes('/assets/games/puzzles'));
assert.ok(!sitemap.includes('skrytyj-material'));
const publicData = await readFile(join(work,'dist/content-data.js'),'utf8');
assert.ok(!publicData.includes('check-draft'));
assert.ok(!publicData.includes('check-scheduled'));
assert.ok(!publicData.includes('check-trashed'));
const puzzle = await readFile(join(work,'dist/assets/games/puzzles.html'),'utf8');
assert.ok(puzzle.includes('property="og:title"'));
assert.ok(puzzle.includes('name="description"'));
assert.ok((await readFile(join(work,'dist/read/proverka-stati.html'),'utf8')).includes('alt="Овчарка стоит'));
const unpublished = structuredClone(fixture);
unpublished.items.find(item=>item.id==='check-article').status='draft';
await writeFile(join(work,'content/content.json'),JSON.stringify(unpublished));
await run(process.execPath,['build.mjs'],{cwd:work,env:buildEnv,timeout:30000});
await assert.rejects(readFile(join(work,'dist/read/proverka-stati.html')), {code:'ENOENT'});
assert.ok(!(await readFile(join(work,'dist/sitemap.xml'),'utf8')).includes('/read/proverka-stati'));
assert.ok(!(await readFile(join(work,'dist/sections/space.html'),'utf8')).includes('href="/read/proverka-stati"'));
assert.ok(!(await readFile(join(work,'dist/content-data.js'),'utf8')).includes('check-article'));
await writeFile(join(work,'content/content.json'),JSON.stringify(fixture));
await run(process.execPath,['build.mjs'],{cwd:work,env:buildEnv,timeout:30000});
assert.ok((await readFile(join(work,'dist/read/proverka-stati.html'),'utf8')).includes('Проверочная статья'));
const results = ['Четыре полные сборки на искусственных материалах прошли; повторная сборка даёт одинаковую страницу.', 'Черновик, расписание и корзина исключены из публичных данных; метаданные «Пазлов» создаются в изолированной копии.', 'Снятие публикации удаляет статью, ссылку подборки и адрес карты; повторная публикация возвращает страницу.'];

const contentTypes = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.ico':'image/x-icon','.webmanifest':'application/manifest+json'};
const server = createServer(async (req,res) => {
  try {
    const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    if (path === '/api/admin') {res.writeHead(200, {'Content-Type':'application/json'});res.end('{"ok":true}');return;}
    const forced = path === '/__check-error';
    const name = forced ? 'error.html' : path === '/' ? 'index.html' : path.slice(1) + (extname(path) ? '' : '.html');
    const file = resolve(work,'dist',name);
    assert.ok(file.startsWith(join(work,'dist') + sep));
    let bytes, status = forced ? 500 : 200;
    try {bytes=await readFile(file);} catch (error) {
      if (error.code !== 'ENOENT') throw error;
      if (path.startsWith('/assets/') && !path.startsWith('/assets/uploads/')) {
        const asset = resolve(root,'dist','.'+path);
        assert.ok(asset.startsWith(join(root,'dist/assets') + sep));
        bytes = await readFile(asset);
      } else {
        bytes = await readFile(join(work,'dist/404.html'));
        status = 404;
      }
    }
    res.writeHead(status, {'Content-Type':contentTypes[extname(name)] || 'application/octet-stream'});
    res.end(bytes);
  } catch {res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const address = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  const moduleName = options['playwright-module'] || 'playwright';
  const {chromium} = await import(moduleName.startsWith('file:') || moduleName === 'playwright' ? moduleName : pathToFileURL(resolve(moduleName)).href);
  browser = await chromium.launch({headless:true, ...(options.browser ? {executablePath:options.browser} : {})});
  const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  const errors = [], external = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === address || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    external.push(url.hostname);
    return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  for (const path of ['/', '/sections/games', '/sections/space', '/ages/0-3', '/ages/4-12', '/ages/teens', '/catalog?age=4-12', '/catalog?category=games', '/read/proverka-stati', '/404.html', '/error.html']) {
    const response = await page.goto(address+path,{waitUntil:'networkidle'});
    assert.equal(response.status(),200,path);
    await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-catalog-pending'));
    assert.equal(await page.locator('h1').count(),1,path);
    assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(),path.includes('404')||path.includes('error')?1:0,path);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true,path);
  }
  results.push('Браузер: главная, новые подборки, прежние адреса каталога, статья и ошибки открываются; один h1, нет горизонтального переполнения.');
  const noJs = await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block',viewport:{width:390,height:844}});
  await noJs.route('**/*',route=>new URL(route.request().url()).origin===address ? route.continue() : route.abort());
  const fallback = await noJs.newPage();
  await fallback.goto(address+'/sections/games');
  assert.equal(await fallback.locator('#catalog-grid .catalog-card').count(),games.length);
  assert.equal(await fallback.locator('#catalog-grid').isVisible(),true);
  await fallback.goto(address+'/sections/space');
  assert.equal(await fallback.locator('#catalog-grid .catalog-card').count(),1);
  await fallback.locator('#catalog-grid a').click();
  assert.equal(new URL(fallback.url()).pathname,'/read/proverka-stati');
  await fallback.goto(address+'/sections/medicine');
  assert.equal(await fallback.locator('#catalog-empty').isVisible(),true);
  await noJs.close();
  results.push('Без JavaScript: карточки разделов видны, статья открывается по ссылке, пустой раздел имеет сообщение.');
  for (const blocked of ['catalog.js','content-data.js','card-badges.js']) {
    const degraded=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}});
    const degradedErrors=[];
    await degraded.route('**/*',route=> {
      const url=new URL(route.request().url());
      if (url.origin!==address || url.pathname==='/'+blocked) return route.abort();
      return route.continue();
    });
    const degradedPage=await degraded.newPage();
    degradedPage.on('pageerror',error=>degradedErrors.push(error.message));
    await degradedPage.goto(address+'/sections/space',{waitUntil:'domcontentloaded'});
    await degradedPage.waitForFunction(()=>!document.documentElement.hasAttribute('data-catalog-pending'),{},{timeout:4500});
    assert.equal(await degradedPage.locator('.catalog-page').isVisible(),true,blocked);
    assert.equal(await degradedPage.locator('#catalog-grid .catalog-card').count(),1,blocked);
    assert.deepEqual(degradedErrors,[],blocked);
    await degradedPage.locator('#catalog-grid a').click();
    await degradedPage.waitForURL(address+'/read/proverka-stati');
    await degradedPage.goBack({waitUntil:'domcontentloaded'});
    await degradedPage.waitForFunction(()=>!document.documentElement.hasAttribute('data-catalog-pending'),{},{timeout:4500});
    assert.equal(await degradedPage.locator('#catalog-grid .catalog-card').count(),1,`Возврат назад: ${blocked}`);
    if (blocked==='card-badges.js') {
      await degradedPage.goto(address+'/',{waitUntil:'networkidle'});
      assert.ok(await degradedPage.locator('.latest-card').count()>0,'Главная без значков');
      assert.deepEqual(degradedErrors,[],blocked);
    }
    await degraded.close();
  }
  results.push('При отказе catalog.js, content-data.js или card-badges.js подборка остаётся видимой, карточки и переход к статье работают.');
  const stalled=await browser.newContext({serviceWorkers:'block'});
  let releaseCatalog;
  const catalogBarrier=new Promise(done=>{releaseCatalog=done});
  await stalled.route('**/*',async route=> {
    const url=new URL(route.request().url());
    if (url.origin!==address) return route.abort();
    if (url.pathname==='/catalog.js') await catalogBarrier;
    return route.continue();
  });
  try {
    const stalledPage=await stalled.newPage();
    await stalledPage.goto(address+'/sections/space',{waitUntil:'commit'});
    await stalledPage.locator('#catalog-grid').waitFor({state:'attached'});
    await stalledPage.waitForFunction(()=>!document.documentElement.hasAttribute('data-catalog-pending'),{},{timeout:4500});
    assert.equal(await stalledPage.locator('.catalog-page').isVisible(),true);
    assert.equal(await stalledPage.locator('#catalog-grid .catalog-card').count(),1);
    releaseCatalog();
    await stalledPage.locator('#catalog-grid a').click();
    await stalledPage.waitForURL(address+'/read/proverka-stati');
  } finally {releaseCatalog();await stalled.close();}
  results.push('Зависшая загрузка catalog.js не блокирует готовую страницу; возврат назад и главная без значков также проверены.');
  const interrupted=await browser.newContext({serviceWorkers:'block'});
  await interrupted.route('**/*',route=> {
    const url=new URL(route.request().url());
    if (url.origin!==address) return route.abort();
    if (url.pathname==='/card-badges.js') return route.fulfill({contentType:'text/javascript',body:'window.childpageCardBadges={decorate(){throw new Error("Проверочный сбой оформления")}};'});
    return route.continue();
  });
  try {
    const interruptedPage=await interrupted.newPage();
    const expectedErrors=[];
    interruptedPage.on('pageerror',error=>expectedErrors.push(error.message));
    await interruptedPage.goto(address+'/ages/4-12',{waitUntil:'domcontentloaded'});
    await interruptedPage.waitForFunction(()=>!document.documentElement.hasAttribute('data-catalog-pending'),{},{timeout:4500});
    assert.ok(expectedErrors.includes('Проверочный сбой оформления'));
    assert.equal(await interruptedPage.locator('#catalog-grid .catalog-card').count(),games.length+1);
    assert.equal(await interruptedPage.locator('.catalog-page').isVisible(),true);
    assert.equal(await interruptedPage.locator('h1:visible').count(),1);
    await interruptedPage.locator('#catalog-grid a[href="/read/proverka-stati"]').click();
    await interruptedPage.waitForURL(address+'/read/proverka-stati');
  } finally {await interrupted.close();}
  results.push('Принудительный сбой при оформлении карточек не стирает готовый список и не мешает открыть статью.');
  for (const [id,title] of games) {
    await page.setViewportSize({width:320,height:568});
    const response = await page.goto(address+`/assets/games/${id}`,{waitUntil:'networkidle'});
    assert.equal(response.status(),200,title);
    assert.equal(await page.locator('h1').count(),1,title);
    assert.ok((await page.locator('h1').innerText()).trim(),title);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true,title);
    const back = page.locator('a[href="/"],a[href^="/#"],a[data-game-back],a.game-back').first();
    assert.equal(await back.count(),1,`Ссылка возврата: ${title}`);
  }
  results.push('Семь игр: открытие на ширине 320 px, непустой h1, отсутствие горизонтальной прокрутки и ссылка возврата проверены. Игровые сценарии целиком не проходились.');
  await page.goto(address+'/assets/games/puzzles',{waitUntil:'networkidle'});
  await page.locator('.lesson-skip').click();
  await page.locator('.puzzles-choice-card').first().click();
  await page.locator('.puzzles-piece').first().waitFor();
  const pieceCount=await page.locator('.puzzles-piece').count();
  assert.equal(pieceCount,4,'Лёгкий пазл');
  for (let index=0;index<pieceCount;index++) {
    const piece=page.getByRole('button',{name:`Деталь ${index+1}`,exact:true});
    await piece.focus();
    await piece.press('Enter');
    await page.getByRole('button',{name:`Место ${index+1}`,exact:true}).click();
  }
  await page.getByRole('heading',{name:'Ура! Картинка собрана!',exact:true}).waitFor();
  await page.getByRole('button',{name:'К выбору',exact:true}).click();
  assert.equal(await page.locator('.puzzles-choice-complete').count(),1);
  await page.reload({waitUntil:'networkidle'});
  await page.locator('.lesson-skip').click();
  assert.equal(await page.locator('.puzzles-choice-complete').count(),1);
  results.push('«Пазлы»: выбор картинки, сборка четырёх деталей с клавиатуры, победа и сохранение результата после перезагрузки проверены.');
  for (const viewport of [{width:320,height:568},{width:390,height:844},{width:1280,height:800}]) {
    await page.setViewportSize(viewport);
    await page.goto(address+'/404.html',{waitUntil:'networkidle'});
    assert.equal(await page.locator('.not-found-art').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
    assert.equal(await page.locator('.not-found-body').evaluate(el=>getComputedStyle(el).textAlign),'center');
    assert.equal(await page.locator('.not-found-art img').evaluate(el=>el.complete && el.naturalWidth>0),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
    await page.evaluate(()=>document.documentElement.style.fontSize='200%');
    const overflow = await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>innerWidth).map(el=>({tag:el.tagName,class:el.className,width:el.getBoundingClientRect().width,right:el.getBoundingClientRect().right})));
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true,'404 при крупном шрифте: '+JSON.stringify(overflow));
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(address+'/404.html',{waitUntil:'networkidle'});
  assert.equal(await page.locator('.not-found-art img').evaluate(el=>getComputedStyle(el).animationName),'none');
  await page.locator('.article-home--return').click();
  await page.waitForURL(address+'/');
  assert.equal((await page.goto(address+'/nesushchestvuyushchaya-stranitsa')).status(),404);
  assert.equal((await page.goto(address+'/__check-error')).status(),500);
  assert.deepEqual(errors,[],'Ошибки JavaScript');
  assert.deepEqual(external,[],'Попытки внешних запросов');
  results.push('404: размеры 320, 390 и 1280 px, шрифт 200 %, центрирование, картинка без подложки, возврат на главную и уменьшение анимации проверены.');
  results.push('Тестовый HTTP-сервер возвращает 404 и 500 с нужной разметкой. Это не проверка конфигурации Caddy. Внешних запросов и снимков экрана не было.');
} finally {
  if (browser) await browser.close();
  await new Promise(done=>server.close(done));
}
await writeFile(join(work,'result.json'), JSON.stringify({results},null,2));
for (const result of results) console.log(result);
console.log('Папка изолированной проверки:',relative(root,work));
