import {createHash,randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdir,rename,unlink} from 'node:fs/promises';
import {dirname} from 'node:path';

const windowMs=15*60_000;
const blocked=()=>Object.assign(new Error('Слишком много попыток входа. Повторите через 15 минут.'),{status:429});
const key=value=>createHash('sha256').update(value).digest('hex');

export function createLoginThrottle(file) {
  let queue=Promise.resolve(),pending=0;
  return {
    async run(ip,login,authenticate) {
      if(pending>=4)throw blocked();
      pending++;
      const task=queue.then(async()=>{
        let entries={};
        try{entries=JSON.parse(await readFile(file,'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
        const now=Date.now();
        entries=Object.fromEntries(Object.entries(entries).filter(([,entry])=>entry&&now-entry.first<windowMs));
        const keys=[[key('ip:'+ip),8],[key('account:'+String(login).trim().toLowerCase()),24]];
        if(Object.keys(entries).length>=10000||keys.some(([id,limit])=>(entries[id]?.count||0)>=limit))throw blocked();
        const save=async()=>{
          await mkdir(dirname(file),{recursive:true});
          const temp=file+'.'+randomUUID()+'.tmp';
          try{await writeFile(temp,JSON.stringify(entries),{flag:'wx',mode:0o600});await rename(temp,file);}
          finally{await unlink(temp).catch(()=>{});}
        };
        // Резервируем попытку до проверки пароля, в том числе для параллельных запросов.
        for(const [id]of keys)entries[id]={first:entries[id]?.first||now,count:(entries[id]?.count||0)+1};
        await save();
        const user=await authenticate();
        if(user){for(const [id]of keys)delete entries[id];await save();}
        return user;
      });
      queue=task.catch(()=>{});
      try{return await task;}finally{pending--;}
    },
  };
}
