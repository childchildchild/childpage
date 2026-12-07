import {open} from 'node:fs/promises';
import {resolve,dirname,sep} from 'node:path';
import {imageSize} from './image-size.mjs';

const dimensions=new Map();
export async function withImageHints(html,dist,page) {
  const root=resolve(dist),directory=/<base\b[^>]*href=["']\/["']/i.test(html)?root:dirname(resolve(page));
  let output='',end=0;
  for(const match of html.matchAll(/<img\b[^>]*>/gi)){
    let tag=match[0];
    const source=tag.match(/\bsrc=["']([^"']+)["']/i)?.[1];
    if(source&&!/^(?:https?:|data:|blob:|\/\/)/i.test(source)){
      const path=resolve(source.startsWith('/')?root:directory,'.'+(source.startsWith('/')?'':'/')+source.split(/[?#]/)[0]);
      if(path.startsWith(root+sep)){
        if(!dimensions.has(path)){
          let handle;
          try{handle=await open(path,'r');const buffer=Buffer.alloc(65536);const {bytesRead}=await handle.read(buffer,0,buffer.length,0);dimensions.set(path,imageSize(buffer.subarray(0,bytesRead)));}
          catch(error){if(error.code!=='ENOENT')throw error;dimensions.set(path,null);}
          finally{await handle?.close();}
        }
        const size=dimensions.get(path);
        if(size?.width&&size?.height&&!/\b(?:width|height)\s*=/i.test(tag))tag=tag.replace(/>$/,` width="${size.width}" height="${size.height}">`);
      }
    }
    const before=html.slice(0,match.index);
    const inDialog=before.lastIndexOf('<dialog')>before.lastIndexOf('</dialog>');
    if(inDialog&&!/\bloading=/.test(tag))tag=tag.replace(/>$/,' loading="lazy">');
    if(!/\bdecoding=/.test(tag))tag=tag.replace(/>$/,' decoding="async">');
    output+=html.slice(end,match.index)+tag;end=match.index+match[0].length;
  }
  return output+html.slice(end);
}
