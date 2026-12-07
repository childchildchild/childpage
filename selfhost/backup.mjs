import {open,readdir,lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createGzip} from 'node:zlib';

function header(name,size,mtime,mode) {
  const block=Buffer.alloc(512);
  const field=(text,at,length)=>{if(Buffer.byteLength(text)>=length)throw new Error('Слишком длинное имя файла в архиве.');block.write(text,at,length,'utf8');};
  const number=(value,at,length)=>field(Math.floor(value).toString(8).padStart(length-1,'0'),at,length);
  const split=name.lastIndexOf('/');
  field(name.slice(split+1),0,100);if(split>=0)field(name.slice(0,split),345,155);
  number(mode,100,8);number(0,108,8);number(0,116,8);number(size,124,12);number(mtime,136,12);
  block.fill(32,148,156);block[156]=48;block.write('ustar\0',257,'ascii');block.write('00',263,'ascii');
  const checksum=block.reduce((sum,value)=>sum+value,0);
  block.write(checksum.toString(8).padStart(6,'0')+'\0 ',148,'ascii');
  return block;
}
export async function backupEntries(contentBytes,uploadDir) {
  const entries=[{name:'content.json',bytes:contentBytes,size:contentBytes.length,mtime:Math.floor(Date.now()/1000)}];
  const files=await readdir(uploadDir,{withFileTypes:true}).catch(error=>{if(error.code==='ENOENT')return [];throw error;});
  for(const entry of files){
    if(!entry.isFile()||entry.isSymbolicLink()||entry.name.startsWith('.')||!/^[-a-zA-Z0-9_.]+\.(?:jpe?g|png|gif|webp|avif|mp4|webm|mp3)$/i.test(entry.name)||Buffer.byteLength(entry.name)>=100)throw Object.assign(new Error('В папке загрузок найден нестандартный файл. Сообщите администратору.'),{status:409});
    const path=join(uploadDir,entry.name),info=await lstat(path);
    if(!info.isFile()||info.isSymbolicLink())throw Object.assign(new Error('Состав загрузок изменился. Повторите скачивание.'),{status:409});
    entries.push({name:'assets/uploads/'+entry.name,path,size:info.size,mtime:Math.floor(info.mtimeMs/1000)});
  }
  return entries;
}
export async function* tarEntries(entries) {
  for(const entry of entries){
    yield header(entry.name,entry.size,entry.mtime,entry.bytes?0o600:0o644);
    if(entry.bytes)yield entry.bytes;
    else {
      const handle=await open(entry.path,constants.O_RDONLY|(constants.O_NOFOLLOW||0));
      try{
        const info=await handle.stat();if(!info.isFile()||info.size!==entry.size)throw new Error('Файл изменился во время копирования.');
        let total=0;
        for await(const chunk of handle.createReadStream({autoClose:false})){total+=chunk.length;if(total>entry.size)throw new Error('Файл изменился во время копирования.');yield chunk;}
        if(total!==entry.size)throw new Error('Файл изменился во время копирования.');
      }finally{await handle.close();}
    }
    const padding=(512-entry.size%512)%512;if(padding)yield Buffer.alloc(padding);
  }
  yield Buffer.alloc(1024);
}
export function streamBackup(entries,response) {
  return pipeline(Readable.from(tarEntries(entries)),createGzip({level:6}),response);
}
