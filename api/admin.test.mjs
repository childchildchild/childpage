import assert from 'node:assert/strict';
import test from 'node:test';
import { validImageBytes, validStoryVideoBytes, validate, validMaterialUrl, assertNoNewGames } from './admin.js';

test('allows GIF uploads up to 7 MB while other images keep their 2.5 MB limit', () => {
  const gif=Buffer.alloc(7_000_000);gif.write('GIF89a');
  assert.equal(validImageBytes('image/gif',gif),true);
  assert.equal(validImageBytes('image/gif',Buffer.concat([gif,Buffer.from([0])])),false);
  assert.equal(validImageBytes('image/png',gif),false);
  const jpg=Buffer.alloc(2_500_001);Buffer.from([0xff,0xd8,0xff]).copy(jpg);
  assert.equal(validImageBytes('image/jpeg',jpg),false);
});

test('stories discard legacy kickers while articles keep their labels', async () => {
  for (const type of ['story','article']) {
    const saved=await validate({version:1,items:[{id:`label-${type}`,type,status:'draft',label:'Надзаголовок'}]});
    if(type==='story')assert.equal(Object.hasOwn(saved.items[0],'label'),false);
    else assert.equal(saved.items[0].label,'Надзаголовок');
  }
});

test('preserves quotes when saving and publishing articles', async () => {
  const bodyBlocks = [{type:'quote', runs:[{text:'Текст цитаты', marks:['italic']}]}];
  for (const status of ['draft','published']) {
    const item = {id:'quoted-article', type:'article', status, title:'Статья', description:'Описание', publishedAt:'2026-12-02T00:00:00Z', bodyBlocks};
    const saved = await validate({version:1, items:[item]});
    assert.deepEqual(saved.items[0].bodyBlocks, bodyBlocks);
    await assert.rejects(validate({version:1, items:[{...item, bodyBlocks:[{type:'quote', runs:[{text:'Ссылка', href:'javascript:alert(1)'}]}]}]}));
  }
});

test('saves built-in game URLs without the HTML extension', async () => {
  for (const [url, expected] of [
    ['assets/games/blocks.html', 'assets/games/blocks'],
    ['assets/games/blocks', 'assets/games/blocks'],
    ['https://example.org/game.html', 'https://example.org/game.html'],
  ]) {
    const saved = await validate({version:1, items:[{id:'existing-game', type:'game', status:'draft', gameUrl:url}]});
    assert.equal(saved.items[0].gameUrl, expected);
  }
});

test('admin rejects new games and converting materials to games, but allows existing game edits', () => {
  const game = {id: 'existing-game', type: 'game', title: 'Game'};
  const article = {id: 'existing-article', type: 'article'};
  const previous = {items: [game, article]};
  assert.doesNotThrow(() => assertNoNewGames({items: [{...game, title: 'Updated'}, article]}, previous));
  assert.doesNotThrow(() => assertNoNewGames({items: [article]}, previous));
  for (const item of [{id: 'new-game', type: 'game', status: 'draft'}, {...article, type: 'game'}]) {
    assert.throws(() => assertNoNewGames({items: [game, item]}, previous), {status: 400});
  }
});

test('preserves the newly opened categories when saving materials', async () => {
  for (const category of ['creativity', 'help_ideas', 'techno', 'space', 'history_russia', 'music', 'logic', 'animals', 'new_year']) {
    const saved = await validate({ version: 1, items: [{ id: 'category-example', type: 'article', status: 'draft', category }] });
    assert.equal(saved.items[0].category, category);
  }
});

test('allows unfinished drafts while keeping published and scheduled materials complete', async () => {
  const item = { id: 'unfinished-draft', type: 'article', status: 'draft', title: '', description: '', body: '', mediaUrl: 'unfinished link' };
  const result = await validate({ version: 1, items: [item] });
  assert.equal(result.items[0].title, '');
  assert.equal(result.items[0].slug, '');
  for (const status of ['published', 'scheduled']) await assert.rejects(validate({ version: 1, items: [{ ...item, status, scheduledAt:'2030-01-01T10:00:00Z' }] }));
});

test('migrates retired planned materials to private drafts without losing content', async () => {
  const saved = await validate({version:1,items:[{id:'legacy-plan',type:'article',status:'planned',title:'Preview',body:'Keep me'}]});
  assert.equal(saved.items[0].status, 'draft');
  assert.equal(saved.items[0].body, 'Keep me');
});

test('validates publication and story expiry schedules', async () => {
  const story = {id:'scheduled-story',type:'story',status:'scheduled',title:'Story',description:'Description',image:'assets/photo.jpg',scheduledAt:'2030-01-01T10:00:00Z',unpublishAt:'2030-01-02T10:00:00Z'};
  const saved = await validate({version:1,items:[story]});
  assert.equal(saved.items[0].scheduledAt, story.scheduledAt);
  assert.equal(saved.items[0].unpublishAt, story.unpublishAt);
  for (const change of [{scheduledAt:''},{scheduledAt:'invalid'},{unpublishAt:'invalid'},{unpublishAt:'2030-01-01T09:00:00Z'},{image:''}]) await assert.rejects(validate({version:1,items:[{...story,...change}]}));
  const draft = (await validate({version:1,items:[{...story,status:'draft'}]})).items[0];
  assert.equal(draft.scheduledAt, '');
  assert.equal(draft.unpublishAt, '');
});

