require('dotenv').config();

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');

const { attachUser } = require('./auth');
const authRoutes = require('./routes/auth');
const cardsRoutes = require('./routes/cards');
const guestCardsRoutes = require('./routes/guestCards');
const adminRoutes = require('./routes/admin');
const shareRoutes = require('./routes/share');
const groupRoutes = require('./routes/group');
const statsRoutes = require('./routes/stats');
const { isTrackedPage } = require('./trackedPages');
const datesRoutes = require('./routes/dates');
const gardenRoutes = require('./routes/garden');
const db = require('./db');
const { startBackupScheduler } = require('./backup');
const { startDateReminderScheduler } = require('./dateReminders');
const { buildShareMeta, escapeHtml } = require('./cardMeta');
const { tServer, pickLang } = require('./i18n');
const { GOOGLE_REGIONAL_IMG_SOURCES } = require('./googleDomains');

const app = express();
const PORT = process.env.PORT || 3000;

// Страховка: ошибка внутри async-обработчика Express не ловит сам, и с Node 15+
// такой необработанный reject валит весь процесс (так сервер падал от одного
// запроса с flowerType="__proto__", см. routes/group.js). Корень чиним на месте,
// а это — чтобы будущая похожая ошибка попала в лог, а не уронила сайт.
process.on('unhandledRejection', (err) => {
  console.error('[unhandledRejection]', err);
});
// Наружу отдаём только public/ — там нет .env, исходников server/ и файла
// базы данных. Раздавать весь корень проекта через express.static было бы
// дырой: любой смог бы скачать /.env (JWT_SECRET) или /server/data/db.json
// (хеши паролей) напрямую по URL.
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const INDEX_HTML_PATH = path.join(PUBLIC_DIR, 'index.html');

// В продакшене клиентский main.js отдаётся собранным и минифицированным, под
// именем с хешем содержимого (npm run build -> public/build/main.<hash>.js) —
// его можно кэшировать надолго (Cache-Control: immutable ниже). Путь берём из
// manifest.json, который пишет build.js. В разработке — и если сборки почему-то
// нет — отдаём сырой /script/main.js: правки видно сразу, без пересборки.
let MAIN_JS_SRC = '/script/main.js';
if(process.env.NODE_ENV === 'production'){
  try{
    const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'build', 'manifest.json'), 'utf8'));
    if(manifest && manifest['main.js']){
      MAIN_JS_SRC = manifest['main.js'];
    } else {
      console.warn('[build] manifest.json без ключа main.js — отдаю сырой /script/main.js');
    }
  }catch(e){
    console.warn('[build] public/build/manifest.json не найден — запустите "npm run build". Отдаю сырой /script/main.js');
  }
}

// index.html в гите ссылается на /script/main.js; в проде подменяем на путь к
// собранному бандлу. Единственная точка подстановки — прогоняем через неё
// каждый ответ, отдающий index.html (страницы открыток, лендинги, 404, сама
// главная).
function withMainJs(html){
  const out = MAIN_JS_SRC === '/script/main.js'
    ? html
    : html.replace('src="/script/main.js"', `src="${MAIN_JS_SRC}"`);
  return withAssetVersions(out);
}

// Cloudflare перезаписывает Cache-Control у статики (Browser Cache TTL = 4 часа),
// поэтому наш no-cache для /style/main.css и /blog/blog.js до браузера не
// доходит: после деплоя посетитель получает свежий HTML (он no-cache), но
// СТАРЫЙ main.css из кэша — и новая вёрстка выглядит сломанной (так "поехала"
// шапка блога). Лечится версией в URL: ссылка на файл меняется вместе с его
// содержимым, и устаревший кэш просто не используется. HTML остаётся no-cache,
// так что новая версия подхватывается сразу.
const assetVersionCache = new Map();
function assetVersion(url){
  try{
    const file = path.join(PUBLIC_DIR, url);
    const { mtimeMs } = fs.statSync(file);
    const cached = assetVersionCache.get(url);
    if(cached && cached.mtimeMs === mtimeMs) return cached.v;
    const v = crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex').slice(0, 8);
    assetVersionCache.set(url, { mtimeMs, v });
    return v;
  }catch(e){
    return null; // файла нет — оставляем ссылку как есть
  }
}
function withAssetVersions(html){
  const out = html.replace(
    /(href|src)="(\/(?:style\/main\.css|blog\/blog\.js|script\/theme-boot\.js))"/g,
    (m, attr, url) => { const v = assetVersion(url); return v ? `${attr}="${url}?v=${v}"` : m; }
  );
  return withVisitPing(out);
}
// Пинг "страницу открыл настоящий браузер" (public/script/visit-ping.js) ставим на
// каждую страницу здесь, а не правкой каждого HTML: сюда проходят и index.html
// (главная, открытки, лендинги), и все статьи блога, так что про новую статью
// помнить не нужно.
function withVisitPing(html){
  if(html.includes('visit-ping.js') || !html.includes('</head>')) return html;
  const v = assetVersion('/script/visit-ping.js');
  return html.replace('</head>', `<script src="/script/visit-ping.js${v ? '?v=' + v : ''}" defer></script>\n</head>`);
}

