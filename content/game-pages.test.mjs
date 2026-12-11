import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {runInNewContext} from 'node:vm';

test('build opens games directly and removes their obsolete material pages', async t => {
  const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const temporary = await mkdtemp(join(tmpdir(), 'kidspage-game-pages-'));
  t.after(async () => {
    assert.equal(dirname(resolve(temporary)), resolve(tmpdir()));
    assert.ok(basename(temporary).startsWith('kidspage-game-pages-'));
    await rm(temporary, {recursive:true, force:true});
  });
  await mkdir(join(temporary,'content'));
  await mkdir(join(temporary,'dist','read'), {recursive:true});
  await mkdir(join(temporary,'dist','assets','games'), {recursive:true});
  await copyFile(join(project,'build.mjs'), join(temporary,'build.mjs'));
  for (const name of await readdir(join(project,'content'))) {
    if (name.endsWith('.json') || name.endsWith('.mjs') && !name.endsWith('.test.mjs')) {
      await copyFile(join(project,'content',name), join(temporary,'content',name));
    }
  }
  for (const name of ['index.html','catalog.html','page-transition.js']) await copyFile(join(project,'dist',name), join(temporary,'dist',name));
  const source = JSON.parse(await readFile(join(temporary,'content','content.json'),'utf8'));
  const games = source.items.filter(item=>item.type==='game' && item.status==='published');
  source.items.push({...games[0],id:'external-game',slug:'external-game',gameUrl:'https://example.com/play'});
  await writeFile(join(temporary,'content','content.json'), JSON.stringify(source));
  for (const item of games) {
    for (const name of new Set([item.id,item.slug])) await writeFile(join(temporary,'dist','read',name+'.html'), '<main>Obsolete page</main>');
  }
  await writeFile(join(temporary,'dist','assets','games','tower.html'), '<!doctype html><meta charset="utf-8"><body><main>Game runtime</main></body>');
  await promisify(execFile)(process.execPath, [join(temporary,'build.mjs')], {cwd:temporary});
  const pages = await readdir(join(temporary,'dist','read'));
  for (const item of [...games,source.items.at(-1)]) {
    assert.ok(!pages.includes(item.slug+'.html'), `Unexpected game page: ${item.slug}`);
    assert.ok(!pages.includes(item.id+'.html'), `Unexpected game redirect: ${item.id}`);
  }
  const scope = {window:{}};
  runInNewContext(await readFile(join(temporary,'dist','content-data.js'),'utf8'),scope);
  for (const item of [...games,source.items.at(-1)]) assert.equal(scope.window.siteContent.find(candidate=>candidate.id===item.id).url,item.gameUrl);
  assert.ok(pages.some(name=>name.endsWith('.html')), 'Other material pages must remain');
  assert.match(await readFile(join(temporary,'dist','assets','games','tower.html'),'utf8'), /Game runtime/);
});
