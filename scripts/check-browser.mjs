import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {access,readdir} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

export async function checkBrowser(site) {
  const candidates=[process.env.KIDSPAGE_TEST_BROWSER];
  if(process.platform==='win32'){
    candidates.push('C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe');
    const cache=join(homedir(),'.cache/puppeteer/chrome');
    for(const version of (await readdir(cache).catch(()=>[])).sort().reverse())candidates.push(join(cache,version,'chrome-win64/chrome.exe'));
  }else candidates.push('/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome');
  let browser;
  for(const candidate of candidates.filter(Boolean)){try{await access(candidate);browser=candidate;break;}catch{}}
  if(!browser)throw new Error('Для проверки меню и поиска нужен установленный Chrome или Edge. Укажите путь через KIDSPAGE_TEST_BROWSER; библиотеки не требуются.');
  const {stdout}=await promisify(execFile)(browser,[
    '--headless=new','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync',
    '--no-first-run','--no-default-browser-check','--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=127.0.0.1;localhost',
    '--user-data-dir='+join(site.work,'browser-profile'),'--virtual-time-budget=6000','--dump-dom',site.origin+'/__check/browser.html',
  ],{timeout:30000,maxBuffer:2_000_000});
  const result=stdout.match(/<p id="browser-result">([^<]+)<\/p>/)?.[1];
  assert.equal(result,'BROWSER_CHECK_PASS','Проверка меню и поиска: '+(result||'браузер не вернул результат'));
  console.log('Пройдено в браузере: меню, поиск, фокус поля, результат поиска и блокировка постороннего скрипта политикой CSP.');
}