app.disable('x-powered-by');
app.set('trust proxy', 1);

// CSP разрешает ровно то, что реально грузит страница: свой JS/CSS, шрифты
// Google Fonts, CDN qrcode.js для QR-кода и инлайн-стили (сайт строит вёрстку
// через innerHTML со style="..." — это осознанный компромисс, а не дыра).
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      // accounts.google.com — кнопка "Войти через Google" (Google Identity
      // Services): scriptSrc грузит их клиентскую библиотеку, connectSrc — её
      // сетевые запросы, frameSrc — сам виджет кнопки/One Tap рисуется у них
      // же во вложенном iframe (без этой директивы список сузился бы до
      // defaultSrc, то есть только self, и Google просто не смог бы
      // отрисоваться). Добавлено только когда реально понадобилось — до этого
      // тут стоял один cdnjs (шрифт-иконки QR-кода).
      // googletagmanager.com/google-analytics.com — сам GA4 (gtag.js,
      // подключён в index.html): скрипт грузится с googletagmanager.com,
      // события уходят на google-analytics.com (оба домена региональные,
      // *.google-analytics.com — потому что реальный хост события иногда
      // region1/region2.google-analytics.com, а не голый google-analytics.com).
      // challenges.cloudflare.com — виджет Cloudflare Turnstile (капча на
      // гостевых открытках/регистрации/подписи под общей открыткой, см.
      // server/turnstile.js) — рисуется не всегда (см. appConfig.turnstileSiteKey
      // в main.js), но домен в CSP нужен заранее, а не только когда включат.
      // googleads.g.doubleclick.net — GA4-свойство (G-1HTLVYWDJF) в самой
      // Google Analytics привязано к аккаунту Google Ads (тег AW-18385746090,
      // конверсии/ремаркетинг для реальных кампаний VivoRose) — в коде это
      // нигде не вызывается явно, gtag.js подтягивает эту привязку сам и
      // шлёт на этот домен доп. скрипт.
      scriptSrc: ["'self'", 'https://cdnjs.cloudflare.com', 'https://accounts.google.com', 'https://www.googletagmanager.com', 'https://challenges.cloudflare.com', 'https://googleads.g.doubleclick.net'],
      // Вся вёрстка строится через onclick="..." в шаблонах (унаследовано от
      // исходного сайта) — без unsafe-inline здесь браузер молча блокирует
      // каждый клик. scriptSrc при этом остаётся строгим: внешний <script>
      // можно подключить только с самого сайта, cdnjs, accounts.google.com
      // или googletagmanager.com.
      scriptSrcAttr: ["'unsafe-inline'"],
      // accounts.google.com — сама кнопка Google подгружает свой CSS
      // (gsi/style) отдельно от скрипта, тем же запросом, что рисует виджет.
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      // GA4 не всегда шлёт события через fetch/sendBeacon (то, что покрывает
      // connectSrc ниже) — часть хитов (например, с googletagmanager.com/td)
      // уходит обычной картинкой-пикселем, без img-src такие просто молча
      // блокировались (в консоли — "violates img-src 'self' data:"), сама
      // аналитика при этом не ломалась, но часть событий терялась.
      // googleads.g.doubleclick.net/www.google.com/ad.doubleclick.net — та же
      // Google Ads-привязка (AW-18385746090, см. scriptSrc выше): конверсии
      // и ремаркетинг тоже иногда уходят пикселем, а не через connect-src.
      // ...GOOGLE_REGIONAL_IMG_SOURCES — пиксель ремаркетинга (/pagead/
      // 1p-user-list/) уходит не на www.google.com, а на домен страны
      // посетителя (www.google.kz, www.google.co.uk ...); без них такие
      // запросы блокировал CSP и посетитель не попадал в аудиторию Google
      // Ads. Почему перечислены явно, а не "https:" — см. server/googleDomains.js.
      imgSrc: ["'self'", 'data:', 'https://www.googletagmanager.com', 'https://www.google-analytics.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://googleads.g.doubleclick.net', 'https://www.google.com', 'https://ad.doubleclick.net', ...GOOGLE_REGIONAL_IMG_SOURCES],
      // challenges.cloudflare.com — виджет Turnstile делает свои XHR и
      // рисует сам челлендж во вложенном iframe, как и Google-кнопка выше.
      // www.google.com/ad.doubleclick.net/googleads.g.doubleclick.net — сами
      // сетевые запросы конверсий/ремаркетинга Google Ads (rmkt/collect,
      // ccm/collect, ccm/s/collect) для привязанного тега AW-18385746090.
      connectSrc: ["'self'", 'https://accounts.google.com', 'https://www.googletagmanager.com', 'https://www.google-analytics.com', 'https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://challenges.cloudflare.com', 'https://googleads.g.doubleclick.net', 'https://www.google.com', 'https://ad.doubleclick.net'],
      frameSrc: ["'self'", 'https://accounts.google.com', 'https://challenges.cloudflare.com'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"]
    }
  },
  // helmet по умолчанию ставит Cross-Origin-Opener-Policy: same-origin — это
  // рвёт именно всплывающее окно входа Google (Identity Services открывает
  // popup на accounts.google.com и общается с ним через ссылку window.opener/
  // postMessage; same-origin эту связь обрывает, и popup зависает пустым
  // белым окном на экране выбора аккаунта, так и не передав результат назад).
  // same-origin-allow-popups — тот же общий COOP-барьер против чужих окон,
  // но с явным исключением для окон, открытых нами самими через window.open
  // (в том числе Google-попап).
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }
}));

