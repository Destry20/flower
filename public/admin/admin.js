const $ = (id) => document.getElementById(id);

async function api(path, options){
  const res = await fetch('/api/admin' + path, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    ...options
  });
  let body = null;
  try{ body = await res.json(); }catch(e){ /* no body */ }
  if(!res.ok) throw Object.assign(new Error((body && body.error) || ('HTTP ' + res.status)), { body });
  return body;
}

function fmtTime(ts){
  return new Date(ts).toLocaleString();
}

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
}

function renderTraffic(traffic, counts){
  $('statToday').textContent = traffic.today;
  $('statTotal').textContent = traffic.total;
  $('statUsers').textContent = counts.users;
  $('statCards').textContent = counts.cards;
  $('statCardsSaved').textContent = counts.cardsSaved;
  $('statBotToday').textContent = traffic.todayBot;

  const max = Math.max(1, ...traffic.last7Days.map(d => d.count));
  $('trafficBars').innerHTML = traffic.last7Days.map(d =>
    `<div class="bar" style="height:${Math.max(2, Math.round(d.count / max * 76))}px"><span>${d.count}</span></div>`
  ).join('');
  $('trafficLabels').innerHTML = traffic.last7Days.map(d =>
    `<div>${d.date.slice(5)}</div>`
  ).join('');
}

function renderStatus(siteEnabled){
  const dot = $('statusDot');
  const text = $('statusText');
  const btn = $('toggleSiteBtn');
  dot.className = 'status-dot ' + (siteEnabled ? 'on' : 'off');
  text.textContent = siteEnabled ? 'Site is online' : 'Site is OFF (maintenance page shown to visitors)';
  btn.textContent = siteEnabled ? 'Turn site off' : 'Turn site back on';
  btn.className = siteEnabled ? 'danger' : '';
}

function renderErrors(errors){
  const el = $('errorsList');
  if(!errors.length){
    el.innerHTML = '<div class="empty">No errors reported.</div>';
    return;
  }
  el.innerHTML = `<table><thead><tr><th>Time</th><th>Message</th><th>Page</th><th></th></tr></thead><tbody>${
    errors.map(e => `
      <tr>
        <td>${fmtTime(e.ts)}</td>
        <td class="msg">${escapeHtml(e.message)}${e.stack ? `<div class="stack">${escapeHtml(e.stack)}</div>` : ''}</td>
        <td class="msg">${escapeHtml(e.url)}</td>
        <td class="dismiss"><button data-id="${e.id}" title="Dismiss" aria-label="Dismiss">✕</button></td>
      </tr>
    `).join('')
  }</tbody></table>`;
  el.querySelectorAll('td.dismiss button').forEach(btn => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try{ await api('/errors/' + btn.dataset.id, { method: 'DELETE' }); await loadDashboard(); }
      catch(e){ btn.disabled = false; }
    });
  });
}

// Раньше сервер уже считал последние посещения (traffic.recent), но экран
// их просто никак не показывал — данные уходили в никуда. Показываем здесь.
// Каждый визит теперь помечен bot:true/false (см. isBotUserAgent в db.js) —
// боты предпросмотра ссылок в мессенджерах дёргают те же "/" и "/c/<id>",
// что и живые люди, и раньше их было не отличить в этом списке.
function renderRecent(recent){
  const el = $('recentList');
  if(!recent.length){
    el.innerHTML = '<div class="empty">No visits recorded yet.</div>';
    return;
  }
  el.innerHTML = `<table><thead><tr><th>Time</th><th>Page</th><th>Type</th></tr></thead><tbody>${
    recent.map(r => `<tr><td>${fmtTime(r.ts)}</td><td class="msg">${escapeHtml(r.path)}</td><td>${
      r.bot ? '<span class="tag tag-bot">bot</span>'
        : (r.suspicious ? '<span class="tag tag-suspicious" title="Same page hit 3+ times within seconds — likely a monitor/scraper spoofing a real browser">rapid?</span>' : '<span class="tag tag-visitor">visitor</span>')
    }</td></tr>`).join('')
  }</tbody></table>`;
}

