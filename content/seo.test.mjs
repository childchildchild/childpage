import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {writeSeo, withMetadata, withImageDescriptions, withInitialCards} from './seo.mjs';

test('Начальные карточки содержат только публикации, безопасные ссылки и экранированный текст', () => {
  const shell='<div id="catalog-grid" class="catalog-grid"></div><div id="catalog-empty" hidden></div>';
  const item={id:'one',slug:'one',type:'article',status:'published',title:'Тема <script>',description:'Описание & "',image:'javascript:alert(1)'};
  const html=withInitialCards(shell,[item,{...item,id:'draft',status:'draft',title:'Секретный черновик'}]);
  assert.ok(html.includes('href="/read/one"'));
  assert.ok(html.includes('Тема &lt;script&gt;'));
  assert.ok(!html.includes('javascript:'));
  assert.ok(!html.includes('Секретный черновик'));
  assert.equal(withInitialCards(html,[item]),html);
  assert.ok(!withInitialCards(shell,[]).includes('hidden'));
});

test('Описания известных изображений добавляются только в пустые поля внутри статьи', () => {
  const image = '<img src="../assets/uploads/1795794304105-o6f1qfto.webp" alt="">';
  const figure = `<figure class="article-media">${image}</figure>`;
  assert.ok(withImageDescriptions(figure).includes('Плитки шоколада'));
  assert.equal(withImageDescriptions(image), image, 'Декор карточек не меняется');
  const authored = figure.replace('alt=""', 'alt="Описание редактора"');
  assert.equal(withImageDescriptions(authored), authored);
  const unknown = figure.replace('1795794304105-o6f1qfto.webp','unknown.webp');
  assert.equal(withImageDescriptions(unknown), unknown, 'Неизвестное содержимое не угадывается');
});

test('Метаданные экранируются, заменяются и не накапливаются', () => {
  const verification = '<meta name="google-site-verification" content="test-owner-verification"><meta name="yandex-verification" content="test-yandex-verification">';
  const input = `<html><head><title>Старое</title><meta name="description" content="Старое"><meta property="og:title" content="Старое"><link rel="icon" href="assets/icon.svg"><link rel="icon" href="assets/icon-192.png"><link rel="apple-touch-icon" href="assets/apple-touch-icon.png">${verification}</head><body><h1>Текст</h1></body></html>`;
  const values = {title:'Название <script>"', description:'Описание & "', path:'/read/test', keywords:['космос', 'космос', '</script><script>alert(1)</script>']};
  const result = withMetadata(input, values);
  assert.equal(result, withMetadata(result, values));
  assert.equal((result.match(/<title>/g) || []).length, 1);
  assert.equal((result.match(/name="description"/g) || []).length, 1);
  assert.ok(result.includes('&lt;script&gt;&quot;'));
  assert.ok(!result.includes('<script>'));
  assert.ok(result.includes('https://kidspage.ru/read/test'));
  assert.ok(result.includes(verification), 'Подтверждение владения не удаляется при обновлении SEO');
  assert.equal((result.match(/rel="icon"/g) || []).length, 1);
  assert.ok(result.includes('href="/favicon.ico" type="image/x-icon"'));
  assert.ok(!result.includes('assets/icon.svg'));
  assert.ok(result.includes('rel="apple-touch-icon"'), 'Значок установки на телефон сохраняется');
  assert.equal((result.match(/name="keywords"/g) || []).length, 1);
  assert.ok(result.includes('content="космос, &lt;/script&gt;'));
  assert.ok(result.includes('max-image-preview:large'));
  const schema = JSON.parse(result.match(/<script type="application\/ld\+json" data-search-schema>(.*?)<\/script>/s)[1]);
  assert.equal(schema['@graph'][1].name, values.title);
  assert.equal(schema['@graph'][1].url, 'https://kidspage.ru/read/test');
  const hidden = withMetadata(result, {...values, noindex:true, keywords:[]});
  assert.ok(!hidden.includes('data-search-schema'));
  assert.ok(!hidden.includes('name="keywords"'));
});