// Рекламная сеть (Adsterra) тянет скрипты и трекинг с произвольных, меняющихся
// доменов (за время работы уже сменились highrevenueformat.com -> bauval.org),
// вписать их в allowlist основной CSP нельзя — а ослаблять её для всего сайта
// ради рекламы, где JWT-кука и данные аккаунтов, нельзя тем более. Поэтому
// реклама живёт в одной отдельной iframe-странице (/x/n3.html — путь без
// слова "ads", иначе блокировщики режут URL ещё до CSP) со своей мягкой
// политикой, а на самих страницах блога (frame-src 'self') ничего не меняется.
// Реклама стоит только в блоге, не на главной и не на лендингах Google Ads.
const AD_PAGE_PATHS = new Set(['/x/n3.html']);
const AD_CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https:; connect-src https:; img-src https: data:; style-src 'unsafe-inline'; frame-src https:";
app.use((req, res, next) => {
  if(AD_PAGE_PATHS.has(req.path)) res.setHeader('Content-Security-Policy', AD_CSP);
  next();
});

app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());
app.use(attachUser);

// Считаем "просмотр страницы" только для настоящих страниц сайта (список — в
// server/trackedPages.js, общий с пингом "подтверждено браузером").
app.use((req, res, next) => {
  if(req.method === 'GET' && isTrackedPage(req.path)){
    db.recordVisit(req.path, req.get('user-agent'), {
      referer: req.get('referer'),
      host: req.get('host'),
      acceptLanguage: req.get('accept-language')
    });
  }
  next();
});