// Кнопка удаления — общий паттерн для users/cards/groups ниже: подтверждение,
// DELETE-запрос по указанному пути, перезагрузка всего дашборда после успеха
// (проще, чем точечно убирать одну строку из трёх разных списков — счётчики
// вверху тоже должны обновиться). Селектор нарочно смотрит на [data-id], а не
// просто на "td.del button" — у карточек в той же ".del"-колонке теперь есть
// ещё и кнопка "Preview" (data-shortid, без data-id), и без уточнения она бы
// тоже поймала обработчик удаления.
function bindDeleteButtons(container, pathPrefix, confirmMsg){
  container.querySelectorAll('td.del button[data-id]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if(!confirm(confirmMsg)) return;
      btn.disabled = true;
      try{ await api(pathPrefix + encodeURIComponent(btn.dataset.id), { method: 'DELETE' }); await loadDashboard(); }
      catch(e){ btn.disabled = false; alert(e.message); }
    });
  });
}

// Названия и цвета фонов для админки — тот же набор id, что у BACKGROUNDS в
// public/script/main.js и BACKGROUND_IDS в server/db.js. Цвет — основной тон
// фона (для кружка-образца рядом с названием), не точная копия градиента.
const BACKGROUNDS = {
  cream:   { label: 'Cream',    color: '#F0E4CE' },
  blush:   { label: 'Blush',    color: '#F6DDE2' },
  sage:    { label: 'Sage',     color: '#DCE6D6' },
  night:   { label: 'Night',    color: '#1B2038' },
  snow:    { label: 'Winter',   color: '#D3E2EF' },
  newyear: { label: 'New Year', color: '#15304E' },
  sakura:  { label: 'Sakura',   color: '#F3DCEB' },
  sunset:  { label: 'Sunset',   color: '#E99A82' }
};

function bgDot(id){
  const info = BACKGROUNDS[id];
  return `<span class="bg-dot" style="background:${info ? info.color : '#ccc'}"></span>`;
}
function bgLabel(id){
  return BACKGROUNDS[id] ? BACKGROUNDS[id].label : id;
}

// Какие фоны выбирают. Два среза (см. getBackgroundStats в db.js): "new cards"
// — каждая созданная открытка, включая гостевые, с момента запуска подсчёта;
// "on server" — открытки, лежащие на сервере (за аккаунтом и гостевые короткие
// ссылки), за всё время, это единственная история до запуска подсчёта.
function renderBackgrounds(bg){
  const el = $('backgroundsList');
  const trackedTotal = bg.ids.reduce((s, id) => s + bg.tracked[id], 0);
  const storedTotal = bg.ids.reduce((s, id) => s + bg.stored[id], 0);
  // Сортируем по числу выборов среди новых открыток, при равенстве — по
  // сохранённым, чтобы до первых пингов список не был случайным.
  const ids = [...bg.ids].sort((a, b) => (bg.tracked[b] - bg.tracked[a]) || (bg.stored[b] - bg.stored[a]));
  const pct = (n, total) => total ? Math.round(n / total * 100) : 0;
  el.innerHTML = `<table class="bg-table"><thead><tr>
      <th>Background</th>
      <th>New cards${bg.since ? ' since ' + escapeHtml(new Date(bg.since).toLocaleDateString()) : ''}</th>
      <th class="num"></th>
      <th class="num">Cards on server</th>
    </tr></thead><tbody>${
    ids.map(id => `<tr>
      <td><span class="bg-name">${bgDot(id)}${escapeHtml(bgLabel(id))}</span></td>
      <td style="width:38%"><div class="bg-bar"><i style="width:${pct(bg.tracked[id], trackedTotal)}%"></i></div></td>
      <td class="num">${bg.tracked[id]} <span class="updated-at">(${pct(bg.tracked[id], trackedTotal)}%)</span></td>
      <td class="num">${bg.stored[id]} <span class="updated-at">(${pct(bg.stored[id], storedTotal)}%)</span></td>
    </tr>`).join('')
  }</tbody></table>
  <div class="updated-at" style="margin-top:10px;">"New cards" counts every card people create — guests included, whose cards only live inside the link — from the day tracking started${bg.since ? '' : ' (the first card created from now on starts it)'}. "Cards on server" is only what's stored here (saved to an account or guest short links), all time.</div>`;
}

