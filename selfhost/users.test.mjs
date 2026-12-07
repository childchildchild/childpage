import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {spawn} from 'node:child_process';
import {createUserStore,assertContentAccess,publicAccount} from './users.mjs';
import {permissions,defaultPermissions} from '../dist/admin/access.js';
const env={ADMIN_USER_ONE:'admin',ADMIN_PASSWORD_ONE:'initial-admin-pass',ADMIN_USER_TWO:'editor',ADMIN_PASSWORD_TWO:'initial-editor-pass'};
const session=user=>({id:user.id,revision:user.revision});
const input=(overrides={})=>({login:'writer',name:'Автор',avatar:'cat',password:'writer-password',permissions:defaultPermissions(),disabled:false,...overrides});
const rejects=(promise,status)=>assert.rejects(promise,error=>error.status===status);
test('migration, profiles, password changes, resets, disabling, revocation and restart',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-users-'));try{
    const file=join(dir,'users.json'),store=createUserStore(file,env),admin=await store.authenticate('admin',env.ADMIN_PASSWORD_ONE),adminSession=session(admin),legacy=await store.authenticate('editor',env.ADMIN_PASSWORD_TWO);
    assert.ok(admin.owner);assert.equal(legacy.permissions.editOthers,true);assert.equal(legacy.permissions.publishMaterials,true);assert.equal(legacy.permissions.manageUsers,false);
    const user=await store.update(adminSession,input()),original=session(user);assert.equal((await store.list(adminSession)).length,3);assert.equal(JSON.stringify(await store.list(adminSession)).includes('password'),false);assert.equal((await readFile(file,'utf8')).includes('writer-password'),false);
    await rejects(store.update(original,input({login:'hacker'})),403);await rejects(store.list(original),403);
    await rejects(store.changePassword(original,{currentPassword:'wrong',newPassword:'new-password-long'}),400);
    const changed=await store.changePassword(original,{currentPassword:'writer-password',newPassword:'new-password-long'});await rejects(store.account(original),401);assert.equal(await store.authenticate('writer','writer-password'),null);assert.ok(await store.authenticate('WRITER','new-password-long'));
    await store.profile(session(changed),{name:'Другое имя',avatar:'rocket'});assert.equal((await store.account(session(changed))).avatar,'rocket');
    const updated=await store.update(adminSession,input({id:user.id,password:'',permissions:{...defaultPermissions(),viewStatistics:true}}));await rejects(store.account(session(changed)),401);assert.ok((await store.account(session(updated))).permissions.viewStatistics);
    const disabled=await store.update(adminSession,input({id:user.id,password:'',disabled:true}));assert.equal(await store.authenticate('writer','new-password-long'),null);await rejects(store.account(session(updated)),401);
    const restored=await store.update(adminSession,input({id:disabled.id,password:'reset-password-long'}));assert.ok(await store.authenticate('writer','reset-password-long'));await rejects(store.account(session(disabled)),401);
    await rejects(store.update(adminSession,input({id:admin.id,login:'admin',permissions:Object.fromEntries(Object.keys(permissions).map(key=>[key,true])),disabled:true,password:''})),400);
    await rejects(store.update(adminSession,input({login:'WRITER'})),400);await rejects(store.update(adminSession,input({avatar:'<script>'})),400);
    const second=createUserStore(file,{...env,ADMIN_PASSWORD_ONE:'outdated-env-password'});assert.ok(await second.authenticate('writer','reset-password-long'));assert.equal((await second.list(adminSession)).length,3);assert.equal(publicAccount(restored).password,undefined);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('server permission checks cover every content mutation, including crafted full saves',()=>{
  const own={id:'own',status:'draft',title:'Own'},other={id:'other',status:'draft',title:'Other'},user={id:'writer',permissions:defaultPermissions()},owners={own:'writer',other:'admin'},base={version:1,items:[own,other]};
  const attempt=items=>assertContentAccess(user,owners,base,{version:1,items});
  assert.doesNotThrow(()=>attempt([{...own,title:'Updated'},other]));assert.doesNotThrow(()=>attempt([own,other,{id:'new',status:'draft'}]));
  for(const rows of [[own,{...other,title:'Hacked'}],[{...own,status:'published'},other],[{...own,status:'scheduled'},other],[{...own,pinOrder:1},other],[other],[own],[{...own,status:'trashed'},other]])assert.throws(()=>attempt(rows),error=>error.status===403);
  const live={...own,status:'published'},liveBase={items:[live,other]};assert.throws(()=>assertContentAccess(user,owners,liveBase,{items:[{...live,title:'Changed live'},other]}),error=>error.status===403);
  const deleting={...user,permissions:{...user.permissions,deleteMaterials:true}};assert.doesNotThrow(()=>assertContentAccess(deleting,owners,liveBase,{items:[{...live,status:'trashed'},other]}));
  const trash={...own,status:'trashed',previousStatus:'published'};assert.throws(()=>assertContentAccess(deleting,owners,{items:[trash]},{items:[live]}),error=>error.status===403);
});
test('creation ownership is server-assigned and protected across saves',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-owner-'));try{
    const store=createUserStore(join(dir,'users.json'),env),admin=await store.authenticate('admin',env.ADMIN_PASSWORD_ONE),writer=await store.update(session(admin),input()),old={version:1,items:[{id:'legacy',status:'draft'}]},updated={version:1,items:[...old.items,{id:'new',status:'draft'}]};let calls=0;
    const saved=await store.saveContent(session(writer),old,updated,async (actor,identity)=>{calls++;assert.equal(actor,'writer');assert.deepEqual(identity,{id:writer.id,name:writer.name});return {sha:'test',content:updated};});assert.equal(saved.owners.legacy,admin.id);assert.equal(saved.owners.new,writer.id);
    const names=await store.activityNames(session(admin));assert.equal(names.writer,writer.name);assert.equal(Object.hasOwn(names,'password'),false);
    await rejects(store.saveContent(session(writer),updated,{...updated,items:updated.items.map(item=>({...item,title:'Modify all'}))},()=>calls++),403);assert.equal(calls,1);
    const edited={...updated,items:updated.items.map(item=>item.id==='new'?{...item,title:'Own edit'}:item)};await store.saveContent(session(writer),updated,edited,async()=>({content:edited}));
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('HTTP routes enforce permissions and invalidate real signed cookies',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-users-api-')),port=3993,base=`http://127.0.0.1:${port}/api/admin`;let server;
  try{
    // Run the real save/auth handlers in isolation. Only the unrelated public build is stubbed.
    for(const file of ['selfhost/server.mjs','selfhost/users.mjs','selfhost/upload-cleanup.mjs','selfhost/login-throttle.mjs','selfhost/media-guards.mjs','selfhost/backup.mjs','api/admin.js','dist/admin/access.js','dist/admin/material-references.js',...['material-lifecycle','public-build','analytics','site-analytics','activity-log','game-url','playlists','cartoons','rich-content','text-palette','tags','slugs','image-size'].map(name=>`content/${name}.mjs`)]){const target=join(dir,file);await mkdir(dirname(target),{recursive:true});await copyFile(new URL('../'+file,import.meta.url),target);}
    await writeFile(join(dir,'package.json'),JSON.stringify({type:'module'}));await writeFile(join(dir,'build.mjs'),`import {writeFile} from 'node:fs/promises';await writeFile(new URL('./built.txt',import.meta.url),'ok');`);
    await writeFile(join(dir,'activity.jsonl'),Array.from({length:10003},(_,index)=>JSON.stringify({actor:'admin',kind:'changed',materialId:'old',title:`Old action ${index}`,at:'2026-12-01T10:00:00Z'})).join('\n')+'\n');
    await writeFile(join(dir,'content.json'),JSON.stringify({version:1,items:[]}));server=spawn(process.execPath,[join(dir,'selfhost/server.mjs')],{cwd:dir,env:{...process.env,...env,ADMIN_SESSION_SECRET:'isolated-test-session-secret',KIDSPAGE_DATA_DIR:dir,PORT:String(port),SCHEDULE_INTERVAL_MS:'600000'},stdio:['ignore','ignore','pipe'],windowsHide:true});server.stderr.resume();
    for(let i=0;i<60;i++){if(server.exitCode!==null)throw new Error('Тестовый API завершился до запуска');try{await fetch(`${base}?action=capabilities`,{signal:AbortSignal.timeout(1000)});break;}catch{await new Promise(resolve=>setTimeout(resolve,100));}}
    const call=(action,body,cookie)=>fetch(`${base}?action=${action}`,{method:body?'POST':'GET',headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json',Origin:`http://127.0.0.1:${port}`}:{})},body:body?JSON.stringify(body):undefined});
    const login=await call('login',{user:'admin',password:env.ADMIN_PASSWORD_ONE});assert.equal(login.status,200);const cookie=login.headers.get('set-cookie').split(';')[0];assert.equal((await login.json()).account.owner,true);
    const startupLog=(await readFile(join(dir,'activity.jsonl'),'utf8')).trim().split('\n');assert.equal(startupLog.length,10000);assert.equal(JSON.parse(startupLog[0]).title,'Old action 3');
    const create=await call('user-save',input(),cookie);assert.equal(create.status,200);const user=(await create.json()).account;assert.equal(user.password,undefined);
    const signed=await call('login',{user:'writer',password:'writer-password'});const writerCookie=signed.headers.get('set-cookie').split(';')[0];
    for(const action of ['users','analytics','activity'])assert.equal((await call(action,null,writerCookie)).status,403,action);
    assert.equal((await call('user-save',input({login:'escalated'}),writerCookie)).status,403);
    const change=await call('password',{currentPassword:'writer-password',newPassword:'changed-password'},writerCookie);assert.equal(change.status,200);const newCookie=change.headers.get('set-cookie').split(';')[0];assert.equal((await call('session',null,writerCookie)).status,401);assert.equal((await call('session',null,newCookie)).status,200);
    assert.equal((await call('content',null,newCookie)).status,200);
    let live=await(await call('content',null,newCookie)).json();const draft={id:'own-draft',type:'article',status:'draft',title:'Own draft',description:'Text',body:'Body'};
    const saved=await call('save',{content:{version:1,items:[draft]},sha:live.sha},newCookie);assert.equal(saved.status,200,await saved.clone().text());live=await saved.json();assert.equal(live.owners[draft.id],user.id);await assert.rejects(readFile(join(dir,'built.txt'),'utf8'),{code:'ENOENT'});
    const otherSave=await call('save',{content:{version:1,items:[...live.content.items,{...draft,id:'admin-draft',title:'Admin draft'}]},sha:live.sha},cookie);assert.equal(otherSave.status,200);live=await otherSave.json();
    const attack=await call('save',{content:{...live.content,items:live.content.items.map(item=>item.id==='admin-draft'?{...item,title:'Hacked'}:item)},sha:live.sha},newCookie);assert.equal(attack.status,403);
    const ownEdit=await call('save',{content:{...live.content,items:live.content.items.map(item=>item.id==='own-draft'?{...item,title:'Own edit'}:item)},sha:live.sha},newCookie);assert.equal(ownEdit.status,200,await ownEdit.clone().text());
    const activityFile=join(dir,'activity.jsonl'),rawActivity=await readFile(activityFile,'utf8');
    assert.equal(rawActivity.trim().split('\n').length,10000);
    await writeFile(activityFile,rawActivity+JSON.stringify({actor:'writer',kind:'changed',materialId:'own-draft',title:'Legacy action',at:new Date().toISOString()})+'\n');
    assert.equal((await call('profile',{name:'New nickname',avatar:'cat'},newCookie)).status,200);
    const activity=await(await call('activity',null,cookie)).json();
    assert.equal(activity.entries.find(entry=>entry.title==='Legacy action').actorName,'New nickname');
    assert.equal(activity.entries.find(entry=>entry.actorId===user.id).actorName,user.name);
    const beforePublish=await(await call('content',null,cookie)).json();
    const published=await call('save',{content:{...beforePublish.content,items:beforePublish.content.items.map(item=>item.id===draft.id?{...item,status:'published',publishedAt:new Date().toISOString()}:item)},sha:beforePublish.sha},cookie);
    assert.equal(published.status,200,await published.text());assert.equal(await readFile(join(dir,'built.txt'),'utf8'),'ok');
    await writeFile(join(dir,'built.txt'),'unchanged');
    const beforePrivateEdit=await(await call('content',null,cookie)).json();
    const privateEdit=await call('save',{content:{...beforePrivateEdit.content,items:beforePrivateEdit.content.items.map(item=>item.id==='admin-draft'?{...item,title:'Private edit'}:item)},sha:beforePrivateEdit.sha},cookie);
    assert.equal(privateEdit.status,200,await privateEdit.text());assert.equal(await readFile(join(dir,'built.txt'),'utf8'),'unchanged');
    const noUploads=await call('user-save',input({id:user.id,password:'',permissions:{...defaultPermissions(),uploadMedia:false}}),cookie);assert.equal(noUploads.status,200);assert.equal((await call('session',null,newCookie)).status,401);
    const relogin=await call('login',{user:'writer',password:'changed-password'}),limited=relogin.headers.get('set-cookie').split(';')[0];assert.equal((await call('upload',{mime:'image/png',base64:'eA=='},limited)).status,403);
    assert.equal((await call('save',{content:{version:1,items:[{id:'blocked',type:'article',status:'published',title:'X',description:'X',body:'Text',publishedAt:new Date().toISOString()}]},sha:(await(await call('content',null,limited)).json()).sha},limited)).status,403);
  }finally{if(server){server.kill();await new Promise(resolve=>server.once('exit',resolve));}await rm(dir,{recursive:true,force:true});}
});
