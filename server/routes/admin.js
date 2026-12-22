const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const totpLib = require('../totp');
const db = require('../db');
const { decodeCardDataServer } = require('../cardMeta');
const { isNoiseClientError } = require('../clientErrorNoise');

const router = express.Router();

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
// Ключ подписи админского токена выводим и из JWT_SECRET, и из пароля админа.
// Раньше брали голый JWT_SECRET, у которого есть публичное значение по умолчанию
// ('change-me-…' из .env.example): если на сервере его забыли задать, любой мог
// выписать себе токен {admin:true} и войти в панель вообще без пароля. Теперь без
// знания ADMIN_PASSWORD токен не подделать, а если пароль не задан — админка
// закрыта целиком (requireAdmin ниже).
const JWT_SECRET = crypto.createHash('sha256')
  .update('vivorose-admin:' + (process.env.JWT_SECRET || 'change-me-to-a-long-random-string') + ':' + ADMIN_PASSWORD)
  .digest('hex');
const ADMIN_COOKIE_NAME = 'vr_admin_token';
const ADMIN_TOKEN_TTL = '12h';

if(!ADMIN_PASSWORD && process.env.NODE_ENV === 'production'){
  console.warn('[admin] ADMIN_PASSWORD не задан — панель администратора недоступна.');
}

// Сравнение через хеш фиксированной длины + timingSafeEqual — то же соображение,
// что и с токеном сброса пароля в auth.js: не даём отличить "почти совпало"
// от "совсем не совпало" по времени ответа.
function passwordMatches(candidate){
  if(!ADMIN_PASSWORD) return false;
  const a = crypto.createHash('sha256').update(String(candidate || '')).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts. Try again later.' }
});

const reportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many reports.' }
});

function requireAdmin(req, res, next){
  if(!ADMIN_PASSWORD) return res.status(401).json({ error: 'Not authenticated' });
  const token = req.cookies && req.cookies[ADMIN_COOKIE_NAME];
  if(!token) return res.status(401).json({ error: 'Not authenticated' });
  try{
    const payload = jwt.verify(token, JWT_SECRET);
    if(!payload.admin) throw new Error('not admin');
  }catch(e){
    return res.status(401).json({ error: 'Not authenticated' });
  }
  next();
}

// Публичный (без requireAdmin) — форма входа должна знать ДО попытки войти,
// показывать ли поле для кода, иначе пришлось бы либо всегда его показывать
// (лишний шаг для всех, пока 2FA не включена), либо угадывать. Ничего
// чувствительного не раскрывает — только сам факт "включена/нет".
router.get('/totp-status', (req, res) => {
  res.json({ enabled: !!db.getAdminTotp().enabled });
});

router.post('/login', loginLimiter, (req, res) => {
  const { password, code } = req.body || {};
  if(!passwordMatches(password)){
    return res.status(401).json({ error: 'Wrong password' });
  }
  const totpState = db.getAdminTotp();
  if(totpState.enabled){
    if(!totpLib.verifyTotp(code, totpState.secret)) return res.status(401).json({ error: 'Missing or invalid 2FA code', needsTotp: true });
  }
  const token = jwt.sign({ admin: true }, JWT_SECRET, { expiresIn: ADMIN_TOKEN_TTL });
  res.cookie(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 12 * 60 * 60 * 1000
  });
  res.json({ ok: true });
});

router.post('/logout', (req, res) => {
  res.clearCookie(ADMIN_COOKIE_NAME);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const token = req.cookies && req.cookies[ADMIN_COOKIE_NAME];
  if(!token || !ADMIN_PASSWORD) return res.json({ authenticated: false });
  try{
    const payload = jwt.verify(token, JWT_SECRET);
    return res.json({ authenticated: !!payload.admin });
  }catch(e){
    return res.json({ authenticated: false });
  }
});

// --- 2FA: настройка (требует уже открытой сессии — пароль без 2FA, пока она
// не подтверждена подтверждающим кодом, см. confirmAdminTotp в db.js) ---
router.post('/totp/setup', requireAdmin, (req, res) => {
  const secret = totpLib.randomBase32Secret();
  db.setAdminTotpPending(secret);
  const otpauth = totpLib.keyUri(secret, 'VivoRose', 'admin');
  res.json({ secret, otpauth });
});
router.post('/totp/confirm', requireAdmin, (req, res) => {
  const { code } = req.body || {};
  const totpState = db.getAdminTotp();
  if(!totpState.secret || !totpState.pending){
    return res.status(400).json({ error: 'No 2FA setup in progress' });
  }
  if(!totpLib.verifyTotp(code, totpState.secret)) return res.status(400).json({ error: 'Wrong code — check your authenticator app and try again' });
  db.confirmAdminTotp();
  res.json({ ok: true });
});
router.post('/totp/disable', requireAdmin, (req, res) => {
  db.disableAdminTotp();
  res.json({ ok: true });
});

router.get('/stats', requireAdmin, (req, res) => {
  res.json({
    traffic: db.getTrafficSummary(),
    counts: db.getCounts(),
    choices: db.getChoiceStats(),
    events: db.getEventStats(),
    audience: db.getAudienceStats(),
    browserCheck: db.getBrowserCheck(),
    engagement: db.getEngagementStats(),
    siteEnabled: db.getSiteEnabled()
  });
});

router.get('/errors', requireAdmin, (req, res) => {
  res.json({ errors: db.listClientErrors() });
});

