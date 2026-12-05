import assert from 'node:assert/strict';
import test from 'node:test';
import {copyFile, lstat, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
import {startPreview} from '../local-preview.mjs';

test('local preview serves pages, authenticates, saves locally and isolates data and network', async () => {
  const qa = resolve('.qa');
  await mkdir(qa, {recursive:true});
  const dataRoot = await mkdtemp(join(qa, 'local-preview-'));
  const originalIndex = await readFile('dist/index.html', 'utf8');
  await copyFile('content/content.json', join(dataRoot, 'content.json'));
  const snapshot = await readFile(join(dataRoot, 'content.json'), 'utf8');
  let preview;
  try {
    preview = await startPreview({dataRoot});
    const base = 'http://127.0.0.1:4174';
    for (const path of ['/', '/admin/', '/content-data.js']) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-security-policy'), /connect-src 'self'/);
      assert.match(response.headers.get('content-security-policy'), /worker-src 'none'/);
    }
    assert.match(await (await fetch(base + '/')).text(), /__local\/guard.js/);
    assert.equal((await fetch(base + '/api/admin?action=content')).status, 401);
    const login = await fetch(base + '/api/admin?action=login', {
      method:'POST', headers:{'Content-Type':'application/json', Origin:base},
      body:JSON.stringify({user:'localadmin', password:'LocalPreview2026!'}),
    });
    assert.equal(login.status, 200);
    assert.doesNotMatch(login.headers.get('set-cookie'), /; Secure/i);
    const headers = {Cookie:login.headers.get('set-cookie').split(';')[0]};
    const live = await (await fetch(base + '/api/admin?action=content', {headers})).json();
    assert.ok(live.content.items.length);
    const statistics = await (await fetch(base + '/api/admin?action=analytics', {headers})).json();
    assert.equal(Object.keys(statistics.days).length, 30);
    assert.equal(statistics.demonstration,true);
    assert.equal(Object.keys(Object.values(statistics.devices)[0]).length, 4);
    assert.ok(Object.values(Object.values(statistics.days)[0]).some(counts => counts.views > 0));
    const missingImage = await fetch(base + '/assets/uploads/not-copied.png');
    assert.equal(missingImage.status, 200);
    assert.equal(missingImage.headers.get('content-type'), 'image/webp');
    const range = await fetch(base + '/assets/optimized/flower_find.png.webp', {headers:{Range:'bytes=0-7'}});
    assert.equal(range.status, 206);
    assert.equal((await range.arrayBuffer()).byteLength, 8);
    assert.equal((await fetch(base + '/sw.js')).status, 404);
    assert.equal((await fetch(base + '/api/admin?action=image-source', {method:'POST', headers})).status, 403);
    assert.equal((await fetch(base + '/api/admin?action=save', {method:'POST', headers:{...headers, Origin:'https://kidspage.ru'}})).status, 403);
    const article = live.content.items.find(item => item.type === 'article' && item.status === 'published');
    article.title += ' LOCAL TEST';
    const saved = await fetch(base + '/api/admin?action=save', {
      method:'POST', headers:{...headers, 'Content-Type':'application/json', Origin:base},
      body:JSON.stringify({content:live.content, sha:live.sha}),
    });
    assert.equal(saved.status, 200, await saved.text());
    const activity = await (await fetch(base + '/api/admin?action=activity', {headers})).json();
    const ownEntry = activity.entries.find(entry => entry.actor === 'localadmin');
    assert.equal(ownEntry.actorName, 'localadmin');
    assert.ok(ownEntry.actorId);
    const stored = JSON.parse(await readFile(join(preview.data, 'content.json'), 'utf8'));
    assert.ok(stored.items.some(item => item.title.endsWith(' LOCAL TEST')));
    assert.equal(await readFile(join(dataRoot, 'content.json'), 'utf8'), snapshot);
    assert.equal(await readFile('dist/index.html', 'utf8'), originalIndex);
    // Exercise physical cleanup through real authenticated saves and builds.
    async function uploadImage() {
      const response = await fetch(base + '/api/admin?action=upload', {
        method:'POST', headers:{...headers, 'Content-Type':'application/json', Origin:base},
        body:JSON.stringify({mime:'image/png', base64:Buffer.from([137,80,78,71,13,10,26,10]).toString('base64')}),
      });
      assert.equal(response.status, 200);
      return (await response.json()).path;
    }
    async function saveItems(change, expectedStatus = 200) {
      const state = await (await fetch(base + '/api/admin?action=content', {headers})).json();
      state.content.items = change(state.content.items);
      const response = await fetch(base + '/api/admin?action=save', {
        method:'POST', headers:{...headers, 'Content-Type':'application/json', Origin:base},
        body:JSON.stringify({content:state.content, sha:state.sha}),
      });
      assert.equal(response.status, expectedStatus, (await response.text()).slice(0,200));
    }
    const photo = await uploadImage(), unattached = await uploadImage();
    const target = {...article, id:'cleanup-target', slug:'cleanup-target', status:'draft', image:photo};
    await saveItems(items => [...items, target]);
    await saveItems(items => items.map(item => item.id === target.id ? {...item, image:article.image} : item));
    assert.ok((await lstat(join(preview.data, photo))).isFile(), 'history retains replaced cover');
    await saveItems(items => items.map(item => item.id === target.id ? {...item, status:'trashed', previousStatus:'draft', deletedAt:new Date().toISOString()} : item));
    assert.ok((await lstat(join(preview.data, photo))).isFile(), 'trash retains history media');
    const buildFile = join(preview.app, 'build.mjs'), buildSource = await readFile(buildFile);
    try {
      await writeFile(buildFile, 'throw new Error("forced local build failure");');
      await saveItems(items => items.filter(item => item.id !== target.id).map(item => item.id === article.id ? {...item,title:item.title+' PUBLIC CHANGE'} : item), 500);
      assert.ok((await lstat(join(preview.data, photo))).isFile(), 'failed build never deletes uploads');
    } finally { await writeFile(buildFile, buildSource); }
    await saveItems(items => items.filter(item => item.id !== target.id));
    await assert.rejects(lstat(join(preview.data, photo)), {code:'ENOENT'});
    assert.ok((await lstat(join(preview.data, unattached))).isFile(), 'unsaved editor upload survives');
    assert.equal(await readFile(join(dataRoot, 'content.json'), 'utf8'), snapshot);
    const guard = pathToFileURL(resolve('selfhost/local-network-guard.mjs')).href;
    await promisify(execFile)(process.execPath, ['--import', guard, '--input-type=module', '-e', `
      import assert from 'node:assert/strict';
      import https from 'node:https';
      import net from 'node:net';
      assert.throws(() => https.get('https://kidspage.ru'));
      assert.throws(() => net.connect(25, 'kidspage.ru'));
      await assert.rejects(fetch('https://kidspage.ru'));
    `]);
  } finally {
    if (preview) {
      preview.worker.kill();
      await new Promise(done => preview.server.close(done));
    }
    // Validate the absolute target before recursive cleanup on Windows.
    assert.ok(resolve(dataRoot).startsWith(qa + '\\') || resolve(dataRoot).startsWith(qa + '/'));
    await rm(dataRoot, {recursive:true, force:true});
  }
});
