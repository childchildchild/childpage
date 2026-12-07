import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {createLoginThrottle} from './login-throttle.mjs';
import {checkImageSize,streamUpload} from './media-guards.mjs';

test('Ограничение входа переживает перезапуск, не хранит имена и адреса открыто',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-limits-'));
  try{
    const file=join(dir,'limits.json');let checks=0;
    for(let i=0;i<8;i++)assert.equal(await createLoginThrottle(file).run('test-address','test-login',async()=>{checks++;return null;}),null);
    await assert.rejects(createLoginThrottle(file).run('test-address','test-login',async()=>{checks++;}),{status:429});
    assert.equal(checks,8);
    const stored=await readFile(file,'utf8');assert.ok(!stored.includes('test-address')&&!stored.includes('test-login'));
    for(let i=0;i<16;i++)await createLoginThrottle(file).run('other-'+i,'test-login',async()=>null);
    await assert.rejects(createLoginThrottle(file).run('fresh-address','test-login',async()=>true),{status:429});
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('Параллельные запросы не создают безграничную очередь проверок пароля',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-parallel-'));
  try{
    const limiter=createLoginThrottle(join(dir,'limits.json'));
    let active=0,maximum=0;
    const results=await Promise.allSettled(Array.from({length:12},()=>limiter.run('one-ip','one-name',async()=>{active++;maximum=Math.max(maximum,active);await new Promise(resolve=>setTimeout(resolve,5));active--;return null;})));
    assert.equal(maximum,1);assert.equal(results.filter(result=>result.status==='rejected'&&result.reason.status===429).length,8);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('Большое разрешение и повреждённый заголовок изображения отклоняются',()=>{
  const png=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.writeUInt32BE(200,16);png.writeUInt32BE(100,20);
  assert.doesNotThrow(()=>checkImageSize('image/png',png));
  png.writeUInt32BE(16001,16);assert.throws(()=>checkImageSize('image/png',png),{status:400});
  assert.throws(()=>checkImageSize('image/png',Buffer.from('not an image')),{status:400});
});
test('Потоковая загрузка удаляет временный файл при неверном формате и превышении размера',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-upload-'));
  const request=bytes=>Object.assign(Readable.from([bytes]),{headers:{}});
  try{
    await assert.rejects(streamUpload(request(Buffer.alloc(10)),dir,'mp4',()=>false),{status:400});
    await assert.rejects(streamUpload(request(Buffer.alloc(11)),dir,'mp4',()=>true,10),{status:413});
    assert.deepEqual(await readdir(join(dir,'upload-tmp')),[]);
    assert.deepEqual(await readdir(join(dir,'assets/uploads')),[]);
    const result=await streamUpload(request(Buffer.from('test-media')),dir,'mp3',()=>true);
    assert.equal((await readFile(join(dir,result.path))).toString(),'test-media');
    assert.ok(!result.path.includes('..'));
  }finally{await rm(dir,{recursive:true,force:true});}
});
