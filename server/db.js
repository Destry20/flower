// Простое файловое хранилище (JSON) — без внешней БД и нативных зависимостей.
// Подходит для небольшого/среднего трафика. Если проект вырастет, этот модуль
// можно заменить на настоящую БД (Postgres/SQLite), не трогая роуты — они
// работают только через функции, экспортированные ниже.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  BACKGROUND_IDS, CHOICE_GROUPS, recipeFromCardData, isAllowedEvent
} = require('./cardOptions');
const { isBotUserAgent, browserFamily } = require('./botUserAgent');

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

// Бот или человек по User-Agent — server/botUserAgent.js (грубый первый фильтр).
// Второй, надёжный — recordPageConfirm ниже: пинг из браузера, где реально
// выполнился JavaScript.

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

// Откуда пришли и с чего: считаем ТОЛЬКО живых (не ботов) и только агрегатами по
// дням — страница (с /c/<id> и /group/<id> свёрнутыми в /c/* и /group/*),
// домен источника (без пути и параметров), телефон/компьютер и язык браузера.
// Ни IP, ни User-Agent целиком, ни id открыток не сохраняются.
const TRAFFIC_DETAIL_DAYS = 35;
const MAX_KEYS_PER_MAP = 60;
function normalizeVisitPath(p){
  if(/^\/c\/[A-Za-z0-9]+$/.test(p)) return '/c/*';
  if(/^\/group\/[A-Za-z0-9]+$/.test(p)) return '/group/*';
  return p;
}
function refererHost(referer, ownHost){
  if(!referer) return '(direct)';
  let host;
  try{ host = new URL(referer).hostname.toLowerCase().replace(/^www\./, ''); }catch(e){ return 'other'; }
  if(ownHost && host === String(ownHost).toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '')) return '(this site)';
  return /^[a-z0-9.-]{1,60}$/.test(host) ? host : 'other';
}
function bumpCapped(map, key){
  if(!Object.prototype.hasOwnProperty.call(map, key) && Object.keys(map).length >= MAX_KEYS_PER_MAP) key = 'other';
  map[key] = (map[key] || 0) + 1;
}
function recordVisitDetail(dayStr, path, userAgent, extra){
  if(!data.traffic.detailJs) data.traffic.detailJs = {};
  const d = data.traffic.detailJs[dayStr] || (data.traffic.detailJs[dayStr] = { paths: {}, refs: {}, devices: {}, langs: {} });
  bumpCapped(d.paths, normalizeVisitPath(path));
  bumpCapped(d.refs, refererHost(extra.referer, extra.host));
  bumpCapped(d.devices, /Mobi|Android|iPhone|iPad/i.test(userAgent || '') ? 'mobile' : 'desktop');
  const lang = String(extra.acceptLanguage || '').slice(0, 2).toLowerCase();
  bumpCapped(d.langs, lang === 'ru' || lang === 'en' ? lang : (lang ? 'other' : 'unknown'));
  const cutoff = dayKey(Date.now() - TRAFFIC_DETAIL_DAYS * 24 * 60 * 60 * 1000);
  for(const k of Object.keys(data.traffic.detailJs)){
    if(k < cutoff) delete data.traffic.detailJs[k];
  }
}

