import assert from 'node:assert/strict';
import {copyFile, mkdir, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';

const root = resolve('.');
const dataDir = resolve('.qa/selfhost-test-data');
await rm(dataDir, {recursive:true,force:true});
await mkdir(dataDir, {recursive:true});
await copyFile('content/content.json', `${dataDir}/content.json`);
const port = 3987;
const base = `http://127.0.0.1:${port}/api/admin`;
const server = spawn(process.execPath, ['selfhost/server.mjs'], {
  cwd:root, env:{...process.env,KIDSPAGE_DATA_DIR:dataDir,PORT:String(port),ADMIN_SESSION_SECRET:'test-session-secret-long-enough',ADMIN_USER_ONE:'tester',ADMIN_PASSWORD_ONE:'test-password'},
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
  const forbiddenPreview = await fetch(`${base}?action=preview`);
  assert.equal(forbiddenPreview.status,401);
  const preview = await fetch(`${base}?action=preview`,{headers:{Cookie:cookie}});
  assert.equal(preview.status,200);
  assert.match(preview.headers.get('content-type'),/text\/html/);
  assert.equal(preview.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.match(await preview.text(),/<base href="\/">/);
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
  const badVideo = await fetch(`${base}?action=video-upload`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'video/mp4','Origin':`http://127.0.0.1:${port}`},body:Buffer.from('not a video')});
  assert.equal(badVideo.status,400);
  const tinyMp4 = Buffer.concat([Buffer.from([0,0,0,12]),Buffer.from('ftypisom')]);
  const video = await fetch(`${base}?action=video-upload`,{method:'POST',headers:{Cookie:cookie,'Content-Type':'video/mp4','Origin':`http://127.0.0.1:${port}`},body:tinyMp4});
  assert.equal(video.status,200);
  assert.match((await video.json()).path,/^assets\/uploads\/.+\.mp4$/);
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