// Рубильник сайта из админки (POST /api/admin/site-status). /admin и
// /api/admin всегда пропускаем — иначе включить сайт обратно стало бы неоткуда.
app.use((req, res, next) => {
  if(db.getSiteEnabled()) return next();
  if(req.path.startsWith(ADMIN_PATH) || req.path.startsWith('/api/admin')) return next();
  if(req.path.startsWith('/api')){
    return res.status(503).json({ error: 'Site is temporarily unavailable' });
  }
  const lang = pickLang(req);
  const html = lang === 'ru'
    ? '<!doctype html><html lang="ru"><meta charset="utf-8"><title>VivoRose — техническое обслуживание</title><body style="font-family:sans-serif;text-align:center;padding:80px 20px;color:#4B2E3D"><h1>Сайт временно недоступен</h1><p>Мы скоро вернёмся. Загляните чуть позже.</p></body></html>'
    : '<!doctype html><html lang="en"><meta charset="utf-8"><title>VivoRose — under maintenance</title><body style="font-family:sans-serif;text-align:center;padding:80px 20px;color:#4B2E3D"><h1>Site temporarily unavailable</h1><p>We\'ll be back shortly. Please check back soon.</p></body></html>';
  res.status(503).set('Cache-Control', 'no-store').type('html').send(html);
});

// Публичная, нечувствительная конфигурация для клиента — оба поля тут не
// секреты (Google Client ID и Turnstile Site Key видны в каждом запросе
// соответствующего виджета и не защищают ничего сами по себе — проверка
// настоящая происходит на сервере через секретный ключ, см. server/turnstile.js).
// Пусто/null, пока владелец сайта их не задал в .env — тогда клиент просто не
// показывает кнопку/виджет, а не рендерит нерабочие.
app.get('/api/config', (req, res) => {
  res.set('Cache-Control', 'no-store').json({
    googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || null,
    // Рубильник рекламы на главной и в конструкторе (см. siteAdsAllowed() в
    // main.js): SITE_ADS=off в переменных Railway выключает баннеры там без
    // правки кода — на случай, если Google Ads снова начнёт отклонять объявления
    // из-за скрипта рекламной сети. На рекламу в блоге не влияет.
    siteAds: process.env.SITE_ADS !== 'off'
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/cards', cardsRoutes);
app.use('/api/guest-cards', guestCardsRoutes);
// Панель администратора живёт не на очевидном /admin, а на адресе из переменной
// окружения ADMIN_PATH (например /panel-x7k2m9qa). Страница и её API — по одному
// и тому же префиксу (страница сама берёт адрес API из своего URL). Пока
// ADMIN_PATH не задан, всё работает как раньше: /admin. Когда задан — /admin
// и всё под ним отвечают обычным 404. Это не замена паролю и 2FA, а ещё один
// слой: ботам, сканирующим /admin, панель просто не на что искать.
// Публичным остаётся только приём клиентских ошибок (/api/admin/report-error).
const ADMIN_PATH_RAW = process.env.ADMIN_PATH || '';
const ADMIN_PATH = /^\/[A-Za-z0-9_-]{8,64}$/.test(ADMIN_PATH_RAW) ? ADMIN_PATH_RAW : '/admin';
if(ADMIN_PATH_RAW && ADMIN_PATH === '/admin'){
  console.warn('[admin] ADMIN_PATH игнорируется: нужен путь вида /panel-x7k2m9qa (латиница, цифры, - и _, от 8 до 64 символов после "/").');
}
if(ADMIN_PATH !== '/admin'){
  // Без этого express.static(public) ниже отдал бы папку public/admin по /admin.
  app.use((req, res, next) => (/^\/admin(\/|$)/i.test(req.path) ? res.status(404).type('text').send('Not found') : next()));
}
app.use('/api/admin', adminRoutes.publicRouter);
app.use(ADMIN_PATH + '/api', adminRoutes);
app.use(ADMIN_PATH, (req, res, next) => {
  res.set({ 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Cache-Control': 'no-store' });
  next();
}, express.static(path.join(PUBLIC_DIR, 'admin'), { index: 'index.html' }));
app.use('/api/share', shareRoutes);
app.use('/api/group', groupRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/dates', datesRoutes);
app.use('/api/garden', gardenRoutes);

// Ссылка на открытку ("?data=...") сама по себе не грузит JS у ботов
// мессенджеров (WhatsApp/Telegram и т.д. не выполняют JavaScript) — без этого
// обработчика превью ссылки показывало бы только общее описание сайта вместо
// "Вам открытка от Ани". Реальным браузерам это не мешает: страница та же
// самая, просто с уже подставленными meta-тегами, дальше её ведёт main.js.
app.get(['/', '/index.html'], (req, res, next) => {
  const cardData = typeof req.query.data === 'string' ? req.query.data : null;
  const lang = pickLang(req);
  // Битая "?data=" ссылка -> meta == null -> отдаём обычную главную, ошибку
  // покажет main.js (раньше это делал next() к express.static).
  const meta = cardData ? buildShareMeta(cardData, lang) : null;

  fs.readFile(INDEX_HTML_PATH, 'utf8', (err, html) => {
    if(err) return next();
    let out = html.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`);
    if(meta){
      const fullUrl = escapeHtml(req.protocol + '://' + req.get('host') + req.originalUrl);
      out = out
        .replace(/<title>.*?<\/title>/, `<title>${meta.title}</title>`)
        .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${meta.title}$2`)
        .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${meta.title}$2`)
        .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${meta.description}$2`)
        .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${meta.description}$2`)
        .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${fullUrl}$2`);
    }
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(withMainJs(out));
  });
});

// Короткая ссылка на сохранённую (за аккаунтом) открытку — вида /c/AbC123.
// Та же логика подстановки og:title/og:description под мессенджеры, что и у
// "?data=" выше, только данные открытки берём из базы по shortId, а не из URL.
app.get('/c/:shortId([A-Za-z0-9]{7})', (req, res, next) => {
  const card = db.findCardByShortId(req.params.shortId);
  const lang = pickLang(req);
  fs.readFile(INDEX_HTML_PATH, 'utf8', (err, html) => {
    if(err) return next();
    let out = html.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`);
    const meta = card && buildShareMeta(card.encodedData, lang);
    if(meta){
      const fullUrl = escapeHtml(req.protocol + '://' + req.get('host') + req.originalUrl);
      out = out
        .replace(/<title>.*?<\/title>/, `<title>${meta.title}</title>`)
        .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${meta.title}$2`)
        .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${meta.title}$2`)
        .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${meta.description}$2`)
        .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${meta.description}$2`)
        .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${fullUrl}$2`);
    }
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(withMainJs(out));
  });
});

