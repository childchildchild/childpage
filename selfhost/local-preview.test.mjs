import assert from 'node:assert/strict';
import test from 'node:test';
import {copyFile, mkdir, mkdtemp, readFile, rm} from 'node:fs/promises';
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
    assert.ok(Object.values(Object.values(statistics.days)[0]).some(counts => counts.views > 0));
    const missingImage = await fetch(base + '/assets/uploads/not-copied.png');
    assert.equal(missingImage.status, 200);
    assert.equal(missingImage.headers.get('content-type'), 'image/png');
    const range = await fetch(base + '/assets/flower_find.png', {headers:{Range:'bytes=0-7'}});
    assert.equal(range.status, 206);
    assert.equal((await range.arrayBuffer()).byteLength, 8);
    assert.equal((await fetch(base + '/sw.js')).status, 404);
    assert.equal((await fetch(base + '/api/admin?action=image-source', {method:'POST', headers})).status, 403);
    assert.equal((await fetch(base + '/api/admin?action=save', {method:'POST', headers:{...headers, Origin:'https://kidspage.ru'}})).status, 403);
    const article = live.content.items.find(item => item.type === 'article');
    article.title += ' LOCAL TEST';
    const saved = await fetch(base + '/api/admin?action=save', {
      method:'POST', headers:{...headers, 'Content-Type':'application/json', Origin:base},
      body:JSON.stringify({content:live.content, sha:live.sha}),
    });
    assert.equal(saved.status, 200, await saved.text());
    const stored = JSON.parse(await readFile(join(preview.data, 'content.json'), 'utf8'));
    assert.ok(stored.items.some(item => item.title.endsWith(' LOCAL TEST')));
    assert.equal(await readFile(join(dataRoot, 'content.json'), 'utf8'), snapshot);
    assert.equal(await readFile('dist/index.html', 'utf8'), originalIndex);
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
