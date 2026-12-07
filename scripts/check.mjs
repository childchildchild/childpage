import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {createTestSite} from './test-site.mjs';
import {checkBrowser} from './check-browser.mjs';

const site=await createTestSite();
try{
  const get=path=>fetch(site.origin+path);
  const api=(action,body,cookie)=>fetch(site.origin+'/api/admin?action='+action,{method:body?'POST':'GET',headers:{Origin:site.origin,...(body?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})});
  for(const path of ['/','/catalog','/ages/0-3','/ages/4-12','/ages/teens','/sections/space','/sections/games','/read/proverka-stati','/assets/games/words','/not-existing-check']){
    const response=await get(path),html=await response.text();
    assert.equal(response.status,path==='/not-existing-check'?404:200,path);
    assert.match(html,/<title>[^<]+<\/title>/,path);
    assert.match(html,/<meta name="description" content="[^"]+"/,path);
    assert.match(html,/<h1\b/,path);
    for(const value of ['PRIVATE_DRAFT_SENTINEL','PRIVATE_DESCRIPTION_SENTINEL','PRIVATE_BODY_SENTINEL',site.password,site.secret])assert.ok(!html.includes(value),'Служебное значение в '+path);
    assert.ok(!html.includes('<img src=x onerror=alert(1)>'),'Неэкранированный текст в '+path);
    if(path==='/not-existing-check')assert.match(html,/name="robots" content="noindex/);
    console.log('Пройдено:',path);
  }
  const home=await (await get('/')).text();
  for(const id of ['menu-sheet','search-screen','search-input','settings-screen'])assert.ok(home.includes(`id="${id}"`),'Нет панели '+id);
  for(const name of ['script.js','menu-pages.js','catalog.js']){const response=await get('/'+name);assert.equal(response.status,200);assert.ok((await response.text()).length>0);}
  const data=await (await get('/content-data.js')).text();assert.ok(data.includes('check-article'));assert.ok(!data.includes('PRIVATE_'));
  for(const path of ['/content.json','/users.json','/revisions.json','/activity.jsonl','/.env','/selfhost/server.mjs','/upload-tmp/test.mp4'])assert.equal((await get(path)).status,404,path);
  assert.equal((await get('/admin/')).status,200,'Страница входа');
  for(const action of ['content','users','history','analytics','activity','references','backup'])assert.equal((await api(action)).status,401,action);
  for(const action of ['save','upload','video-upload','audio-upload','image-source','user-save'])assert.equal((await api(action,{})).status,401,action);
  const login=await api('login',{user:'check-admin',password:site.password});assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);assert.match(cookie,/SameSite=Strict/);
  const identity=await login.json();assert.ok(!JSON.stringify(identity).includes(site.password));
  const sessionCookie=cookie.split(';')[0];
  assert.equal((await api('content',null,sessionCookie)).status,200);
  const permissions={createMaterials:true,editOwn:true,editOthers:false,publishMaterials:false,deleteMaterials:false,uploadMedia:false,viewStatistics:false,viewActivity:false,manageUsers:false};
  assert.equal((await api('user-save',{login:'check-editor',name:'Проверочный редактор',password:'test-editor-password',avatar:'user',disabled:false,permissions},sessionCookie)).status,200);
  const editor=await api('login',{user:'check-editor',password:'test-editor-password'});assert.equal(editor.status,200);const editorCookie=editor.headers.get('set-cookie').split(';')[0];
  for(const action of ['users','analytics','activity','backup'])assert.equal((await api(action,null,editorCookie)).status,403,action);
  for(const action of ['upload','video-upload','audio-upload','image-source'])assert.equal((await api(action,{},editorCookie)).status,403,action);
  const badFile=await api('upload',{mime:'image/png',base64:Buffer.from('not-an-image').toString('base64')},sessionCookie);assert.equal(badFile.status,400);
  const foreign=await fetch(site.origin+'/api/admin?action=save',{method:'POST',headers:{Cookie:sessionCookie,Origin:'https://other.invalid','Content-Type':'application/json'},body:'{}'});assert.equal(foreign.status,403);
  assert.equal((await get('/api/admin-extra?action=content')).status,404);
  await mkdir(join(site.data,'assets/uploads'),{recursive:true});await writeFile(join(site.data,'assets/uploads/check.png'),'SYNTHETIC_MEDIA');
  const backup=await api('backup',null,sessionCookie);assert.equal(backup.status,200);assert.equal(backup.headers.get('content-type'),'application/gzip');assert.equal(backup.headers.get('cache-control'),'no-store');
  const archive=gunzipSync(Buffer.from(await backup.arrayBuffer()));const archiveText=archive.toString('utf8');
  assert.ok(archiveText.includes('content.json')&&archiveText.includes('SYNTHETIC_MEDIA'));assert.ok(!archiveText.includes(site.password)&&!archiveText.includes(site.secret)&&!archiveText.includes('users.json')&&!archiveText.includes('login-limits.json'));
  const after=JSON.parse(await readFile(join(site.data,'content.json'),'utf8'));assert.deepEqual(after,site.fixture,'Изменены тестовые материалы');
  await checkBrowser(site);
  console.log('Пройдено: меню и поиск присутствуют, их скрипты доступны; вход, права и защита вывода проверены.');
  console.log('Рабочие данные не использовались. Искусственная сборка:',site.work);
}finally{await site.close();}