// Открытка "всей компанией" — вида /group/AbC123. Без подстановки og:title
// под конкретную открытку (данные не в URL/base64, как у обычных ссылок, а
// накапливаются на сервере) — просто lang + заголовок вкладки с именем
// получателя, если такая открытка вообще существует.
app.get('/group/:shortId([A-Za-z0-9]{7})', (req, res, next) => {
  const group = db.findGroupCardByShortId(req.params.shortId);
  const lang = pickLang(req);
  fs.readFile(INDEX_HTML_PATH, 'utf8', (err, html) => {
    if(err) return next();
    let out = html.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`);
    if(group){
      const title = escapeHtml(tServer(req, 'groupInviteTitle')(group.to));
      out = out.replace(/<title>.*?<\/title>/, `<title>${title}</title>`);
    }
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(withMainJs(out));
  });
});

// SEO-лендинги под конкретные поисковые запросы (не просто "VivoRose") —
// список путей и текст в паре с public/script/main.js (SEO_LANDING_PAGES,
// там же выбор повода и подмена hero-заголовка). В отличие от / и /c/:id,
// у которых canonical нарочно всегда указывает на главную (см. комментарий
// у <link rel="canonical"> в index.html — открытки не должны конкурировать
// с ней в индексации), эти страницы как раз ДОЛЖНЫ индексироваться отдельно
// от главной, поэтому canonical здесь подставляем на себя же.
const SEO_PAGES = {
  '/birthday-card': {
    ru: { title: 'Виртуальная открытка на день рождения с букетом · VivoRose', description: 'Соберите открытку на день рождения с букетом, который распускается на экране, и отправьте одной ссылкой. Бесплатно, без регистрации.' },
    en: { title: 'Free Virtual Birthday Card With a Blooming Bouquet · VivoRose', description: 'Build a birthday card with a bouquet that blooms on screen and send it as one link. Free, no sign-up, ready in minutes.' }
  },
  '/love-card': {
    ru: { title: 'Виртуальная открытка с букетом — признание в любви · VivoRose', description: 'Соберите романтический букет и отправьте признание одной ссылкой. Открывается как настоящая открытка — с конвертом и цветением букета.' },
    en: { title: 'Free Virtual Love Card With a Bouquet · VivoRose', description: 'Build a romantic bouquet and send it as one link. It opens like a real card — with an envelope and a blooming bouquet.' }
  },
  '/thank-you-card': {
    ru: { title: 'Виртуальная открытка «Спасибо» с букетом · VivoRose', description: 'Скажите спасибо живой открыткой с букетом вместо простого текста. Соберите за пару минут, отправьте одной ссылкой — бесплатно.' },
    en: { title: 'Free Virtual Thank-You Card With a Bouquet · VivoRose', description: 'Say thank you with a living card and a bouquet instead of plain text. Build it in minutes and share it as one link, free.' }
  },
  '/virtual-bouquet': {
    ru: { title: 'Отправить виртуальный букет онлайн бесплатно · VivoRose', description: 'Соберите букет из цветов, ленты и вазы на свой вкус и отправьте одной ссылкой. Букет не завянет — это виртуальная открытка.' },
    en: { title: 'Send a Virtual Bouquet Online, Free · VivoRose', description: 'Build a bouquet from flowers, a ribbon, and a vase, then send it as one link. The bouquet never wilts — it\'s a virtual card.' }
  },
  '/congrats-card': {
    ru: { title: 'Виртуальная открытка с поздравлением и букетом · VivoRose', description: 'Соберите открытку с поздравлением и живым на вид букетом, отправьте одной ссылкой. Бесплатно, без регистрации.' },
    en: { title: 'Free Virtual Congratulations Card With a Bouquet · VivoRose', description: 'Build a congratulations card with a real-looking bouquet and send it as one link. Free, no sign-up, ready in minutes.' }
  },
  '/support-card': {
    ru: { title: 'Виртуальная открытка со словами поддержки · VivoRose', description: 'Покажите, что вы рядом — соберите открытку с букетом и тёплыми словами, отправьте одной ссылкой. Бесплатно.' },
    en: { title: 'Free Virtual Support Card With a Bouquet · VivoRose', description: 'Show someone you\'re there for them — build a card with a bouquet and send it as one link. Free, no sign-up.' }
  },
  '/just-because-card': {
    ru: { title: 'Виртуальная открытка просто так, без повода · VivoRose', description: 'Отправьте открытку с букетом просто потому что вспомнили о человеке — без повода, бесплатно, без регистрации.' },
    en: { title: 'Free "Just Because" Virtual Card With a Bouquet · VivoRose', description: 'Send a card with a bouquet just because — no occasion needed, free, no sign-up.' }
  },
  '/sympathy-card': {
    ru: { title: 'Открытка с соболезнованиями и букетом · VivoRose', description: 'Соберите открытку с соболезнованиями и мягким на вид букетом, добавьте несколько тёплых слов — и отправьте одной ссылкой. Бесплатно, без регистрации.' },
    en: { title: 'A Sympathy Card With a Bouquet · VivoRose', description: 'Build a sympathy card with a gentle bouquet and a few kind words, and send it as one link. Free, no sign-up.' }
  },
  // Отдельный лендинг под открытку "всей компанией" (см. renderGroupLanding в
  // main.js) — раньше у этой функции не было вообще никакой страницы под
  // поисковый запрос, только сама форма создания за хэшем #group-new
  // (не индексируется, требует входа в аккаунт).
  '/group-card': {
    ru: { title: 'Открытка от всей компании онлайн — общий букет · VivoRose', description: 'Отправьте ссылку — и каждый добавит своё имя, пожелание и один цветок. Букет соберётся из вклада всех участников. Бесплатно, без установки приложений.' },
    en: { title: 'Group Card Online — Everyone Adds a Flower and a Wish · VivoRose', description: 'Send one link and let everyone add their name, a wish, and one flower — the bouquet grows from everyone\'s contribution. Free, no app to install.' }
  }
};
app.get(Object.keys(SEO_PAGES), (req, res, next) => {
  const page = SEO_PAGES[req.path];
  const lang = pickLang(req);
  const meta = page[lang];
  fs.readFile(INDEX_HTML_PATH, 'utf8', (err, html) => {
    if(err) return next();
    const fullUrl = escapeHtml(req.protocol + '://' + req.get('host') + req.path);
    const title = escapeHtml(meta.title);
    const description = escapeHtml(meta.description);
    const out = html
      .replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
      .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
      .replace(/(<meta name="description" content=")[^"]*(")/, `$1${description}$2`)
      .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${title}$2`)
      .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${title}$2`)
      .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${description}$2`)
      .replace(/(<meta name="twitter:description" content=")[^"]*(")/, `$1${description}$2`)
      .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${fullUrl}$2`)
      .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${fullUrl}$2`);
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(withMainJs(out));
  });
});