test('Карта включает только публикации; категории имеют готовые метаданные, админка сохраняется', async () => {
  const dist = await mkdtemp(join(tmpdir(), 'kidspage-seo-'));
  try {
    await mkdir(join(dist,'read'));
    await mkdir(join(dist,'admin'));
    const shell = '<html><head><title>Каталог</title></head><body><h1 id="catalog-title">Каталог</h1><div id="catalog-grid" class="catalog-grid"></div><div id="catalog-empty" hidden></div></body></html>';
    await writeFile(join(dist,'index.html'),shell.replace('</body>', '<div class="hero-visual"><span>САМОЕ ИНТЕРЕСНОЕ</span></div><dialog id="install-screen"><div class="info-scroll">Как установить ярлык</div></dialog></body>'));
    await writeFile(join(dist,'catalog.html'),shell);
    await writeFile(join(dist,'admin/index.html'),'Не менять');
    await writeFile(join(dist,'read/one.html'),shell);
    await writeFile(join(dist,'read/two.html'),shell);
    await writeFile(join(dist,'read/old.html'),'<html><head><meta http-equiv="refresh" content="0;url=one"></head></html>');
    const items = [
      {id:'one',slug:'one',type:'article',status:'published',title:'Тема',description:'Описание'},
      {id:'two',slug:'two',type:'article',status:'published',title:'Тема',description:'Описание'},
      {id:'draft',slug:'draft',type:'article',status:'draft',title:'Скрытый материал'},
      {id:'story',slug:'story',type:'story',status:'published',title:'Сторис'},
    ];
    await writeSeo(dist,items);
    const sitemap = await readFile(join(dist,'sitemap.xml'),'utf8');
    assert.ok(sitemap.includes('/read/one'));
    assert.ok(sitemap.includes('/sections/games'));
    assert.ok(!sitemap.includes('/read/draft'));
    assert.ok(!sitemap.includes('/read/story'));
    assert.ok(!sitemap.includes('/read/old'));
    assert.equal(await readFile(join(dist,'admin/index.html'),'utf8'),'Не менять');
    const home = await readFile(join(dist,'index.html'),'utf8');
    assert.ok(home.includes('<div class="hero-visual" data-nosnippet>'));
    assert.ok(home.includes('<div class="info-scroll" data-nosnippet>'));
    assert.ok(home.includes('Сказки, игры, мультфильмы и познавательные статьи для детей.'));
    const robots = await readFile(join(dist,'robots.txt'),'utf8');
    assert.ok(robots.includes('Disallow: /admin'));
    assert.ok(!robots.includes('Disallow: /catalog'));
    assert.ok(!robots.includes('Disallow: /content-data.js'));
    const section = await readFile(join(dist,'sections/games.html'),'utf8');
    assert.ok(section.includes('<base href="/">'));
    assert.ok(section.includes('<h1 id="catalog-title">Игры</h1>'));
    assert.ok(!section.includes('noindex'));
    assert.ok(section.includes('Игры для детей онлайн — Детская страница'));
    assert.ok(section.includes('детские игры онлайн'));
    const schema = JSON.parse(section.match(/data-search-schema>(.*?)<\/script>/s)[1]);
    assert.equal(schema['@graph'][1]['@type'], 'CollectionPage');
    const space = await readFile(join(dist,'sections/space.html'),'utf8');
    assert.ok(space.includes('астрономия для детей'));
    assert.ok(!space.includes('детские игры онлайн'));
    const one = await readFile(join(dist,'read/one.html'),'utf8');
    const two = await readFile(join(dist,'read/two.html'),'utf8');
    assert.notEqual(one.match(/<title>(.*?)<\/title>/)[1],two.match(/<title>(.*?)<\/title>/)[1]);
    await writeSeo(dist,items);
    assert.equal(await readFile(join(dist,'index.html'),'utf8'),home);
    assert.equal(await readFile(join(dist,'sections/games.html'),'utf8'),section);
    assert.ok((await readFile(join(dist,'read/old.html'),'utf8')).includes('noindex, follow'));
  } finally { await rm(dist,{recursive:true,force:true}); }
});
