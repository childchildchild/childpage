import assert from 'node:assert/strict';
import test from 'node:test';
import { hasRichText, normalizeRichBlocks, renderRichBody } from './rich-content.mjs';
import { textPalette } from './text-palette.mjs';

test('all editor palette colors survive saving and publication', () => {
  const blocks = textPalette.map(({value,label}) => ({type:'paragraph',runs:[{text:label,color:value}]}));
  assert.equal(new Set(textPalette.map(color=>color.value)).size, textPalette.length);
  assert.deepEqual(normalizeRichBlocks(blocks), blocks);
  const html = renderRichBody(blocks);
  for (const {value} of textPalette) assert.ok(html.includes(`color:${value}`));
});

test('quotes survive normalization and render safe formatted text', () => {
  const blocks = [{type:'quote', runs:[{text:'Цитата <script>\nПродолжение', marks:['italic'], href:'https://example.com'}]}];
  assert.deepEqual(normalizeRichBlocks(blocks), blocks);
  assert.equal(hasRichText(blocks), true);
  const html = renderRichBody(blocks);
  assert.match(html, /^<blockquote><a href="https:\/\/example.com"/);
  assert.match(html, /<em>Цитата &lt;script&gt;<br>Продолжение<\/em>/);
  assert.match(html, /<\/blockquote>$/);
  assert.throws(() => normalizeRichBlocks([{type:'quote', runs:[{text:'Текст', href:'javascript:alert(1)'}]}]));
});

test('video blocks reference published video pages with escaped metadata and a play button', () => {
  const blocks = [{type:'video', videoId:'sample-video'}];
  assert.deepEqual(normalizeRichBlocks(blocks), blocks);
  const video = {id:'sample-video', type:'video', status:'published', title:'Кот <и> пёс', description:'Описание "видео"', url:'/read/kot', image:'assets/poster.jpg'};
  const html = renderRichBody(blocks, '../', [video]);
  assert.match(html, /href="\/read\/kot#video-player"/);
  assert.match(html, /src="\.\.\/assets\/poster.jpg"/);
  assert.match(html, /Кот &lt;и&gt; пёс/);
  assert.match(html, /class="article-video-play" aria-hidden="true"><i class="ph-fill ph-play" aria-hidden="true"><\/i><\/span>/);
  assert.doesNotMatch(html, /article-video-label/);
  for (const status of ['draft','trashed','planned']) assert.equal(renderRichBody(blocks, '', [{...video, status}]), '');
  assert.equal(renderRichBody(blocks), '');
  for (const videoId of ['', '../file', '<script>', null]) assert.throws(() => normalizeRichBlocks([{type:'video',videoId}]));
  assert.throws(() => renderRichBody(blocks, '', [{...video, url:'javascript:alert(1)'}]));
});

test('normalizes formatted text, links, images, and carousels', () => {
  const blocks = normalizeRichBlocks([
    { type: 'paragraph', runs: [{ text: 'Пример', marks: ['bold', 'italic'], color: '#2962c8', href: 'https://example.com' }] },
    { type: 'image', src: 'assets/uploads/photo.jpg', alt: 'Фото' },
    { type: 'carousel', images: [{ src: 'https://example.com/1.gif', alt: 'Кадр 1' }, { src: 'assets/photo-2.png', alt: 'Кадр 2' }] },
  ]);
  assert.deepEqual(blocks[0].runs[0], { text: 'Пример', marks: ['bold', 'italic'], color: '#2962c8', href: 'https://example.com' });
  assert.equal(blocks[1].src, 'assets/uploads/photo.jpg');
  assert.equal(blocks[2].images.length, 2);
  assert.equal(hasRichText(blocks), true);
});

test('rejects unsafe media links and colors', () => {
  assert.throws(() => normalizeRichBlocks([{ type: 'image', src: 'javascript:alert(1)' }]));
  assert.throws(() => normalizeRichBlocks([{ type: 'paragraph', runs: [{ text: 'Опасный цвет', color: 'red' }] }]));
});

test('requires textual content for publish validation', () => {
  assert.equal(hasRichText([{ type: 'image', src: 'assets/photo.jpg', alt: '' }]), false);
  assert.equal(hasRichText([{ type: 'list', ordered: false, items: [[{ text: 'Пункт' }]] }]), true);
});

test('renders rich blocks with escaped text and page-relative assets', () => {
  const html = renderRichBody([
    { type: 'paragraph', runs: [{ text: '<script>alert(1)</script>', marks: ['underline'] }] },
    { type: 'image', src: 'assets/photo.jpg', alt: '"Кот"' },
    { type: 'carousel', images: [{ src: 'assets/first.jpg', alt: 'Первое' }, { src: 'assets/second.jpg', alt: 'Второе' }] },
  ], '../');
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /src="\.\.\/assets\/photo\.jpg"/);
  assert.match(html, /class="article-carousel-frame"/);
  assert.match(html, /<u>/);
});

test('polls and quizzes keep stable option IDs and escape visitor-facing text', () => {
  const blocks=[
    {type:'poll',id:'poll-one',question:'Любимый <цвет>?',options:[{id:'blue',text:'Синий'},{id:'green',text:'Зелёный'}]},
    {type:'quiz',id:'quiz-one',question:'Сколько?',options:[{id:'one',text:'Один'},{id:'two',text:'Два'}],correctOptionId:'two',explanation:'Два — верно.'},
  ];
  assert.deepEqual(normalizeRichBlocks(blocks),blocks);
  const html=renderRichBody(blocks);
  assert.match(html,/data-interaction="poll" data-block-id="poll-one"/);
  assert.match(html,/Любимый &lt;цвет&gt;\?/);
  assert.match(html,/data-correct-option-id="two"/);
  assert.throws(()=>normalizeRichBlocks([blocks[0],blocks[0]]));
  assert.throws(()=>normalizeRichBlocks([{...blocks[1],correctOptionId:'missing'}]));
  assert.throws(()=>normalizeRichBlocks([{...blocks[0],options:[{id:'same',text:'А'},{id:'same',text:'Б'}]}]));
});
