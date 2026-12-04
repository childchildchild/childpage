import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,sep,basename} from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
const directory=await mkdtemp(join(tmpdir(),'childpage-analytics-'));
await writeFile(join(directory,'content.json'),JSON.stringify({version:1,items:[{id:'one',type:'article',status:'published'}]}));
await writeFile(join(directory,'analytics.json'),JSON.stringify({days:{},searches:{'2026-12-03':{'q:кот':{query:'кот',count:2,empty:1}}}}));
const reservation=createServer();await new Promise(r=>reservation.listen(0,'127.0.0.1',r));const port=reservation.address().port;await new Promise(r=>reservation.close(r));const base=`http://127.0.0.1:${port}/api/admin`;
const server=spawn(process.execPath,['selfhost/server.mjs'],{windowsHide:true,env:{...process.env,KIDSPAGE_DATA_DIR:directory,CONTENT_FILE:join(directory,'content.json'),PORT:String(port),SCHEDULE_INTERVAL_MS:'3600000',ADMIN_SESSION_SECRET:'analytics-test-only-secret',ADMIN_USER_ONE:'analytics-test',ADMIN_PASSWORD_ONE:'analytics-test-password'},stdio:['ignore','pipe','pipe']});
server.stdout.resume();server.stderr.resume();
const post=(action,body)=>fetch(`${base}?action=${action}`,{method:'POST',headers:{Origin:`http://127.0.0.1:${port}`,'Content-Type':'application/json'},body:JSON.stringify(body)});
try{
  let ready=false;for(let i=0;i<80;i++){try{await fetch(`${base}?action=capabilities`);ready=true;break;}catch{await new Promise(r=>setTimeout(r,50));}}assert(ready);
  assert.equal((await fetch(`${base}?action=analytics`)).status,401);
  const login=await post('login',{user:'analytics-test',password:'analytics-test-password'});assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];const initial=await fetch(`${base}?action=analytics`,{headers:{Cookie:cookie}});assert.equal(initial.status,200);assert.equal((await initial.json()).searches,undefined);
  assert.equal(JSON.parse(await readFile(join(directory,'analytics.json'),'utf8')).searches,undefined);
  for(const event of [{metric:'pageOpen',device:{type:'tablet',os:'iPadOS',browser:'Safari'}},{id:'one',metric:'views'}])assert.equal((await post('track',event)).status,200);
  assert.equal((await post('track',{metric:'search',query:'кот',results:3})).status,400);
  assert.equal((await post('track',{metric:'pageOpen',device:{type:'arbitrary',os:'iOS',browser:'Safari'}})).status,400);
  assert.equal((await post('track',null)).status,400);
  const response=await fetch(`${base}?action=analytics`,{headers:{Cookie:cookie}});assert.equal(response.status,200);
  const data=await response.json(),device=Object.values(Object.values(data.devices)[0])[0];
  assert.equal(data.searches,undefined);assert.equal(device.os,'iPadOS');assert.equal(device.count,1);assert.equal(Object.values(data.days)[0].one.views,1);
  const stored=JSON.parse(await readFile(join(directory,'analytics.json'),'utf8'));assert.deepEqual(stored,data);assert.equal('userAgent' in device,false);assert.equal('model' in device,false);
  console.log('PASS: API rejects search events, removes stored search queries, and preserves device and material statistics.');
}finally{
  const stopped=new Promise(r=>server.once('exit',r));server.kill();await stopped;
  assert(resolve(directory).startsWith(resolve(tmpdir())+sep)&&basename(directory).startsWith('childpage-analytics-'));
  await rm(directory,{recursive:true,force:true});
}
