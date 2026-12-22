// Анонимный пинг "страницу открыл настоящий браузер, и JavaScript в нём заработал".
// Простые боты и скрипты получают HTML, но JS не выполняют — пинга от них не будет,
// поэтому разница между "просмотрами" (по запросу страницы) и "подтверждено
// браузером" в админке — это те самые скрытые боты. Подробнее: server/db.js
// (recordPageConfirm) и вкладка Audience & actions в админке.
//
// Уходит только адрес страницы (без параметров — в них бывают данные открытки) и
// document.referrer (сервер оставит из него только домен). Ни cookies, ни
// идентификаторов, ни IP на нашей стороне не сохраняется.
// Внешний файл (не инлайн) — в CSP нет 'unsafe-inline' для скриптов. Подключается
// сервером ко всем страницам (index.html и блог) в withAssetVersions, server/index.js.
(function(){
  function send(){
    try{
      var body = JSON.stringify({ p: location.pathname, r: document.referrer || '' });
      if(navigator.sendBeacon && navigator.sendBeacon('/api/stats/pv', new Blob([body], { type: 'application/json' }))) return;
      fetch('/api/stats/pv', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).catch(function(){});
    }catch(e){ /* статистика не должна ломать сайт */ }
  }
  // Предзагрузка страницы Chrome'ом (prerender) — это ещё не просмотр человеком:
  // считаем, когда её по-настоящему открыли.
  if(document.prerendering) document.addEventListener('prerenderingchange', send, { once: true });
  else send();
})();
