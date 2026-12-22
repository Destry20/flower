const $ = (id) => document.getElementById(id);

// Панель живёт на секретном адресе (ADMIN_PATH на сервере, например /panel-x7k2m9qa/),
// а её API — под тем же префиксом: <адрес страницы>/api. Поэтому никакого "admin" в
// путях тут не зашито — база считается от URL, с которого открыта страница.
const API_BASE = location.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/') + 'api';

async function api(path, options){
  const res = await fetch(API_BASE + path, {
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
  $('statCardsGuest').textContent = counts.cardsGuestLinks;
  $('statBotToday').textContent = traffic.todayBot;
  $('statConfirmedToday').textContent = traffic.confirmedSince ? traffic.todayConfirmed : '—';

  const max = Math.max(1, ...traffic.last7Days.map(d => Math.max(d.count, d.confirmed)));
  const h = (n) => Math.max(2, Math.round(n / max * 76));
  $('trafficBars').innerHTML = traffic.last7Days.map(d =>
    `<div class="bar" style="height:${h(d.count)}px"><b class="conf" style="height:${d.confirmed ? h(d.confirmed) : 0}px"></b><span>${d.count}</span></div>`
  ).join('');
  $('trafficLabels').innerHTML = traffic.last7Days.map(d =>
    `<div>${d.date.slice(5)}${traffic.confirmedSince ? `<small>✓ ${d.confirmed}</small>` : ''}</div>`
  ).join('');
  $('confirmNote').textContent = traffic.confirmedSince
    ? 'Confirmed counting started ' + new Date(traffic.confirmedSince).toLocaleString() + ' — earlier views (and the first day) have no ✓, so compare only full days after that. ✓ is a floor, not an exact figure: people with script/tracker blockers, or who leave before the page finishes loading, are not confirmed either. Bots are counted separately and excluded from "views". Days are UTC.'
    : 'Confirmed counting starts with the first visit after the update. Bots are counted separately and excluded from "views". Days are UTC.';
}

// Сверка "просмотров по имени браузера" с "подтверждено браузером" по типам браузера:
// тип, у которого подтверждено намного меньше, чем просмотров, — бот в маске браузера.
function renderBrowserCheck(bc){
  const el = $('browserCheck');
  if(!bc.since){
    el.innerHTML = '<div class="empty">No data yet — it starts with the first visit after the update.</div>';
    return;
  }
  const total = bc.views ? Math.round(bc.confirmed / bc.views * 100) : 0;
  const verdict = (f) => {
    if(f.views < 8) return '<span class="updated-at">too few</span>';
    const r = f.confirmed / f.views;
    if(r < 0.25) return '<span class="verdict-bad">mostly robots</span>';
    if(r < 0.5) return '<span class="verdict-warn">suspicious</span>';
    return '<span class="verdict-ok">looks real</span>';
  };
  const rows = bc.families.map(f => `<tr>
      <td>${escapeHtml(f.name)}</td>
      <td class="num">${f.views}</td><td class="num">${f.confirmed}</td>
      <td class="num">${f.views ? Math.min(100, Math.round(f.confirmed / f.views * 100)) + '%' : '—'}</td>
      <td>${verdict(f)}</td></tr>`).join('');
  const bots = bc.botsRunningJs.length
    ? countRows(bc.botsRunningJs.map(([k, n]) => [k, n]), 0)
    : '<div class="empty">None.</div>';
  el.innerHTML = `
    <p style="font-size:13.5px;line-height:1.55;margin:0 0 12px;">Since counting started: <b>${bc.views}</b> views by browser name, <b>${bc.confirmed}</b> confirmed by a real browser (${total}%). The gap is robots pretending to be browsers, plus people who left before the page finished loading or block scripts. A browser type with a tiny confirmed share is almost certainly a robot.</p>
    <table class="bg-table"><thead><tr><th>Browser · system</th><th class="num">Views</th><th class="num">Confirmed</th><th class="num">%</th><th>Verdict</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="empty">No data yet.</td></tr>'}</tbody></table>
    <div class="group-title">Named as robots, but a real browser ran JavaScript</div>
    ${bots}
    <div class="updated-at" style="margin-top:8px;">Googlebot and similar are expected here. If you see an ordinary phone or browser, a person is being counted as a robot — tell me and I'll fix the list.</div>`;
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

// Названия и цвета для админки (английский интерфейс). Набор id — тот же, что в
// public/script/main.js и server/cardOptions.js (их сверяет test/cardOptions.test.js);
// неизвестный id просто показывается как есть.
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
const FLOWER_COLOR_DOT = {
  rose: '#C97B86', peony: '#E6A6BC', tulip: '#D65B4A', daisy: '#F4EBD0', carnation: '#D98CAE', orchid: '#B27BC9',
  sunflower: '#F2C94C', lily: '#F6F1E7', hydrangea: '#8FC4D2', lavender: '#8C7BC9', iris: '#5A4B96', mum: '#E8A03A'
};
const LABELS = {
  occasion: { foryou: 'For you', birthday: 'Birthday', love: 'Love', thanks: 'Thank you', congrats: 'Congrats', sorry: 'Support', justbecause: 'Just because', sympathy: 'Sympathy' },
  vase: { A: 'Clay', B: 'Glass', C: 'Kraft-wrapped', D: 'Marble', E: 'Wicker basket', F: 'Mason jar', G: 'Gift box', H: 'Tin pail' },
  envelope: { classic: 'Classic', kraft: 'Kraft', seal: 'Wax seal', pattern: 'Patterned', gold: 'Gold' },
  flower: { rose: 'Rose', peony: 'Peony', tulip: 'Tulip', daisy: 'Daisy', carnation: 'Carnation', orchid: 'Orchid', sunflower: 'Sunflower', lily: 'Lily', hydrangea: 'Hydrangea', lavender: 'Lavender', iris: 'Iris', mum: 'Chrysanthemum' },
  variety: { '1': '1 kind of flower', '2': '2 kinds', '3': '3 kinds', '4+': '4 or more kinds' },
  size: { '1-5': '1–5 flowers', '6-10': '6–10 flowers', '11-20': '11–20 flowers', '21+': '21+ flowers' },
  melody: { chime: 'Chime', bells: 'Bells', harp: 'Harp', none: 'No melody' },
  font: { serif: 'Cursive', hand: 'Handwritten', sans: 'Plain' },
  feature: { reveal: 'Scheduled opening', charm: 'Charm on the ribbon', snow: 'Falling snow' }
};
// Порядок и заголовки блоков в разделе "What people choose"
const CHOICE_SECTIONS = [
  ['background', 'Scene background'],
  ['occasion', 'Occasion'],
  ['vase', 'Vase'],
  ['flower', 'Flower types (share of cards containing each)'],
  ['variety', 'Variety in a bouquet'],
  ['size', 'Bouquet size'],
  ['envelope', 'Envelope'],
  ['ribbon', 'Ribbon colour'],
  ['melody', 'Melody'],
  ['font', 'Message handwriting'],
  ['feature', 'Optional extras']
];

function optionLabel(group, id){
  if(group === 'background') return BACKGROUNDS[id] ? BACKGROUNDS[id].label : id;
  if(group === 'ribbon') return id === 'custom' ? 'Custom colour' : id.toUpperCase();
  return (LABELS[group] && LABELS[group][id]) || id;
}
function optionDot(group, id){
  let color = null;
  if(group === 'background') color = BACKGROUNDS[id] && BACKGROUNDS[id].color;
  else if(group === 'ribbon') color = id === 'custom' ? 'conic-gradient(#C97B86,#F2C94C,#8CA087,#7e4ab9,#C97B86)' : id;
  else if(group === 'flower') color = FLOWER_COLOR_DOT[id];
  return color ? `<span class="bg-dot" style="background:${color}"></span>` : '';
}
function bgDot(id){ return optionDot('background', id) || '<span class="bg-dot" style="background:#ccc"></span>'; }
function bgLabel(id){ return optionLabel('background', id); }
const pct = (n, total) => total ? Math.round(n / total * 100) : 0;

// Блоки "что выбирают" — по каждой группе таблица со ВСЕМИ вариантами, в том числе
// с нулём (по нулям видно, чего люди не выбирают). Две колонки данных (см.
// getChoiceStats в server/db.js): "new cards" — каждая созданная открытка, включая
// гостевые, с момента запуска подсчёта; "on server" — открытки, лежащие на сервере
// (за аккаунтом и гостевые короткие ссылки), за всё время — история до запуска.
function renderChoices(choices){
  const el = $('choicesList');
  const html = CHOICE_SECTIONS.map(([name, title]) => {
    const g = choices.groups[name];
    if(!g) return '';
    const since = name === 'background' ? choices.backgroundSince : choices.since;
    const ids = [...g.ids].sort((a, b) => (g.tracked[b] - g.tracked[a]) || (g.stored[b] - g.stored[a]));
    const never = (g.trackedTotal >= 10) ? g.ids.filter(id => g.tracked[id] === 0).map(id => optionLabel(name, id)) : [];
    return `<div class="group-title">${escapeHtml(title)}<span class="updated-at">${g.trackedTotal} new card${g.trackedTotal === 1 ? '' : 's'}${since ? ' since ' + escapeHtml(new Date(since).toLocaleDateString()) : ''} · ${g.storedTotal} on server</span></div>
    <table class="bg-table fixed"><colgroup><col style="width:30%"><col style="width:32%"><col style="width:19%"><col style="width:19%"></colgroup><thead><tr><th>Option</th><th colspan="2">New cards</th><th class="num">On server</th></tr></thead><tbody>${
      ids.map(id => `<tr class="${g.tracked[id] === 0 && g.stored[id] === 0 ? 'zero' : ''}">
        <td><span class="bg-name">${optionDot(name, id)}${escapeHtml(optionLabel(name, id))}</span></td>
        <td><div class="bg-bar"><i style="width:${pct(g.tracked[id], g.trackedTotal)}%"></i></div></td>
        <td class="num">${g.tracked[id]} <span class="updated-at">(${pct(g.tracked[id], g.trackedTotal)}%)</span></td>
        <td class="num">${g.stored[id]} <span class="updated-at">(${pct(g.stored[id], g.storedTotal)}%)</span></td>
      </tr>`).join('')
    }</tbody></table>${never.length ? `<div class="never">Never chosen yet: ${escapeHtml(never.join(', '))}</div>` : ''}`;
  }).join('');
  el.innerHTML = html + `<div class="updated-at" style="margin-top:16px;">"New cards" counts every card people create — guests included, whose cards only live inside the link — from the day tracking of that block started. "On server" is only what's stored here (saved to an account or guest short links), all time. Only option ids are counted — never any text.</div>`;
}

// Простая таблица "название — число — полоска"; rows = [[label, n], ...].
function countRows(rows, total, opts){
  opts = opts || {};
  if(!rows.length) return '<div class="empty">No data yet.</div>';
  const max = Math.max(1, ...rows.map(r => r[1]));
  return `<table class="bg-table fixed"><colgroup><col style="width:42%"><col style="width:36%"><col style="width:22%"></colgroup><tbody>${rows.map(([label, n]) => `<tr>
    <td class="msg">${escapeHtml(label)}</td>
    <td><div class="bg-bar"><i style="width:${Math.round(n / max * 100)}%"></i></div></td>
    <td class="num">${n}${total ? ` <span class="updated-at">(${pct(n, total)}%)</span>` : ''}</td>
  </tr>`).join('')}</tbody></table>`;
}

let audienceRange = 7;
let lastStats = null;
const LANG_NAMES = { ru: 'Russian', en: 'English', other: 'Other', unknown: 'Not sent' };
function renderAudience(audience){
  const a = audience['last' + audienceRange];
  const totalOf = (rows) => rows.reduce((s, r) => s + r[1], 0);
  $('audPaths').innerHTML = countRows(a.paths.map(([k, n]) => [k === '/' ? '/ (home & builder)' : k, n]), a.total);
  $('audRefs').innerHTML = countRows(a.refs, totalOf(a.refs));
  $('audDevices').innerHTML = countRows(a.devices.map(([k, n]) => [k === 'mobile' ? 'Phone / tablet' : 'Computer', n]), totalOf(a.devices));
  $('audLangs').innerHTML = countRows(a.langs.map(([k, n]) => [LANG_NAMES[k] || k, n]), totalOf(a.langs));
}

const EVENT_SECTIONS = [
  ['Builder steps opened', 'panel', { panelOccasion: 'Occasion', panelBouquet: 'Bouquet', panelMessage: 'Message', panelExtra: 'Extras' }],
  ['Builder buttons', 'action', { random: '"Surprise me" bouquet', replay: 'Replay opening animation', flower_picker: 'Opened the flower picker', preview_open: 'Preview opened' }],
  ['Ready-made examples picked', 'example', { love: 'Love', birthday: 'Birthday', thanks: 'Thank you', congrats: 'Congrats', justbecause: 'Just because', sorry: 'Support' }],
  ['Sharing a finished card', 'share', { copy: 'Copy link', wa: 'WhatsApp', tg: 'Telegram', vk: 'VK', pin: 'Pinterest', native: 'System share sheet' }],
  ['Sharing a group-card invite', 'share', { group_copy: 'Copy link', group_wa: 'WhatsApp', group_tg: 'Telegram', group_vk: 'VK' }],
  ['What recipients do', 'viewer', { opened: 'Opened the envelope', cta_create: 'Tapped "Create your own"', garden_save: 'Saved to their garden' }],
  ['Group card — start of the organizer path', 'group', { create_open: 'Opened the create form', login_wall: 'Hit the login wall' }]
];
function renderActions(events){
  const bucket = events['last' + audienceRange] || {};
  $('actionsList').innerHTML = EVENT_SECTIONS.map(([title, name, labels]) => {
    const rows = Object.keys(labels).map(v => [labels[v], bucket[name + ':' + v] || 0]);
    return `<div class="group-title">${escapeHtml(title)}</div>` + countRows(rows, 0);
  }).join('') + '<div class="updated-at" style="margin-top:14px;">Counts of clicks and opens, not of people. Collected from the day this feature was released.</div>';
}

// Воронка групповых открыток: где именно люди отваливаются.
function funnelRow(name, n, total, warn){
  return `<div class="funnel-row${warn ? ' warn' : ''}"><span class="name">${escapeHtml(name)}</span><span class="n">${n}</span><div class="bg-bar"><i style="width:${pct(n, total)}%"></i></div><span class="pct">${total ? pct(n, total) + '%' : ''}</span></div>`;
}
function renderGroupFunnel(stats){
  const g = stats.engagement.groups;
  const ev = stats.events['last' + 30] || {};
  const aud = stats.audience.last30;
  const landing = (aud.paths.find(([k]) => k === '/group-card') || [null, 0])[1];
  const createOpen = ev['group:create_open'] || 0;
  const wall = ev['group:login_wall'] || 0;
  $('groupFunnel').innerHTML = `
    <div class="group-title">Before the card exists (last 30 days)</div>
    ${funnelRow('Visited the /group-card page', landing, landing)}
    ${funnelRow('Tapped "Create" while logged out → sent to register / log in', wall, landing)}
    ${funnelRow('Saw the create form (logged in)', createOpen, landing)}
    <div class="group-title">After the card exists (all time)</div>
    ${funnelRow('Group cards created', g.created, g.created)}
    ${funnelRow('Got at least one signature', g.withSignature, g.created)}
    ${funnelRow('Closed by the organizer (sent)', g.closed, g.created)}
    ${funnelRow('Signed but still open (organizer never closed)', g.openWithSignature, g.created, g.openWithSignature > 0)}
    ${funnelRow('Open for 3+ days with no signatures', g.stale, g.created, g.stale > 0)}
    <div class="updated-at" style="margin-top:12px;">${g.signatures} signatures in total · ${g.last7} created in the last 7 days.</div>`;
}

function renderFeatures(e){
  const tile = (n, label) => `<div class="stat"><div class="n">${n}</div><div class="l">${label}</div></div>`;
  $('featureList').innerHTML = `
    <div class="stat-row">
      ${tile(e.accounts.total, 'accounts')}
      ${tile(e.accounts.last7, 'new in 7 days')}
      ${tile(e.accounts.google, 'via Google')}
      ${tile(e.accounts.withCards, 'accounts with a saved card')}
    </div>
    <div class="group-title">Cards stored on the server</div>
    <div class="stat-row">
      ${tile(e.cards.account, 'saved to an account')}
      ${tile(e.cards.guestLinks, 'guest short links (30d)')}
      ${tile(e.cards.opened, 'opened by the recipient')}
    </div>
    <div class="group-title">Other features</div>
    <div class="stat-row">
      ${tile(e.garden.entries, 'garden saves (' + e.garden.users + ' people)')}
      ${tile(e.dates.entries, 'important dates (' + e.dates.users + ' people)')}
    </div>`;
}

// Вкладки: запоминаем в адресе (#choices и т.п.), чтобы обновление страницы не
// возвращало на первую.
function showTab(name){
  if(!document.querySelector(`.tab-panel[data-panel="${name}"]`)) name = 'overview';
  document.querySelectorAll('.tab-panel').forEach(p => { p.hidden = p.dataset.panel !== name; });
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  try{ history.replaceState(null, '', '#' + name); }catch(e){ /* ignore */ }
}
$('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('.tab-btn');
  if(b) showTab(b.dataset.tab);
});
$('rangeToggle').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-range]');
  if(!b) return;
  audienceRange = Number(b.dataset.range);
  $('rangeToggle').querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
  if(lastStats){ renderAudience(lastStats.audience); renderActions(lastStats.events); }
});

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
  lastStats = stats;
  renderBrowserCheck(stats.browserCheck);
  renderChoices(stats.choices);
  renderAudience(stats.audience);
  renderActions(stats.events);
  renderGroupFunnel(stats);
  renderFeatures(stats.engagement);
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
  showTab(location.hash.replace('#', '') || 'overview');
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