// Длинные списки (signups / cards / group cards): прокручиваемая рамка и под
// ней "Showing N of M" + кнопки подгрузки. Автообновление раз в минуту
// перерисовывает список с тем же числом строк и возвращает прокрутку на место,
// иначе открытая порция схлопывалась бы обратно до 15 каждую минуту.
const PAGE_STEP = 25;
const listLimit = { users: 0, cards: 0, groups: 0 }; // 0 — значит "по умолчанию"
function defaultLimit(){ return searchQuery ? 50 : 15; }
function limitFor(key){ return Math.max(listLimit[key], defaultLimit()); }
function listUrl(key){
  const params = new URLSearchParams({ limit: limitFor(key) });
  if(searchQuery) params.set('q', searchQuery);
  return '/' + key + '?' + params.toString();
}
async function reloadList(key){
  const res = await api(listUrl(key));
  if(key === 'users') renderUsers(res.users, res.total);
  else if(key === 'cards') renderCards(res.cards, res.total);
  else renderGroups(res.groups, res.total);
}

// pendingScroll[key] — индекс строки, к которой прокрутить рамку после
// перерисовки: после "Show more" это первая строка новой порции (иначе не видно,
// что что-то подгрузилось), после "Collapse" — самый верх. Без него (обычное
// автообновление) прокрутка остаётся где была.
const pendingScroll = {};
function mountList(key, el, tableHtml, shown, total){
  const prev = el.querySelector('.list-scroll');
  const prevTop = prev ? prev.scrollTop : 0;
  const firstNewRow = pendingScroll[key];
  delete pendingScroll[key];
  const remaining = total - shown;
  el.innerHTML = `<div class="list-scroll">${tableHtml}</div>
    <div class="pager">
      <span>Showing ${shown} of ${total}</span>
      <span class="pager-btns">${remaining > 0 ? `
        <button class="secondary" data-more="${PAGE_STEP}">Show ${Math.min(PAGE_STEP, remaining)} more</button>
        <button class="secondary" data-more="all">Show all${remaining > 150 ? ' (' + remaining + ')' : ''}</button>` : ''}${shown > defaultLimit() ? `
        <button class="secondary" data-more="reset">Collapse</button>` : ''}</span>
    </div>`;
  const scroller = el.querySelector('.list-scroll');
  scroller.scrollTop = prevTop;
  if(firstNewRow != null){
    const row = scroller.querySelector('tbody').rows[firstNewRow];
    scroller.scrollTop = row ? Math.max(0, row.offsetTop - 40) : 0;
  }
  el.querySelectorAll('button[data-more]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const mode = btn.dataset.more;
      btn.disabled = true;
      const before = listLimit[key];
      listLimit[key] = mode === 'all' ? total : (mode === 'reset' ? 0 : shown + PAGE_STEP);
      pendingScroll[key] = mode === 'reset' ? -1 : shown;
      try{
        await reloadList(key);
      }catch(e){
        listLimit[key] = before;
        delete pendingScroll[key];
        btn.disabled = false;
        alert(e.message);
      }
    });
  });
}

function renderUsers(users, total){
  const el = $('usersList');
  if(!users.length){
    el.innerHTML = '<div class="empty">No accounts found.</div>';
    return;
  }
  mountList('users', el, `<table><thead><tr><th>Signed up</th><th>Email</th><th>Name</th><th>IP</th><th></th><th></th></tr></thead><tbody>${
    users.map(u => `<tr>
      <td>${fmtTime(u.createdAt)}</td>
      <td class="msg">${escapeHtml(u.email)}</td>
      <td class="msg">${escapeHtml(u.name || '—')}</td>
      <td class="msg">${escapeHtml(u.ip || '—')}</td>
      <td>${u.provider === 'google' ? '<span class="tag tag-google">Google</span>' : ''}</td>
      <td class="del"><button data-id="${u.id}">Delete</button></td>
    </tr>`).join('')
  }</tbody></table>`, users.length, total);
  bindDeleteButtons(el, '/users/', 'Delete this account? This also removes any cards saved under it. This cannot be undone.');
}