// Страницы блога — статические файлы; отдаём их сами, чтобы подставить версии
// стилей/скрипта (см. withAssetVersions). Регулярка пускает только безопасные
// имена — выйти из public/blog через ../ нельзя. Нет файла — просто идём дальше
// (express.static, потом 404).
app.use((req, res, next) => {
  if(req.method !== 'GET' && req.method !== 'HEAD') return next();
  const m = /^\/blog\/(en\/)?([a-z0-9-]*)$/.exec(req.path);
  if(!m) return next();
  const rel = path.join('blog', m[1] ? 'en' : '', m[2] || 'index') + '.html';
  fs.readFile(path.join(PUBLIC_DIR, rel), 'utf8', (err, html) => {
    if(err) return next();
    res.set('Cache-Control', 'no-cache').type('html').send(withAssetVersions(html));
  });
});

app.use(express.static(PUBLIC_DIR, {
  index: 'index.html',
  extensions: ['html'],
  setHeaders(res, filePath){
    // Файлы в public/build/ названы по хешу содержимого (build.js) — новый
    // контент = новое имя, поэтому старый URL можно кэшировать бессрочно.
    if(filePath.split(path.sep).includes('build')){
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return;
    }
    // Всё остальное (style/main.css, script/main.js в dev, картинки, блог):
    // проект активно меняется, поэтому no-cache — браузер каждый раз
    // перепроверяет свежесть. Иначе легко поймать вёрстку "из двух версий"
    // (старый main.js + новый main.css), трудноотличимую от настоящего бага.
    // Долгий кэш включён только для собранного бандла с хешем в имени (выше).
    res.setHeader('Cache-Control', 'no-cache');
  }
}));

