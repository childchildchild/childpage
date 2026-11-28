import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const envFile = process.env.KIDSPAGE_DATA_DIR + '/admin.env';
for (const line of (await readFile(envFile, 'utf8')).split('\n')) {
  const split = line.indexOf('=');
  if (split > 0) process.env[line.slice(0, split)] = line.slice(split + 1);
}
const root = 'http://127.0.0.1';
for (const path of ['/', '/admin/', '/assets/under_ages.png']) {
  const response = await fetch(root + path);
  assert.equal(response.status, 200, path);
  console.log(path, response.status, response.headers.get('content-type'));
}
const api = root + '/api/admin';
const login = await fetch(`${api}?action=login`, {
  method:'POST',
  headers:{'Content-Type':'application/json', Origin:root},
  body:JSON.stringify({user:process.env.ADMIN_USER_ONE,password:process.env.ADMIN_PASSWORD_ONE}),
});
assert.equal(login.status,200);
const cookie = login.headers.get('set-cookie')?.split(';')[0];
assert.ok(cookie);
const content = await fetch(`${api}?action=content`, {headers:{Cookie:cookie}});
assert.equal(content.status,200);
const payload = await content.json();
assert.ok(Array.isArray(payload.content?.items) && payload.sha?.length === 40);
console.log('Admin login and content:', payload.content.items.length, 'items');
process.exit(0);