router.post('/errors/clear', requireAdmin, (req, res) => {
  db.clearClientErrors();
  res.json({ ok: true });
});

router.delete('/errors/:id', requireAdmin, (req, res) => {
  const removed = db.deleteClientError(req.params.id);
  if(!removed) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

// ?q= включает поиск (по email/имени/поводу/получателю/shortId — см. db.js) и
// поднимает лимит по умолчанию с 15 до 50: "последние 15" достаточно для
// ленты, но искать конкретную запись только среди последних 15 бессмысленно.
// ?limit=&offset= — чтобы в панели можно было долистать и до старых записей
// ("Show more"): limit ограничен сверху, чтобы один запрос не вытягивал всю
// базу разом. В ответе total — сколько всего записей подходит под запрос.
function pageParams(req){
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || (q ? 50 : 15), 1), 500);
  const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
  return { q, limit, offset };
}
router.get('/users', requireAdmin, (req, res) => {
  const { q, limit, offset } = pageParams(req);
  const page = db.pageRecentUsers(limit, q, offset);
  res.json({ users: page.items, total: page.total });
});
router.delete('/users/:id', requireAdmin, (req, res) => {
  const removed = db.adminDeleteUser(req.params.id);
  if(!removed) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

router.get('/cards', requireAdmin, (req, res) => {
  const { q, limit, offset } = pageParams(req);
  const page = db.pageRecentCards(limit, q, offset);
  res.json({ cards: page.items, total: page.total });
});
router.delete('/cards/:id', requireAdmin, (req, res) => {
  const removed = db.adminDeleteCard(req.params.id);
  if(!removed) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

// Читает текст открытки для модерации ("нет ли там чего плохого"), НЕ вызывая
// db.markCardOpened — открыв саму ссылку /c/:shortId вместо этого, админ бы
// пометил открытку как "открыта получателем" (см. routes/share.js), что для
// открыток, сохранённых за аккаунтом, показалось бы отправителю в "Мои
// открытки" как настоящий просмотр адресатом. Отдаём только текстовые поля,
// сам букет (цветы/ваза/лента) для модерации не нужен — риск не во внешнем
// виде, а в том, что вписано в message/to/from.
router.get('/cards/:shortId/preview', requireAdmin, (req, res) => {
  const card = db.findCardByShortId(req.params.shortId);
  if(!card) return res.status(404).json({ error: 'Not found' });
  let data;
  try{
    data = decodeCardDataServer(card.encodedData);
  }catch(e){
    return res.status(422).json({ error: 'Could not decode this card' });
  }
  res.json({
    occasion: typeof data.occasion === 'string' ? data.occasion.slice(0, 30) : '',
    to: typeof data.to === 'string' ? data.to.slice(0, 30) : '',
    from: typeof data.from === 'string' ? data.from.slice(0, 30) : '',
    message: typeof data.message === 'string' ? data.message.slice(0, 400) : ''
  });
});

router.get('/groups', requireAdmin, (req, res) => {
  const { q, limit, offset } = pageParams(req);
  const page = db.pageRecentGroupCards(limit, q, offset);
  res.json({ groups: page.items, total: page.total });
});
router.delete('/groups/:shortId', requireAdmin, (req, res) => {
  const removed = db.adminDeleteGroupCard(req.params.shortId);
  if(!removed) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true });
});

// Ручной снимок базы "прямо сейчас" — независим от ежедневной автоотправки
// на почту (см. server/backup.js), не влияет на её отсчёт (lastBackupAt тут
// намеренно не трогаем: это разовое скачивание для админа, а не замена
// расписания).
router.get('/backup', requireAdmin, (req, res) => {
  const dateStr = new Date().toISOString().slice(0, 10);
  res.set('Content-Disposition', `attachment; filename="db-backup-${dateStr}.json"`);
  res.type('application/json').send(db.getDbSnapshot());
});

router.post('/site-status', requireAdmin, (req, res) => {
  const { enabled } = req.body || {};
  db.setSiteEnabled(!!enabled);
  res.json({ siteEnabled: db.getSiteEnabled() });
});

// Публичный эндпоинт — сюда шлёт client-side скрипт (public/script/main.js)
// при неотловленных ошибках/rejection'ах. Без авторизации, поэтому вход
// нарочно узкий: только текст, никаких object/JSON-тел произвольной формы.
// Публичный маршрут вынесен в отдельный роутер: панель живёт на скрытом адресе
// (ADMIN_PATH, см. server/index.js), а клиентские ошибки шлёт любой посетитель
// сайта — этот эндпоинт остаётся по старому адресу /api/admin/report-error.
const publicRouter = express.Router();
publicRouter.post('/report-error', reportLimiter, (req, res) => {
  const { message, stack, url, userAgent } = req.body || {};
  if(typeof message !== 'string' || !message){
    return res.status(400).json({ error: 'Invalid report' });
  }
  // Ошибки чужих скриптов ("Script error.", встроенный браузер Meta,
  // расширения) в журнал не пишем — подробности в server/clientErrorNoise.js.
  // Отвечаем 202, а не ошибкой: клиенту всё равно, он fire-and-forget.
  if(isNoiseClientError({ message, stack, url })){
    return res.status(202).json({ ok: true, ignored: true });
  }
  db.recordClientError({ message, stack, url, userAgent });
  res.status(201).json({ ok: true });
});

module.exports = router;
module.exports.publicRouter = publicRouter;
