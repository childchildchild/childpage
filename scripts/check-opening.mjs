// Проверка открытия на искусственной сборке, без рабочих данных и внешних запросов.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, sep, extname} from 'node:path';
import {performance} from 'node:perf_hooks';

const options = Object.fromEntries(process.argv.slice(2).map(value => value.replace(/^--/,'').split(/=(.*)/s).slice(0,2)));
const root = resolve(options.dist || '');
assert.ok(root.startsWith(resolve('.qa') + sep), 'Нужна искусственная сборка из .qa');
assert.ok(options['playwright-module'] && options.browser, 'Укажите имеющиеся Playwright и браузер');
const {chromium} = await import(options['playwright-module']);
let stallHome = false;
const sockets = new Set();
const server = createServer(async (request,response) => {
  if (stallHome && request.url === '/') return;
  let name = decodeURIComponent(new URL(request.url,'http://localhost').pathname);
  if (name === '/') name = '/index.html';
  let file = resolve(root,'.' + name);
  if (!file.startsWith(root + sep)) {response.writeHead(403).end();return;}
  if (!extname(file)) file += '.html';
  try {
    const body = await readFile(file);
    const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript'};
    response.writeHead(200,{'Content-Type':types[extname(file)] || 'application/octet-stream','Cache-Control':'no-store'}).end(body);
  } catch {response.writeHead(404).end();}
});
server.on('connection',socket => {sockets.add(socket);socket.on('close',()=>sockets.delete(socket));});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({executablePath:options.browser,headless:true});
  const context = await browser.newContext();
  await context.route('**/*',route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  await page.goto(origin,{waitUntil:'load'});
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
  });
  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const cache = await caches.open(names.find(name => name.startsWith('childpage-shell-')));
    return (await cache.keys()).map(request => new URL(request.url).pathname + new URL(request.url).search);
  });
  assert.ok(cached.includes('/'));
  assert.ok(cached.some(path => path.startsWith('/page-loader.js?v=')), 'Сохранена точная версия скрипта');
  assert.ok(!cached.some(path => path.startsWith('/assets/games/')), 'Игры не скачиваются при первом входе');
  console.log(`Начальный кеш: ${cached.length} файлов; версии ресурсов сохранены.`);

  await context.setOffline(true);
  await page.goto(origin,{waitUntil:'domcontentloaded'});
  await page.locator('#page-title').waitFor({state:'visible'});
  await page.waitForFunction(() => !document.documentElement.classList.contains('is-loading'));
  const css = await page.evaluate(() => getComputedStyle(document.querySelector('.hero')).position);
  assert.equal(css,'relative', 'Стили главной доступны без сети');
  console.log('Повторное открытие без сети: главная и её стили доступны.');
  await context.setOffline(false);

  stallHome = true;
  const start = performance.now();
  const response = await page.goto(origin,{waitUntil:'domcontentloaded',timeout:7000});
  const elapsed = Math.round(performance.now()-start);
  assert.ok(response.fromServiceWorker());
  assert.ok(elapsed < 5000, `Зависшая сеть задержала открытие на ${elapsed} мс`);
  await page.locator('#page-title').waitFor({state:'visible'});
  console.log(`Зависшая сеть: сохранённая главная открылась за ${elapsed} мс.`);
  stallHome = false;
  await context.close();

  const fresh = await browser.newContext({serviceWorkers:'block'});
  let release;
  const blocked = new Promise(resolve => {release=resolve;});
  await fresh.route('**/*',async route => {
    if (new URL(route.request().url()).origin !== origin) return route.abort();
    if (/\/(?:page-loader|preferences|article-navigation)\.js/.test(route.request().url())) {await blocked;return route.abort();}
    return route.continue();
  });
  const cold = await fresh.newPage();
  try {
    await cold.goto(origin,{waitUntil:'commit'});
    await cold.locator('#page-title').waitFor({state:'visible',timeout:2000});
    assert.equal(await cold.evaluate(() => document.documentElement.classList.contains('is-loading')),false);
    console.log('Первый вход: зависшие служебные скрипты не скрывают страницу.');
  } finally {release();await fresh.close();}
} finally {
  if (browser) await browser.close();
  for (const socket of sockets) socket.destroy();
  await new Promise(resolve => server.close(resolve));
}