test('accepts HTTPS and site assets, rejects malformed URLs and traversal', async () => {
  for (const url of ['https://example.org/video.mp4?key=public', 'assets/uploads/video.mp4']) assert.equal(validMaterialUrl(url, true), true);
  for (const url of ['https://', 'javascript:alert(1)', 'http://example.org/', 'assets/../api/admin', 'assets//file.png']) assert.equal(validMaterialUrl(url), false, url);
  const item = { id: 'bad-video', type: 'video', status: 'published', title: 'Video', description: 'Description', publishedAt: '2026-11-27T00:00:00Z', mediaUrl: 'https://' };
  await assert.rejects(validate({ version: 1, items: [item] }));
});

test('keeps card badges separate from publication status when saving content', async () => {
  const item = { id: 'badge-example', type: 'article', status: 'published', title: 'Example', description: 'Description', body: 'Article text', publishedAt: '2026-11-27T00:00:00Z', cardType: 'tale', cardStatus: 'interesting' };
  const saved = await validate({ version: 1, items: [item] });
  assert.equal(saved.items[0].status, 'published');
  assert.equal(saved.items[0].type, 'article');
  assert.equal(saved.items[0].cardType, 'tale');
  assert.equal(saved.items[0].cardStatus, 'interesting');
  const recommended = await validate({ version: 1, items: [{ ...item, cardStatus: 'recommended' }] });
  assert.equal(recommended.items[0].cardStatus, 'recommended');
  const cartoonBadge = await validate({ version: 1, items: [{ ...item, id: 'cartoon-badge-example', cardType: 'cartoon' }] });
  assert.equal(cartoonBadge.items[0].cardType, 'cartoon');
  const legacy = await validate({ version: 1, items: [{ ...item, cardType: undefined, cardStatus: undefined }] });
  assert.equal(legacy.items[0].cardStatus, '');
});

test('rejects unknown card types and multiple status stickers', async () => {
  const item = { id: 'badge-example', type: 'article', status: 'draft', title: 'Example', description: 'Description' };
  for (const metadata of [{ cardType: 'unknown' }, { cardStatus: ['new', 'interesting'] }, { cardStatus: 'published' }]) {
    await assert.rejects(validate({ version: 1, items: [{ ...item, ...metadata }] }));
  }
});
test('preserves and normalizes topics when saving, including drafts',async()=>{
  const item={id:'tagged-draft',type:'article',status:'draft',tags:['Животные',' собаки ','животные']};
  const saved=await validate({version:1,items:[item]});
  assert.deepEqual(saved.items[0].tags,['животные','собаки']);
  assert.deepEqual((await validate({version:1,items:[{...item,tags:undefined}]})).items[0].tags,[]);
  for(const tags of ['animals',[false],['<script>'],Array.from({length:11},(_,i)=>`тема ${i}`)]) await assert.rejects(validate({version:1,items:[{...item,tags}]}));
});

test('accepts image signatures only for their declared formats', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const webp = Buffer.from('RIFF0000WEBP', 'ascii');
  const avif = Buffer.from('0000ftypavif0000', 'ascii');
  assert.equal(validImageBytes('image/jpeg', jpeg), true);
  assert.equal(validImageBytes('image/png', png), true);
  assert.equal(validImageBytes('image/webp', webp), true);
  assert.equal(validImageBytes('image/avif', avif), true);
  assert.equal(validImageBytes('image/png', jpeg), false);
  assert.equal(validImageBytes('image/jpeg', Buffer.from('<html>')), false);
  assert.equal(validImageBytes('image/jpeg', Buffer.alloc(2_500_001)), false);
});

test('accepts small MP4 uploads with an MP4 file signature', () => {
  assert.equal(validStoryVideoBytes('video/mp4', Buffer.from('0000ftypisom0000', 'ascii')), true);
  assert.equal(validStoryVideoBytes('video/mp4', Buffer.from('<html>not a video</html>')), false);
  assert.equal(validStoryVideoBytes('video/webm', Buffer.from('0000ftypisom0000', 'ascii')), false);
  assert.equal(validStoryVideoBytes('video/mp4', Buffer.alloc(2_500_001)), false);
});

test('accepts WebM headers and rejects renamed MP4, Matroska and truncated headers', () => {
  const webm=Buffer.from('1a45dfa3874282847765626d1853806700','hex');
  assert.equal(validStoryVideoBytes('video/webm',webm),true);
  assert.equal(validStoryVideoBytes('video/mp4',webm),false);
  assert.equal(validStoryVideoBytes('video/webm',Buffer.from('1a45dfa38b4282886d6174726f736b61','hex')),false);
  for(let size=0;size<12;size++)assert.equal(validStoryVideoBytes('video/webm',webm.subarray(0,size)),false);
  assert.equal(validMaterialUrl('assets/uploads/story.webm',true),true);
});

test('published stories accept photo or video without a manual cover', async () => {
  const story = { id: 'story-media', type: 'story', status: 'published', title: 'Story', description: 'Description', publishedAt: '2026-11-29T00:00:00Z' };
  const video = await validate({ version: 1, items: [{ ...story, mediaUrl: 'assets/uploads/story.mp4' }] });
  assert.equal(video.items[0].image, '');
  assert.equal(video.items[0].mediaUrl, 'assets/uploads/story.mp4');
  await validate({ version: 1, items: [{ ...story, image: 'assets/uploads/story.jpg' }] });
  await assert.rejects(validate({ version: 1, items: [story] }));
  await assert.rejects(validate({ version: 1, items: [{ ...story, mediaUrl: 'assets/uploads/not-video.jpg' }] }));
});