// Бейдж для карточек/подписей, помеченных server/moderation.js при создании
// (ссылка/телефон/крипто-адрес/явная угроза — см. комментарий там же).
// Ничего не блокирует, только привлекает взгляд в длинном списке — причины
// смотрим в title и полным текстом через "Preview".
function flagBadge(item){
  if(!item.flagged) return '';
  const reasons = (item.flagReasons || []).join(', ') || 'flagged';
  return `<span class="tag tag-flagged" title="${escapeHtml(reasons)}">🚩 ${escapeHtml(reasons)}</span>`;
}

function renderCards(cards, total){
  const el = $('cardsList');
  if(!cards.length){
    el.innerHTML = '<div class="empty">No cards found.</div>';
    return;
  }
  mountList('cards', el, `<table><thead><tr><th>Created</th><th>By</th><th>Occasion</th><th>Background</th><th>To</th><th>IP</th><th></th><th>Link</th><th></th><th></th></tr></thead><tbody>${
    cards.map(c => `<tr${c.flagged ? ' class="row-flagged"' : ''}>
      <td>${fmtTime(c.createdAt)}</td>
      <td class="msg">${escapeHtml(c.ownerEmail || 'guest')}</td>
      <td class="msg">${escapeHtml(c.occasion || '—')}</td>
      <td><span class="bg-name">${bgDot(c.background)}${escapeHtml(bgLabel(c.background))}</span></td>
      <td class="msg">${escapeHtml(c.to || '—')}</td>
      <td class="msg">${escapeHtml(c.ip || '—')}</td>
      <td>${flagBadge(c)}</td>
      <td><a href="/c/${encodeURIComponent(c.shortId)}" target="_blank" rel="noopener">/c/${escapeHtml(c.shortId)}</a></td>
      <td class="del"><button class="secondary preview-btn" data-shortid="${escapeHtml(c.shortId)}">Preview</button></td>
      <td class="del"><button data-id="${c.id}">Delete</button></td>
    </tr>`).join('')
  }</tbody></table>`, cards.length, total);
  bindDeleteButtons(el, '/cards/', 'Delete this card? This cannot be undone.');
  bindPreviewButtons(el);
}

// "Preview" читает текст открытки через отдельный эндпоинт (GET .../preview),
// который не трогает db.markCardOpened — обычный переход по ссылке /c/:id
// (например, из колонки "Link" выше) пометил бы открытку как открытую
// получателем, и если она сохранена за аккаунтом, отправитель увидел бы в
// "Мои открытки", что её якобы уже открыли, хотя это был просто админ-осмотр.
function bindPreviewButtons(container){
  container.querySelectorAll('button.preview-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try{
        const data = await api('/cards/' + encodeURIComponent(btn.dataset.shortid) + '/preview');
        showCardPreview(data);
      }catch(e){
        alert(e.message);
      }finally{
        btn.disabled = false;
      }
    });
  });
}

function showCardPreview(data){
  const fields = [['Occasion', data.occasion], ['To', data.to], ['From', data.from], ['Message', data.message]];
  $('previewBody').innerHTML = fields.map(([label, value]) => `
    <div class="preview-field">
      <div class="l">${label}</div>
      <div class="v">${value ? escapeHtml(value) : '—'}</div>
    </div>
  `).join('');
  $('previewModal').style.display = 'flex';
}
$('previewCloseBtn').addEventListener('click', () => { $('previewModal').style.display = 'none'; });
$('previewModal').addEventListener('click', (e) => { if(e.target.id === 'previewModal') $('previewModal').style.display = 'none'; });

