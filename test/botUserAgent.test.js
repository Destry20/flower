const test = require('node:test');
const assert = require('node:assert/strict');
const { isBotUserAgent, browserFamily } = require('../server/botUserAgent');

// Строки — типичные формы реальных User-Agent. Список ботов — это грубый первый
// фильтр (второй — пинг из браузера), но ошибаться он должен как можно реже в обе
// стороны: человек, посчитанный ботом, пропадает из статистики, бот — раздувает её.
const BOTS = {
  'Googlebot': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Googlebot smartphone': 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'AdSense Mediapartners': 'Mediapartners-Google',
  'AdSense Mediapartners (mobile)': 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 (compatible; Mediapartners-Google/2.1; +http://www.google.com/bot.html)',
  'Google Search Console': 'Mozilla/5.0 (compatible; Google-InspectionTool/1.0)',
  'PageSpeed / Lighthouse': 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
  'Google Favicon': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/49.0.2623.75 Safari/537.36 Google Favicon',
  'Google Read Aloud': 'Mozilla/5.0 (Linux; Android 7.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/99.0.4844.84 Mobile Safari/537.36 (compatible; Google-Read-Aloud; +https://support.google.com/webmasters/answer/1061943)',
  'Bingbot': 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  'YandexBot': 'Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)',
  'Yandex Metrika': 'Mozilla/5.0 (compatible; YandexMetrika/2.0; +http://yandex.com/bots)',
  'Mail.ru bot': 'Mozilla/5.0 (compatible; Linux x86_64; Mail.RU_Bot/2.0; +http://go.mail.ru/help/robots)',
  'GPTBot': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot',
  'ChatGPT-User': 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
  'Bytespider': 'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)',
  'Ahrefs': 'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)',
  'Semrush': 'Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)',
  'Pinterest crawler': 'Pinterest/0.2 (+http://www.pinterest.com/bot.html)',
  'Facebook preview': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'WhatsApp preview': 'WhatsApp/2.23.20.0 A',
  'Telegram preview': 'TelegramBot (like TwitterBot)',
  'Slack preview': 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  'iMessage preview': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.4 Safari/605.1.15 (Applebot/0.1)',
  'UptimeRobot': 'Mozilla/5.0+(compatible; UptimeRobot/2.0; http://www.uptimerobot.com/)',
  'Pingdom': 'Pingdom.com_bot_version_1.4_(http://www.pingdom.com/)',
  'Uptime Kuma': 'Uptime-Kuma/1.23.11',
  'HeadlessChrome': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0.0.0 Safari/537.36',
  'PhantomJS': 'Mozilla/5.0 (Unknown; Linux x86_64) AppleWebKit/538.1 (KHTML, like Gecko) PhantomJS/2.1.1 Safari/538.1',
  'curl': 'curl/8.4.0',
  'wget': 'Wget/1.21.4',
  'python-requests': 'python-requests/2.31.0',
  'python urllib': 'Python-urllib/3.11',
  'aiohttp': 'Python/3.11 aiohttp/3.9.1',
  'Java': 'Java/17.0.2',
  'Apache HttpClient': 'Apache-HttpClient/4.5.13 (Java/11.0.20)',
  'Scrapy': 'Scrapy/2.11.0 (+https://scrapy.org)',
  'libwww-perl': 'libwww-perl/6.67',
  'Go http client': 'Go-http-client/2.0',
  'okhttp': 'okhttp/4.12.0',
  'node-fetch': 'node-fetch/1.0 (+https://github.com/bitinn/node-fetch)',
  'Android Dalvik': 'Dalvik/2.1.0 (Linux; U; Android 12; SM-G991B Build/SP1A.210812.016)',
  'empty': '',
  'too short to be a browser': 'Mozilla/5.0',
  'unknown program (not Mozilla)': 'MyCoolMonitor 1.0 checking the website regularly'
};

const HUMANS = {
  'iPhone Safari': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
  'iPad Safari': 'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  'Android Chrome': 'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36',
  'Android Chrome, Pixel': 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'Cubot phone (name contains "bot")': 'Mozilla/5.0 (Linux; Android 10; CUBOT_X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'Cubot phone, other model': 'Mozilla/5.0 (Linux; Android 12; CUBOT KINGKONG 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36',
  'Samsung Internet': 'Mozilla/5.0 (Linux; Android 13; SAMSUNG SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36',
  'Windows Chrome': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Windows Edge': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0',
  'Windows Firefox': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0',
  'Mac Safari': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
  'Opera': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 OPR/106.0.0.0',
  'Opera Mini': 'Opera/9.80 (Android; Opera Mini/36.2.2254/119.132; U; id) Presto/2.12.423 Version/12.16',
  'Yandex Browser': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 YaBrowser/24.1.0.0 Yowser/2.5 Safari/537.36',
  'Mi Browser': 'Mozilla/5.0 (Linux; U; Android 12; ru-ru; Redmi Note 11 Build/SKQ1.211103.001) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/100.0.4896.127 Mobile Safari/537.36 XiaoMi/MiuiBrowser/17.0.7',
  'UC Browser': 'Mozilla/5.0 (Linux; U; Android 11; en-US; RMX2185 Build/RP1A.200720.011) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/100.0.4896.58 UCBrowser/13.5.2.1305 Mobile Safari/537.36',
  'Internet Explorer 11': 'Mozilla/5.0 (Windows NT 10.0; WOW64; Trident/7.0; rv:11.0) like Gecko',
  'Internet Explorer 9 (compatible; MSIE)': 'Mozilla/5.0 (compatible; MSIE 9.0; Windows NT 6.1; Trident/5.0)',
  'Telegram in-app, iOS': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  'Instagram in-app': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21C66 Instagram 315.0.5.28.115 (iPhone14,5; iOS 17_2; en_US; en; scale=3.00; 1170x2532; 562116720)',
  'Facebook in-app': 'Mozilla/5.0 (Linux; Android 12; SM-A525F Build/SP1A.210812.016; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/443.0.0.30.109;]',
  'Pinterest in-app (people!)': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [Pinterest/iOS]',
  'VK app': 'Mozilla/5.0 (Linux; Android 13; SM-A546E Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.144 Mobile Safari/537.36 VKAndroidApp/7.35-12345'
};

test('obvious robots are recognised (crawlers, link previews, monitors, libraries, headless)', () => {
  for(const [name, ua] of Object.entries(BOTS)){
    assert.equal(isBotUserAgent(ua), true, `should be a bot: ${name}`);
  }
});

test('real browsers are never mistaken for bots (incl. phones with "bot" in the name and in-app browsers)', () => {
  for(const [name, ua] of Object.entries(HUMANS)){
    assert.equal(isBotUserAgent(ua), false, `should be a human: ${name}`);
  }
});

test('non-string / missing User-Agent counts as a bot, like before', () => {
  assert.equal(isBotUserAgent(undefined), true);
  assert.equal(isBotUserAgent(null), true);
  assert.equal(isBotUserAgent(42), true);
});

test('browserFamily summarises browser + major version + OS, without leaking the raw string', () => {
  assert.equal(browserFamily(HUMANS['Windows Chrome']), 'Chrome 120 · Windows');
  assert.equal(browserFamily(HUMANS['Windows Edge']), 'Edge 120 · Windows');
  assert.equal(browserFamily(HUMANS['iPhone Safari']), 'Safari 17 · iOS');
  assert.equal(browserFamily(HUMANS['Android Chrome']), 'Chrome 120 · Android');
  assert.equal(browserFamily(HUMANS['Samsung Internet']), 'Samsung Internet 23 · Android');
  assert.equal(browserFamily(HUMANS['Windows Firefox']), 'Firefox 121 · Windows');
  assert.equal(browserFamily(HUMANS['Yandex Browser']), 'Yandex Browser 24 · Windows');
  assert.equal(browserFamily(HUMANS['Telegram in-app, iOS']), 'In-app browser · iOS');
  assert.equal(browserFamily(''), 'Other browser · Other OS');
  assert.ok(!browserFamily(HUMANS['Instagram in-app']).includes('iPhone14'));
});
