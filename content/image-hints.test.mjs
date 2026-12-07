import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {withImageHints} from './image-hints.mjs';
test('Размеры берутся из файла, первый экран не становится ленивым, закрытая панель становится',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-images-'));
  try{
    const bytes=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(bytes);bytes.writeUInt32BE(320,16);bytes.writeUInt32BE(240,20);await writeFile(join(dir,'image.png'),bytes);
    const html='<img src="image.png" fetchpriority="high"><dialog><img src="/image.png"></dialog><img src="https://example.test/a.png">';
    const result=await withImageHints(html,dir,join(dir,'index.html'));
    assert.match(result,/<img src="image.png" fetchpriority="high" width="320" height="240" decoding="async">/);
    assert.match(result,/<dialog><img[^>]+loading="lazy"/);
    assert.equal(await withImageHints(result,dir,join(dir,'index.html')),result);
    assert.ok(!result.includes('https://example.test/a.png" width'));
    const category=await withImageHints('<head><base href="/"></head><img src="image.png">',dir,join(dir,'sections/space.html'));
    assert.ok(category.includes('width="320" height="240"'));
  }finally{await rm(dir,{recursive:true,force:true});}
});
