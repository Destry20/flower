'use strict';

// Бот это или человек — только по строке User-Agent. По ней нельзя ДОКАЗАТЬ ни то
// ни другое (подделывается тривиально), поэтому это лишь первый, грубый фильтр:
// он ловит тех, кто честно представляется. Тех, кто выдаёт себя за обычный Chrome,
// отлавливает уже второй механизм — "подтверждено браузером" (public/script/
// visit-ping.js + db.recordPageConfirm): живой браузер выполняет JavaScript и
// присылает пинг, простой скрипт — нет.
//
// Ошибаться можно в обе стороны, поэтому здесь два списка:
//  1) признаки робота — имена поисковых, SEO-, ИИ-краулеров, ботов превью ссылок в
//     мессенджерах, мониторов и проверок скорости (в т. ч. Google'овских, у которых
//     в имени нет слова "bot": Mediapartners-Google, Lighthouse, InspectionTool),
//     библиотек для запросов (python, java, scrapy…) и автоматизации браузера;
//  2) известные "человеческие" исключения, у которых в имени случайно есть слово
//     "bot" (телефоны Cubot — раньше их владельцы считались ботами).
const BOT_UA_RE = new RegExp([
  // общие слова — ловят большинство честных краулеров
  'bot', 'spider', 'crawl', 'slurp', 'scrape', 'preview', 'fetcher', 'headless',
  // предпросмотр ссылок в соцсетях и мессенджерах
  // (Pinterest сознательно НЕ в списке: его настоящий краулер ловится по "bot"/"+http", а
  // "Pinterest/…" есть и в строке встроенного браузера приложения — там люди)
  'facebookexternalhit', 'facebot', 'meta-external', 'whatsapp', 'vkshare', 'skypeuripreview', 'embedly',
  // поисковики и SEO-сервисы без слова bot в имени
  'yandexmetrika', 'yandexdirect', 'yadirectfetcher', 'yandexaccessibility', 'ahrefs', 'semrush', 'mj12', 'dotbot',
  'petalbot', 'bingpreview', 'barkrowler', 'dataforseo',
  // Google'овские служебные клиенты (их имена не содержат "bot")
  'mediapartners-google', 'apis-google', 'google-inspectiontool', 'google-read-aloud', 'google-site-verification',
  'google-safety', 'google-pagerenderer', 'googleother', 'google favicon', 'google web preview', 'feedfetcher-google',
  // ИИ-ассистенты, которые ходят по ссылкам за пользователя
  'chatgpt', 'perplexity', 'claude-', 'anthropic', 'openai', 'mistralai-user', 'gptbot',
  // мониторинг доступности и скорости
  'lighthouse', 'pagespeed', 'gtmetrix', 'pingdom', 'uptime', 'statuscake', 'site24x7', 'zabbix', 'nagios',
  // библиотеки и утилиты для HTTP-запросов
  'curl', 'wget', 'httpie', 'python', 'aiohttp', 'httpx', 'java/', 'apache-httpclient', 'okhttp', 'go-http-client',
  'node-fetch', 'undici', 'axios/', 'scrapy', 'libwww', 'postmanruntime', 'insomnia', 'dart:io', 'guzzle', 'restsharp',
  'dalvik',
  // автоматизация браузера
  'phantomjs', 'selenium', 'puppeteer', 'playwright', 'webdriver'
].map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i');

// Реальные устройства/браузеры, в названии которых случайно встречается признак выше.
const HUMAN_TOKENS_RE = /cubot[\w-]*/gi;

// Все настоящие браузеры (кроме совсем древних Opera/UC) начинаются с "Mozilla/".
// Всё остальное — библиотеки, приложения, скрипты.
const BROWSER_PREFIX_RE = /^(Mozilla\/|Opera\/|UCWEB)/;
// Краулеры почти всегда приписывают "compatible; ИмяБота/1.0; +https://адрес-бота".
// Современные браузеры так не делают (кроме старого Internet Explorer: "compatible; MSIE").
const COMPATIBLE_RE = /compatible;(?!\s*MSIE)/i;
const SELF_URL_RE = /\+https?:\/\//i;

function isBotUserAgent(ua){
  if(!ua || typeof ua !== 'string') return true;
  const s = ua.replace(HUMAN_TOKENS_RE, '');
  if(s.length < 20) return true;                // настоящие браузеры шлют длинную строку
  if(!BROWSER_PREFIX_RE.test(s)) return true;
  if(COMPATIBLE_RE.test(s) || SELF_URL_RE.test(s)) return true;
  return BOT_UA_RE.test(s);
}

// Короткий "тип браузера" для таблицы "Browser check" в админке: браузер + главная
// версия + ОС (напр. "Chrome 120 · Windows"). Сырую строку User-Agent целиком не
// храним — только это обобщение, и набор значений небольшой, так что счётчики
// "просмотров" и "подтверждено" всегда попадают под один и тот же ключ.
function browserFamily(ua){
  const s = String(ua || '');
  let os = 'Other OS';
  if(/Windows/i.test(s)) os = 'Windows';
  else if(/iPhone|iPad|iPod/i.test(s)) os = 'iOS';
  else if(/Android/i.test(s)) os = 'Android';
  else if(/Mac OS X|Macintosh/i.test(s)) os = 'macOS';
  else if(/CrOS/i.test(s)) os = 'ChromeOS';
  else if(/Linux|X11/i.test(s)) os = 'Linux';
  const pick = (re, name) => { const m = re.exec(s); return m ? `${name} ${m[1]}` : null; };
  const browser =
    pick(/YaBrowser\/(\d+)/, 'Yandex Browser') ||
    pick(/Edg(?:e|A|iOS)?\/(\d+)/, 'Edge') ||
    pick(/OPR\/(\d+)/, 'Opera') ||
    pick(/SamsungBrowser\/(\d+)/, 'Samsung Internet') ||
    pick(/(?:Firefox|FxiOS)\/(\d+)/, 'Firefox') ||
    pick(/(?:Chrome|CriOS)\/(\d+)/, 'Chrome') ||
    (/Safari\//.test(s) ? pick(/Version\/(\d+)/, 'Safari') : null) ||
    (/AppleWebKit/.test(s) ? 'In-app browser' : null) ||
    'Other browser';
  return `${browser} · ${os}`;
}

module.exports = { isBotUserAgent, browserFamily };
