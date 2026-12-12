// Keep the full editor and reports out of the unauthenticated login page.
const form = document.querySelector('#login-form');
const login = document.querySelector('#login-view');
const loading = document.querySelector('#admin-loading');
const notice = document.querySelector('#notice');
let busy = false;

function showLogin(message = '') {
  loading.hidden = true;
  login.hidden = false;
  if (message) { notice.textContent = message; notice.classList.add('show', 'error'); }
}
async function auth(action, values) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`/api/admin?action=${action}`, {
      method:values ? 'POST' : 'GET', credentials:'same-origin', cache:'no-store', signal:controller.signal,
      ...(values ? {headers:{'Content-Type':'application/json'},body:JSON.stringify(values)} : {}),
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error || 'Не удалось войти в панель.'), {status:response.status});
    return result;
  } finally { clearTimeout(timer); }
}
async function loadAdmin() {
  try { await import('./admin.js?v=20261212-markdown-interactions'); form.removeEventListener('submit', submit); }
  catch (error) {
    throw new Error('Не удалось загрузить панель. Обновите страницу и повторите вход.', {cause:error});
  }
}
const errorMessage = error => error.name === 'AbortError' ? 'Сервер не ответил вовремя. Повторите вход.' : error instanceof TypeError ? 'Нет связи с сервером. Проверьте соединение и повторите вход.' : error.message;
async function submit(event) {
  event.preventDefault();
  if (busy) return;
  busy = true;
  const button = form.querySelector('button'); button.disabled = true;
  notice.classList.remove('show','error');
  try {
    const values = new FormData(form);
    await auth('login', {user:values.get('user'),password:values.get('password')});
    form.elements.password.value = '';
    await loadAdmin();
  } catch (error) {
    if (form.contains(button)) showLogin(errorMessage(error));
  } finally { busy = false; button.disabled = false; }
}
form.addEventListener('submit', submit);
try { await auth('session'); await loadAdmin(); }
catch (error) { showLogin(error.status === 401 ? '' : errorMessage(error)); }
