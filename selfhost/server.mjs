import {createServer} from 'node:http';
import {createHash, createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import {readFile, writeFile, mkdir, rename, unlink} from 'node:fs/promises';
import {join, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fetchImage, validImageBytes, validVideoBytes, validate, assertNoNewGames} from '../api/admin.js';
import {applySchedule, updateRevisions} from '../content/material-lifecycle.mjs';
import {recordEvent, interactionResults} from '../content/analytics.mjs';
import {recordSiteEvent} from '../content/site-analytics.mjs';
import {materialActions,boundedActivityLog} from '../content/activity-log.mjs';
import {findReferences} from '../dist/admin/material-references.js';
import {createUserStore,publicAccount} from './users.mjs';
import {allowed,canEdit} from '../dist/admin/access.js';
import {releasedUploads,removeUploads} from './upload-cleanup.mjs';
import {publicBuildChanged} from '../content/public-build.mjs';
import {createLoginThrottle} from './login-throttle.mjs';
import {checkImageSize,checkUploadSpace,streamUpload} from './media-guards.mjs';
import {backupEntries,streamBackup} from './backup.mjs';
import {inNewYearSeason,isNewYearRoute,newYearSeason} from '../content/seasonal.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = resolve(process.env.KIDSPAGE_DATA_DIR || join(root, 'site-data'));
const contentFile = resolve(process.env.CONTENT_FILE || join(dataDir, 'content.json'));
const historyFile = join(dirname(contentFile), 'revisions.json');
const seasonalFile = join(dirname(contentFile), 'seasonal.json');
const activityFile = join(dirname(contentFile), 'activity.jsonl');
const users=createUserStore(join(dirname(contentFile),'users.json'));
const uploadDir = join(dataDir, 'assets', 'uploads');
const port = Number(process.env.PORT || 3000);
const cookieName = 'childpage_admin';
const sessionAge = 12 * 60 * 60;
const maxVideo = 100_000_000;
const execFileAsync = promisify(execFile);
let saveQueue = Promise.resolve();
const loginFailures = new Map();
const loginThrottle=createLoginThrottle(join(dataDir,'login-limits.json'));
let activeUploads=0;
let backupActive=false;
const analyticsFile = join(dirname(contentFile), 'analytics.json');
let analyticsQueue = Promise.resolve();
const trackLimits = new Map();
async function readAnalytics() {
  try { const data=JSON.parse(await readFile(analyticsFile, 'utf8'));if(Object.hasOwn(data,'searches')){delete data.searches;await atomicWrite(analyticsFile,JSON.stringify(data));}return data; }
  catch (error) { if (error.code === 'ENOENT') return {days:{}}; throw error; }
}

function ready() {
  return Boolean(process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_USER_ONE && process.env.ADMIN_PASSWORD_ONE);
}
function equal(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}
function signature(value) {
  return createHmac('sha256', process.env.ADMIN_SESSION_SECRET).update(value).digest('base64url');
}
function sessionFrom(req) {
  const raw = req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!raw) return null;
  const [encoded, signed] = raw.split('.');
  if (!encoded || !signed || !equal(signed, signature(encoded))) return null;
  try {
    const session = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!Number.isFinite(session.expires)||session.expires < Date.now()||typeof session.id!=='string'||!Number.isInteger(session.revision)) return null;
    return session;
  } catch { return null; }
}
function json(res, status, payload, cookie) {
  res.writeHead(status, {
    'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff',
    ...(cookie ? {'Set-Cookie':cookie} : {}),
  });
  res.end(JSON.stringify(payload));
}
function setCookie(value, age) {
  return `${cookieName}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${age}`;
}
function accountCookie(user){const encoded=Buffer.from(JSON.stringify({id:user.id,revision:user.revision,expires:Date.now()+sessionAge*1000})).toString('base64url');return setCookie(`${encoded}.${signature(encoded)}`,sessionAge);}
function sameOrigin(req) {
  if (!req.headers.origin) return true;
  try {
    const origin = new URL(req.headers.origin);
    return origin.host === req.headers.host && (origin.protocol === 'https:' || (origin.protocol === 'http:' && /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host)));
  } catch { return false; }
}
function loginIp(req) {
  return String(req.headers['x-real-ip'] || req.socket.remoteAddress || '').slice(0, 64);
}
function loginBlocked(ip) {
  const now = Date.now();
  for (const [address, attempt] of loginFailures) if (now - attempt.first > 15 * 60_000) loginFailures.delete(address);
  return (loginFailures.get(ip)?.count || 0) >= 8;
}
function recordFailedLogin(ip) {
  const previous = loginFailures.get(ip);
  loginFailures.set(ip, {count:(previous?.count || 0) + 1,first:previous?.first || Date.now()});
}
async function body(req, maxBytes) {
  if (Number(req.headers['content-length']) > maxBytes) throw Object.assign(new Error('Файл слишком большой.'), {status:413});
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error('Файл слишком большой.'), {status:413});
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function jsonBody(req, maxBytes = 4_000_000) {
  try { return JSON.parse((await body(req, maxBytes)).toString('utf8')); }
  catch (error) { if (error.status) throw error; throw Object.assign(new Error('Не удалось прочитать запрос.'), {status:400}); }
}
async function currentContent() {
  const bytes = await readFile(contentFile);
  return {content:JSON.parse(bytes.toString('utf8')), sha:createHash('sha1').update(bytes).digest('hex'), bytes};
}
async function atomicWrite(path, bytes) {
  await mkdir(dirname(path), {recursive:true});
  const temp = `${path}.${randomUUID()}.tmp`;
  try { await writeFile(temp, bytes, {flag:'wx',mode:0o600}); await rename(temp, path); }
  catch (error) { await unlink(temp).catch(() => {}); throw error; }
}
async function seasonalEnabled() {
  try {
    return JSON.parse(await readFile(seasonalFile, 'utf8')).enabled === true;
  } catch (error) {
    if (error.code === 'ENOENT') return true;
    throw error;
  }
}
async function build() {
  await execFileAsync(process.execPath, [join(root, 'build.mjs')], {
    cwd:root, env:{...process.env, CONTENT_FILE:contentFile}, timeout:120_000,
  });
}
function locked(operation) {
  const result = saveQueue.then(operation);
  saveQueue = result.catch(() => {});
  return result;
}
async function readRevisions() {
  try { return JSON.parse(await readFile(historyFile, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
}
async function retainActivity(entries = []) {
  const raw = await readFile(activityFile, 'utf8').catch(error => { if (error.code === 'ENOENT') return ''; throw error; });
  const bounded = boundedActivityLog(raw, entries);
  if (bounded !== raw) await atomicWrite(activityFile, bounded);
}
async function persist(updated, previous, actor = 'Система', options = {}) {
  const history = await readRevisions();
  const previousContent = await validate(previous.content);
  const revisions = updateRevisions(previousContent, updated, history);
  const rebuild = publicBuildChanged(previousContent, updated);
  const bytes = Buffer.from(JSON.stringify(updated, null, 2) + '\n');
  await atomicWrite(historyFile, JSON.stringify(revisions, null, 2) + '\n');
  try {
    await atomicWrite(contentFile, bytes);
    if (rebuild) await build();
  } catch (error) {
    await atomicWrite(contentFile, previous.bytes);
    await atomicWrite(historyFile, JSON.stringify(history, null, 2) + '\n');
    if (rebuild) await build().catch(() => {});
    throw error;
  }
  const entries = materialActions(previous.content, updated, actor, new Date().toISOString(), options);
  if (entries.length) await retainActivity(entries);
  // Content, revisions and any required public build must succeed before deleting bytes.
  // This executes under saveQueue, so another save cannot interleave with cleanup.
  try {
    const cleanup = await removeUploads(uploadDir, releasedUploads(previous.content, history, updated, revisions));
    if (cleanup.failed.length) console.error('upload-cleanup', cleanup.failed);
  } catch (error) { console.error('upload-cleanup', error.message); }
  return {sha:createHash('sha1').update(bytes).digest('hex'), content:updated};
}
async function runSchedule() {
  if (!ready()) return;
  return locked(async () => {
    const previous = await currentContent();
    const updated = applySchedule(previous.content);
    if (updated !== previous.content) await persist(await validate(updated), previous);
  });
}
async function upload(bytes, extension) {
  await mkdir(uploadDir, {recursive:true});
  const name = `${Date.now()}-${randomUUID()}.${extension}`;
  await writeFile(join(uploadDir, name), bytes, {flag:'wx', mode:0o644});
  return {path:`assets/uploads/${name}`};
}

async function handler(req, res) {
  let uploadSlot=false;
  if (!ready()) return json(res, 503, {error:'Админка на сервере ещё не настроена.'});
  if (!['GET','POST'].includes(req.method)) return json(res, 405, {error:'Метод не поддерживается.'});
  if (req.method === 'POST' && !sameOrigin(req)) return json(res, 403, {error:'Запрос с другого сайта отклонён.'});
  const url = new URL(req.url, 'http://localhost');
  const action = url.searchParams.get('action');
  const session = sessionFrom(req);
  try {
    if (action === 'seasonal-status' && req.method === 'GET') {
      return json(res, 200, {enabled: await seasonalEnabled(), ...newYearSeason, now: Date.now()});
    }
    if (action === 'capabilities' && req.method === 'GET') return json(res, 200, {localVideoUpload:true});
    if (action === 'interaction-results' && req.method === 'GET') {
      const {content} = await locked(currentContent);
      const item = content.items.find(item => item.id === url.searchParams.get('id') && item.status === 'published' && item.type === 'article');
      const block = item?.bodyBlocks?.find(block => block.id === url.searchParams.get('blockId') && ['poll','quiz'].includes(block.type));
      if (!block) return json(res, 404, {error:'Блок не найден.'});
      await analyticsQueue;
      return json(res, 200, interactionResults(await readAnalytics(), item, block));
    }
    if (action === 'track' && req.method === 'POST') {
      const input = await jsonBody(req, 1024);
      const now = Date.now();
      for (const [key, value] of trackLimits) if (now - value.start > 60_000) trackLimits.delete(key);
      const key = loginIp(req);
      const limit = trackLimits.get(key) || {start:now,count:0};
      if (++limit.count > 240 || trackLimits.size > 10000) return json(res, 429, {error:'Слишком много событий.'});
      trackLimits.set(key, limit);
      const task = analyticsQueue.then(async () => {
        const {content} = await locked(currentContent);
        const data = await readAnalytics();
        if (!(input?.metric==='pageOpen'?recordSiteEvent(data,input):recordEvent(data, content.items, input))) throw Object.assign(new Error('Неверное событие.'), {status:400});
        await atomicWrite(analyticsFile, JSON.stringify(data));
        if (['pollAnswers','quizAnswers'].includes(input.metric)) {
          const item = content.items.find(item => item.id === input.id);
          const block = item.bodyBlocks.find(block => block.id === input.blockId);
          return interactionResults(data, item, block);
        }
      });
      analyticsQueue = task.catch(() => {});
      const result = await task;
      return json(res, 200, {ok:true, ...(result ? {results:result} : {})});
    }
    if (action === 'login' && req.method === 'POST') {
      const ip = loginIp(req);
      const input = await jsonBody(req,2048);
      const user = await loginThrottle.run(ip,String(input.user||''),()=>users.authenticate(String(input.user || ''),input.password));
      if (!user) return json(res, 401, {error:'Неверный логин или пароль.'});
      return json(res, 200, {user:user.login,account:publicAccount(user)},accountCookie(user));
    }
    if (action === 'logout' && req.method === 'POST') return json(res, 200, {ok:true}, setCookie('', 0));
    if (!session) return json(res, 401, {error:'Войдите в админку.'});
    const account=await users.account(session);
    const requirePermission=key=>{if(!allowed(account,key))throw Object.assign(new Error('У вас нет доступа к этому действию.'),{status:403});};
    if (action === 'seasonal-settings') {
      if (!account.owner) return json(res, 403, {error:'Настройка доступна только владельцу сайта.'});
      if (req.method === 'GET') return json(res, 200, {enabled: await seasonalEnabled()});
      const {enabled} = (await jsonBody(req, 1024)) ?? {};
      if (typeof enabled !== 'boolean') return json(res, 400, {error:'Укажите, включено ли сезонное оформление.'});
      await locked(() => atomicWrite(seasonalFile, JSON.stringify({enabled})));
      return json(res, 200, {enabled});
    }
    if(action==='users'&&req.method==='GET')return json(res,200,{users:await users.list(session)});
    if(action==='user-save'&&req.method==='POST'){const user=await users.update(session,await jsonBody(req,16000));return json(res,200,{account:publicAccount(user)},user.id===account.id?accountCookie(user):undefined);}
    if(action==='profile'&&req.method==='POST')return json(res,200,{account:await users.profile(session,await jsonBody(req,2048))});
    if(action==='password'&&req.method==='POST'){
      const key=`password:${account.id}`;if(loginBlocked(key))return json(res,429,{error:'Слишком много попыток. Повторите через 15 минут.'});
      try{const user=await users.changePassword(session,await jsonBody(req,2048));loginFailures.delete(key);return json(res,200,{account:publicAccount(user)},accountCookie(user));}catch(error){if(error.status===400)recordFailedLogin(key);throw error;}
    }
    if (action === 'session' && req.method === 'GET') return json(res, 200, {user:account.login,account});
    if(action==='backup'&&req.method==='GET'){
      requirePermission('manageUsers');
      if(backupActive)throw Object.assign(new Error('Резервная копия уже скачивается. Повторите позже.'),{status:429});
      backupActive=true;
      try{
        return await locked(async()=>{
          if(activeUploads)throw Object.assign(new Error('Дождитесь окончания загрузки файлов и повторите скачивание.'),{status:409});
          const {bytes}=await currentContent();
          const entries=await backupEntries(bytes,uploadDir);
          res.writeHead(200,{'Content-Type':'application/gzip','Content-Disposition':`attachment; filename="kidspage-backup-${new Date().toISOString().slice(0,10)}.tar.gz"`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
          await streamBackup(entries,res);
        });
      }finally{backupActive=false;}
    }
    if(action==='analytics')requirePermission('viewStatistics');
    if(action==='activity')requirePermission('viewActivity');
    if(['upload','video-upload','audio-upload','image-source'].includes(action))requirePermission('uploadMedia');
    if(['upload','video-upload','audio-upload','image-source'].includes(action)&&req.method==='POST'){
      if(backupActive||activeUploads>=2)throw Object.assign(new Error('Сейчас выполняется копирование или загрузка файлов. Повторите чуть позже.'),{status:429});
      activeUploads++;uploadSlot=true;
      await checkUploadSpace(dataDir);
    }
    if (action === 'analytics' && req.method === 'GET') {
      await analyticsQueue;
      return json(res, 200, await readAnalytics());
    }
    if (action === 'references' && req.method === 'GET') {
      const {content} = await locked(currentContent);
      const target = content.items.find(item => item.id === url.searchParams.get('id'));
      if (!target) return json(res, 404, {error:'Материал не найден.'});
      return json(res, 200, {items:findReferences(content.items, target, [String(req.headers.host || '').split(':')[0]])});
    }
    if (action === 'content' && req.method === 'GET') {
      const {content,sha} = await locked(currentContent);
      return json(res, 200, {content,sha,...await users.contentAccess(session,content.items)});
    }
    if (action === 'activity' && req.method === 'GET') {
      const kind = String(url.searchParams.get('kind') || '');
      const query = String(url.searchParams.get('q') || '').trim().toLocaleLowerCase('ru').slice(0,160);
      const offset = Math.max(0, Number.parseInt(url.searchParams.get('offset') || '0', 10) || 0);
      const raw = await readFile(activityFile, 'utf8').catch(error => { if (error.code === 'ENOENT') return ''; throw error; });
      const entries = raw.trim() ? raw.trim().split('\n').map(line => JSON.parse(line)).reverse().filter(entry => (!kind || entry.kind === kind) && (!query || entry.title.toLocaleLowerCase('ru').includes(query))) : [];
      const names = await users.activityNames(session);
      const page = entries.slice(offset,offset+100).map(entry => entry.actorName || !names[String(entry.actor).toLowerCase()] ? entry : {...entry, actorName:names[String(entry.actor).toLowerCase()]});
      return json(res, 200, {entries:page,total:entries.length});
    }
    if (action === 'history' && req.method === 'GET') {
      const id = url.searchParams.get('id');
      return json(res, 200, await locked(async () => {
        const {content} = await currentContent();
        const item=content.items.find(item => item.id === id);if(!item) throw Object.assign(new Error('Материал не найден.'), {status:404});
        const access=await users.contentAccess(session,content.items);if(!canEdit(access.account,access.owners,item))throw Object.assign(new Error('Нет доступа к истории этого материала.'),{status:403});
        const revisions = (await readRevisions())[id];
        return {revisions:Array.isArray(revisions) ? revisions : []};
      }));
    }
    if (action === 'save' && req.method === 'POST') {
      const input = await jsonBody(req);
      let updated;
      try { updated = await validate(input.content); }
      catch (error) { throw Object.assign(error, {status:400}); }
      return json(res, 200, await locked(async () => {
        const previous = await currentContent();
        if (input.sha !== previous.sha) throw Object.assign(new Error('Материалы изменились в другой вкладке. Обновите список и повторите правку.'), {status:409});
        assertNoNewGames(updated, previous.content);
        return users.saveContent(session,await validate(previous.content),updated,(actor,identity)=>persist(updated,previous,actor,{autosave:input.mode === 'autosave',actorName:identity.name,actorId:identity.id}));
      }));
    }
    if (action === 'upload' && req.method === 'POST') {
      const input = await jsonBody(req, 10_000_000);
      const formats = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','image/gif':'gif','video/mp4':'mp4','video/webm':'webm'};
      const maxBase64=input.mime==='image/gif'?4*Math.ceil(7_000_000/3):3_700_000;
      if (!formats[input.mime] || typeof input.base64 !== 'string' || input.base64.length > maxBase64 || !/^[a-zA-Z0-9+/=]+$/.test(input.base64)) throw Object.assign(new Error('Фото — до 2,5 МБ, GIF — до 7 МБ.'), {status:400});
      const bytes = Buffer.from(input.base64, 'base64');
      if (bytes.toString('base64') !== input.base64 || !(input.mime.startsWith('video/') ? validVideoBytes(input.mime, bytes) && bytes.length <= 2_500_000 : validImageBytes(input.mime, bytes))) throw Object.assign(new Error('Неверный формат файла.'), {status:400});
      if(input.mime.startsWith('image/'))checkImageSize(input.mime,bytes);
      return json(res, 200, await upload(bytes, formats[input.mime]));
    }
    if (action === 'video-upload' && req.method === 'POST') {
      const mime = req.headers['content-type']?.split(';')[0];
      if (!['video/mp4','video/webm'].includes(mime)) throw Object.assign(new Error('Выберите MP4 или WebM.'), {status:400});
      return json(res, 200, await streamUpload(req,dataDir,mime==='video/webm'?'webm':'mp4',head=>validVideoBytes(mime,head),maxVideo));
    }
    if (action === 'audio-upload' && req.method === 'POST') {
      if (req.headers['content-type']?.split(';')[0] !== 'audio/mpeg') throw Object.assign(new Error('Выберите MP3.'), {status:400});
      return json(res,200,await streamUpload(req,dataDir,'mp3',bytes=>{
      const id3=bytes.length>=10&&bytes.toString('ascii',0,3)==='ID3'&&[2,3,4].includes(bytes[3]);
      const frame=bytes.length>=4&&bytes[0]===255&&(bytes[1]&224)===224&&(bytes[1]&24)!==8&&(bytes[1]&6)!==0&&(bytes[2]&240)!==0&&(bytes[2]&240)!==240&&(bytes[2]&12)!==12;
        return id3||frame;
      },maxVideo));
    }
    if (action === 'image-source' && req.method === 'POST') {
      const input = await jsonBody(req);
      return json(res, 200, await fetchImage(String(input.url || '')));
    }
    return json(res, 404, {error:'Действие не найдено.'});
  } catch (error) {
    console.error(action, error);
    if(res.headersSent){res.destroy();return;}
    return json(res, error.status || 500, {error:error.status ? error.message : 'Не удалось выполнить действие. Попробуйте ещё раз.'});
  } finally {
    if(uploadSlot)activeUploads--;
  }
}

async function serveNewYear(req, res, url) {
  if (!['GET','HEAD'].includes(req.method)) return json(res, 405, {error:'Метод не поддерживается.'});
  const enabled = await seasonalEnabled() && inNewYearSeason();
  if (enabled && url.pathname !== '/sections/new_year') {
    res.writeHead(302, {'Location':'/sections/new_year', 'Cache-Control':'no-store'});
    res.end();
    return;
  }
  const file = enabled ? join(root, 'selfhost', 'generated-new-year.html') : join(root, 'dist', '404.html');
  const html = await readFile(file);
  res.writeHead(enabled ? 200 : 404, {
    'Content-Type':'text/html; charset=utf-8',
    'Cache-Control':'no-store',
    'X-Robots-Tag':'noindex, nofollow',
  });
  res.end(req.method === 'HEAD' ? undefined : html);
}

createServer((req,res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); }
  catch { return json(res,400,{error:'Неверный адрес.'}); }
  if (isNewYearRoute(url)) {
    serveNewYear(req,res,url).catch(() => json(res,503,{error:'Раздел временно недоступен.'}));
    return;
  }
  if (url.pathname !== '/api/admin') return json(res, 404, {error:'Не найдено.'});
  handler(req,res).catch(error => { console.error(error); if (!res.headersSent) json(res,500,{error:'Ошибка сервера.'}); });
}).listen(port, '127.0.0.1', () => {
  console.log(`Admin API listening on 127.0.0.1:${port}`);
  locked(() => retainActivity()).then(() => runSchedule()).catch(error => console.error('startup', error));
});
setInterval(() => runSchedule().catch(error => console.error('schedule', error)), Math.max(1000, Number(process.env.SCHEDULE_INTERVAL_MS) || 15_000)).unref();
