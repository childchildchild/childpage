import assert from 'node:assert/strict';
import {copyFile, mkdir, rm, readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {bulkMaterials, duplicateMaterial} from '../dist/admin/material-actions.js';

const root = resolve('.');
const dataDir = resolve('.qa/selfhost-test-data');
await rm(dataDir, {recursive:true,force:true});
await mkdir(dataDir, {recursive:true});
await copyFile('content/content.json', `${dataDir}/content.json`);
const port = 3987;
const base = `http://127.0.0.1:${port}/api/admin`;
const server = spawn(process.execPath, ['selfhost/server.mjs'], {
  cwd:root, env:{...process.env,KIDSPAGE_DATA_DIR:dataDir,PORT:String(port),SCHEDULE_INTERVAL_MS:'1000',ADMIN_SESSION_SECRET:'test-session-secret-long-enough',ADMIN_USER_ONE:'tester',ADMIN_PASSWORD_ONE:'test-password'},
  stdio:['ignore','pipe','pipe'],
});
server.stderr.resume();
try {
  for (let i=0;i<100;i++) {
    try { await fetch(`${base}?action=capabilities`); break; }
    catch { await new Promise(done => setTimeout(done,100)); }
  }
  const forbidden = await fetch(`${base}?action=content`);
  assert.equal(forbidden.status,401);
  const login = await fetch(`${base}?action=login`,{method:'POST',headers:{'Content-Type':'application/json','Origin':`http://127.0.0.1:${port}`},body:JSON.stringify({user:'tester',password:'test-password'})});
  assert.equal(login.status,200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const get = await fetch(`${base}?action=content`,{headers:{Cookie:cookie}});
  assert.equal(get.status,200);
  const {content,sha} = await get.json();
  assert.equal(sha.length,40);
  for (const item of [
    {id:'forbidden-new-game', type:'game', status:'draft'},
    {...content.items.find(item => item.type !== 'game'), type:'game', status:'draft'},
  ]) {
    const attempted = {version:1, items:content.items.filter(record => record.id !== item.id).concat(item)};
    const rejected = await fetch(`${base}?action=save`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json','Origin':`http://127.0.0.1:${port}`},body:JSON.stringify({content:attempted,sha})});
    assert.equal(rejected.status,400,await rejected.text());
  }
  content.items[0].description += ' проверка';
  const save = await fetch(`${base}?action=save`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json','Origin':`http://127.0.0.1:${port}`},body:JSON.stringify({content,sha})});
  assert.equal(save.status,200,await save.text());
  const conflict = await fetch(`${base}?action=save`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json','Origin':`http://127.0.0.1:${port}`},body:JSON.stringify({content,sha})});
  assert.equal(conflict.status,409);
  const privateHistory = await fetch(`${base}?action=history&id=${content.items[0].id}`);
  assert.equal(privateHistory.status,401);
  let live = await (await fetch(`${base}?action=content`,{headers:{Cookie:cookie}})).json();
  async function saveContent(updated) {
    const response = await fetch(`${base}?action=save`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({content:updated,sha:live.sha})});
    assert.equal(response.status,200,await response.clone().text());
    live = await response.json();
  }
  const source = live.content.items.find(item => item.type === 'article' && item.status === 'published');
  const copy = duplicateMaterial(source, 'test-copy');
  await saveContent({...live.content,items:[...live.content.items,copy]});
  assert.equal(live.content.items.find(item=>item.id==='test-copy').status, 'draft');
  for (let i=1;i<=4;i++) await saveContent({...live.content,items:live.content.items.map(item=>item.id==='test-copy'?{...item,title:`Version ${i}`,updatedAt:new Date().toISOString()}:item)});
  const history = await (await fetch(`${base}?action=history&id=test-copy`,{headers:{Cookie:cookie}})).json();
  assert.deepEqual(history.revisions.map(revision=>revision.item.title), ['Version 3','Version 2','Version 1']);
  const archived = JSON.parse(await readFile(`${dataDir}/revisions.json`,'utf8'));
  assert.equal(archived['test-copy'].length,3);
  await saveContent(bulkMaterials(live.content, ['test-copy',source.id], 'pin'));
  assert.equal(live.content.items.find(item=>item.id===source.id).pinOrder,1);
  await saveContent(bulkMaterials(live.content, ['test-copy',source.id], 'unpin'));
  assert.equal(live.content.items.find(item=>item.id===source.id).pinOrder,0);
  const activity = await (await fetch(`${base}?action=activity`,{headers:{Cookie:cookie}})).json();
  assert.ok(activity.entries.some(entry=>entry.kind==='pinned'&&entry.materialId===source.id&&entry.changes?.some(change=>change.key==='pinOrder')));
  assert.ok(activity.entries.some(entry=>entry.kind==='unpinned'&&entry.materialId===source.id));
  assert.ok(activity.entries.some(entry=>entry.kind==='changed'&&entry.materialId==='test-copy'&&entry.changes?.some(change=>change.key==='title'&&change.after==='Version 4')));
  const game = live.content.items.find(item=>item.type==='game');
  await saveContent({...live.content,items:live.content.items.map(item=>item.id===game.id?{...item,ages:['0-3','4-12'],updatedAt:new Date().toISOString()}:item)});
  const gameActivity = await (await fetch(`${base}?action=activity`,{headers:{Cookie:cookie}})).json();
  assert.ok(gameActivity.entries.some(entry=>entry.materialId===game.id&&entry.changes?.some(change=>change.key==='ages'&&change.after.includes('0–3 года'))));
  await saveContent(bulkMaterials(live.content, ['test-copy'], 'trash'));
  assert.equal(live.content.items.find(item=>item.id==='test-copy').previousStatus, 'draft');
  const publishAt = new Date(Date.now()+2500).toISOString();
  const expireAt = new Date(Date.now()+7500).toISOString();
  const story = {id:'test-scheduled-story',type:'story',status:'scheduled',title:'Scheduled story',description:'Test',image:source.image || 'assets/photo.jpg',scheduledAt:publishAt,unpublishAt:expireAt,updatedAt:new Date().toISOString()};
  await saveContent({...live.content,items:[...live.content.items,story]});
  assert.ok(!(await readFile('dist/content-data.js','utf8')).includes('test-scheduled-story'));
  async function waitForStatus(status) {
    for (let attempt=0;attempt<60;attempt++) {
      live = await (await fetch(`${base}?action=content`,{headers:{Cookie:cookie}})).json();
      if (live.content.items.find(item=>item.id===story.id).status === status) return;
      await new Promise(done=>setTimeout(done,200));
    }
    assert.fail(`Scheduled story did not become ${status}`);
  }
  await waitForStatus('published');
  assert.ok((await readFile('dist/content-data.js','utf8')).includes('test-scheduled-story'));
  await waitForStatus('draft');
  assert.ok(!(await readFile('dist/content-data.js','utf8')).includes('test-scheduled-story'));
  const badVideo = await fetch(`${base}?action=video-upload`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'video/mp4','Origin':`http://127.0.0.1:${port}`},body:Buffer.from('not a video')});
  assert.equal(badVideo.status,400);
  const tinyMp4 = Buffer.concat([Buffer.from([0,0,0,12]),Buffer.from('ftypisom')]);
  const video = await fetch(`${base}?action=video-upload`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'video/mp4','Origin':`http://127.0.0.1:${port}`},body:tinyMp4});
  assert.equal(video.status,200);
  assert.match((await video.json()).path,/^assets\/uploads\/.+\.mp4$/);
  const webm=Buffer.from('1a45dfa3874282847765626d1853806700','hex');
  for(const action of ['upload','video-upload']) {
    const response=await fetch(`${base}?action=${action}`,{method:'POST',headers:{Cookie:cookie,'Content-Type':action==='upload'?'application/json':'video/webm','Origin':`http://127.0.0.1:${port}`},body:action==='upload'?JSON.stringify({mime:'video/webm',base64:webm.toString('base64')}):webm});
    assert.equal(response.status,200);
    const {path}=await response.json();
    assert.match(path,/^assets\/uploads\/.+\.webm$/);
    assert.deepEqual(await readFile(`${dataDir}/${path}`),webm);
  }
  const falseWebm=await fetch(`${base}?action=video-upload`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'video/webm','Origin':`http://127.0.0.1:${port}`},body:tinyMp4});
  assert.equal(falseWebm.status,400);
  const largeMp4 = Buffer.alloc(75_000_000);
  tinyMp4.copy(largeMp4);
  const largeVideo = await fetch(`${base}?action=video-upload`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'video/mp4','Origin':`http://127.0.0.1:${port}`},body:largeMp4});
  assert.equal(largeVideo.status,200,await largeVideo.text());
  const oversizedVideo = await fetch(`${base}?action=video-upload`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'video/mp4','Origin':`http://127.0.0.1:${port}`},body:Buffer.alloc(100_000_001)});
  assert.equal(oversizedVideo.status,413);
  const wrongOrigin = await fetch(`${base}?action=content`,{method:'POST',headers:{Cookie:cookie,'Origin':'https://other.example','Content-Type':'application/json'},body:'{}'});
  assert.equal(wrongOrigin.status,403);
  for (let i=0;i<8;i++) {
    const badLogin = await fetch(`${base}?action=login`,{method:'POST',headers:{'Content-Type':'application/json','Origin':`http://127.0.0.1:${port}`},body:JSON.stringify({user:'tester',password:'wrong'})});
    assert.equal(badLogin.status,401);
  }
  const blockedLogin = await fetch(`${base}?action=login`,{method:'POST',headers:{'Content-Type':'application/json','Origin':`http://127.0.0.1:${port}`},body:JSON.stringify({user:'tester',password:'test-password'})});
  assert.equal(blockedLogin.status,429);
  console.log('PASS: local admin login, content, save, conflict, upload checks');
} finally {
  server.kill();
  await rm(dataDir,{recursive:true,force:true});
  const build = spawn(process.execPath,['build.mjs'],{cwd:root,stdio:'inherit'});
  await new Promise((done,reject)=>build.on('exit',code=>code===0?done():reject(new Error(`build ${code}`))));
}