// Открытки "всей компанией" — раньше нигде не были видны в панели (см.
// listRecentGroupCards в db.js). closed берём уже посчитанным с сервера
// (isGroupCardClosed), а не пересчитываем closesAt здесь — источник истины
// один, на сервере.
function renderGroups(groups, total){
  const el = $('groupsList');
  if(!groups.length){
    el.innerHTML = '<div class="empty">No group cards found.</div>';
    return;
  }
  mountList('groups', el, `<table><thead><tr><th>Created</th><th>Organizer</th><th>Occasion</th><th>To</th><th>Signed</th><th>Status</th><th></th><th>Link</th><th></th></tr></thead><tbody>${
    groups.map(g => `<tr${g.flagged ? ' class="row-flagged"' : ''}>
      <td>${fmtTime(g.createdAt)}</td>
      <td class="msg">${escapeHtml(g.ownerEmail || '—')}</td>
      <td class="msg">${escapeHtml(g.occasion || '—')}</td>
      <td class="msg">${escapeHtml(g.to || '—')}</td>
      <td>${g.contributionsCount}</td>
      <td>${g.closed ? '<span class="tag tag-bot">closed</span>' : '<span class="tag tag-visitor">open</span>'}</td>
      <td>${flagBadge(g)}</td>
      <td><a href="/group/${encodeURIComponent(g.shortId)}" target="_blank" rel="noopener">/group/${escapeHtml(g.shortId)}</a></td>
      <td class="del"><button data-id="${g.shortId}">Delete</button></td>
    </tr>`).join('')
  }</tbody></table>`, groups.length, total);
  bindDeleteButtons(el, '/groups/', 'Delete this group card? This cannot be undone.');
}

let currentSiteEnabled = true;
let refreshTimer = null;
const AUTO_REFRESH_MS = 60000;

// searchQuery — общий для users/cards/groups (см. .search-row в index.html):
// один запрос сразу фильтрует все три списка, а не три отдельных поля —
// проще для того единственного сценария, для которого это вообще нужно
// ("найти конкретного человека/открытку"), не три разных.
let searchQuery = '';

async function loadDashboard(){
  // Лимит каждого списка запоминается (см. listLimit): раскрытая через "Show
  // more" порция не схлопывается при автообновлении и после удаления строки.
  const [stats, errorsRes, usersRes, cardsRes, groupsRes] = await Promise.all([
    api('/stats'), api('/errors'), api(listUrl('users')), api(listUrl('cards')), api(listUrl('groups'))
  ]);
  currentSiteEnabled = stats.siteEnabled;
  renderTraffic(stats.traffic, stats.counts);
  renderBackgrounds(stats.backgrounds);
  renderStatus(stats.siteEnabled);
  renderRecent(stats.traffic.recent);
  renderErrors(errorsRes.errors);
  renderUsers(usersRes.users, usersRes.total);
  renderCards(cardsRes.cards, cardsRes.total);
  renderGroups(groupsRes.groups, groupsRes.total);
  $('updatedAt').textContent = 'Updated ' + new Date().toLocaleTimeString();
}

async function loadTotpStatus(){
  const status = await api('/totp-status');
  $('totpEnabledBlock').style.display = status.enabled ? '' : 'none';
  $('totpDisabledBlock').style.display = status.enabled ? 'none' : '';
  if(status.enabled) $('totpSetupBlock').style.display = 'none';
  return status.enabled;
}

