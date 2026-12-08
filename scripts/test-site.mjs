import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createServer,request} from 'node:http';
import {mkdir,mkdtemp,readFile,writeFile,copyFile} from 'node:fs/promises';
import {resolve,dirname,join,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';

const run=promisify(execFile);
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export async function createTestSite() {
  await mkdir(join(project,'.qa'),{recursive:true});
  const work=await mkdtemp(join(project,'.qa/check-'));
  const {stdout}=await run('git',['ls-files','build.mjs','content','dist','selfhost','api'],{cwd:project});
  for(const name of stdout.trim().split(/\r?\n/)){
    if(!/\.(?:mjs|js|css|html)$/.test(name)||/\.test\.mjs$/.test(name)||name.startsWith('dist/assets/uploads/')||name==='dist/content-data.js'||name==='dist/articles-data.js')continue;
    const target=join(work,name);await mkdir(dirname(target),{recursive:true});await copyFile(join(project,name),target);
  }
  await writeFile(join(work,'package.json'),' {"type":"module"}');
  await writeFile(join(work,'content/optimized-images.json'),'{}');
  await mkdir(join(work,'dist/assets/optimized'),{recursive:true});
  await copyFile(join(project,'dist/assets/optimized/planet.webp'),join(work,'dist/assets/optimized/planet.webp'));
  const data=join(work,'data');await mkdir(data,{recursive:true});
  const fixture={version:1,items:[
    {id:'check-article',slug:'proverka-stati',type:'article',status:'published',title:'Проверочная статья <img src=x onerror=alert(1)>',description:'Описание проверочной статьи.',body:'Текст проверочной статьи.',category:'space',ages:['4-12'],publishedAt:'2026-12-01T10:00:00Z'},
    {id:'check-game',slug:'proverka-igry',type:'game',status:'published',title:'Собери слово',description:'Проверочная игра.',category:'games',gameUrl:'assets/games/words',publishedAt:'2026-12-01T10:00:00Z'},
    {id:'check-draft',slug:'skrytyj',type:'article',status:'draft',title:'PRIVATE_DRAFT_SENTINEL',description:'PRIVATE_DESCRIPTION_SENTINEL',body:'PRIVATE_BODY_SENTINEL'},
  ]};
  const contentFile=join(data,'content.json');await writeFile(contentFile,JSON.stringify(fixture));
  const env={PATH:process.env.PATH,...(process.env.SystemRoot?{SystemRoot:process.env.SystemRoot}:{}),CONTENT_FILE:contentFile};
  await run(process.execPath,['build.mjs'],{cwd:work,env,timeout:120000,maxBuffer:2_000_000});
  const portServer=createServer();await new Promise(resolve=>portServer.listen(0,'127.0.0.1',resolve));const port=portServer.address().port;await new Promise(resolve=>portServer.close(resolve));
  const password='test-'+randomUUID(),secret=randomUUID();
  const api=spawn(process.execPath,['selfhost/server.mjs'],{cwd:work,env:{...env,KIDSPAGE_DATA_DIR:data,PORT:String(port),SCHEDULE_INTERVAL_MS:'600000',ADMIN_USER_ONE:'check-admin',ADMIN_PASSWORD_ONE:password,ADMIN_SESSION_SECRET:secret},stdio:['ignore','pipe','pipe']});
  api.stdout.resume();api.stderr.resume();
  const sockets=new Set();
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json'};
  const server=createServer(async(req,res)=>{
    if(req.url==='/__check/browser.html'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end('<!doctype html><html><body><iframe src="/"></iframe><script src="/__check/browser.js"></script></body></html>');return;
    }
    if(req.url==='/__check/browser.js'){
      res.writeHead(200,{'Content-Type':'text/javascript'}).end(`
        const frame=document.querySelector('iframe');
        frame.addEventListener('load',async()=>{
          const pause=()=>new Promise(resolve=>setTimeout(resolve,450));
          try{
            const d=frame.contentDocument,w=frame.contentWindow;
            w.childpagePreferences.set('reduceMotion',true);
            const planet=d.querySelector('.planet');await planet.decode();
            for(const width of [390,1452]){
              frame.width=String(width);frame.height='844';await pause();
              const box=planet.getBoundingClientRect();
              if(!box.width||!box.height||Math.abs(box.width/box.height-planet.naturalWidth/planet.naturalHeight)>0.01)throw new Error('Планета потеряла исходные пропорции');
            }
            d.querySelector('[aria-label="Открыть меню"]').click();await pause();
            if(!d.querySelector('#menu-sheet').open)throw new Error('Меню не открылось');
            d.querySelector('#menu-back').click();await pause();
            if(d.querySelector('#menu-sheet').open)throw new Error('Меню не закрылось');
            d.querySelector('[aria-label="Открыть поиск"]').click();await pause();
            const input=d.querySelector('#search-input');
            if(!d.querySelector('#search-screen').open||d.activeElement!==input)throw new Error('Поиск или его фокус не открылись');
            if(w.getComputedStyle(input).outlineStyle==='none')throw new Error('Фокус поля поиска невидим');
            input.value='Проверочная';input.dispatchEvent(new w.Event('input',{bubbles:true}));await pause();
            if(!d.querySelector('#search-results .search-result'))throw new Error('Статья не найдена');
            if(d.querySelector('#search-results').innerHTML.includes('<img src="x"'))throw new Error('Небезопасный вывод текста');
            const injected=d.createElement('script');injected.textContent='window.__untrustedScriptExecuted=true';d.head.append(injected);await pause();
            if(w.__untrustedScriptExecuted)throw new Error('CSP не заблокировала посторонний скрипт');
            document.body.append(Object.assign(document.createElement('p'),{id:'browser-result',textContent:'BROWSER_CHECK_PASS'}));
          }catch(error){document.body.append(Object.assign(document.createElement('p'),{id:'browser-result',textContent:'BROWSER_CHECK_FAIL: '+error.message}));}
        },{once:true});
      `);return;
    }
    if(req.url.startsWith('/api/admin')){
      const proxy=request({host:'127.0.0.1',port,path:req.url,method:req.method,headers:req.headers},incoming=>{res.writeHead(incoming.statusCode,incoming.headers);incoming.pipe(res);});
      proxy.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});req.pipe(proxy);return;
    }
    try{
      const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const name=path==='/'?'index.html':path==='/admin/'?'admin/index.html':path.slice(1)+(extname(path)?'':'.html');
      const file=resolve(work,'dist',name);
      if(!file.startsWith(join(work,'dist')+sep))throw new Error('Путь вне сайта');
      let bytes,status=200;
      try{bytes=await readFile(file);}catch(error){if(error.code!=='ENOENT')throw error;bytes=await readFile(join(work,'dist/404.html'));status=404;}
      res.writeHead(status,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(bytes);
    }catch{res.writeHead(400).end();}
  });
  server.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));});
  try{
    for(let i=0;i<100;i++){
      if(api.exitCode!==null)throw new Error('Тестовый API завершился');
      try{const response=await fetch(`http://127.0.0.1:${port}/api/admin?action=capabilities`);if(response.status===200)break;}catch{}
      if(i===99)throw new Error('Тестовый API не запустился');
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    return {work,data,fixture,password,secret,origin:`http://127.0.0.1:${server.address().port}`,async close(){api.kill();if(api.exitCode===null)await new Promise(resolve=>api.once('exit',resolve));for(const socket of sockets)socket.destroy();await new Promise(resolve=>server.close(resolve));}};
  }catch(error){api.kill();throw error;}
}
