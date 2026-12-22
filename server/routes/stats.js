const express = require('express');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const { recipeFromCardData } = require('../cardOptions');
const { isTrackedPage } = require('../trackedPages');

const router = express.Router();

// Публичный, без авторизации — счётчик "открыток создано" на главной должны
// видеть и обновлять и гости тоже (гостевые открытки — большинство, они
// никогда не сохраняются на сервере, см. saveAndShare в public/script/main.js
// и комментарий в server/db.js). POST не принимает никаких данных самой
// открытки, только увеличивает число — гостевую приватность не затрагивает.
// Лимит здесь мягкий (это просто витринная цифра, не что-то чувствительное),
// но и без ограничений оставлять публичный "инкремент" эндпоинт не стоит.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false
});
// События (шаги конструктора, шеринг, действия получателя) приходят чаще, чем
// "создана открытка", — у них свой, более широкий лимит.
const eventLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false
});
router.post('/event', eventLimiter, (req, res) => {
  const { name, value } = req.body || {};
  const ok = typeof name === 'string' && typeof value === 'string' && db.recordEvent(name, value);
  res.status(ok ? 201 : 204).end();
});

// "Страницу открыл настоящий браузер" (public/script/visit-ping.js). Один пинг на
// одну загрузку страницы; лимит с запасом — живой человек столько страниц не открывает.
const pvLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 400,
  standardHeaders: true,
  legacyHeaders: false
});
router.post('/pv', pvLimiter, (req, res) => {
  const { p, r } = req.body || {};
  // Те же адреса, что считает серверный счётчик просмотров, — иначе два числа
  // нельзя было бы сравнивать. Всё остальное молча игнорируем.
  if(typeof p === 'string' && p.length <= 200 && isTrackedPage(p)){
    db.recordPageConfirm(p, req.get('user-agent'), {
      referer: typeof r === 'string' ? r.slice(0, 500) : '',
      host: req.get('host'),
      acceptLanguage: req.get('accept-language')
    });
  }
  res.status(204).end();
});

router.use(limiter);

router.get('/', (req, res) => {
  res.json({ cardsCreated: db.getCardsCreatedTotal() });
});

// Тело необязательно: {background, recipe} — только id из белых списков
// (server/cardOptions.js; recipeFromCardData отбрасывает всё остальное), текста
// открытки, имён и адресатов здесь нет.
router.post('/card-created', (req, res) => {
  const body = req.body || {};
  const background = typeof body.background === 'string' ? body.background : undefined;
  const recipe = body.recipe && typeof body.recipe === 'object' && !Array.isArray(body.recipe) ? recipeFromCardData(body.recipe) : null;
  const cardsCreated = db.incrementCardsCreated(background, recipe);
  res.status(201).json({ cardsCreated });
});

module.exports = router;