app.use('/api', (req, res) => res.status(404).json({ error: tServer(req, 'notFound') }));

// Любой другой нераспознанный GET (опечатка в адресе, обрезанная при
// пересылке ссылка на открытку вроде /c/short, старая/битая ссылка) — без
// этого обработчика Express отвечал бы голым "Cannot GET /...", без стилей
// и брендинга. Отдаём тот же index.html (с правильным <html lang>, но
// стандартными title/description сайта) и статус 404, чтобы поисковики не
// индексировали такие адреса как настоящий контент.
app.get('*', (req, res, next) => {
  const lang = pickLang(req);
  fs.readFile(INDEX_HTML_PATH, 'utf8', (err, html) => {
    if(err) return next();
    const out = html.replace(/<html lang="[^"]*"/, `<html lang="${lang}"`);
    res.status(404).set('Cache-Control', 'no-cache').type('html').send(withMainJs(out));
  });
});

app.use((err, req, res, next) => {
  // Битое тело запроса (невалидный JSON, слишком большое) — ошибка клиента, а не
  // сервера: боты шлют такой мусор постоянно, и раньше каждый раз это был 500 со
  // стеком в логе.
  if(err && (err.type === 'entity.parse.failed' || err.type === 'entity.too.large')){
    return res.status(err.type === 'entity.too.large' ? 413 : 400).json({ error: 'Bad request' });
  }
  console.error(err);
  res.status(500).json({ error: tServer(req, 'serverError') });
});

app.listen(PORT, () => {
  console.log(`VivoRose запущен: http://localhost:${PORT}`);
  startBackupScheduler();
  startDateReminderScheduler();
});
