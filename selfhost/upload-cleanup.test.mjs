import assert from 'node:assert/strict';
import test from 'node:test';
import {lstat, mkdir, mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {join, resolve, sep} from 'node:path';
import {releasedUploads, removeUploads, unusedUploads, uploadReferences} from './upload-cleanup.mjs';
import {updateRevisions} from '../content/material-lifecycle.mjs';

const content = items => ({version:1, items});
const article = (id, name, status = 'published') => ({id, status, image:`assets/uploads/${name}`});

test('finds references in articles, nested blocks, stories, absolute URLs and encoded paths', () => {
  const names = uploadReferences({image:'assets/uploads/cover.jpg', bubbleImage:'/assets/uploads/bubble.webp', mediaUrl:'https://kidspage.ru/assets/uploads/video.mp4?v=1',
    bodyBlocks:[{src:'assets/uploads/carousel.png'}], body:'![photo](assets/uploads/body.gif)',
    other:'50% complete: https://admin.kidspage.ru/assets%2Fuploads%2Fencoded.mp3', nested:'assets%252Fuploads%252Ftwice.png'});
  assert.deepEqual([...names].sort(), ['body.gif','bubble.webp','carousel.png','cover.jpg','encoded.mp3','twice.png','video.mp4']);
});

test('retains shared files, trash and revision media; releases final deletions and expired revisions', () => {
  const previous = content([article('one','shared.jpg'), article('two','shared.jpg'), article('trash','trash.mp4','trashed')]);
  const history = {one:[{item:article('one','old.jpg')}], two:[], trash:[]};
  const updated = content([previous.items[1], previous.items[2]]);
  assert.deepEqual(releasedUploads(previous, history, updated, updateRevisions(previous, updated, history)), ['old.jpg']);
  const empty = content([]);
  assert.deepEqual(releasedUploads(previous, history, empty, {}).sort(), ['old.jpg','shared.jpg','trash.mp4']);
  const changed = content([article('one','new.jpg')]);
  const old = content([article('one','old.jpg')]);
  assert.deepEqual(releasedUploads(old, {}, changed, updateRevisions(old, changed, {})), []);
  assert.deepEqual(releasedUploads(changed, {one:[{item:old.items[0]}]}, changed, {one:[]}), ['old.jpg']);
});

test('deletes only released plain files, leaves unattached uploads, and audits without writing', async () => {
  const qa = resolve('.qa');
  await mkdir(qa, {recursive:true});
  const temporary = await mkdtemp(join(qa, 'upload-cleanup-'));
  try {
    const uploads = join(temporary, 'assets', 'uploads');
    await mkdir(uploads, {recursive:true});
    for (const name of ['removed.mp4','shared.jpg','trash.png','revision.webp','unsaved.jpg','old-orphan.mp4']) await writeFile(join(uploads,name), name);
    const current = content([article('shared','shared.jpg'), article('trash','trash.png','trashed')]);
    const revisions = {shared:[{item:article('shared','revision.webp')}]};
    const unused = await unusedUploads(uploads, current, revisions);
    assert.deepEqual(unused.map(file=>file.name).sort(), ['old-orphan.mp4','removed.mp4','unsaved.jpg']);
    assert.equal(await readFile(join(uploads,'removed.mp4'),'utf8'), 'removed.mp4');
    const before = content([...current.items, article('deleted','removed.mp4','trashed')]);
    const cleanup = await removeUploads(uploads, releasedUploads(before, revisions, current, revisions));
    assert.deepEqual(cleanup.removed, ['removed.mp4']);
    await assert.rejects(lstat(join(uploads,'removed.mp4')), {code:'ENOENT'});
    assert.equal(await readFile(join(uploads,'unsaved.jpg'),'utf8'), 'unsaved.jpg');
    assert.equal(await readFile(join(uploads,'shared.jpg'),'utf8'), 'shared.jpg');
    assert.equal(await readFile(join(uploads,'revision.webp'),'utf8'), 'revision.webp');
    assert.equal(await readFile(join(uploads,'trash.png'),'utf8'), 'trash.png');
    await assert.rejects(removeUploads(uploads, ['../../content.json']), /Unsafe/);
    await assert.rejects(unusedUploads(uploads, {}, {}), /Invalid/);
    const outside = join(temporary,'outside.jpg');
    await writeFile(outside,'outside');
    // Directory junctions do not need Windows Developer Mode privileges.
    const junction = join(temporary,'linked-uploads');
    await symlink(uploads, junction, process.platform === 'win32' ? 'junction' : 'dir');
    await assert.rejects(removeUploads(junction,['shared.jpg']), /symlinked/);
    assert.equal(await readFile(outside,'utf8'),'outside');
  } finally {
    assert.ok(resolve(temporary).startsWith(qa + sep));
    await rm(temporary, {recursive:true, force:true});
  }
});
