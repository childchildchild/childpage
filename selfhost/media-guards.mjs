import {createWriteStream} from 'node:fs';
import {mkdir,rename,unlink,statfs,chmod} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {imageSize} from '../content/image-size.mjs';

export function checkImageSize(mime,bytes) {
  const size=imageSize(bytes);
  // Для AVIF нужен отдельный разбор контейнера: существующую поддержку сохраняем.
  if(!size&&mime==='image/avif')return;
  if(!size||!size.width||!size.height||size.width>16000||size.height>16000||size.width*size.height>40_000_000)throw Object.assign(new Error('Изображение слишком большое или повреждено. Максимум — 40 млн пикселей и 16 000 по каждой стороне.'),{status:400});
}
export async function checkUploadSpace(dataDir) {
  await mkdir(dataDir,{recursive:true});
  const disk=await statfs(dataDir,{bigint:true});
  if(disk.bavail*disk.bsize<456_000_000n)throw Object.assign(new Error('На сервере недостаточно места для загрузки. Сообщите администратору.'),{status:507});
}
export async function streamUpload(req,dataDir,extension,validate,maxBytes=100_000_000) {
  if(Number(req.headers['content-length'])>maxBytes)throw Object.assign(new Error('Файл слишком большой.'),{status:413});
  const temporary=join(dataDir,'upload-tmp'),uploads=join(dataDir,'assets','uploads');
  await mkdir(temporary,{recursive:true,mode:0o700});
  await mkdir(uploads,{recursive:true});
  const name=Date.now()+'-'+randomUUID()+'.'+extension,temp=join(temporary,name);
  let size=0,head=Buffer.alloc(0);
  const guard=new Transform({transform(chunk,encoding,callback){
    size+=chunk.length;
    if(size>maxBytes)return callback(Object.assign(new Error('Файл слишком большой.'),{status:413}));
    if(head.length<65536)head=Buffer.concat([head,chunk.subarray(0,65536-head.length)]);
    callback(null,chunk);
  }});
  try{
    await pipeline(req,guard,createWriteStream(temp,{flags:'wx',mode:0o600}));
    if(!size||!validate(head,size))throw Object.assign(new Error('Неверный формат файла.'),{status:400});
    await chmod(temp,0o644);
    await rename(temp,join(uploads,name));
    return {path:'assets/uploads/'+name};
  }finally{await unlink(temp).catch(()=>{});}
}
