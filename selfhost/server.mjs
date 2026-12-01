import {createServer} from 'node:http';
import {createHash, createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import {readFile, writeFile, mkdir, rename, unlink} from 'node:fs/promises';
import {join, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fetchImage, validImageBytes, validate, assertNoNewGames} from '../api/admin.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = resolve(process.env.KIDSPAGE_DATA_DIR || join(root, 'site-data'));
const contentFile = resolve(process.env.CONTENT_FILE || join(dataDir, 'content.json'));
const uploadDir = join(dataDir, 'assets', 'uploads');
const port = Number(process.env.PORT || 3000);
const cookieName = 'childpage_admin';
const sessionAge = 12 * 60 * 60;
const maxVideo = 100_000_000;
const execFileAsync = promisify(execFile);
let saveQueue = Promise.resolve();
const loginFailures = new Map();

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
    if (session.expires < Date.now()) return null;
    const users = [process.env.ADMIN_USER_ONE, process.env.ADMIN_USER_TWO].filter(Boolean);
    return users.includes(session.user) ? session : null;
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
async function jsonBody(req) {
  try { return JSON.parse((await body(req, 4_000_000)).toString('utf8')); }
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
function validMp4(bytes) {
  if (bytes.length < 12 || bytes.length > maxVideo || bytes.toString('ascii', 4, 8) !== 'ftyp') return false;
  return ['isom','iso2','mp41','mp42','avc1','M4V ','MSNV'].includes(bytes.toString('ascii', 8, 12));
}
async function upload(bytes, extension) {
  await mkdir(uploadDir, {recursive:true});
  const name = `${Date.now()}-${randomUUID()}.${extension}`;
  await writeFile(join(uploadDir, name), bytes, {flag:'wx', mode:0o644});
  return {path:`assets/uploads/${name}`};
}

async function handler(req, res) {
  if (!ready()) return json(res, 503, {error:'Админка на сервере ещё не настроена.'});
  if (!['GET','POST'].includes(req.method)) return json(res, 405, {error:'Метод не поддерживается.'});
  if (req.method === 'POST' && !sameOrigin(req)) return json(res, 403, {error:'Запрос с другого сайта отклонён.'});
  const url = new URL(req.url, 'http://localhost');
  const action = url.searchParams.get('action');
  const session = sessionFrom(req);
  try {
    if (action === 'capabilities' && req.method === 'GET') return json(res, 200, {localVideoUpload:true});
    if (action === 'login' && req.method === 'POST') {
      const ip = loginIp(req);
      if (loginBlocked(ip)) return json(res, 429, {error:'Слишком много попыток входа. Повторите через 15 минут.'});
      const input = await jsonBody(req);
      const user = String(input.user || '');
      const password = String(input.password || '');
      const first = equal(user, process.env.ADMIN_USER_ONE) && equal(password, process.env.ADMIN_PASSWORD_ONE);
      const second = Boolean(process.env.ADMIN_USER_TWO && process.env.ADMIN_PASSWORD_TWO) && equal(user, process.env.ADMIN_USER_TWO) && equal(password, process.env.ADMIN_PASSWORD_TWO);
      if (!first && !second) { recordFailedLogin(ip); return json(res, 401, {error:'Неверный логин или пароль.'}); }
      loginFailures.delete(ip);
      const encoded = Buffer.from(JSON.stringify({user,expires:Date.now()+sessionAge*1000})).toString('base64url');
      return json(res, 200, {user}, setCookie(`${encoded}.${signature(encoded)}`, sessionAge));
    }
    if (action === 'logout' && req.method === 'POST') return json(res, 200, {ok:true}, setCookie('', 0));
    if (!session) return json(res, 401, {error:'Войдите в админку.'});
    if (action === 'session' && req.method === 'GET') return json(res, 200, {user:session.user});
    if (action === 'content' && req.method === 'GET') {
      const {content,sha} = await currentContent();
      return json(res, 200, {content,sha});
    }
    if (action === 'save' && req.method === 'POST') {
      const input = await jsonBody(req);
      const updated = await validate(input.content);
      return json(res, 200, await locked(async () => {
        const previous = await currentContent();
        if (input.sha !== previous.sha) throw Object.assign(new Error('Материалы изменились в другой вкладке. Обновите список и повторите правку.'), {status:409});
        assertNoNewGames(updated, previous.content);
        const bytes = Buffer.from(JSON.stringify(updated, null, 2) + '\n');
        await atomicWrite(contentFile, bytes);
        try { await build(); }
        catch (error) { await atomicWrite(contentFile, previous.bytes); await build().catch(() => {}); throw error; }
        return {sha:createHash('sha1').update(bytes).digest('hex')};
      }));
    }
    if (action === 'upload' && req.method === 'POST') {
      const input = await jsonBody(req);
      const formats = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif','image/gif':'gif','video/mp4':'mp4'};
      if (!formats[input.mime] || typeof input.base64 !== 'string' || input.base64.length > 3_700_000 || !/^[a-zA-Z0-9+/=]+$/.test(input.base64)) throw Object.assign(new Error('Проверьте формат и размер файла (до 2,5 МБ).'), {status:400});
      const bytes = Buffer.from(input.base64, 'base64');
      if (bytes.toString('base64') !== input.base64 || !(input.mime === 'video/mp4' ? validMp4(bytes) && bytes.length <= 2_500_000 : validImageBytes(input.mime, bytes))) throw Object.assign(new Error('Неверный формат файла.'), {status:400});
      return json(res, 200, await upload(bytes, formats[input.mime]));
    }
    if (action === 'video-upload' && req.method === 'POST') {
      if (req.headers['content-type']?.split(';')[0] !== 'video/mp4') throw Object.assign(new Error('Выберите MP4.'), {status:400});
      const bytes = await body(req, maxVideo);
      if (!validMp4(bytes)) throw Object.assign(new Error('Проверьте формат MP4 (до 100 МБ).'), {status:400});
      return json(res, 200, await upload(bytes, 'mp4'));
    }
    if (action === 'image-source' && req.method === 'POST') {
      const input = await jsonBody(req);
      return json(res, 200, await fetchImage(String(input.url || '')));
    }
    return json(res, 404, {error:'Действие не найдено.'});
  } catch (error) {
    console.error(action, error);
    return json(res, error.status || 500, {error:error.status ? error.message : 'Не удалось выполнить действие. Попробуйте ещё раз.'});
  }
}

createServer((req,res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/preview') {
    if (!sessionFrom(req)) {
      res.writeHead(401, {'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'});
      res.end('Войдите в админку.');
      return;
    }
    readFile(join(root, 'dist', 'preview.html')).then(bytes => {
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Frame-Options':'SAMEORIGIN',"Content-Security-Policy":"default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: https:; style-src 'self'; script-src 'self'; font-src 'self'; frame-ancestors 'self'"});
      res.end(bytes);
    }).catch(() => json(res, 404, {error:'Страница предпросмотра не найдена.'}));
    return;
  }
  if (!req.url?.startsWith('/api/admin')) return json(res, 404, {error:'Не найдено.'});
  handler(req,res).catch(error => { console.error(error); if (!res.headersSent) json(res,500,{error:'Ошибка сервера.'}); });
}).listen(port, '127.0.0.1', () => console.log(`Admin API listening on 127.0.0.1:${port}`));
