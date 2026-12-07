// Простое файловое хранилище (JSON) — без внешней БД и нативных зависимостей.
// Подходит для небольшого/среднего трафика. Если проект вырастет, этот модуль
// можно заменить на настоящую БД (Postgres/SQLite), не трогая роуты — они
// работают только через функции, экспортированные ниже.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, 'data');
// По умолчанию — server/data/db.json. VIVOROSE_DB_FILE переопределяет путь:
// нужно только тестам (test/db.test.js), чтобы работать на одноразовом файле
// во временной папке и не трогать реальную базу. В проде переменная не задаётся.
const DB_FILE = process.env.VIVOROSE_DB_FILE || path.join(DATA_DIR, 'db.json');

const MAX_RECENT_VISITS = 200;
const MAX_CLIENT_ERRORS = 200;
const TRAFFIC_RETENTION_DAYS = 90;

function defaultData(){
  return {
    users: [], cards: [], groupCards: [], dates: [], savedCards: [],
    meta: { siteEnabled: true },
    traffic: { byDay: {}, byDayBot: {}, recent: [] },
    errors: []
  };
}

function load(){
  const dir = path.dirname(DB_FILE);
  if(!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if(!fs.existsSync(DB_FILE)){
    const initial = defaultData();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try{
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...defaultData(), ...parsed };
  }catch(e){
    // Повреждённый файл — не роняем сервер, начинаем с пустой базы,
    // но сохраняем битый файл рядом для разбора.
    try{ fs.copyFileSync(DB_FILE, DB_FILE + '.corrupt-' + Date.now()); }catch(_){}
    return defaultData();
  }
}

let data = load();
// Подстраховка для db.json, сохранённого до появления byDayBot ({...defaultData(), ...parsed}
// выше — не глубокое слияние, поле traffic целиком берётся из старого файла и byDayBot
// в нём просто нет) — без этого recordVisit упал бы на "Cannot set properties of undefined".
if(!data.traffic.byDayBot) data.traffic.byDayBot = {};
if(!data.groupCards) data.groupCards = [];
if(!data.dates) data.dates = [];
if(!data.savedCards) data.savedCards = [];
// Публичный счётчик "открыток создано" для главной — считает и гостевые
// открытки тоже (см. incrementCardsCreated ниже), в отличие от data.cards
// (там только сохранённые за аккаунтом). Гостевые никогда не хранились, так
// что честно посчитать прошлые нечем — счётчик стартует с числа уже
// сохранённых открыток и дальше растёт по факту новых, а не выдумывает
// прошлое.
if(data.meta.cardsCreatedTotal == null) data.meta.cardsCreatedTotal = data.cards.length;

// Запись сериализуется через очередь промисов, чтобы параллельные запросы
// не затирали файл друг другом (нет настоящих транзакций у JSON-файла).
let writeQueue = Promise.resolve();
function persist(){
  writeQueue = writeQueue.then(() => new Promise((resolve, reject) => {
    const tmpFile = DB_FILE + '.tmp';
    fs.writeFile(tmpFile, JSON.stringify(data, null, 2), 'utf8', (err) => {
      if(err) return reject(err);
      fs.rename(tmpFile, DB_FILE, (err2) => err2 ? reject(err2) : resolve());
    });
  })).catch(err => { console.error('db persist failed:', err); });
  return writeQueue;
}

// Ждёт, пока все поставленные в очередь записи допишутся на диск. Нужно тесту
// (чтобы не удалять временный файл из-под незавершённого persist()); в самом
// приложении пригодится для аккуратного завершения по SIGTERM перед редеплоем.
function flush(){ return writeQueue; }

function uid(){ return crypto.randomUUID(); }

/* ---------------- users ---------------- */

function findUserByEmail(email){
  const e = String(email || '').trim().toLowerCase();
  return data.users.find(u => u.email === e) || null;
}
function findUserById(id){
  return data.users.find(u => u.id === id) || null;
}
// provider — 'password' (обычная регистрация) или 'google' (см.
// server/routes/auth.js, POST /google). Ни на что в логике сейчас не влияет
// (Google-аккаунт всё равно получает обычный passwordHash — случайный,
// недогадываемый, просто чтобы поле не оставалось пустым для остального
// кода) — только для будущей отладки/админки, откуда пришёл пользователь.
function createUser({ email, passwordHash, name, provider, ip }){
  const user = {
    id: uid(),
    email: String(email).trim().toLowerCase(),
    passwordHash,
    name: (name || '').slice(0, 60),
    provider: provider === 'google' ? 'google' : 'password',
    createdAt: Date.now(),
    // IP регистрации — только для админки (спот-проверка одного IP,
    // штампующего пачку тестовых/спам-аккаунтов, тот же мотив, что и у
    // flagged/flagReasons в createCard ниже). См. renderPrivacy() в
    // public/script/main.js — этот сбор явно описан в политике.
    ip: ip || null,
    resetTokenHash: null,
    resetTokenExpiresAt: null
  };
  data.users.push(user);
  persist();
  return user;
}

// Токен сброса пароля храним хешированным (как и сам пароль) — так утечка
// db.json не даёт прямой возможности сбросить чей-то пароль по ссылке.
function setResetToken(userId, tokenHash, expiresAt){
  const user = findUserById(userId);
  if(!user) return;
  user.resetTokenHash = tokenHash;
  user.resetTokenExpiresAt = expiresAt;
  persist();
}
function findUserByResetTokenHash(tokenHash){
  const user = data.users.find(u => u.resetTokenHash === tokenHash);
  if(!user) return null;
  if(!user.resetTokenExpiresAt || user.resetTokenExpiresAt < Date.now()) return null;
  return user;
}
function updateUserPassword(userId, passwordHash){
  const user = findUserById(userId);
  if(!user) return;
  user.passwordHash = passwordHash;
  user.resetTokenHash = null;
  user.resetTokenExpiresAt = null;
  persist();
}

/* ---------------- cards ---------------- */

// Короткий публичный id для ссылки-шаринга (только у открыток, сохранённых
// за аккаунтом — у гостевых открыток сервер по-прежнему не хранит данные,
// см. saveAndShare в public/script/main.js). 7 знаков base62 — как случайный
// токен, а не последовательный счётчик, чтобы id нельзя было угадать перебором.
const SHORT_ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function genShortId(len = 7){
  let id;
  do{
    const bytes = crypto.randomBytes(len);
    id = Array.from(bytes, b => SHORT_ID_CHARS[b % SHORT_ID_CHARS.length]).join('');
  }while(data.cards.some(c => c.shortId === id));
  return id;
}

// Открытки без аккаунта (userId === null, см. server/routes/guestCards.js)
// хранятся на сервере временно, а не вечно, как открытки за аккаунтом — без
// этого лимита анонимная запись росла бы бесконечно, и любой мог бы забить
// базу без ограничений (у аккаунтных открыток есть MAX_CARDS_PER_USER,
// у гостевых такого якоря нет — только автор знает свою ссылку). 30 дней —
// та же цифра, что и авто-закрытие групповых открыток (closesAt в
// createGroupCard) — уже привычный пользователю срок в этом продукте.
const GUEST_CARD_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// Ленивая чистка (как cutoff по traffic выше) — отдельного планировщика в
// этом файловом хранилище нет, поэтому убираем просроченные гостевые
// открытки по ходу дела, при каждом создании новой.
function pruneExpiredCards(){
  const now = Date.now();
  const before = data.cards.length;
  data.cards = data.cards.filter(c => !(c.expiresAt && c.expiresAt <= now));
  if(data.cards.length !== before) persist();
}

function listCardsByUser(userId){
  return data.cards
    .filter(c => c.userId === userId)
    .sort((a,b) => b.createdAt - a.createdAt);
}
function findCardByShortId(shortId){
  const card = data.cards.find(c => c.shortId === shortId) || null;
  // Не полагаемся на то, что pruneExpiredCards уже успела убрать эту запись
  // (она запускается только при создании новой открытки) — просроченную
  // гостевую открытку считаем не найденной сразу же, по факту чтения.
  if(card && card.expiresAt && card.expiresAt <= Date.now()) return null;
  return card;
}
// flagged/flagReasons — результат server/moderation.js, посчитанный роутом ДО
// вызова createCard (сам db.js ничего не декодирует и не разбирает текст —
// остаётся тем же generic-хранилищем). Дефолты на случай прямого вызова без
// них (тесты и т.п.) — false/[], а не undefined, чтобы listRecentCards могла
// на них полагаться без доп. проверок.
function createCard({ userId, encodedData, occasion, to, from, flagged, flagReasons, ip }){
  pruneExpiredCards();
  const card = {
    id: uid(),
    shortId: genShortId(),
    userId,
    encodedData,
    occasion: occasion || '',
    to: (to || '').slice(0, 30),
    from: (from || '').slice(0, 30),
    createdAt: Date.now(),
    expiresAt: userId ? null : Date.now() + GUEST_CARD_TTL_MS,
    openedAt: null,
    flagged: !!flagged,
    flagReasons: Array.isArray(flagReasons) ? flagReasons : [],
    // Как и ip у createUser выше — только для админки, чтобы связать
    // несколько подозрительных/флагнутых открыток с одним источником.
    ip: ip || null
  };
  data.cards.unshift(card);
  persist();
  return card;
}
// Вызывается из GET /api/share/:shortId (server/routes/share.js) — это и есть
// момент, когда получатель реально загрузил открытку в браузере (не просто
// боту мессенджера, генерирующему превью ссылки, отдали HTML страницы — тот
// JS не выполняет и до этого запроса не доходит, см. isBotUserAgent). Первое
// открытие фиксируем один раз (повторные визиты/обновления страницы дату не
// двигают) — статус нужен только "открыли/нет", а не счётчик визитов.
function markCardOpened(shortId, userAgent){
  if(isBotUserAgent(userAgent)) return;
  const card = data.cards.find(c => c.shortId === shortId);
  if(!card || card.openedAt) return;
  card.openedAt = Date.now();
  persist();
}
function deleteCard(id, userId){
  const before = data.cards.length;
  data.cards = data.cards.filter(c => !(c.id === id && c.userId === userId));
  const removed = data.cards.length !== before;
  if(removed) persist();
  return removed;
}

/* ---------------- group cards ---------------- */
// Открытка "всей компанией": организатор задаёт базовый дизайн (повод, ваза),
// дальше любой по ссылке-приглашению добавляет своё имя, сообщение и один
// цветок — букет растёт по мере того как люди подписываются. Подписать может
// кто угодно без аккаунта (это и есть смысл — друзей не заставляют
// регистрироваться), а вот создать и закрыть открытку может только вошедший
// в аккаунт организатор: привязка к userId (не к токену в localStorage,
// как было в первой версии) означает, что закрыть открытку можно с любого
// устройства, просто войдя в свой аккаунт — не только из того браузера,
// где её создали.
//
// Закрывает приём подписей организатор сам, вручную, когда сочтёт нужным —
// не по заранее выбранной дате (первая версия так и делала: жёсткий срок на
// старте оказался неудобным, организатор не всегда знает заранее, сколько
// нужно времени). closesAt в базе остаётся, но теперь это только страховка
// от забытых черновиков (авто-закрытие через 30 дней), а не основной способ
// закрыть.

function genGroupShortId(len = 7){
  let id;
  do{
    const bytes = crypto.randomBytes(len);
    id = Array.from(bytes, b => SHORT_ID_CHARS[b % SHORT_ID_CHARS.length]).join('');
  }while(data.groupCards.some(g => g.shortId === id));
  return id;
}

// Мягкий потолок числа подписей на одну открытку — не UX-ограничение (никто
// не увидит "лимит достигнут" в обычном сценарии), а страховка от того, что
// кто-то один зальёт открытку тысячами записей: без модерации/аккаунтов это
// единственная защита от накрутки одной ссылки.
const MAX_CONTRIBUTIONS = 30;

function createGroupCard({ to, occasion, vase, closesAt, userId, flagged, flagReasons }){
  const group = {
    id: uid(),
    shortId: genGroupShortId(),
    to: (to || '').slice(0, 30),
    occasion: occasion || 'birthday',
    vase: vase || 'A',
    closesAt,
    userId,
    contributions: [],
    createdAt: Date.now(),
    flagged: !!flagged,
    flagReasons: Array.isArray(flagReasons) ? flagReasons : []
  };
  data.groupCards.unshift(group);
  persist();
  return group;
}
function findGroupCardByShortId(shortId){
  return data.groupCards.find(g => g.shortId === shortId) || null;
}
function listGroupCardsByUser(userId){
  return data.groupCards
    .filter(g => g.userId === userId)
    .sort((a,b) => b.createdAt - a.createdAt);
}
function isGroupCardClosed(group){
  return !!group.closesAt && group.closesAt <= Date.now();
}
// Ручное закрытие организатором — просто переставляет closesAt на "сейчас",
// вся остальная логика (isGroupCardClosed, форма подписи скрыта/показана)
// уже умеет работать с этим полем, отдельный "closed"-флаг не нужен.
function closeGroupCard(shortId, userId){
  const group = findGroupCardByShortId(shortId);
  if(!group) return { ok:false, reason:'not_found' };
  if(!userId || group.userId !== userId) return { ok:false, reason:'forbidden' };
  if(isGroupCardClosed(group)) return { ok:false, reason:'already_closed' };
  group.closesAt = Date.now();
  persist();
  return { ok:true, group };
}
// Возвращает {ok:true, group} или {ok:false, reason:'closed'|'full'} — роут
// сам решает, каким статусом/текстом это обернуть для клиента.
function addGroupContribution(shortId, { name, message, flowerType, flowerColor, flagged, flagReasons }){
  const group = findGroupCardByShortId(shortId);
  if(!group) return { ok:false, reason:'not_found' };
  if(isGroupCardClosed(group)) return { ok:false, reason:'closed' };
  if(group.contributions.length >= MAX_CONTRIBUTIONS) return { ok:false, reason:'full' };
  const entry = {
    id: uid(),
    name: (name || '').slice(0, 30),
    message: (message || '').slice(0, 300),
    flowerType,
    flowerColor,
    createdAt: Date.now(),
    flagged: !!flagged,
    flagReasons: Array.isArray(flagReasons) ? flagReasons : []
  };
  group.contributions.push(entry);
  persist();
  return { ok:true, group };
}
// Организатор может убрать чужую подпись (спам, неуместная шутка, дубль) — и
// пока приём открыт, и после закрытия: открытка уходит получателю уже
// готовой, и стереть из неё одну строку вместо удаления всей открытки важнее
// именно там. Подписавшиеся не авторизованы, поэтому сами свои подписи убрать
// не могут — только организатор.
function removeGroupContribution(shortId, contributionId, userId){
  const group = findGroupCardByShortId(shortId);
  if(!group) return { ok:false, reason:'not_found' };
  if(!userId || group.userId !== userId) return { ok:false, reason:'forbidden' };
  const before = group.contributions.length;
  group.contributions = group.contributions.filter(c => c.id !== contributionId);
  if(group.contributions.length === before) return { ok:false, reason:'not_found' };
  persist();
  return { ok:true, group };
}

/* ---------------- important dates (напоминания о датах) ---------------- */
// Список дат близких за аккаунтом ("день рождения Ани — 12 марта") — раз в
// год, за REMINDER_LEAD_DAYS до даты (см. server/dateReminders.js), на почту
// уходит письмо со ссылкой прямо в конструктор с уже подставленным именем и
// поводом. Хранится плоским списком (как cards/groupCards), а не вложенным
// в user — так проще пройтись по всем записям сразу в шедулере, не обходя
// каждого пользователя отдельно.

const MAX_DATES_PER_USER = 20;

// Год не хранится вообще — только месяц/день, повторяется ежегодно. Если для
// месяца/дня в текущем году такой даты уже не существует (29 февраля не в
// високосный год), Date сама нормализует её на 1 марта — редкий и предсказуемый
// крайний случай, отдельно не обрабатываем.
function nextOccurrence(month, day){
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let candidate = new Date(now.getFullYear(), month - 1, day);
  if(candidate < todayMidnight){
    candidate = new Date(now.getFullYear() + 1, month - 1, day);
  }
  const daysUntil = Math.round((candidate - todayMidnight) / (24 * 60 * 60 * 1000));
  return { daysUntil, year: candidate.getFullYear() };
}

function listDatesByUser(userId){
  return data.dates
    .filter(d => d.userId === userId)
    .map(d => ({ ...d, daysUntil: nextOccurrence(d.month, d.day).daysUntil }))
    .sort((a,b) => a.daysUntil - b.daysUntil);
}
function countDatesByUser(userId){
  return data.dates.filter(d => d.userId === userId).length;
}
function createDateReminder({ userId, name, occasion, month, day, lang, note }){
  const entry = {
    id: uid(),
    userId,
    name: String(name || '').slice(0, 30),
    occasion: String(occasion || '').slice(0, 20),
    month, day,
    // Заметка "для себя" — необязательная (идея подарка, что любит человек
    // и т.п.). В отличие от name/occasion, никак не участвует в логике (не
    // идёт в конструктор через ?to=/&occasion=) — только собственная память
    // отправителя, поэтому и не подставляется в ссылку из письма.
    note: String(note || '').slice(0, 200),
    lang: lang === 'en' ? 'en' : 'ru',
    createdAt: Date.now(),
    lastNotifiedYear: null
  };
  data.dates.push(entry);
  persist();
  return { ...entry, daysUntil: nextOccurrence(month, day).daysUntil };
}
function deleteDateReminder(id, userId){
  const before = data.dates.length;
  data.dates = data.dates.filter(d => !(d.id === id && d.userId === userId));
  const removed = data.dates.length !== before;
  if(removed) persist();
  return removed;
}
// Зовётся из планировщика (server/dateReminders.js) раз в час — отдаёт записи,
// для которых пора слать письмо: до даты осталось не больше leadDays, и за
// ЭТО же будущее наступление (year) письмо ещё не уходило. lastNotifiedYear
// (не просто булев флаг) — чтобы одно и то же напоминание честно присылалось
// каждый год заново, а не только один раз за всю жизнь записи.
function listDueDateReminders(leadDays){
  return data.dates
    .map(d => {
      const { daysUntil, year } = nextOccurrence(d.month, d.day);
      return { ...d, daysUntil, occurrenceYear: year };
    })
    .filter(d => d.daysUntil <= leadDays && d.lastNotifiedYear !== d.occurrenceYear);
}
function markDateReminderNotified(id, occurrenceYear){
  const entry = data.dates.find(d => d.id === id);
  if(!entry) return;
  entry.lastNotifiedYear = occurrenceYear;
  persist();
}

/* ---------------- "мой сад" (открытки, сохранённые получателем) ----------------
   Раньше получатель открывал букет и на этом всё — если не сохранить саму
   ссылку/скриншот, открытка просто терялась. Теперь любой вошедший в
   аккаунт может сохранить ЛЮБУЮ открытую им открытку (свою или чужую,
   с короткой или с длинной "?data=" ссылки — оба варианта в итоге дают
   один и тот же encodedData на клиенте, см. saveToGarden в main.js) в свой
   личный "сад". Не путать с data.cards — там открытки, которые человек
   САМ собрал и отправил; тут — которые ему прислали и он захотел оставить
   у себя, это принципиально другое направление и другой список пользователей
   (получатели, а не только отправители). */

const MAX_GARDEN_PER_USER = 60;

function listGardenByUser(userId){
  return data.savedCards
    .filter(c => c.userId === userId)
    .sort((a,b) => b.savedAt - a.savedAt);
}
function countGardenByUser(userId){
  return data.savedCards.filter(c => c.userId === userId).length;
}
// Один и тот же клик "сохранить" не должен плодить дубликаты в саду (не
// такая уж редкость — человек мог уже сохранить открытку раньше, забыл и
// нажал снова, или у него открыто несколько вкладок с одной и той же
// ссылкой). encodedData у одной и той же открытки всегда побайтово
// одинаков (что у короткой ссылки — сервер отдаёт то же самое каждый раз,
// что у длинной — она прямо в URL), так что точное совпадение строки —
// уже достаточная и самая простая проверка, без хеширования.
function findGardenDuplicate(userId, encodedData){
  return data.savedCards.find(c => c.userId === userId && c.encodedData === encodedData) || null;
}
function createGardenEntry({ userId, encodedData }){
  const entry = { id: uid(), userId, encodedData, savedAt: Date.now() };
  data.savedCards.push(entry);
  persist();
  return entry;
}
function deleteGardenEntry(id, userId){
  const before = data.savedCards.length;
  data.savedCards = data.savedCards.filter(c => !(c.id === id && c.userId === userId));
  const removed = data.savedCards.length !== before;
  if(removed) persist();
  return removed;
}

/* ---------------- admin: site status ---------------- */

function getSiteEnabled(){
  return data.meta.siteEnabled !== false;
}
function setSiteEnabled(enabled){
  data.meta.siteEnabled = !!enabled;
  persist();
}

/* ---------------- admin: backup ---------------- */

// Полный снимок базы для бэкапа (скачивание из админки и авторассылка на
// почту — см. server/backup.js) — тот же файл, что реально лежит на диске,
// сериализуем заново из живых данных, а не читаем DB_FILE, чтобы не поймать
// файл в процессе записи (persist() пишет через tmp+rename, но незачем
// зависеть от этого при экспорте).
function getDbSnapshot(){
  return JSON.stringify(data, null, 2);
}
function getLastBackupAt(){
  return data.meta.lastBackupAt || null;
}
function setLastBackupAt(ts){
  data.meta.lastBackupAt = ts;
  persist();
}

/* ---------------- admin: traffic ---------------- */

function dayKey(ts){
  return new Date(ts).toISOString().slice(0, 10);
}

// Грубая, но практичная эвристика — по User-Agent нельзя доказать бота
// (подделывается тривиально), но для админ-панели важно не строгое
// доказательство, а "на глаз" отделить очевидных ботов/краулеров от реальных
// посетителей. Сюда попадают: поисковые роботы, боты предпросмотра ссылок
// в мессенджерах/соцсетях (именно они и дёргают "/" и "/c/<id>" — те же
// страницы, что смотрят живые люди, поэтому раньше смешивались с реальным
// трафиком), и типовые consej/скрипт-клиенты. Отсутствие User-Agent тоже
// считаем ботом — настоящие браузеры его всегда посылают.
const BOT_UA_RE = /bot|spider|crawl|slurp|facebookexternalhit|whatsapp|telegrambot|discordbot|slackbot|vkshare|redditbot|skypeuripreview|applebot|preview|headless|curl|wget|python-requests|go-http-client|okhttp|node-fetch|axios\/|postmanruntime|ahrefsbot|semrushbot|mj12bot|dotbot|petalbot|bingpreview/i;
function isBotUserAgent(ua){
  if(!ua) return true;
  return BOT_UA_RE.test(ua);
}

// Считаем только "просмотры страниц" (см. вызов в server/index.js) — не каждый
// запрос подряд, иначе один визит раздувался бы в десятки записей за счёт
// статики (JS/CSS/шрифты). Люди и боты считаются в отдельные корзины —
// byDay/total остаются "чистыми" (только реальные посетители), боты видны
// отдельно (byDayBot) и помечены в списке последних визитов.
// Отдельная от isBotUserAgent эвристика — та ловит только ботов, которые сами
// себя выдают через User-Agent; аптайм-мониторы и скрейперы часто нарочно
// притворяются обычным Chrome/Safari и остаются невидимы для неё. Признак,
// который всё равно их выдаёт: несколько заходов на один и тот же путь за
// считанные секунды — ни один живой человек не обновляет страницу трижды
// за 8 секунд. Это тоже эвристика, не доказательство: помечаем "suspicious"
// только для отображения в списке, на подсчёт human/bot не влияет.
const BURST_WINDOW_MS = 8000;
const BURST_MIN_COUNT = 3;

function recordVisit(path, userAgent){
  const now = Date.now();
  const key = dayKey(now);
  const bot = isBotUserAgent(userAgent);
  if(bot){
    data.traffic.byDayBot[key] = (data.traffic.byDayBot[key] || 0) + 1;
  } else {
    data.traffic.byDay[key] = (data.traffic.byDay[key] || 0) + 1;
  }
  const burstSiblings = data.traffic.recent.filter(v => v.path === path && now - v.ts <= BURST_WINDOW_MS);
  const suspicious = burstSiblings.length + 1 >= BURST_MIN_COUNT;
  if(suspicious){
    burstSiblings.forEach(v => { v.suspicious = true; });
  }
  data.traffic.recent.unshift({ path, ts: now, bot, suspicious });
  if(data.traffic.recent.length > MAX_RECENT_VISITS){
    data.traffic.recent.length = MAX_RECENT_VISITS;
  }
  const cutoff = dayKey(now - TRAFFIC_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  for(const dayStr of Object.keys(data.traffic.byDay)){
    if(dayStr < cutoff) delete data.traffic.byDay[dayStr];
  }
  for(const dayStr of Object.keys(data.traffic.byDayBot)){
    if(dayStr < cutoff) delete data.traffic.byDayBot[dayStr];
  }
  persist();
}

function getTrafficSummary(){
  const days = [];
  for(let i = 6; i >= 0; i--){
    const key = dayKey(Date.now() - i * 24 * 60 * 60 * 1000);
    days.push({ date: key, count: data.traffic.byDay[key] || 0, botCount: data.traffic.byDayBot[key] || 0 });
  }
  const total = Object.values(data.traffic.byDay).reduce((sum, n) => sum + n, 0);
  const totalBot = Object.values(data.traffic.byDayBot).reduce((sum, n) => sum + n, 0);
  return {
    today: days[days.length - 1].count,
    todayBot: days[days.length - 1].botCount,
    last7Days: days,
    total,
    totalBot,
    recent: data.traffic.recent.slice(0, 30)
  };
}

/* ---------------- admin: client-side error reports ---------------- */

function recordClientError({ message, stack, url, userAgent }){
  const entry = {
    id: uid(),
    message: String(message || '').slice(0, 500),
    stack: String(stack || '').slice(0, 3000),
    url: String(url || '').slice(0, 500),
    userAgent: String(userAgent || '').slice(0, 300),
    ts: Date.now()
  };
  data.errors.unshift(entry);
  if(data.errors.length > MAX_CLIENT_ERRORS){
    data.errors.length = MAX_CLIENT_ERRORS;
  }
  persist();
  return entry;
}
function listClientErrors(){
  return data.errors;
}
function clearClientErrors(){
  data.errors = [];
  persist();
}

// cards — общее число созданных открыток, гостевых и аккаунтных вместе
// (cardsCreatedTotal, тот же счётчик, что и на публичной главной странице).
// cardsSaved — отдельно только те, что реально сохранены за аккаунтом
// (data.cards.length) — это раньше и показывалось в админке как "cards
// created", хотя гостевые открытки (большинство трафика) в него не попадали
// вообще, потому что никогда не долетают до сервера как данные.
function getCounts(){
  return { users: data.users.length, cards: getCardsCreatedTotal(), cardsSaved: data.cards.length };
}

/* ---------------- public "cards created" counter ---------------- */

function getCardsCreatedTotal(){
  return data.meta.cardsCreatedTotal || 0;
}
// Клиент зовёт это при успешном создании ЛЮБОЙ открытки — гостевой или
// сохранённой за аккаунтом (см. server/routes/stats.js) — просто "пинг",
// без данных самой открытки, поэтому гостевую приватность это не нарушает.
// Фоны открыток — тот же список id, что и BACKGROUNDS в public/script/main.js
// (и тот же порядок: первый — запасной вариант для неизвестного/пустого id,
// см. sanitizeCardData на клиенте). Белый список нужен, чтобы публичный пинг
// ниже не мог раздуть data.meta произвольными ключами.
const BACKGROUND_IDS = ['cream', 'blush', 'sage', 'night', 'snow', 'newyear', 'sakura', 'sunset'];

// Клиент зовёт это при успешном создании ЛЮБОЙ открытки — гостевой или
// сохранённой за аккаунтом (см. server/routes/stats.js) — просто "пинг".
// Вместе с ним приходит только id выбранного фона (не текст и не получатель):
// длинные гостевые ссылки (?data=) живут целиком в самой ссылке и до сервера
// не долетают, и это единственный способ понять, какие фоны люди реально
// выбирают. Старый кэшнутый
// клиент шлёт пинг без фона — тогда просто считаем открытку, как раньше.
function incrementCardsCreated(background){
  data.meta.cardsCreatedTotal = (data.meta.cardsCreatedTotal || 0) + 1;
  if(BACKGROUND_IDS.includes(background)){
    if(!data.meta.backgroundCounts) data.meta.backgroundCounts = {};
    data.meta.backgroundCounts[background] = (data.meta.backgroundCounts[background] || 0) + 1;
    if(!data.meta.backgroundCountsSince) data.meta.backgroundCountsSince = Date.now();
  }
  persist();
  return data.meta.cardsCreatedTotal;
}

// Фон конкретной сохранённой на сервере открытки (аккаунтной или гостевой
// короткой ссылки) — он лежит внутри encodedData. Битые/старые данные и
// неизвестный id откатываем на первый фон — как делает клиент при открытии.
function cardBackground(card){
  try{
    const bg = JSON.parse(Buffer.from(card.encodedData, 'base64url').toString('utf8')).background;
    return BACKGROUND_IDS.includes(bg) ? bg : BACKGROUND_IDS[0];
  }catch(e){
    return BACKGROUND_IDS[0];
  }
}

// Для блока "Card backgrounds" в админке. Два разных среза, и они не заменяют
// друг друга:
//  - tracked: каждая НОВАЯ открытка (включая гостевые, которые нигде кроме
//    ссылки не лежат) с момента, когда пинг стал присылать фон (since);
//  - stored: открытки, которые лежат на сервере (за аккаунтом + гостевые
//    короткие ссылки), за всё время — для истории до появления пинга.
function getBackgroundStats(){
  const tracked = {};
  const stored = {};
  for(const id of BACKGROUND_IDS){
    tracked[id] = (data.meta.backgroundCounts && data.meta.backgroundCounts[id]) || 0;
    stored[id] = 0;
  }
  for(const c of data.cards) stored[cardBackground(c)]++;
  return { since: data.meta.backgroundCountsSince || null, ids: BACKGROUND_IDS, tracked, stored };
}
// query — необязательный поиск по email/имени (регистронезависимо, простое
// includes, не полнотекстовый поиск — база маленькая, до сотен записей,
// усложнять незачем). Без query — как раньше, последние limit по дате.
// С query — лимит намеренно выше (см. вызов из routes/admin.js): "последние
// 15" достаточно для ленты, но искать конкретного человека только среди
// последних 15 бессмысленно.
// Вариант с offset и общим числом найденных — для кнопки "Show more" в админке
// (иначе старые записи за пределами первых N были бы недостижимы).
function pageRecentUsers(limit = 15, query = '', offset = 0){
  let list = [...data.users].sort((a,b) => b.createdAt - a.createdAt);
  const q = String(query || '').trim().toLowerCase();
  if(q){
    list = list.filter(u => u.email.toLowerCase().includes(q) || (u.name || '').toLowerCase().includes(q) || (u.ip || '').includes(q));
  }
  return {
    total: list.length,
    items: list.slice(offset, offset + limit).map(u => ({ id: u.id, email: u.email, name: u.name, provider: u.provider || 'password', createdAt: u.createdAt, ip: u.ip || null }))
  };
}
function listRecentUsers(limit = 15, query = ''){
  return pageRecentUsers(limit, query, 0).items;
}
// Для панели администратора — раньше счётчик "cards created" был, а самого
// списка открыток не было нигде, поэтому не было способа увидеть, что и когда
// реально создавалось. encodedData (содержимое открытки) намеренно не отдаём —
// админке для обзора достаточно метаданных, а не текста чужого пожелания.
// query ищет по получателю/отправителю/поводу/email владельца/shortId —
// см. комментарий у listRecentUsers про смысл этого параметра.
// Вариант с offset и общим числом найденных — см. pageRecentUsers. Фон
// (decode encodedData) считаем только для вырезанной страницы, а не для всей
// базы на каждый запрос.
function pageRecentCards(limit = 15, query = '', offset = 0){
  let list = [...data.cards].sort((a,b) => b.createdAt - a.createdAt);
  const mapped = list.map(c => {
    const owner = findUserById(c.userId);
    return {
      id: c.id,
      shortId: c.shortId,
      occasion: c.occasion,
      to: c.to,
      from: c.from,
      createdAt: c.createdAt,
      expiresAt: c.expiresAt || null,
      ownerEmail: owner ? owner.email : null,
      flagged: !!c.flagged,
      flagReasons: c.flagReasons || [],
      ip: c.ip || null
    };
  });
  const q = String(query || '').trim().toLowerCase();
  const filtered = q
    ? mapped.filter(c => [c.to, c.from, c.occasion, c.shortId, c.ownerEmail, c.ip].some(v => v && v.toLowerCase().includes(q)))
    : mapped;
  const byId = new Map(data.cards.map(c => [c.id, c]));
  return {
    total: filtered.length,
    items: filtered.slice(offset, offset + limit).map(c => ({ ...c, background: cardBackground(byId.get(c.id)) }))
  };
}
function listRecentCards(limit = 15, query = ''){
  return pageRecentCards(limit, query, 0).items;
}
// Групповые открытки ("всей компанией") раньше нигде не показывались в
// админке — отдельная коллекция data.groupCards, до которой ни один из
// list*-геттеров выше не дотягивался. contributions отдаём только числом
// (сколько человек подписали), не сам текст — та же логика приватности, что
// и у encodedData обычных открыток выше.
function pageRecentGroupCards(limit = 15, query = '', offset = 0){
  let list = [...data.groupCards].sort((a,b) => b.createdAt - a.createdAt);
  const mapped = list.map(g => {
    const owner = findUserById(g.userId);
    // Флаг агрегируем: подозрительным может оказаться как сам "to" при
    // создании открытки, так и любая отдельная подпись — organizer видит
    // (и вешает бейдж в админке) на уровне всей открытки, а не по одной
    // подписи за раз; какие именно подписи флагнуты, видно уже на самой
    // странице /group/:shortId.
    const flaggedContributions = g.contributions.filter(c => c.flagged);
    const flagReasons = new Set([...(g.flagReasons || []), ...flaggedContributions.flatMap(c => c.flagReasons || [])]);
    return {
      id: g.id,
      shortId: g.shortId,
      occasion: g.occasion,
      to: g.to,
      createdAt: g.createdAt,
      closed: isGroupCardClosed(g),
      contributionsCount: g.contributions.length,
      ownerEmail: owner ? owner.email : null,
      flagged: !!g.flagged || flaggedContributions.length > 0,
      flagReasons: Array.from(flagReasons)
    };
  });
  const q = String(query || '').trim().toLowerCase();
  const filtered = q
    ? mapped.filter(g => [g.to, g.occasion, g.shortId, g.ownerEmail].some(v => v && v.toLowerCase().includes(q)))
    : mapped;
  return { total: filtered.length, items: filtered.slice(offset, offset + limit) };
}
function listRecentGroupCards(limit = 15, query = ''){
  return pageRecentGroupCards(limit, query, 0).items;
}
function deleteClientError(id){
  const before = data.errors.length;
  data.errors = data.errors.filter(e => e.id !== id);
  const removed = data.errors.length !== before;
  if(removed) persist();
  return removed;
}

/* ---------------- admin: модерация ---------------- */
// Обычный deleteCard (см. выше, в разделе cards) требует совпадения userId —
// это защита владельца открытки от чужого удаления через публичное API, и
// она же не даёт удалить гостевую открытку (userId===null) вообще никому,
// потому что ни один настоящий пользователь не аутентифицирован как null.
// Админу нужно ровно обратное — снести любую открытку по одному только id,
// независимо от владельца (в том числе гостевую), поэтому это отдельная
// функция, а не тот же deleteCard с обходом проверки.
function adminDeleteCard(id){
  const before = data.cards.length;
  data.cards = data.cards.filter(c => c.id !== id);
  const removed = data.cards.length !== before;
  if(removed) persist();
  return removed;
}
function adminDeleteGroupCard(shortId){
  const before = data.groupCards.length;
  data.groupCards = data.groupCards.filter(g => g.shortId !== shortId);
  const removed = data.groupCards.length !== before;
  if(removed) persist();
  return removed;
}
// Удаление аккаунта — например спам-регистрация — каскадно чистит и то, что
// было создано под этим аккаунтом (сохранённые открытки, открытки "всей
// компанией"), а не только саму запись users: иначе спам остался бы висеть
// в базе с оборванной ссылкой на несуществующего owner.
function adminDeleteUser(id){
  const before = data.users.length;
  data.users = data.users.filter(u => u.id !== id);
  const removed = data.users.length !== before;
  if(removed){
    data.cards = data.cards.filter(c => c.userId !== id);
    data.groupCards = data.groupCards.filter(g => g.userId !== id);
    persist();
  }
  return removed;
}

/* ---------------- admin: двухфакторная аутентификация ---------------- */
// TOTP-секрет (совместим с Google Authenticator/Authy и т.п.) хранится в
// самой базе (data.meta.adminTotp), а не в переменной окружения — чтобы
// включить 2FA можно было прямо из панели, без редеплоя. pending — секрет
// сгенерирован, но код ещё ни разу не подтверждён (см. POST /totp/setup в
// routes/admin.js) — до подтверждения он не участвует в входе, чтобы админ
// не мог случайно заблокировать сам себя, не проверив, что приложение-
// аутентификатор реально считает верные коды.
function getAdminTotp(){
  return data.meta.adminTotp || { secret: null, pending: false, enabled: false };
}
function setAdminTotpPending(secret){
  data.meta.adminTotp = { secret, pending: true, enabled: false };
  persist();
}
function confirmAdminTotp(){
  if(!data.meta.adminTotp) return false;
  data.meta.adminTotp.pending = false;
  data.meta.adminTotp.enabled = true;
  persist();
  return true;
}
function disableAdminTotp(){
  data.meta.adminTotp = { secret: null, pending: false, enabled: false };
  persist();
}

module.exports = {
  findUserByEmail, findUserById, createUser,
  setResetToken, findUserByResetTokenHash, updateUserPassword,
  listCardsByUser, createCard, deleteCard, findCardByShortId, markCardOpened,
  createGroupCard, findGroupCardByShortId, listGroupCardsByUser, isGroupCardClosed, addGroupContribution, removeGroupContribution, closeGroupCard, MAX_CONTRIBUTIONS,
  listDatesByUser, countDatesByUser, createDateReminder, deleteDateReminder, listDueDateReminders, markDateReminderNotified, MAX_DATES_PER_USER,
  listGardenByUser, countGardenByUser, findGardenDuplicate, createGardenEntry, deleteGardenEntry, MAX_GARDEN_PER_USER,
  getSiteEnabled, setSiteEnabled,
  recordVisit, getTrafficSummary,
  recordClientError, listClientErrors, clearClientErrors, deleteClientError,
  getCounts, listRecentUsers, listRecentCards, listRecentGroupCards,
  pageRecentUsers, pageRecentCards, pageRecentGroupCards, getBackgroundStats,
  adminDeleteCard, adminDeleteGroupCard, adminDeleteUser,
  getAdminTotp, setAdminTotpPending, confirmAdminTotp, disableAdminTotp,
  getCardsCreatedTotal, incrementCardsCreated,
  getDbSnapshot, getLastBackupAt, setLastBackupAt,
  flush
};