function showDashboard(){
  $('loginScreen').style.display = 'none';
  $('dashboard').style.display = '';
  $('logoutBtn').style.display = '';
  $('refreshBtn').style.display = '';
  loadDashboard().catch(err => console.error(err));
  loadTotpStatus().catch(err => console.error(err));
  if(refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(() => loadDashboard().catch(err => console.error(err)), AUTO_REFRESH_MS);
}

// Поле кода показываем на форме входа, только если 2FA вообще когда-либо
// включалась — иначе на каждый обычный вход (пока 2FA выключена) пришлось бы
// либо всегда держать лишнее поле, либо запрашивать статус уже после
// неудачной попытки. totp-status публичный и ничего чувствительного не
// раскрывает (см. комментарий в routes/admin.js).
async function showLogin(){
  $('loginScreen').style.display = '';
  $('dashboard').style.display = 'none';
  $('logoutBtn').style.display = 'none';
  $('refreshBtn').style.display = 'none';
  if(refreshTimer){ clearInterval(refreshTimer); refreshTimer = null; }
  try{
    const status = await api('/totp-status');
    $('totpInput').style.display = status.enabled ? '' : 'none';
  }catch(e){ /* форма входа и так работает без этого — не блокируем */ }
}

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('loginError').textContent = '';
  try{
    await api('/login', { method: 'POST', body: JSON.stringify({ password: $('passwordInput').value, code: $('totpInput').value }) });
    $('passwordInput').value = '';
    $('totpInput').value = '';
    showDashboard();
  }catch(err){
    if(err.body && err.body.needsTotp) $('totpInput').style.display = '';
    $('loginError').textContent = (err.body && err.body.error) || 'Wrong password.';
  }
});

$('refreshBtn').addEventListener('click', () => {
  loadDashboard().catch(err => console.error(err));
});

$('logoutBtn').addEventListener('click', async () => {
  await api('/logout', { method: 'POST' });
  showLogin();
});

$('downloadBackupBtn').addEventListener('click', () => {
  // Обычная навигация (не fetch+blob) — так браузер сам приложит куку
  // vr_admin_token (credentials: same-origin в api() тут не нужен, это не
  // XHR) и сам покажет системный "Сохранить как" благодаря
  // Content-Disposition: attachment на /api/admin/backup.
  window.open('/api/admin/backup', '_blank');
});

$('toggleSiteBtn').addEventListener('click', async () => {
  const next = !currentSiteEnabled;
  const msg = next
    ? 'Turn the site back on for visitors?'
    : 'Turn the site OFF? Visitors will see a maintenance page until you turn it back on.';
  if(!confirm(msg)) return;
  const res = await api('/site-status', { method: 'POST', body: JSON.stringify({ enabled: next }) });
  currentSiteEnabled = res.siteEnabled;
  renderStatus(currentSiteEnabled);
});

$('clearErrorsBtn').addEventListener('click', async () => {
  if(!confirm('Clear the error log?')) return;
  await api('/errors/clear', { method: 'POST' });
  renderErrors([]);
});

function runSearch(){
  searchQuery = $('searchInput').value.trim();
  listLimit.users = listLimit.cards = listLimit.groups = 0;
  $('searchClearBtn').style.display = searchQuery ? '' : 'none';
  loadDashboard().catch(err => console.error(err));
}
$('searchBtn').addEventListener('click', runSearch);
$('searchInput').addEventListener('keydown', (e) => { if(e.key === 'Enter'){ e.preventDefault(); runSearch(); } });
$('searchClearBtn').addEventListener('click', () => {
  $('searchInput').value = '';
  runSearch();
});

// --- 2FA setup flow ---
$('totpStartBtn').addEventListener('click', async () => {
  $('totpSetupError').textContent = '';
  const res = await api('/totp/setup', { method: 'POST' });
  $('totpSecretText').textContent = res.secret;
  $('totpQr').innerHTML = '';
  new QRCode($('totpQr'), { text: res.otpauth, width: 180, height: 180 });
  $('totpSetupBlock').style.display = '';
  $('totpConfirmInput').value = '';
  $('totpConfirmInput').focus();
});
$('totpConfirmBtn').addEventListener('click', async () => {
  $('totpSetupError').textContent = '';
  try{
    await api('/totp/confirm', { method: 'POST', body: JSON.stringify({ code: $('totpConfirmInput').value }) });
    await loadTotpStatus();
  }catch(err){
    $('totpSetupError').textContent = err.message;
  }
});
$('totpDisableBtn').addEventListener('click', async () => {
  if(!confirm('Disable 2FA? Logging in will only need the admin password again.')) return;
  await api('/totp/disable', { method: 'POST' });
  await loadTotpStatus();
});

api('/me').then(r => r.authenticated ? showDashboard() : showLogin()).catch(() => showLogin());
