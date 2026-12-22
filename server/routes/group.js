const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { requireAuth } = require('../auth');
const { tServer } = require('../i18n');
const { scanCard } = require('../moderation');
const { verifyTurnstile } = require('../turnstile');

const router = express.Router();

// Создать/закрыть/посмотреть-свой-список открытку "всей компанией" может
// только вошедший в аккаунт организатор (requireAuth ниже, выборочно —
// см. комментарий в server/db.js). Подписать открытку по ссылке-приглашению
// может кто угодно без аккаунта — /:shortId и /:shortId/join нарочно вне
// requireAuth. Валидация здесь строже, чем у обычных открыток: там сервер
// хранит уже готовый непрозрачный encodedData-блоб клиента, а тут сервер сам
// накапливает структурированные данные от многих разных людей, так что
// именно он должен проверять форму каждого значения.
// Списки допустимых значений — общие с остальным сервером (server/cardOptions.js)
// и сверяются тестом с public/script/main.js: раньше здесь жила своя копия,
// отстала от сайта, и половину ваз/цветов/повод "Соболезнования" сервер
// отклонял — организатор не мог создать открытку, гость не мог подписать.
const { OCCASION_IDS, VASE_IDS, FLOWER_COLORS } = require('../cardOptions');
// Организатор закрывает приём подписей сам, вручную (см. server/db.js) —
// closesAt тут не то, что выбирает пользователь, а только страховка от
// забытых черновиков, чтобы они не висели открытыми вечно.
const AUTO_CLOSE_MS = 30 * 24 * 60 * 60 * 1000; // 30 дней

// Наружу группу отдаём только через это — userId никогда не должен уходить
// клиенту напрямую (незачем светить внутренний id организатора перед кем
// попало по ссылке); вместо него — вычисленный isOwner для текущего req.user.
// flagged/flagReasons (см. server/moderation.js) — по той же логике: это
// служебная метка для админки, а не то, что должен видеть организатор или
// кто угодно по ссылке-приглашению (иначе автор подозрительной подписи по
// собственному отклику в интерфейсе понял бы, что его засекли, и просто
// подправил формулировку). Чистим и на самой группе, и в каждой подписи.
function publicGroup(group, req){
  const { userId, flagged, flagReasons, ...rest } = group;
  const contributions = (rest.contributions || []).map(({ flagged: _cf, flagReasons: _cfr, ...c }) => c);
  return { ...rest, contributions, closed: db.isGroupCardClosed(group), isOwner: !!(req.user && req.user.id === userId) };
}

const createLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false
});
const joinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false
});
const readLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false
});

router.get('/', requireAuth, readLimiter, (req, res) => {
  res.json({ groups: db.listGroupCardsByUser(req.user.id).map(g => publicGroup(g, req)) });
});

router.post('/', requireAuth, createLimiter, (req, res) => {
  const { to, occasion, vase } = req.body || {};
  if(typeof to !== 'string' || !to.trim()){
    return res.status(400).json({ error: tServer(req, 'groupInvalid') });
  }
  if(!OCCASION_IDS.includes(occasion) || !VASE_IDS.includes(vase)){
    return res.status(400).json({ error: tServer(req, 'groupInvalid') });
  }
  const { flagged, flagReasons } = scanCard({ to });
  const group = db.createGroupCard({
    to, occasion, vase,
    closesAt: Date.now() + AUTO_CLOSE_MS,
    userId: req.user.id,
    flagged, flagReasons
  });
  res.status(201).json({ group: publicGroup(group, req) });
});

router.get('/:shortId', readLimiter, (req, res) => {
  const group = db.findGroupCardByShortId(req.params.shortId);
  if(!group) return res.status(404).json({ error: tServer(req, 'groupNotFound') });
  res.json({ group: publicGroup(group, req) });
});

router.post('/:shortId/join', joinLimiter, async (req, res) => {
  const { name, message, flowerType, flowerColor, turnstileToken } = req.body || {};
  if(typeof name !== 'string' || !name.trim()){
    return res.status(400).json({ error: tServer(req, 'groupInvalid') });
  }
  if(typeof message !== 'string' || !message.trim()){
    return res.status(400).json({ error: tServer(req, 'groupInvalid') });
  }
  // hasOwn, а не просто FLOWER_COLORS[flowerType]: для "__proto__" / "constructor"
  // индексация возвращала не массив, и .includes ниже кидал TypeError ВНУТРИ
  // async-обработчика — необработанный reject, от которого процесс Node падал
  // целиком от одного анонимного запроса.
  const allowedColors = (typeof flowerType === 'string' && Object.hasOwn(FLOWER_COLORS, flowerType)) ? FLOWER_COLORS[flowerType] : null;
  if(!allowedColors || !allowedColors.includes(flowerColor)){
    return res.status(400).json({ error: tServer(req, 'groupInvalid') });
  }
  // Капча (см. server/turnstile.js) — подписать общую открытку может кто
  // угодно по ссылке-приглашению, без аккаунта, так что это такая же
  // незащищённая точка, как гостевые открытки.
  if(!(await verifyTurnstile(turnstileToken, req.ip))){
    return res.status(400).json({ error: tServer(req, 'captchaFailed') });
  }
  const { flagged, flagReasons } = scanCard({ from: name, message });
  const result = db.addGroupContribution(req.params.shortId, { name, message, flowerType, flowerColor, flagged, flagReasons });
  if(!result.ok){
    if(result.reason === 'not_found') return res.status(404).json({ error: tServer(req, 'groupNotFound') });
    if(result.reason === 'closed') return res.status(409).json({ error: tServer(req, 'groupClosed') });
    if(result.reason === 'full') return res.status(409).json({ error: tServer(req, 'groupFull') });
    return res.status(400).json({ error: tServer(req, 'groupInvalid') });
  }
  res.status(201).json({ group: publicGroup(result.group, req) });
});

router.post('/:shortId/close', requireAuth, joinLimiter, (req, res) => {
  const result = db.closeGroupCard(req.params.shortId, req.user.id);
  if(!result.ok){
    if(result.reason === 'not_found') return res.status(404).json({ error: tServer(req, 'groupNotFound') });
    if(result.reason === 'forbidden') return res.status(403).json({ error: tServer(req, 'groupForbidden') });
    if(result.reason === 'already_closed') return res.status(409).json({ error: tServer(req, 'groupClosed') });
    return res.status(400).json({ error: tServer(req, 'groupInvalid') });
  }
  res.json({ group: publicGroup(result.group, req) });
});

// Убрать одну подпись — только организатор (см. db.removeGroupContribution).
// Работает и после закрытия приёма: отправленную получателю открытку
// организатор должен мочь почистить, не удаляя её целиком.
router.delete('/:shortId/contributions/:contributionId', requireAuth, joinLimiter, (req, res) => {
  const result = db.removeGroupContribution(req.params.shortId, req.params.contributionId, req.user.id);
  if(!result.ok){
    if(result.reason === 'not_found') return res.status(404).json({ error: tServer(req, 'groupNotFound') });
    if(result.reason === 'forbidden') return res.status(403).json({ error: tServer(req, 'groupForbidden') });
    return res.status(400).json({ error: tServer(req, 'groupInvalid') });
  }
  res.json({ group: publicGroup(result.group, req) });
});

module.exports = router;