// Таблица "Browser check": по каждому ТИПУ браузера ("Chrome 120 · Windows") —
// сколько "просмотров" (запросов страницы с человеческим User-Agent) и сколько из
// них подтверждено пингом из браузера. Тип, у которого подтверждено заметно меньше,
// чем просмотров, — это бот в маске браузера. Значений мало, и это не сырой
// User-Agent, а обобщение (браузер + версия + ОС), — личных данных тут нет.
const UA_STATS_DAYS = 8;
function bumpFamily(field, dayStr, key){
  const traffic = data.traffic;
  if(!traffic[field]) traffic[field] = {};
  const m = traffic[field][dayStr] || (traffic[field][dayStr] = {});
  bumpCapped(m, key);
  const cutoff = dayKey(Date.now() - UA_STATS_DAYS * 24 * 60 * 60 * 1000);
  for(const k of Object.keys(traffic[field])){
    if(k < cutoff) delete traffic[field][k];
  }
}
function sumFamilyMaps(field, days){
  const out = {};
  const from = dayKey(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
  for(const [day, m] of Object.entries((data.traffic && data.traffic[field]) || {})){
    if(day < from) continue;
    for(const [k, n] of Object.entries(m)) out[k] = (out[k] || 0) + n;
  }
  return out;
}

function recordVisit(path, userAgent, extra = {}){
  const now = Date.now();
  const key = dayKey(now);
  const bot = isBotUserAgent(userAgent);
  if(bot){
    data.traffic.byDayBot[key] = (data.traffic.byDayBot[key] || 0) + 1;
  } else {
    data.traffic.byDay[key] = (data.traffic.byDay[key] || 0) + 1;
    // Сравнивать "просмотры" и "подтверждено" по типу браузера можно только с того
    // момента, когда пинги вообще пошли (jsSince) — иначе просмотры, пришедшие до
    // выкладки, выглядели бы как неподтверждённые.
    if(data.traffic.jsSince) bumpFamily('uaViews', key, browserFamily(userAgent));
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

// Пинг из браузера (POST /api/stats/pv, public/script/visit-ping.js): страницу
// открыл настоящий браузер, и JavaScript на ней сработал. Это и есть главный
// счётчик "живых" — он НЕ зависит от того, что браузер написал про себя в
// User-Agent: простой скрипт, прикинувшийся Chrome, JS не выполнит. Ловит и
// ошибки списка ботов в обе стороны (см. getBrowserCheck). Откуда пришли, что
// открывали, с какого устройства и на каком языке — тоже считаем только по этим
// заходам (раньше — по всем запросам страниц, включая скрытых ботов).
// Возвращает true, если засчитано как живой посетитель.
function recordPageConfirm(path, userAgent, extra = {}){
  const now = Date.now();
  const key = dayKey(now);
  const t = data.traffic;
  if(isBotUserAgent(userAgent)){
    // Бот по имени, но JavaScript выполнил (так делают Googlebot и ему подобные).
    // Не считаем человеком; запоминаем короткое имя — вдруг это ошибка списка, и
    // под "ботом" скрывается настоящий браузер (видно в админке).
    const name = String(userAgent || '(no user agent)').slice(0, 90);
    if(!t.uaJsBot) t.uaJsBot = {};
    const m = t.uaJsBot[key] || (t.uaJsBot[key] = {});
    bumpCapped(m, name);
    persist();
    return false;
  }
  if(!t.byDayJs) t.byDayJs = {};
  if(!t.jsSince) t.jsSince = now;
  t.byDayJs[key] = (t.byDayJs[key] || 0) + 1;
  bumpFamily('uaJs', key, browserFamily(userAgent));
  recordVisitDetail(key, path, userAgent, extra);
  delete t.detail; // прежний вариант (по всем запросам страниц, до пинга) — больше не используется
  const cutoff = dayKey(now - TRAFFIC_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  for(const dayStr of Object.keys(t.byDayJs)){
    if(dayStr < cutoff) delete t.byDayJs[dayStr];
  }
  const uaCutoff = dayKey(now - UA_STATS_DAYS * 24 * 60 * 60 * 1000);
  for(const dayStr of Object.keys(t.uaJsBot || {})){
    if(dayStr < uaCutoff) delete t.uaJsBot[dayStr];
  }
  persist();
  return true;
}

function getTrafficSummary(){
  const days = [];
  for(let i = 6; i >= 0; i--){
    const key = dayKey(Date.now() - i * 24 * 60 * 60 * 1000);
    days.push({
      date: key,
      count: data.traffic.byDay[key] || 0,
      botCount: data.traffic.byDayBot[key] || 0,
      confirmed: (data.traffic.byDayJs && data.traffic.byDayJs[key]) || 0
    });
  }
  const total = Object.values(data.traffic.byDay).reduce((sum, n) => sum + n, 0);
  const totalBot = Object.values(data.traffic.byDayBot).reduce((sum, n) => sum + n, 0);
  const totalConfirmed = Object.values(data.traffic.byDayJs || {}).reduce((sum, n) => sum + n, 0);
  return {
    today: days[days.length - 1].count,
    todayBot: days[days.length - 1].botCount,
    todayConfirmed: days[days.length - 1].confirmed,
    confirmedSince: data.traffic.jsSince || null,
    last7Days: days,
    total,
    totalBot,
    totalConfirmed,
    recent: data.traffic.recent.slice(0, 30)
  };
}

// Что показывает вкладка "Browser check": сверка "просмотров по имени" с
// "подтверждено браузером", по типам браузера, за 7 дней.
function getBrowserCheck(){
  const views = sumFamilyMaps('uaViews', 7);
  const js = sumFamilyMaps('uaJs', 7);
  const families = [...new Set([...Object.keys(views), ...Object.keys(js)])].map(name => ({
    name, views: views[name] || 0, confirmed: js[name] || 0
  }));
  families.sort((a, b) => ((b.views - b.confirmed) - (a.views - a.confirmed)) || (b.views - a.views));
  const sum = (o) => Object.values(o).reduce((s, n) => s + n, 0);
  return {
    since: data.traffic.jsSince || null,
    views: sum(views),
    confirmed: sum(js),
    families: families.slice(0, 20),
    botsRunningJs: topN(sumFamilyMaps('uaJsBot', 7), 10)
  };
}

function topN(map, n){
  return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n);
}
function sumDetail(days, field){
  const out = {};
  const from = dayKey(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
  for(const [day, d] of Object.entries(data.traffic.detailJs || {})){
    if(day < from || !d[field]) continue;
    for(const [k, n] of Object.entries(d[field])) out[k] = (out[k] || 0) + n;
  }
  return out;
}
// Топ страниц / источников / устройств / языков живых посетителей за 7 и 30 дней.
function getAudienceStats(){
  const result = {};
  for(const days of [7, 30]){
    const devices = sumDetail(days, 'devices');
    const langs = sumDetail(days, 'langs');
    const paths = sumDetail(days, 'paths');
    result['last' + days] = {
      total: Object.values(paths).reduce((s, n) => s + n, 0),
      paths: topN(paths, 12),
      refs: topN(sumDetail(days, 'refs'), 10),
      devices: topN(devices, 4),
      langs: topN(langs, 4)
    };
  }
  return result;
}

// Чем люди пользуются кроме "собрать открытку": данные только из самой базы.
function getEngagementStats(){
  const now = Date.now();
  const WEEK = 7 * 24 * 60 * 60 * 1000;
  const accountCards = data.cards.filter(c => c.userId);
  const distinct = (list, f) => new Set(list.map(f)).size;
  const groups = data.groupCards;
  const withSig = groups.filter(g => g.contributions.length > 0);
  const closed = groups.filter(g => isGroupCardClosed(g));
  // "Зависла": открыта дольше 3 суток и никто не подписал
  const stale = groups.filter(g => !isGroupCardClosed(g) && g.contributions.length === 0 && now - g.createdAt > 3 * 24 * 60 * 60 * 1000);
  // "Подписана, но не закрыта": подписи есть, организатор так и не закрыл
  const openWithSig = groups.filter(g => !isGroupCardClosed(g) && g.contributions.length > 0);
  return {
    accounts: {
      total: data.users.length,
      last7: data.users.filter(u => now - u.createdAt <= WEEK).length,
      google: data.users.filter(u => u.provider === 'google').length,
      withCards: distinct(accountCards, c => c.userId)
    },
    cards: {
      account: accountCards.length,
      guestLinks: data.cards.length - accountCards.length,
      opened: data.cards.filter(c => c.openedAt).length
    },
    groups: {
      created: groups.length,
      last7: groups.filter(g => now - g.createdAt <= WEEK).length,
      withSignature: withSig.length,
      openWithSignature: openWithSig.length,
      closed: closed.length,
      stale: stale.length,
      signatures: groups.reduce((s, g) => s + g.contributions.length, 0)
    },
    garden: { entries: data.savedCards.length, users: distinct(data.savedCards, e => e.userId) },
    dates: { entries: data.dates.length, users: distinct(data.dates, d => d.userId) }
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
// data.cards хранит и карточки за аккаунтом, и гостевые короткие ссылки
// (userId === null, живут 30 дней, см. routes/guestCards.js) — раньше все они
// считались "сохранёнными за аккаунтом", и цифра в админке завышалась в разы.
function getCounts(){
  const guestLinks = data.cards.filter(c => !c.userId).length;
  return {
    users: data.users.length,
    cards: getCardsCreatedTotal(),
    cardsSaved: data.cards.length - guestLinks,
    cardsGuestLinks: guestLinks
  };
}

/* ---------------- public "cards created" counter ---------------- */

function getCardsCreatedTotal(){
  return data.meta.cardsCreatedTotal || 0;
}
// Клиент зовёт это при успешном создании ЛЮБОЙ открытки — гостевой или
// сохранённой за аккаунтом (см. server/routes/stats.js) — просто "пинг".
// Вместе с ним приходят только id из белых списков (server/cardOptions.js):
// фон и "рецепт" (повод, ваза, конверт, какие виды цветов и т.п.) — без текста,
// имён и адресатов. Гостевые открытки живут целиком в ссылке и до сервера не
// долетают, и это единственный способ понять, что люди реально выбирают.
// Старый кэшнутый клиент шлёт пинг вообще без этого — тогда просто считаем
// открытку, как раньше.
function incrementCardsCreated(background, recipe){
  data.meta.cardsCreatedTotal = (data.meta.cardsCreatedTotal || 0) + 1;
  if(BACKGROUND_IDS.includes(background)){
    if(!data.meta.backgroundCounts) data.meta.backgroundCounts = {};
    data.meta.backgroundCounts[background] = (data.meta.backgroundCounts[background] || 0) + 1;
    if(!data.meta.backgroundCountsSince) data.meta.backgroundCountsSince = Date.now();
  }
  if(recipe) recordChoices(recipe);
  persist();
  return data.meta.cardsCreatedTotal;
}

// recipe — уже прошедший recipeFromCardData (только значения из белых списков),
// поэтому ключи в счётчиках не могут быть произвольными.
function recordChoices(recipe){
  const counts = data.meta.choiceCounts || (data.meta.choiceCounts = { cards: 0 });
  counts.cards = (counts.cards || 0) + 1;
  if(!data.meta.choiceCountsSince) data.meta.choiceCountsSince = Date.now();
  const bump = (group, id) => {
    if(!id || !CHOICE_GROUPS[group].includes(id)) return;
    const g = counts[group] || (counts[group] = {});
    g[id] = (g[id] || 0) + 1;
  };
  for(const group of ['occasion', 'vase', 'envelope', 'font', 'melody', 'ribbon', 'variety', 'size']) bump(group, recipe[group]);
  recipe.flowers.forEach(type => bump('flower', type));
  recipe.features.forEach(f => bump('feature', f));
}

// Содержимое сохранённой на сервере открытки (аккаунтной или гостевой короткой
// ссылки) лежит в encodedData. Битые/старые данные → null.
function decodeStoredCard(card){
  try{
    return JSON.parse(Buffer.from(card.encodedData, 'base64url').toString('utf8'));
  }catch(e){
    return null;
  }
}
// Фон конкретной сохранённой открытки; неизвестный id откатываем на первый фон,
// как делает клиент при открытии.
function cardBackground(card){
  return recipeFromCardData(decodeStoredCard(card)).background;
}

// Для блоков "что выбирают" в админке. Два разных среза, и они не заменяют
// друг друга:
//  - tracked: каждая НОВАЯ открытка (включая гостевые, которых нигде кроме
//    ссылки нет) с момента, когда пинг стал присылать данные (since);
//  - stored: открытки, которые лежат на сервере (за аккаунтом + гостевые
//    короткие ссылки), за всё время — для истории до появления пинга.
// Возвращаем ВСЕ варианты каждой группы, в том числе с нулём: по нулям видно,
// что люди не выбирают.
function getChoiceStats(){
  const groups = {};
  for(const [name, ids] of Object.entries(CHOICE_GROUPS)){
    const tracked = {};
    const stored = {};
    for(const id of ids){ tracked[id] = 0; stored[id] = 0; }
    groups[name] = { ids, tracked, stored, trackedTotal: 0, storedTotal: 0 };
  }
  // tracked: фон копится в своём (исторически первом) счётчике, остальное — в choiceCounts
  const bgCounts = data.meta.backgroundCounts || {};
  for(const id of BACKGROUND_IDS){
    groups.background.tracked[id] = bgCounts[id] || 0;
    groups.background.trackedTotal += bgCounts[id] || 0;
  }
  const cc = data.meta.choiceCounts || {};
  for(const [name, g] of Object.entries(groups)){
    if(name === 'background') continue;
    for(const id of g.ids) g.tracked[id] = (cc[name] && cc[name][id]) || 0;
    g.trackedTotal = cc.cards || 0;
  }
  // stored
  for(const card of data.cards){
    const r = recipeFromCardData(decodeStoredCard(card));
    for(const name of ['occasion', 'vase', 'envelope', 'background', 'font', 'melody', 'ribbon']) groups[name].stored[r[name]]++;
    r.flowers.forEach(t => groups.flower.stored[t]++);
    if(r.variety) groups.variety.stored[r.variety]++;
    if(r.size) groups.size.stored[r.size]++;
    r.features.forEach(f => groups.feature.stored[f]++);
  }
  for(const g of Object.values(groups)) g.storedTotal = data.cards.length;
  return {
    since: data.meta.choiceCountsSince || null,
    backgroundSince: data.meta.backgroundCountsSince || null,
    groups
  };
}
// Тонкая обёртка оставлена для совместимости (тесты, раньше был отдельный блок).
function getBackgroundStats(){
  const g = getChoiceStats().groups.background;
  return { since: data.meta.backgroundCountsSince || null, ids: g.ids, tracked: g.tracked, stored: g.stored };
}

/* ---------------- admin: события "что делают на сайте" ---------------- */
// Публичный POST /api/stats/event (белый список в server/cardOptions.js) — просто
// счётчики по дням: какие шаги конструктора открывают, чем делятся, что делает
// получатель. Ни IP, ни идентификатора человека не хранится.
const EVENT_RETENTION_DAYS = 60;
function recordEvent(name, value){
  if(!isAllowedEvent(name, value)) return false;
  const now = Date.now();
  const day = dayKey(now);
  if(!data.traffic.events) data.traffic.events = {};
  const bucket = data.traffic.events[day] || (data.traffic.events[day] = {});
  const key = name + ':' + value;
  bucket[key] = (bucket[key] || 0) + 1;
  const cutoff = dayKey(now - EVENT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  for(const d of Object.keys(data.traffic.events)){
    if(d < cutoff) delete data.traffic.events[d];
  }
  persist();
  return true;
}
function sumDays(byDay, days){
  const out = {};
  if(!byDay) return out;
  const from = dayKey(Date.now() - (days - 1) * 24 * 60 * 60 * 1000);
  for(const [day, bucket] of Object.entries(byDay)){
    if(day < from) continue;
    for(const [k, n] of Object.entries(bucket)) out[k] = (out[k] || 0) + n;
  }
  return out;
}
function getEventStats(){
  return { last7: sumDays(data.traffic.events, 7), last30: sumDays(data.traffic.events, 30) };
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
  recordVisit, recordPageConfirm, getTrafficSummary, getBrowserCheck,
  recordClientError, listClientErrors, clearClientErrors, deleteClientError,
  getCounts, listRecentUsers, listRecentCards, listRecentGroupCards,
  pageRecentUsers, pageRecentCards, pageRecentGroupCards, getBackgroundStats, getChoiceStats,
  recordEvent, getEventStats, getAudienceStats, getEngagementStats,
  adminDeleteCard, adminDeleteGroupCard, adminDeleteUser,
  getAdminTotp, setAdminTotpPending, confirmAdminTotp, disableAdminTotp,
  getCardsCreatedTotal, incrementCardsCreated,
  getDbSnapshot, getLastBackupAt, setLastBackupAt,
  flush
};
