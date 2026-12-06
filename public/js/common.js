const GENRES = ['Жарти','Мультфільм','Історія','Спорт','Музика','Короткі відео','Ігри','Навчання','Кіно',
  'Подорожі','Кулінарія','Технології','Природа','Тварини','Влог'];
async function api(url, opts) {
  const resp = await fetch(url, Object.assign({ headers: { 'Content-Type': 'application/json' } }, opts));
  const raw = await resp.text();
  let data = {};

  try {
    data = JSON.parse(raw);
  } catch (e) {
    if (!resp.ok) data = { error: 'Сервер видав помилку ' + resp.status + ', глянь термінал' };
  }
  if (!resp.ok) {
    const err = new Error(data.error || 'Щось пішло не так');
    err.status = resp.status;
    throw err;
  }
  return data;
}

function escapeHtml(str) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  if (str === null || str === undefined) str = '';
  return String(str).replace(/[&<>"']/g, ch => map[ch]);
}

async function renderNav() {
  const nav = document.getElementById('navRight');
  if (!nav) return;

  let user = null;
  try {
    user = await api('/api/me');
  } catch (e) {}

  if (!user) {
    nav.innerHTML =
      '<a href="/login.html" class="btn btn-ghost btn-sm">Увійти</a> ' +
      '<a href="/register.html" class="btn btn-accent btn-sm">Реєстрація</a>';
    return;
  }

  nav.innerHTML = `
    <span class="text-secondary small d-none d-md-inline">Привіт, ${escapeHtml(user.name)}</span>
    <a href="/add.html" class="btn btn-ghost btn-sm">+ Додати</a>
    <button id="logoutBtn" class="btn btn-ghost btn-sm">Вийти</button>`;

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try {
      await api('/api/logout', { method: 'POST' });
    } catch (e) {}
    location.href = '/login.html';
  });
}

document.addEventListener('DOMContentLoaded', renderNav);