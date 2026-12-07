import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {backupEntries,tarEntries} from './backup.mjs';

export function readTar(bytes) {
  const files=new Map();
  for(let offset=0;offset+512<=bytes.length;){
    const header=bytes.subarray(offset,offset+512);if(header.every(value=>value===0))break;
    const text=(at,len)=>header.toString('utf8',at,at+len).split('\0')[0];
    const stored=parseInt(text(148,8).trim(),8);let checksum=0;for(let i=0;i<512;i++)checksum+=i>=148&&i<156?32:header[i];assert.equal(checksum,stored,'Контрольная сумма TAR');
    const prefix=text(345,155),name=(prefix?prefix+'/':'')+text(0,100),size=parseInt(text(124,12),8);
    offset+=512;files.set(name,bytes.subarray(offset,offset+size));offset+=Math.ceil(size/512)*512;
  }
  return files;
}
test('Архив содержит только материалы и обычные загрузки, с корректными заголовками TAR',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-backup-'));
  try{
    await mkdir(join(dir,'uploads'));await writeFile(join(dir,'uploads/photo.png'),'synthetic-photo');await writeFile(join(dir,'users.json'),'DO_NOT_COPY');
    const entries=await backupEntries(Buffer.from('{"version":1,"items":[]}'),join(dir,'uploads'));
    const chunks=[];for await(const chunk of tarEntries(entries))chunks.push(chunk);
    const tar=Buffer.concat(chunks),files=readTar(tar);assert.deepEqual([...files.keys()],['content.json','assets/uploads/photo.png']);assert.equal(files.get('assets/uploads/photo.png').toString(),'synthetic-photo');
    assert.equal(parseInt(tar.toString('ascii',100,108),8),0o600);
    const mediaHeader=512+Math.ceil(entries[0].size/512)*512;assert.equal(parseInt(tar.toString('ascii',mediaHeader+100,mediaHeader+108),8),0o644);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('Вложенная папка не приводит к копированию произвольных данных',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-backup-folder-'));
  try{await mkdir(join(dir,'nested'));await assert.rejects(backupEntries(Buffer.from('{}'),dir),{status:409});}
  finally{await rm(dir,{recursive:true,force:true});}
});
test('Файл окружения в папке загрузок не попадает в архив',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-backup-private-'));
  try{await writeFile(join(dir,'private.env'),'SYNTHETIC_PRIVATE_SENTINEL');await assert.rejects(backupEntries(Buffer.from('{}'),dir),{status:409});}
  finally{await rm(dir,{recursive:true,force:true});}
});
test('Символическая ссылка не раскрывает файл вне загрузок',{skip:process.platform==='win32'},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'kidspage-backup-link-'));
  try{await mkdir(join(dir,'uploads'));await writeFile(join(dir,'private.txt'),'DO_NOT_COPY');await symlink(join(dir,'private.txt'),join(dir,'uploads/link.txt'));await assert.rejects(backupEntries(Buffer.from('{}'),join(dir,'uploads')),{status:409});}
  finally{await rm(dir,{recursive:true,force:true});}
});
