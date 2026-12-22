/* ====================== ERROR REPORTING ====================== */
// Ловим неотловленные ошибки/rejection'ы и молча шлём их на сервер — админка
// (public/admin/) показывает их владельцу сайта. Не блокирует и не отвлекает
// пользователя: никакого UI, просто fire-and-forget запрос.
function reportClientError(message, stack){
  try{
    fetch('/api/admin/report-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, stack, url: location.href, userAgent: navigator.userAgent })
    }).catch(() => {});
  }catch(e){ /* fetch недоступен/заблокирован — молча игнорируем */ }
}
window.addEventListener('error', (e) => {
  reportClientError(e.message, e.error && e.error.stack);
});
window.addEventListener('unhandledrejection', (e) => {
  const reason = e.reason;
  reportClientError(
    (reason && reason.message) || String(reason),
    reason && reason.stack
  );
});

/* ====================== I18N ====================== */
// Язык интерфейса: сначала смотрим сохранённый выбор в этом браузере, иначе —
// язык браузера (ru → русский, всё остальное → английский, так сайт по
// умолчанию понятен и иностранной аудитории). tr({ru,en,...}) — для полей
// данных (label/stamp/placeholder и т.п.), t('русская строка') — для строк
// интерфейса: русский текст одновременно служит ключом словаря EN_STRINGS,
// так что не нужно придумывать отдельные ключи и ничего не сломается, даже
// если перевод для какой-то строки забыли добавить (тогда просто останется RU).
function detectLang(){
  try{
    const saved = localStorage.getItem('msb-lang');
    if(saved === 'ru' || saved === 'en') return saved;
  }catch(e){}
  return (navigator.language || '').toLowerCase().startsWith('ru') ? 'ru' : 'en';
}
let uiLang = detectLang();
function setLang(lang){
  if(lang !== 'ru' && lang !== 'en') return;
  uiLang = lang;
  try{ localStorage.setItem('msb-lang', lang); }catch(e){}
  document.documentElement.lang = lang;
  renderRoute();
}

/* ====================== ТЕМА (светлая/тёмная) ====================== */
// В отличие от языка — НЕ подхватываем системную тему устройства, только
// явный выбор пользователя. По умолчанию всегда светлая: раньше уже пробовали
// ориентироваться на системную тёмную тему и это сбивало с толку (сайт
// внезапно оказывался тёмным без того, чтобы пользователь сам это выбрал).
function detectTheme(){
  try{
    const saved = localStorage.getItem('vr-theme');
    if(saved === 'dark' || saved === 'light') return saved;
  }catch(e){}
  return 'light';
}
let uiTheme = detectTheme();
function applyTheme(){
  document.documentElement.setAttribute('data-theme', uiTheme);
}
function toggleTheme(){
  uiTheme = uiTheme === 'dark' ? 'light' : 'dark';
  try{ localStorage.setItem('vr-theme', uiTheme); }catch(e){}
  applyTheme();
  renderRoute(); // перерисовать шапку — у кнопки переключения меняются иконка и aria-label
}

/* ====================== НОВОГОДНЕЕ ОФОРМЛЕНИЕ ====================== */
// Включается само: с 1 декабря по 14 января включительно (по часам
// посетителя) — дальше сайт сам возвращается в обычный вид, убирать руками
// ничего не нужно. ?ny=1 / ?ny=0 в адресе принудительно включают/выключают
// режим (чтобы проверить его вне сезона). Сами стили — отдельный блок в конце
// main.css, под классом html.ny; без этого класса они не действуют вовсе.
function isNewYearSeason(now){
  const d = now || new Date();
  return d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 14); // месяцы с 0: 11 — декабрь, 0 — январь
}
function applyNewYearTheme(){
  let on = isNewYearSeason();
  try{
    const forced = new URLSearchParams(location.search).get('ny');
    if(forced === '1') on = true;
    else if(forced === '0') on = false;
  }catch(e){}
  document.documentElement.classList.toggle('ny', on);
}
applyNewYearTheme();

// --- Карточка получателя в новогодний сезон (см. renderViewer) ---
// Два штриха поверх того, что выбрал отправитель, ничего из его выбора не
// подменяя: веточка остролиста на уголке конверта и короткое пожелание в
// подвале. (Снегопад — НЕ отсюда: это отдельный выбор отправителя, см. snowfallHtml.) Всё — только когда включён режим
// html.ny (см. выше), так что вне сезона и при ?ny=0 карточка прежняя.
// Для траурных/утешающих поводов — НИЧЕГО из этого: остролист на открытке с
// соболезнованием — именно то, чего на ней быть не должно.
const NY_SOBER_OCCASIONS = ['sympathy', 'sorry'];
function nyCardFestive(occasionId){
  return document.documentElement.classList.contains('ny') && !NY_SOBER_OCCASIONS.includes(occasionId);
}
// [x (%), размер (px), период падения (с), сдвиг старта (с, отрицательный — чтобы
// при открытии снег уже шёл, а не начинался с пустого неба), дрейф вбок (px),
// прозрачность] — таблицей, а не Math.random(): картинка одинакова при каждой
// отрисовке, не "прыгает" при перерисовке и проверяема глазами.
const SNOWFALL = [
  [4,14,17,-3,26,.85],  [10,9,21,-12,-18,.6],  [17,12,15,-7,22,.8],   [24,8,24,-1,-14,.55],
  [31,16,19,-15,30,.9], [38,10,16,-9,-24,.65], [45,13,22,-4,18,.8],   [52,8,18,-17,-12,.55],
  [59,15,14,-6,28,.9],  [66,10,23,-11,-20,.6], [73,12,17,-2,16,.8],   [80,9,20,-14,-26,.6],
  [87,14,15,-8,24,.85], [93,8,22,-19,-10,.55], [97,11,18,-5,14,.7],   [14,7,26,-21,12,.5],
  [56,7,25,-10,-16,.5], [78,6,27,-23,10,.5]
];
// box=false — на весь экран получателя (position:fixed), box=true — внутри превью
// конструктора (position:absolute, высоту падения задаёт syncPreviewSnow).
function snowfallHtml(box){
  return `<div class="snowfall${box ? ' snowfall--box' : ''}" aria-hidden="true">${SNOWFALL.map(([x, s, d, delay, dx, o]) =>
    `<i style="--x:${x}%;--s:${s}px;--d:${d}s;--delay:${delay}s;--dx:${dx}px;--o:${o}"></i>`).join('')}</div>`;
}
// Веточка остролиста (два листа + три ягоды) в системе координат конверта
// (viewBox 0 0 180 130) — дорисовывается перед закрывающим </svg>, так что
// исчезает вместе с самим конвертом при открытии. Сидит в правом нижнем углу
// лицевой стороны: клапан и печать (центр) остаются открытыми.
function nySprigMarkup(){
  const leaf = `<path d="M0 0C7 -6.5 18 -6.5 27 0C18 6.5 7 6.5 0 0Z" fill="#3e6b4b" stroke="#2c5037" stroke-width=".7" stroke-linejoin="round"/><path d="M3 0H23" stroke="#86b88f" stroke-width=".9" stroke-linecap="round"/>`;
  const berry = (x, y) => `<circle cx="${x}" cy="${y}" r="4" fill="#c23b3b" stroke="#8f2626" stroke-width=".7"/><circle cx="${x - 1.2}" cy="${y - 1.3}" r="1.1" fill="#fff" opacity=".6"/>`;
  return `<g transform="translate(157 113)">
    <g transform="rotate(188)">${leaf}</g>
    <g transform="rotate(248)">${leaf}</g>
    ${berry(0.5, -0.5)}${berry(5.2, 3.2)}${berry(-3.8, 3.6)}
  </g>`;
}
function nyDecorateEnvelope(svg){
  return svg.replace(/<\/svg>\s*$/, nySprigMarkup() + '</svg>');
}
function nySnowflakeIcon(size){
  const arms = [0, 60, 120].map(a => `<path d="M0 -8V8" transform="rotate(${a})"/>`).join('');
  const ticks = [0, 60, 120, 180, 240, 300].map(a => `<path d="M-2.4 -6L0 -3.6L2.4 -6" transform="rotate(${a})"/>`).join('');
  return `<svg width="${size}" height="${size}" viewBox="-9 -9 18 18" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;">${arms}${ticks}</svg>`;
}
// Имена людей пользователь вводит в именительном падеже ("Аня", "Мария
// Ивановна"), а русские предлоги требуют склонения ("для Ани", "от Максима") —
// автоматически склонять произвольный текст нельзя (ошибётся на редких именах
// и на словах вроде "Мама"/"коллеги"), поэтому по-русски подставляем имя после
// двоеточия, где именительный падеж корректен. Английскому такое не нужно.
// Те же формулировки зеркалятся на сервере в server/i18n.js (shareTitle,
// groupInviteTitle) — для превью ссылки в мессенджерах.
function forLabel(name){ return uiLang === 'ru' ? `Для: ${name}` : `For ${name}`; }
function fromLabel(name, capital){
  if(uiLang === 'ru') return `От: ${name}`;
  return `${capital ? 'From' : 'from'} ${name}`;
}
function cardTabTitle(to){ return uiLang === 'ru' ? `Открытка: ${to}` : `A card for ${to}`; }
function shareTitleText(from){
  return uiLang === 'ru'
    ? `Вам открытка 🌿${from ? ' · От: ' + from : ''}`
    : `You've got a card${from ? ' from ' + from : ''} 🌿`;
}
function tr(obj){
  if(obj == null) return '';
  if(typeof obj === 'string') return obj;
  return obj[uiLang] || obj.ru || obj.en || '';
}
function t(ru){
  return uiLang === 'ru' ? ru : (EN_STRINGS[ru] || ru);
}

const EN_STRINGS = {
  'Открытка с виртуальным букетом': 'A Card With a Virtual Bouquet',
  'Открытка, которая распускается прямо на экране': 'A card that blooms right on the screen',
  'Соберите букет из живых на вид цветов, добавьте тёплые слова — и отправьте одной ссылкой. Без доставки, без увядших цветов, без установки приложений.': 'Build a bouquet from real-looking flowers, add warm words, and send it as one link. No delivery, no wilting, no app to install.',
  'Смотреть примеры': 'See examples',
  '· смахните, чтобы увидеть все →': '· swipe to see them all →',
  'Примеры открыток': 'Card examples',
  'Нажмите на понравившуюся — мы соберём такой же букет, а вы допишете своё послание': 'Tap one you like — we\'ll set up the same bouquet, and you just add your own words',
  'Собрать такую': 'Use this',
  'Собрать такую открытку': 'Use this card',
  'Как это работает': 'How it works',
  'Выберите повод': 'Choose an occasion',
  'День рождения, любовь, спасибо, поддержка — под каждый свой тон и набор цветов.': 'Birthday, love, thanks, support — each with its own tone and set of flowers.',
  'Соберите букет': 'Build the bouquet',
  'Ваза, цветы, лента, конверт и фон — на свой вкус, за пару минут.': 'Vase, flowers, ribbon, envelope, and background — however you like, in a couple of minutes.',
  'Отправьте ссылкой': 'Send it as a link',
  'Получатель откроет её как настоящую открытку — с разворотом и цветением, без установки приложений.': 'The recipient opens it like a real card — with an unfolding envelope and a blooming bouquet, no app required.',
  'Готовы отправить что-то красивое?': 'Ready to send something beautiful?',
  'или': 'or',
  'Повторите пароль': 'Confirm password',
  'Пароли не совпадают': 'Passwords don\'t match',
  'Показать пароль': 'Show password',
  'Скрыть пароль': 'Hide password',
  'Не удалось войти через Google': 'Couldn\'t sign in with Google',
  'Открытка хранится на сервере ограниченное время и будет автоматически удалена.': 'The card is stored on the server for a limited time and will be deleted automatically.',
  'Ссылка временная: открытка будет автоматически удалена с сервера': 'This is a temporary link: the card will be automatically deleted from the server on',
  'Это короткая ссылка: открытка временно хранится на сервере без привязки к аккаунту, а ссылка лишь указывает на неё.': 'This is a short link: the card is temporarily stored on the server without an account, and the link just points to it.',
  'Войдите в аккаунт, чтобы открытка сохранялась без срока и не потерялась.': 'Log in to keep the card saved indefinitely so it doesn\'t get lost.',
  'Мои открытки': 'My cards',
  'Написать нам': 'Contact us',
  'Поддержать проект': 'Support the project',
  'Поддержать': 'Support',
  'Блог': 'Blog',
  'Включить светлую тему': 'Switch to light theme',
  'Включить тёмную тему': 'Switch to dark theme',
  'Меню': 'Menu',
  'Или соберите её всей компанией →': 'Or build it together with a group →',
  'Собрать всей компанией': 'Build it as a group',
  'вместе': 'together',
  'Собрать открытку всей компанией': 'Build a card as a group',
  'Вы задаёте основу — повод и вазу. Дальше отправьте ссылку остальным: каждый добавит своё имя, пожелание и один цветок. Букет соберётся из цветов всех участников — вы сами закроете приём подписей, когда решите, что открытка готова.':
    'You set the base — the occasion and vase. Then send the link to everyone else: each person adds their name, a message, and one flower. The bouquet grows from everyone’s flowers — you decide when to close it for signatures.',
  'Букет пока пуст — его наполнят цветами те, кто подпишет открытку': 'The bouquet starts empty — it fills up as people sign the card',
  // Лендинг /group-card (renderGroupLanding) — у функции "открытка всей
  // компанией" раньше не было отдельной страницы под поисковый запрос,
  // только форма создания за хэшем #group-new (не индексируется, нужен вход).
  'Открытка от всей компании — общий букет': 'A Group Card — One Bouquet From Everyone',
  'Отправьте ссылку — и каждый добавит своё имя, пожелание и один цветок. Букет соберётся из вклада всех участников, а закрыть приём подписей сможете в любой момент.':
    'Send one link — everyone adds their name, a wish, and one flower. The bouquet grows from everyone\'s contribution, and you close it whenever you\'re ready.',
  'Создать общую открытку': 'Start a Group Card',
  'Задайте основу': 'Set the basics',
  'Выберите повод и вазу — это увидит каждый, кто подпишет открытку.': 'Pick an occasion and a vase — everyone who signs the card will see it.',
  'Разошлите ссылку': 'Share the link',
  'Каждый по ссылке добавляет своё имя, пожелание и один цветок — без регистрации.': 'Everyone adds their name, a wish, and one flower through the link — no account needed.',
  'Закройте и отправьте': 'Close it and send',
  'Букет растёт по мере того, как подписывают открытку. Закройте приём подписей, когда решите, что готово, и отправьте получателю.':
    'The bouquet grows as people sign. Close it whenever you feel it\'s ready, then send it to the recipient.',
  'Кому': 'To',
  'Создать ссылку-приглашение': 'Create invite link',
  'Введите имя получателя': 'Enter the recipient’s name',
  'Не удалось создать открытку': 'Couldn’t create the card',
  'Открытка всей компанией': 'Group card',
  'Ссылка повреждена или открытка уже удалена.': 'This link is broken or the card was already removed.',
  'Открыта для подписей': 'Open for signatures',
  'Открыта': 'Opened',
  'Ещё не открыта': 'Not opened yet',
  'Добавить свою подпись': 'Add your signature',
  'Ваше пожелание': 'Your message',
  'Выберите один цветок в букет': 'Pick one flower for the bouquet',
  'Добавить в открытку': 'Add to the card',
  'Спасибо! Ваша подпись добавлена.': 'Thanks! Your signature was added.',
  'Пока никто не подписал — станьте первым': 'No one has signed yet — be the first',
  'Скопировать ссылку-приглашение': 'Copy invite link',
  'Приём подписей завершён': 'Signatures are closed',
  'Вы организатор': 'You’re the organizer',
  // Страница групповой открытки (renderGroupPageBody): шаги организатора,
  // подтверждение закрытия, удаление подписи, финал для получателя.
  'Открытка создана! Осталось разослать ссылку тем, кто хочет её подписать.': 'Your card is created! Now send the link to everyone who’d like to sign it.',
  'Разошлите ссылку участникам': 'Send the link to everyone',
  'Каждый, у кого есть ссылка, добавит своё имя, пожелание и цветок — без регистрации.': 'Anyone with the link can add their name, a message, and a flower — no account needed.',
  'Когда все подпишутся — закройте приём': 'When everyone has signed — close it',
  'Закрыть можно один раз и навсегда: новые подписи принять будет нельзя, а эта же ссылка превратится в готовую открытку, которую вы отправите получателю.': 'You can close it once, for good: no new signatures can be added, and this same link turns into the finished card that you send to the recipient.',
  'Закрыть навсегда? Нажмите ещё раз': 'Close for good? Tap again',
  'Подписи': 'Signatures',
  'Вы можете убрать любую подпись — например, если она не к месту.': 'You can remove any signature — for example, if it doesn’t belong.',
  'Подпись удалена': 'Signature removed',
  'Не удалось удалить подпись': 'Couldn’t remove the signature',
  'Вы уже подписали эту открытку': 'You’ve already signed this card',
  'Спасибо! Позовите ещё друзей — чем больше подписей, тем богаче букет.': 'Thank you! Invite more friends — the more signatures, the fuller the bouquet.',
  'Добавить ещё одну подпись': 'Add another signature',
  'Общая открытка': 'Group card',
  'Вам общая открытка 🌿': 'A group card for you 🌿',
  'Открытка готова — отправьте её получателю': 'The card is ready — send it to the recipient',
  'Это та же ссылка, что вы рассылали участникам: теперь по ней открывается готовая открытка со всеми подписями.': 'This is the same link you sent to everyone: it now opens the finished card with all the signatures.',
  'В этой открытке нет подписей': 'This card has no signatures',
  'Собрать букет и отправить ссылкой можно бесплатно и без регистрации.': 'You can build a bouquet and send it as a link — free, no sign-up needed.',
  'Копировать ссылку': 'Copy link',
  'Пока нет ни одной.': 'None yet.',
  'Чтобы подписать общую открытку, аккаунт не нужен — достаточно ссылки. А вот организатору нужно войти (это бесплатно и занимает минуту): так вы сможете сами закрыть приём подписей и вернуться к открытке с любого устройства.': 'You don’t need an account to sign a group card — the link is enough. The organizer does need to sign in (it’s free and takes a minute), so you can close signatures yourself and return to the card from any device.',
  'Закрыть приём подписей': 'Close for signatures',
  'Каждый добавляет своё имя, пожелание и один цветок — вместе они и складываются в букет выше.': 'Everyone adds their name, a message, and one flower — together they make up the bouquet above.',
  'Не удалось закрыть открытку': 'Couldn’t close the card',
  'Приём подписей закрыт': 'Closed for signatures',
  'Заполните имя и пожелание': 'Fill in your name and a message',
  'Не удалось добавить подпись': 'Couldn’t add your signature',
  'Открытки всей компанией': 'Group cards',
  'Пока нет ни одной. Начните — ссылка «Собрать всей компанией» есть на главной.': 'None yet. Get started — the "Build it as a group" link is on the homepage.',
  'Мой сад': 'My garden',
  'Открытки, которые прислали вам — сохраняйте прямо со страницы просмотра, и они останутся здесь.': 'Cards people sent you — save one right from the viewing page and it stays here.',
  'Сохранить в свой сад': 'Save to my garden',
  'Тёплых праздников!': 'Happy holidays!',
  'Падающий снег': 'Falling snow',
  'Мягкий снегопад на фоне открытки, когда её откроют': 'A soft snowfall behind the card when it is opened',
  'Убрать из сада': 'Remove from garden',
  'Здесь появятся открытки, которые вам пришлют — откройте любую и нажмите «Сохранить в свой сад».': 'Cards people send you will show up here — open any one and tap "Save to my garden".',
  'Эта открытка уже у вас в саду': 'This card is already in your garden',
  'Сохранено в ваш сад': 'Saved to your garden',
  'Не удалось сохранить': 'Couldn’t save it',
  'Не удалось убрать открытку': 'Couldn’t remove the card',
  'Закрыта': 'Closed',
  'Достигнут лимит открыток': 'You\'ve reached the card limit',
  'Цветы ещё не добавлены': 'No flowers added yet',
  'Изменить цветы': 'Edit flowers',
  'Добавить цветы': 'Add flowers',
  'Добавьте цветы в букет': 'Add flowers to the bouquet',
  'Готово': 'Done',
  'Закрыть': 'Close',
  'Войти': 'Log in',
  'Выйти из аккаунта': 'Log out',
  'Собрать открытку': 'Create a card',
  'Соберите букет и оставьте послание, которое захочется сохранить': 'Build a bouquet and leave a message worth keeping',
  'Выберите повод, соберите цветы, добавьте пару строк — и отправьте одной ссылкой. Открывается как настоящая открытка: с разворотом и цветением.':
    'Pick an occasion, arrange the flowers, add a few lines — and send it as a single link. It opens like a real card: unfolding and blooming.',

  // Заголовки/подзаголовки для SEO-лендингов (SEO_LANDING_PAGES ниже) — текст
  // подставляется вместо обычного hero <h1>/<p> на конкретных путях, чтобы
  // страница отвечала на конкретный поисковый запрос, а не только на "VivoRose".
  'Виртуальная открытка на день рождения с букетом цветов': 'A Virtual Birthday Card With a Blooming Bouquet',
  'Соберите открытку на день рождения с букетом, который распускается прямо на экране, добавьте тёплые слова — и отправьте одной ссылкой. Без доставки, без увядших цветов.':
    'Build a birthday card with a bouquet that blooms right on screen, add a warm message, and send it as one link. No delivery, no wilting flowers.',
  'Виртуальная открытка с букетом — признание в любви': 'A Virtual Love Card With a Bouquet',
  'Соберите романтический букет, напишите то, что давно хотели сказать, и отправьте одной ссылкой. Открывается как настоящая открытка — с конвертом и цветением букета.':
    'Build a romantic bouquet, write what you\'ve been meaning to say, and send it as one link. It opens like a real card — with an envelope and a blooming bouquet.',
  'Виртуальная открытка «Спасибо» с букетом цветов': 'A Virtual Thank-You Card With a Bouquet',
  'Скажите спасибо не просто текстом, а живой открыткой с букетом. Соберите её за пару минут и отправьте одной ссылкой — бесплатно, без регистрации.':
    'Say thank you with more than plain text — send a living card with a bouquet. Build it in minutes and share it as one link, free, no sign-up.',
  'Отправить виртуальный букет онлайн — бесплатно': 'Send a Virtual Bouquet Online, Free',
  'Соберите букет из цветов, ленты и вазы на свой вкус, добавьте пару строк и отправьте одной ссылкой. Букет не завянет, а получатель откроет его как настоящую открытку.':
    'Build a bouquet from flowers, a ribbon, and a vase to your taste, add a short message, and send it as one link. The bouquet never wilts, and the recipient opens it like a real card.',
  'Виртуальная открытка с поздравлением и букетом': 'A Virtual Congratulations Card With a Bouquet',
  'Соберите открытку с поздравлением и живым на вид букетом, добавьте несколько слов — и отправьте одной ссылкой. Бесплатно, без регистрации.':
    'Build a congratulations card with a real-looking bouquet, add a few words, and send it as one link. Free, no sign-up.',
  'Виртуальная открытка со словами поддержки': 'A Virtual Support Card With a Bouquet',
  'Покажите, что вы рядом — соберите открытку с букетом и тёплыми словами и отправьте одной ссылкой. Бесплатно, без регистрации.':
    'Show someone you\'re there for them — build a card with a bouquet and a few warm words, and send it as one link. Free, no sign-up.',
  'Виртуальная открытка просто так, без повода': 'A Virtual "Just Because" Card With a Bouquet',
  'Соберите букет и отправьте открытку просто потому что вспомнили о человеке — без повода, без регистрации, бесплатно.':
    'Build a bouquet and send a card just because you thought of someone — no occasion needed, free, no sign-up.',
  'Не знаете, что написать? 30 готовых пожеланий →': 'Not sure what to write? 30 ready-made wishes →',
  'Не знаете, что написать? 26 нежных слов →': 'Not sure what to write? 26 tender words →',
  'Не знаете, что написать? 26 слов благодарности →': 'Not sure what to write? 26 thank-you messages →',
  'Не знаете, что написать? 24 слова соболезнования →': 'Not sure what to write? 24 words of sympathy →',
  'Не знаете, что написать? 30 готовых поздравлений →': 'Not sure what to write? 30 ready-made congratulations →',
  'Не знаете, что написать? 26 слов поддержки →': 'Not sure what to write? 26 words of support →',
  'Не знаете, что написать? 28 тёплых слов →': 'Not sure what to write? 28 just-because messages →',
  'Открытка с соболезнованиями и букетом': 'A Sympathy Card With a Bouquet',
  'Когда трудно подобрать слова — соберите открытку с мягким букетом и тёплыми словами поддержки и отправьте её одной ссылкой.':
    'When words are hard to find, build a card with a gentle bouquet and a few kind words, and send it as one link.',

  'О сервисе': 'About the service',
  'VivoRose — это простой способ отправить тёплые слова не пустым текстом, а живой открыткой: соберите букет из цветов, ленты и вазы на свой вкус, добавьте короткое послание и отправьте всё одной ссылкой. Получатель открывает её как настоящую открытку — с разворотом конверта и постепенным цветением букета, без установки приложений.':
    'VivoRose is a simple way to send warm words not as plain text, but as a living card: build a bouquet from flowers, a ribbon and a vase to your taste, add a short message, and send it all as a single link. The recipient opens it like a real card — with an unfolding envelope and the bouquet blooming into view, no app install required.',
  'Нужна ли регистрация': 'Do I need to register',
  'Нет — собрать и отправить открытку можно без аккаунта: вы получите ссылку, по которой её откроет получатель. Регистрация нужна, если хотите, чтобы открытки сохранялись за вами без срока и были доступны с любого устройства.':
    'No — you can build and send a card without an account: you get a link that the recipient opens. An account is only needed if you want your cards saved for good and available from any device.',
  'Это бесплатно?': 'Is it free?',
  'Да, полностью. Все цветы, вазы, ленты, конверты и фоны доступны бесплатно — сервис существует за счёт показа рекламных баннеров, а не платных подписок.':
    'Yes, completely. All flowers, vases, ribbons, envelopes and backgrounds are free — the service runs on ad banners, not paid subscriptions.',
  'Для каких поводов': 'What occasions it fits',
  'Дни рождения, признания в любви, слова благодарности, поздравления, слова поддержки и соболезнования, или просто открытка "потому что вспомнили о человеке" — под каждый повод есть свой набор цветов, цвет ленты и тон открытки.':
    'Birthdays, love confessions, thank-yous, congratulations, words of comfort or sympathy, or just a card "because you thought of someone" — each occasion gets its own set of flowers, ribbon color, and card tone.',
  'Быстрые ссылки': 'Quick links',
  'Открытка на день рождения': 'Birthday card',
  'Открытка с признанием в любви': 'Love card',
  'Открытка «Спасибо»': 'Thank-you card',
  'Открытка с поздравлением': 'Congratulations card',
  'Открытка со словами поддержки': 'Support card',
  'Открытка просто так': '"Just because" card',
  'Открытка с соболезнованиями': 'Sympathy card',
  'Просто виртуальный букет': 'Just a virtual bouquet',
  'Не знаете, что написать?': 'Not sure what to write?',
  'пожелания на день рождения': 'birthday wishes',
  'нежные слова о любви': 'tender love words',
  'слова благодарности': 'thank-you messages',
  'слова поздравления': 'congratulations messages',
  'слова поддержки': 'words of support',
  'слова просто так': 'just-because messages',
  'слова соболезнования': 'words of sympathy',
  'слова для валентинки': 'Valentine\'s Day messages',
  'слова, если умер питомец': 'pet sympathy messages',
  'Открытка от всей компании': 'Group card',
  'Повод': 'Occasion',
  'задаёт тон открытки': 'sets the tone of the card',
  'Букет': 'Bouquet',
  'форма вазы, цветы, лента': 'vase shape, flowers, ribbon',
  'Ваза': 'Vase',
  'Цветы': 'Flowers',
  'отметьте нужные, выберите цвет и количество': 'pick the ones you want, choose color and count',
  'Лента': 'Ribbon',
  'Свой цвет ленты': 'Custom ribbon color',
  'Послание': 'Message',
  'кому и что хотите сказать': 'who it\'s for and what you want to say',
  'Имя получателя': 'Recipient\'s name',
  'Ваше имя': 'Your name',
  'Текст пожелания': 'Message text',
  'Дополнительно': 'Extras',
  'необязательные штрихи': 'optional touches',
  'Подвеска на ленте': 'Charm on the ribbon',
  'Форма и цвет — под ваш повод: сердце, звезда, лист…': 'Shape and color match your occasion: heart, star, leaf…',
  'Нежная мелодия при открытии': 'Gentle melody on opening',
  'Короткий сгенерированный перезвон, без сторонних файлов': 'A short generated chime, no external files',
  'Мелодия': 'Melody',
  'Почерк': 'Handwriting',
  'пока пусто': 'empty so far',
  'с мелодией': 'with melody',
  'без мелодии': 'no melody',
  'открытие по расписанию': 'scheduled opening',
  'нажмите, чтобы прослушать': 'click to preview',
  'Открыть в определённый момент': 'Open at a specific moment',
  'До этого времени получатель увидит только конверт': 'Until then the recipient will only see the envelope',
  'Создать ссылку': 'Create link',
  'Собрать наугад': 'Surprise me',
  'Фон сцены': 'Scene background',
  'получатель увидит такой же': 'the recipient will see the same one',
  'Конверт': 'Envelope',
  'Живой предпросмотр открытки. Получатель увидит анимацию раскрытия.': 'Live preview of the card. The recipient will see the opening animation.',
  '↻ Показать анимацию открытия': '↻ Replay opening animation',
  'Текст пожелания появится здесь…': 'Your message will appear here…',

  // occasion labels/stamps/placeholders — см. tr() в самих объектах OCCASIONS

  // flower/vase/envelope/background/melody labels — см. tr() в самих объектах

  'Убрать': 'Remove', 'Добавить': 'Add',
  'Цвет': 'Color',
  'Меньше': 'Fewer', 'Больше': 'More',

  'Открытка готова': 'Card ready',
  'Открытка собрана': 'Card is ready',
  'Отправьте эту ссылку — она откроется как раскрывающаяся открытка с вашим букетом.':
    'Send this link — it will open as an unfolding card with your bouquet.',
  'Ссылка на открытку': 'Card link',
  'Копировать': 'Copy',
  'Отсканируйте с телефона': 'Scan with your phone',
  'Предпросмотреть': 'Preview',
  'Поделиться': 'Share',
  'Редактировать': 'Edit',
  'Создать ещё одну': 'Create another',
  'Напомнить в следующем году': 'Remind me next year',
  'Скачается файл-напоминание — откройте его, и он сам добавится в ваш календарь: через год в этот день придёт обычное напоминание собрать открытку снова.':
    'This downloads a small reminder file — open it and it adds itself to your calendar: a year from now, on this day, you\'ll get a normal reminder to make another card.',
  'Самое время собрать новую открытку с букетом на VivoRose.': 'Time to build a new card with a bouquet on VivoRose.',
  'Файл-напоминание скачан — добавьте его в свой календарь': 'Reminder file downloaded — add it to your calendar',
  'Ссылка скопирована': 'Link copied',
  'Скопируйте ссылку вручную': 'Copy the link manually',
  'Добавьте текст пожелания': 'Add a message first',
  'Укажите дату отложенного открытия или выключите переключатель': 'Pick a date for the scheduled opening, or turn the toggle off',
  'Не удалось создать ссылку, попробуйте ещё раз': 'Could not create the link, please try again',
  'Собрали для вас новый вариант': 'Put together a new version for you',
  'Не удалось удалить открытку': 'Could not delete the card',
  'Открытка удалена': 'Card deleted',
  'Точно?': 'Sure?',
  // Важные даты (renderDates и соседние функции) — напоминания о датах близких на почту.
  'Важные даты': 'Important dates',
  'новое': 'new',
  'никогда не забыть': 'never forget',
  'Важные даты близких': 'Important dates for people you care about',
  'Добавьте дни рождения и другие даты — за 3 дня до даты пришлём письмо с прямой ссылкой в конструктор, уже с именем и поводом.':
    'Add birthdays and other dates — 3 days before the date, we\'ll email you a direct link into the builder, already filled in with the name and occasion.',
  'Новая дата': 'New date',
  'Дата': 'Date',
  'Год указывать не нужно — напоминание будет приходить каждый год, за 3 дня до даты':
    'No year needed — we\'ll remind you every year, 3 days before the date',
  'Добавить дату': 'Add date',
  'Пока ни одной даты. Добавьте первую выше — и мы напомним, когда будет пора собирать открытку.':
    'No dates yet. Add your first one above, and we\'ll remind you when it\'s time to build a card.',
  'Сегодня!': 'Today!',
  'через': 'in',
  'Введите имя': 'Enter a name',
  'Выберите дату': 'Pick a date',
  'Показать QR-код': 'Show QR code',
  'Страница не найдена': 'Page not found',
  'Такой страницы нет': 'There’s no such page',
  'Возможно, ссылка обрезалась при пересылке или страницу уже убрали. Можно вернуться на главную или сразу собрать открытку.': 'The link may have been cut off when it was forwarded, or the page was removed. You can go back to the homepage or build a card right away.',
  'На главную': 'Back to the homepage',
  'День': 'Day',
  'Месяц': 'Month',
  'В этом месяце нет такого числа': 'That month doesn’t have this day',
  'Не удалось добавить дату': 'Could not add the date',
  'Дата добавлена': 'Date added',
  'Не удалось удалить дату': 'Could not delete the date',
  'Дата удалена': 'Date deleted',
  'Аккаунт нужен, чтобы напоминания о датах приходили именно вам на почту.':
    'You need an account so date reminders can be emailed to you.',
  'Заметка': 'Note',
  'необязательно — идея подарка, что нравится и т.п.': 'optional — a gift idea, what they like, etc.',
  'Например: любит тюльпаны, хотела книгу...': 'E.g.: loves tulips, wanted a book...',
  'Не пропустите ни одной важной даты': 'Never miss an important date again',
  'Сохраните дни рождения близких — за 3 дня до даты пришлём письмо с прямой ссылкой в конструктор, уже с именем и поводом. Одна регистрация — и больше не забудете.':
    'Save the birthdays of people you care about — 3 days before the date, we\'ll email you a direct link into the builder, already filled in. One sign-up, and you\'ll never forget again.',

  'Открытка не найдена': 'Card not found',
  'не найдено': 'not found',
  'Эта открытка недоступна': 'This card is unavailable',
  'Ссылка повреждена или указана неверно.': 'The link is broken or incorrect.',
  'Создать свою': 'Create your own',
  'эта открытка ждёт своего момента': 'this card is waiting for its moment',
  'Загляните сюда чуть позже — и получите свой букет': 'Come back a little later to get your bouquet',
  'Нажмите, чтобы открыть': 'Tap to open',
  'Создать свою открытку': 'Create your own card',
  'Бесплатно, за пару минут — на': 'Free, takes a couple of minutes — on',

  'на этом устройстве': 'on this device',
  'в вашем аккаунте': 'in your account',
  'Открытки, которые вы собрали': 'The cards you\'ve made',
  'Открытки сохранены за вашим аккаунтом и доступны с любого устройства.': 'Your cards are saved to your account and available from any device.',
  'Пока пусто. Соберите первую открытку — она появится здесь.': 'Nothing here yet. Make your first card and it will show up here.',
  'Открыть': 'Open',
  'Ссылка': 'Link',
  'Удалить': 'Delete',

  'аккаунт': 'account',
  'Вход': 'Log in',
  'Чтобы открытки сохранялись за вами, а не только в этом браузере.': 'So your cards are saved to you, not just to this browser.',
  'Аккаунт нужен, чтобы вы потом сами могли закрыть приём подписей и завершить открытку «всей компанией».': 'An account is needed so you can later close the group card yourself once everyone has signed it.',
  'Войдите, чтобы открыть настройки своего аккаунта.': 'Log in to open your account settings.',
  'Аккаунт нужен, чтобы этот букет остался у вас и не потерялся.': 'An account is needed so this bouquet stays with you and doesn’t get lost.',
  'Email': 'Email',
  'Пароль': 'Password',
  'Нет аккаунта?': 'No account yet?',
  'Зарегистрироваться': 'Sign up',
  'Забыли пароль?': 'Forgot your password?',
  'Восстановить': 'Reset it',
  'Регистрация': 'Sign up',
  'Чтобы открытки сохранялись за вами и были доступны с любого устройства — без аккаунта они живут только в этом браузере. Займёт полминуты.': 'So your cards are saved to you and available from any device — without an account they only live in this browser. Takes half a minute.',
  'Имя (необязательно)': 'Name (optional)',
  'Создать аккаунт': 'Create account',
  'Уже есть аккаунт?': 'Already have an account?',
  'Добро пожаловать!': 'Welcome!',
  'Аккаунт создан': 'Account created',
  'Восстановление пароля': 'Password reset',
  'Укажите email, на который зарегистрирован аккаунт — пришлём ссылку для сброса пароля.':
    'Enter the email your account is registered with — we\'ll send a password reset link.',
  'Отправить ссылку': 'Send link',
  'Вспомнили пароль?': 'Remembered your password?',
  'Новый пароль': 'New password',
  'Придумайте новый пароль — не короче 8 символов.': 'Choose a new password — at least 8 characters.',
  'Сохранить пароль': 'Save password',
  'Пароль обновлён, вы вошли в аккаунт': 'Password updated, you\'re logged in',
  'Вы вышли из аккаунта': 'You\'ve been logged out',

  'Создавая аккаунт, вы принимаете <a href="#terms">условия использования</a> и <a href="#privacy">политику конфиденциальности</a>.': 'By creating an account, you accept the <a href="#terms">terms of use</a> and the <a href="#privacy">privacy policy</a>.',
  'Не короче 8 символов': 'At least 8 characters',
  'документ': 'document',
  'Конфиденциальность': 'Privacy',
  'Условия использования': 'Terms of use',
  'Политика конфиденциальности': 'Privacy Policy',
  'Какие данные мы собираем': 'What data we collect',
  'Email и (опционально) имя — при регистрации аккаунта или входе через Google. Пароль хранится не в открытом виде, а в виде хеша. IP-адрес — при регистрации и при создании открытки (в том числе гостевой, без аккаунта), для защиты от злоупотреблений: спама, флуда и дублирующихся фейковых аккаунтов. Содержимое открыток (текст, выбор цветов и т.д.): если вы вошли в аккаунт, открытки сохраняются за ним, чтобы список «Мои открытки» не терялся между устройствами. Для гостевой открытки создаётся короткая ссылка — она временно хранится на сервере без привязки к аккаунту и автоматически удаляется через 30 дней. Подписи в общих открытках (имя, пожелание и выбранный цветок) хранятся вместе с открыткой. Если вы добавляете «Важные даты», мы храним имя, дату и заметку, чтобы прислать напоминание на ваш email.':
    'Email and (optionally) name when you register an account or sign in with Google. Passwords are stored hashed, never in plain text. Your IP address when you register or create a card (including a guest card, without an account), to help prevent abuse: spam, flooding, and duplicate fake accounts. Card contents (text, flower choices, etc.): if you\'re logged in, cards are saved to your account so your "My cards" list survives across devices. A guest card gets a short link and is stored on our server for a limited time, not tied to any account, and is deleted automatically after 30 days. Signatures on group cards (name, message and chosen flower) are stored with the card. If you add "Important dates", we store the name, date and note so we can email you a reminder.',
  'Как используются данные': 'How the data is used',
  'Для входа в аккаунт, отображения ваших открыток и отправки напоминаний, о которых вы просили. Мы не продаём и не передаём email третьим лицам, кроме случаев, предусмотренных законом. Чтобы защитить сайт от спама и мошенничества, тексты открыток и подписей автоматически проверяются на ссылки, телефоны, адреса криптокошельков и угрозы; отмеченные таким образом открытки может просмотреть администратор. Для защиты от ботов сайт работает через Cloudflare (в том числе капча Turnstile): Cloudflare видит ваш IP-адрес и технические данные браузера при открытии сайта.':
    'To log you in, show your cards and send the reminders you asked for. We don\'t sell or share your email with third parties except where required by law. To protect the site from spam and fraud, the text of cards and signatures is automatically checked for links, phone numbers, crypto wallet addresses and threats; cards flagged this way may be reviewed by an administrator. To protect against bots the site runs behind Cloudflare (including the Turnstile captcha): Cloudflare sees your IP address and basic browser data when you open the site.',
  'Cookies, реклама и аналитика': 'Cookies, ads and analytics',
  'Один cookie используется для авторизации и не служит для рекламного трекинга. Мы используем Google Analytics (GA4), чтобы понимать, как люди пользуются сайтом — сколько человек заходит, какие страницы смотрят, с какого устройства; эти данные обезличены и не связаны с вашим аккаунтом или email. Google Analytics устанавливает собственные cookies и связан с нашим рекламным аккаунтом Google Ads, поэтому Google может использовать данные о посещениях для оценки рекламных кампаний и показа объявлений в рамках ремаркетинга; отключить персонализированную рекламу можно в настройках рекламы Google. На страницах блога могут показываться баннеры сторонней рекламной сети (Adsterra), которая тоже может устанавливать свои cookies.':
    'One cookie is used for authentication and is not used for ad tracking. We use Google Analytics (GA4) to understand how people use the site — how many visitors, which pages they view, what device they\'re on; this data is anonymized and isn\'t linked to your account or email. Google Analytics sets its own cookies and is linked to our Google Ads account, so Google may use visit data to measure ad campaigns and to show ads as part of remarketing; you can turn off personalized ads in your Google ad settings. Blog pages may show banners from a third-party ad network (Adsterra), which may also set its own cookies.',
  'Удаление данных': 'Deleting your data',
  'Вы можете удалить любую открытку из списка «Мои открытки», а организатор общей открытки — убрать из неё любую подпись. Чтобы удалить аккаунт целиком или свою подпись из чужой общей открытки, напишите на': 'You can delete any card from your "My cards" list, and the organizer of a group card can remove any signature from it. To delete your whole account, or your own signature from someone else\'s group card, email',
  'Сервис': 'The service',
  'позволяет собрать виртуальный букет-открытку и отправить её ссылкой. Все цветы, вазы, конверты и фоны бесплатны. Сервис поддерживается показом рекламных баннеров.':
    'lets you build a virtual bouquet card and send it as a link. All flowers, vases, envelopes and backgrounds are free. The service is supported by ad banners.',
  'Реклама на сайте': 'Advertising',
  'На страницах сайта могут показываться рекламные объявления от сторонних рекламных сетей (например, Adsterra). Мы не отвечаем за содержание конкретных объявлений — их подбирает рекламная сеть.':
    'Pages on this site may show ads from third-party ad networks (e.g. Adsterra). We are not responsible for the content of individual ads — they are selected by the ad network.',
  'Ответственность': 'Responsibility',
  'Вы несёте ответственность за содержание текста, который добавляете в открытку или оставляете подписью в общей открытке. Запрещено использовать сервис для рассылки незаконного, оскорбительного, мошеннического или спам-контента — в том числе рекламных ссылок, навязчивых контактов и угроз. Мы можем удалить открытку или подпись, нарушающую эти правила, без предупреждения.':
    'You are responsible for the content of the text you add to a card or leave as a signature on a group card. Using the service to send unlawful, abusive, fraudulent or spam content is prohibited — including advertising links, unsolicited contact details and threats. We may remove a card or signature that breaks these rules without notice.',
  'Изменения': 'Changes',
  'Мы можем обновлять эти условия; актуальная версия всегда доступна на этой странице.': 'We may update these terms; the current version is always available on this page.',

  'Для': 'For',

  'Букет цветов': 'Bouquet of flowers',
  'соберите открытку с букетом': 'create a card with a bouquet',
  'Дата открытия': 'Reveal date',
  'Время открытия': 'Reveal time',
  'соберите открытку за пару минут и отправьте ссылкой': 'build a card in a couple of minutes and send it as a link',
  'Рекламный блок': 'Ad block',
  'готово': 'done',
  'Ссылка получилась длинной': 'The link turned out long',
  'симв.': 'chars',
  'некоторые мессенджеры или SMS могут обрезать её. Если получатель не сможет открыть, попробуйте отправить QR-код ниже или сократить текст пожелания.':
    'some messengers or SMS may truncate it. If the recipient can\'t open it, try sending the QR code below or shortening your message.',
  'Ссылка полностью самодостаточна: вся открытка «зашита» в неё, отдельный сервер для её открытия не нужен.':
    'The link is fully self-contained: the whole card is baked into it, no separate server is needed to open it.',
  'Это короткая ссылка: сама открытка хранится на сервере в вашем аккаунте, а ссылка лишь указывает на неё.':
    'This is a short link: the card itself is stored on the server under your account, and the link just points to it.',
  'Копия также сохранена в разделе «Мои открытки» вашего аккаунта.': 'A copy has also been saved to the "My cards" section of your account.',
  'Войдите в аккаунт, чтобы копия сохранялась и не терялась при очистке браузера.': 'Log in so a copy is saved and doesn\'t get lost when you clear your browser.',
  'Вам открытка с букетом 🌿': 'You\'ve got a card with a bouquet 🌿',
  'Открытка': 'Card',
  'Нажмите, чтобы открыть букет и пожелание.': 'Tap to open the bouquet and the message.',
  'Откроется': 'Opens on',
  'в': 'at',
  'Открыть открытку': 'Open the card',
  'Этот список хранится только в браузере на этом устройстве и пропадёт при очистке кэша.': 'This list is only stored in this browser on this device and will be lost if you clear your cache.',
  'Войдите': 'Log in',
  'чтобы открытки сохранялись за вами навсегда.': 'so your cards are saved to you for good.',
  'Загрузка…': 'Loading…',
  'Не удалось войти': 'Could not log in',
  'Имя': 'Name',
  'Не удалось зарегистрироваться': 'Could not sign up',
  'Не удалось отправить ссылку': 'Could not send the link',
  'Не удалось сохранить пароль': 'Could not save the password',
  'Аккаунт': 'Account'
};

/* ====================== DATA ====================== */

const BRAND = 'VivoRose';
const SITE_DESCRIPTION_RU = 'Соберите виртуальный букет, добавьте пожелание и отправьте открытку одной ссылкой.';
const SITE_DESCRIPTION_EN = 'A virtual bouquet that never wilts — pick the flowers, write your message, and share it with one link.';
function siteDescription(){ return uiLang === 'ru' ? SITE_DESCRIPTION_RU : SITE_DESCRIPTION_EN; }

// anim — какая анимация частиц играет при раскрытии открытки (см. dropParticles):
// 'confetti' для праздничных поводов, 'hearts' для любви, 'petals' — мягкий вариант по умолчанию
const OCCASIONS = [
  {id:'foryou', label:{ru:'Для тебя',en:'For you'}, color:'#5C7457', stamp:{ru:'Для тебя',en:'For you'}, placeholder:{ru:'За то что ты есть!',en:'Just for being you!'}, anim:'petals'},
  {id:'birthday', label:{ru:'День рождения',en:'Birthday'}, color:'#C97B86', stamp:{ru:'С днём рождения',en:'Happy Birthday'}, placeholder:{ru:'Пусть этот год принесёт тебе только самые тёплые дни...',en:'May this year bring you only warm, happy days...'}, anim:'confetti'},
  {id:'love', label:{ru:'Любовь',en:'Love'}, color:'#4B2E3D', stamp:{ru:'С любовью',en:'With love'}, placeholder:{ru:'Ты — моё самое доброе утро и причина просыпаться с улыбкой...',en:'You are my favorite good morning...'}, anim:'hearts'},
  {id:'thanks', label:{ru:'Спасибо',en:'Thank you'}, color:'#B98A4A', stamp:{ru:'Спасибо тебе',en:'Thank you'}, placeholder:{ru:'Хочу, чтобы ты знал(а), как я ценю тебя...',en:'I want you to know how much I appreciate you...'}, anim:'petals'},
  {id:'congrats', label:{ru:'Поздравляю',en:'Congrats'}, color:'#5C7457', stamp:{ru:'Поздравляю',en:'Congratulations'}, placeholder:{ru:'Ты это заслужил(а). Горжусь тобой!',en:'You earned this. So proud of you!'}, anim:'confetti'},
  {id:'sorry', label:{ru:'Поддержка',en:'Support'}, color:'#8CA087', stamp:{ru:'Я рядом',en:"I'm here"}, placeholder:{ru:'Просто хочу, чтобы ты знал(а) — я рядом, что бы ни случилось.',en:"Just want you to know — I'm here, no matter what."}, anim:'petals'},
  {id:'justbecause', label:{ru:'Просто так',en:'Just because'}, color:'#C97B86', stamp:{ru:'Просто так',en:'Just because'}, placeholder:{ru:'Без повода. Просто подумал(а) о тебе сегодня.',en:'No reason. Just thought of you today.'}, anim:'petals'},
  {id:'sympathy', label:{ru:'Соболезнования',en:'Sympathy'}, color:'#8B93A0', stamp:{ru:'Соболезную',en:'With sympathy'}, placeholder:{ru:'Мыслями с тобой в эти трудные дни. Я рядом, если понадоблюсь.',en:"Thinking of you during this difficult time. I'm here if you need anything."}, anim:'petals'}
];

// SEO-лендинги — реальные (не hash-) пути под конкретные поисковые запросы,
// а не только под название бренда. Серверная часть (server/index.js,
// SEO_PAGES) подставляет под них свои <title>/description до всякого JS —
// держите оба списка путей в синхроне при добавлении новой страницы. Здесь —
// какой hero-заголовок показать и какой повод подставить по умолчанию
// (один раз, при первой загрузке — см. bootstrap()).
// blogSlug — ссылка на статью в public/blog/<slug>.html (ru) /
// public/blog/en/<slug>.html (en) с готовыми фразами под этот повод (см.
// cross-link в hero ниже) — путь собирается по uiLang в самом рендере,
// blogSlug тут просто общее имя файла, одинаковое для обеих версий.
const SEO_LANDING_PAGES = {
  '/birthday-card': { occasion:'birthday', h1:'Виртуальная открытка на день рождения с букетом цветов', sub:'Соберите открытку на день рождения с букетом, который распускается прямо на экране, добавьте тёплые слова — и отправьте одной ссылкой. Без доставки, без увядших цветов.', blogSlug:'birthday-wishes', blogLabel:'Не знаете, что написать? 30 готовых пожеланий →' },
  '/love-card': { occasion:'love', h1:'Виртуальная открытка с букетом — признание в любви', sub:'Соберите романтический букет, напишите то, что давно хотели сказать, и отправьте одной ссылкой. Открывается как настоящая открытка — с конвертом и цветением букета.', blogSlug:'love-messages', blogLabel:'Не знаете, что написать? 26 нежных слов →' },
  '/thank-you-card': { occasion:'thanks', h1:'Виртуальная открытка «Спасибо» с букетом цветов', sub:'Скажите спасибо не просто текстом, а живой открыткой с букетом. Соберите её за пару минут и отправьте одной ссылкой — бесплатно, без регистрации.', blogSlug:'thank-you-messages', blogLabel:'Не знаете, что написать? 26 слов благодарности →' },
  '/virtual-bouquet': { occasion:'foryou', h1:'Отправить виртуальный букет онлайн — бесплатно', sub:'Соберите букет из цветов, ленты и вазы на свой вкус, добавьте пару строк и отправьте одной ссылкой. Букет не завянет, а получатель откроет его как настоящую открытку.' },
  '/congrats-card': { occasion:'congrats', h1:'Виртуальная открытка с поздравлением и букетом', sub:'Соберите открытку с поздравлением и живым на вид букетом, добавьте несколько слов — и отправьте одной ссылкой. Бесплатно, без регистрации.', blogSlug:'congrats-wishes', blogLabel:'Не знаете, что написать? 30 готовых поздравлений →' },
  '/support-card': { occasion:'sorry', h1:'Виртуальная открытка со словами поддержки', sub:'Покажите, что вы рядом — соберите открытку с букетом и тёплыми словами и отправьте одной ссылкой. Бесплатно, без регистрации.', blogSlug:'support-words', blogLabel:'Не знаете, что написать? 26 слов поддержки →' },
  '/just-because-card': { occasion:'justbecause', h1:'Виртуальная открытка просто так, без повода', sub:'Соберите букет и отправьте открытку просто потому что вспомнили о человеке — без повода, без регистрации, бесплатно.', blogSlug:'just-because-messages', blogLabel:'Не знаете, что написать? 28 тёплых слов →' },
  '/sympathy-card': { occasion:'sympathy', h1:'Открытка с соболезнованиями и букетом', sub:'Когда трудно подобрать слова — соберите открытку с мягким букетом и тёплыми словами поддержки и отправьте её одной ссылкой.', blogSlug:'sympathy-messages', blogLabel:'Не знаете, что написать? 24 слова соболезнования →' }
};
function seoLanding(){ return SEO_LANDING_PAGES[location.pathname] || null; }

const FLOWER_TYPES = [
  {id:'rose', label:{ru:'Роза',en:'Rose'}, colors:['#C97B86','#E3B7BE','#B23A4E','#E6C88A']},
  {id:'peony', label:{ru:'Пион',en:'Peony'}, colors:['#F0C9D6','#E6A6BC','#FBEAD9','#D98CAE']},
  {id:'tulip', label:{ru:'Тюльпан',en:'Tulip'}, colors:['#D65B4A','#E8A03A','#B23A4E','#E6C88A']},
  {id:'daisy', label:{ru:'Ромашка',en:'Daisy'}, colors:['#FFFFFF','#E6C88A','#E3B7BE']},
  {id:'carnation', label:{ru:'Гвоздика',en:'Carnation'}, colors:['#C97B86','#D65B4A','#F0C9D6','#FFFFFF']},
  {id:'orchid', label:{ru:'Орхидея',en:'Orchid'}, colors:['#B27BC9','#E8D5F0','#7A4B96']},
  {id:'sunflower', label:{ru:'Подсолнух',en:'Sunflower'}, colors:['#F2C94C','#E8A03A']},
  {id:'lily', label:{ru:'Лилия',en:'Lily'}, colors:['#FFFFFF','#F2C94C','#E3B7BE','#D65B4A']},
  {id:'hydrangea', label:{ru:'Гортензия',en:'Hydrangea'}, colors:['#B27BC9','#8FC4D2','#F0C9D6','#FFFFFF']},
  {id:'lavender', label:{ru:'Лаванда',en:'Lavender'}, colors:['#8C7BC9','#B7A6E3','#7A5A9E']},
  {id:'iris', label:{ru:'Ирис',en:'Iris'}, colors:['#5A4B96','#3A5A9E','#7A4B96']},
  {id:'mum', label:{ru:'Хризантема',en:'Chrysanthemum'}, colors:['#F2C94C','#F0C9D6','#FFFFFF','#D65B4A']}
];

// Предел количества цветков одного типа (раньше было 8) — большие количества
// визуально перегружали купол букета, головки сливались в плотное пятно без
// читаемых промежутков между отдельными цветами.
const MAX_FLOWERS_PER_TYPE = 5;

const VASES = [
  {id:'A', label:{ru:'Глиняная',en:'Clay'}},
  {id:'B', label:{ru:'Стеклянная',en:'Glass'}},
  {id:'C', label:{ru:'Крафтовая',en:'Kraft-wrapped'}},
  {id:'D', label:{ru:'Мраморная',en:'Marble'}},
  {id:'E', label:{ru:'Плетёная корзина',en:'Wicker basket'}},
  {id:'F', label:{ru:'Банка',en:'Mason jar'}},
  {id:'G', label:{ru:'Подарочная коробка',en:'Gift box'}},
  {id:'H', label:{ru:'Жестяное ведёрко',en:'Tin pail'}}
];

const RIBBONS = ['#B98A4A','#C97B86','#4B2E3D','#8CA087','#F2E1C8','#7e4ab9'];

const ENVELOPES = [
  {id:'classic', label:{ru:'Классика',en:'Classic'}},
  {id:'kraft', label:{ru:'Крафт',en:'Kraft'}},
  {id:'seal', label:{ru:'С печатью',en:'Wax seal'}},
  {id:'pattern', label:{ru:'Узорный',en:'Patterned'}},
  {id:'gold', label:{ru:'Золотой',en:'Gold'}}
];

// фон сцены — виден и в предпросмотре при сборке, и в реальной открытке
// у получателя (сохраняется вместе с остальными данными открытки в ссылке)
// dark:true — фон достаточно тёмный, чтобы текст поверх него нужно было
// перекрашивать в светлый (см. .stage-dark в main.css)
const BACKGROUNDS = [
  {id:'cream', label:{ru:'Кремовый',en:'Cream'}, css:'linear-gradient(180deg,#F0E4CE,#FAF3E7)'},
  {id:'blush', label:{ru:'Румяна',en:'Blush'}, css:'radial-gradient(circle at 0% 0%,rgba(255,255,255,.7),rgba(255,255,255,0) 34%),radial-gradient(circle at 100% 100%,rgba(255,196,170,.3),rgba(255,196,170,0) 40%),linear-gradient(180deg,#F6DDE2,#FBEFE9)'},
  {id:'sage', label:{ru:'Шалфей',en:'Sage'}, css:'radial-gradient(circle at 0% 0%,rgba(255,255,255,.7),rgba(255,255,255,0) 36%),radial-gradient(circle at 100% 0%,rgba(255,255,255,.5),rgba(255,255,255,0) 30%),radial-gradient(ellipse 80% 26% at 50% 100%,rgba(170,200,160,.35),rgba(170,200,160,0) 70%),linear-gradient(180deg,#DCE6D6,#F2F5EE)'},
  {id:'night', label:{ru:'Ночь',en:'Night'}, css:'radial-gradient(circle clamp(90px,16vw,150px) at 86.5% 75px,rgba(201,210,255,.34),rgba(201,210,255,.24) 20%,rgba(201,210,255,.135) 40%,rgba(201,210,255,.06) 60%,rgba(201,210,255,.02) 80%,rgba(201,210,255,0)),radial-gradient(ellipse 90% 30% at 50% 100%,rgba(150,125,215,.34),rgba(150,125,215,0) 72%),radial-gradient(ellipse 60% 40% at 50% 38%,rgba(120,110,200,.14),rgba(120,110,200,0) 70%),linear-gradient(180deg,#1B2038,#3A3159)', dark:true},
  // У «Ночи», «Нового года», «Зимы», «Сакуры», «Заката», «Шалфея» и «Румян» светлые пятна по углам/снизу (иней, дымка, рассвет) лежат
  // прямо в фоне: как слой сцены они упирались в край .preview-hero (он меньше всей сцены
  // превью) и читались светлым/розовым прямоугольником.
  {id:'snow', label:{ru:'Зима',en:'Snow'}, css:'radial-gradient(circle at 0% 0%,rgba(255,255,255,.95),rgba(255,255,255,0) 34%),radial-gradient(circle at 100% 0%,rgba(255,255,255,.85),rgba(255,255,255,0) 30%),radial-gradient(ellipse 80% 26% at 50% 100%,rgba(255,214,170,.38),rgba(255,214,170,0) 70%),linear-gradient(180deg,#d3e2ef,#f4f8fb)'},
  // Новогодний фон — постоянный пункт списка, а не только на время сезона: ссылка
  // на открытку хранит id фона, и если убрать его после праздников, уже
  // отправленные открытки молча откатились бы на первый фон (см.
  // sanitizeCardData). Тёмный (dark) — текст сцены светлый, как у "Ночи".
  {id:'newyear', label:{ru:'Новый год',en:'New Year'}, css:'radial-gradient(ellipse 92% 62% at 50% 42%,rgba(125,178,240,.26),rgba(125,178,240,.08) 45%,rgba(125,178,240,0) 68%),linear-gradient(180deg,#15304e,#2f5078)', dark:true},
  {id:'sakura', label:{ru:'Сакура',en:'Sakura'}, css:'radial-gradient(circle at 100% 0%,rgba(255,255,255,.8),rgba(255,255,255,0) 40%),radial-gradient(circle at 0% 0%,rgba(255,255,255,.5),rgba(255,255,255,0) 30%),radial-gradient(ellipse 70% 30% at 15% 100%,rgba(244,168,196,.3),rgba(244,168,196,0) 70%),linear-gradient(180deg,#F3DCEB,#FCF2F8)'},
  // Лиловая дымка сверху неба — вторым слоем В САМОМ фоне, а не полупрозрачным слоем сцены:
  // у слоя сцены в превью конструктора есть край (.preview-hero меньше всей сцены), и дымка
  // читалась розовым прямоугольником на оранжевом.
  {id:'sunset', label:{ru:'Закат',en:'Sunset'}, css:'linear-gradient(180deg,rgba(168,104,160,.24),rgba(168,104,160,0) 50%),linear-gradient(180deg,#E99A82,#F6CBA0 60%,#FBE3BE)'}
];

// Ссылка, где всё "зашито" через base64, растёт с длиной сообщения и количеством
// цветов. После этой длины некоторые мессенджеры/SMS могут обрезать URL —
// предупреждаем пользователя, но не блокируем создание ссылки.
const LINK_WARN_LENGTH = 1800;

/* ====================== STATE ====================== */

const state = {
  occasion: 'birthday',
  vase: 'A',
  ribbon: RIBBONS[0],
  flowers: {}, // id -> {color, count}
  message: '',
  messageFont: 'serif',
  from: '',
  to: '',
  music: false,
  melody: 'chime',
  revealEnabled: false,
  revealDate: '',
  revealTime: '10:00',
  envelope: 'classic',
  background: 'cream',
  charm: false,
  snow: false // падающий снег на открытке получателя — отдельный выбор отправителя, от даты не зависит
};
// Дефолтный букет — 9 цветков трёх видов с разбросом по цвету (кремово-жёлтые
// ромашки для контраста к розовым). Раньше было 5 одного тона — на первом
// экране конструктора читалось как "пара стеблей в горшке", а не букет.
state.flowers.rose = {color:'#C97B86', count:4};
state.flowers.carnation = {color:'#D98CAE', count:3};
state.flowers.daisy = {color:'#E6C88A', count:2};

// Выбор цветов раньше всегда был развёрнут на странице и занимал много места —
// теперь прячем его за кнопку и всплывающее окошко, открытое/закрытое
// состояние которого просто гоняем через renderCreator(), как и всё остальное.
let flowerPickerOpen = false;
// Какая из 4 панелей формы сейчас развёрнута — остальные схлопнуты до
// заголовка+иконки+краткой сводки того, что там уже выбрано (см.
// panelSummaryHtml). Не жёсткий мастер: развернуть любую панель можно в
// любой момент кликом, ничего не блокирует переход к следующей без
// заполнения предыдущей — просто способ не показывать все 4 "кирпича"
// целиком одновременно.
let openPanelId = 'panelOccasion';

/* ====================== SESSION / ACCOUNT ====================== */
// session.user — текущий пользователь (или null для гостя), заполняется при
// загрузке из /api/auth/me.
const session = { user: null };
let pendingRoute = null; // куда вернуться после логина

// Подпись под "Вход"/"Регистрация" — раньше была одна и та же фраза про
// "открытки сохранятся за вами" независимо от того, откуда человека сюда
// привело. Для мест, где аккаунт нужен по другой причине (не за тем, чтобы
// просто не потерять открытку), даём настоящую причину вместо общей фразы —
// иначе экран входа выглядит немотивированной преградой на пути к тому, что
// человек только что попросил сделать.
const LOGIN_REASON_TEXT = {
  'group-new': () => t('Аккаунт нужен, чтобы вы потом сами могли закрыть приём подписей и завершить открытку «всей компанией».'),
  'account': () => t('Войдите, чтобы открыть настройки своего аккаунта.'),
  'dates': () => t('Аккаунт нужен, чтобы напоминания о датах приходили именно вам на почту.'),
  'garden-save': () => t('Аккаунт нужен, чтобы этот букет остался у вас и не потерялся.')
};
function authReasonText(fallback){
  const reason = LOGIN_REASON_TEXT[pendingRoute];
  return reason ? reason() : fallback;
}

async function loadMe(){
  try{
    const res = await fetch('/api/auth/me');
    const json = await res.json();
    session.user = json.user || null;
  }catch(e){ session.user = null; }
}

// Публичная конфигурация с сервера (см. GET /api/config) — googleClientId и
// turnstileSiteKey. Оба null, пока владелец сайта не задал соответствующую
// переменную в .env — тогда renderGoogleButton()/renderTurnstile() ниже
// просто ничего не рисуют, вместо нерабочей кнопки/виджета.
const appConfig = { googleClientId: null, turnstileSiteKey: null, siteAds: false };
async function loadConfig(){
  try{
    const res = await fetch('/api/config');
    const json = await res.json();
    appConfig.googleClientId = json.googleClientId || null;
    appConfig.turnstileSiteKey = json.turnstileSiteKey || null;
    appConfig.siteAds = json.siteAds === true; // по умолчанию выкл., пока сервер явно не разрешил
  }catch(e){ appConfig.googleClientId = null; appConfig.turnstileSiteKey = null; appConfig.siteAds = false; }
}

/* ====================== HELPERS ====================== */

function hexToHsl(hex){
  const c = hex.replace('#','');
  const r = parseInt(c.substring(0,2),16)/255;
  const g = parseInt(c.substring(2,4),16)/255;
  const b = parseInt(c.substring(4,6),16)/255;
  const max=Math.max(r,g,b), min=Math.min(r,g,b);
  let h=0, s=0; const l=(max+min)/2;
  if(max!==min){
    const d = max-min;
    s = l>0.5 ? d/(2-max-min) : d/(max+min);
    if(max===r) h=(g-b)/d + (g<b?6:0);
    else if(max===g) h=(b-r)/d + 2;
    else h=(r-g)/d + 4;
    h/=6;
  }
  return {h,s,l};
}
function hslToHex(h,s,l){
  const hue2rgb=(p,q,t)=>{
    if(t<0)t+=1; if(t>1)t-=1;
    if(t<1/6) return p+(q-p)*6*t;
    if(t<1/2) return q;
    if(t<2/3) return p+(q-p)*(2/3-t)*6;
    return p;
  };
  let r,g,b;
  if(s===0){ r=g=b=l; }
  else{
    const q = l<0.5 ? l*(1+s) : l+s-l*s;
    const p = 2*l-q;
    r=hue2rgb(p,q,h+1/3); g=hue2rgb(p,q,h); b=hue2rgb(p,q,h-1/3);
  }
  const toHex = x => Math.round(Math.min(1,Math.max(0,x))*255).toString(16).padStart(2,'0');
  return '#'+toHex(r)+toHex(g)+toHex(b);
}
// darken/lighten теперь считаются через HSL, а не через сырой RGB.
// Меняем только светлоту (L), тон и насыщенность не трогаем — поэтому
// результат выглядит естественно для ЛЮБОГО исходного цвета: и для тёмно-бордового,
// и для бледно-кремового. Раньше подсветление светлых цветов "переполняло" канал
// за 255 и ломало hex (например #F2E1C8 при lighten(25) превращался в мусорный
// 7-значный код вроде #10bfae1, который браузер не мог отрисовать).
function darken(hex, amt){
  const {h,s,l} = hexToHsl(hex);
  const newL = Math.min(1, Math.max(0, l - amt/255));
  return hslToHex(h, s, newL);
}
function lighten(hex, amt){ return darken(hex, -amt); }

// Цвет текста для "штампа" повода (плашка "С днём рождения" и т.п. поверх
// occ.color — на самой открытке, в конструкторе, на карточках-примерах).
// Раньше текст на ней всегда был бледно-кремовым — на тёмных цветах повода
// (love) это честные ~11:1, но на светлых пастелях (розовый/золотой/светлый
// шалфей/серо-синий) контраст падал до ~2.5-2.9 при требуемых WCAG AA 4.5:1 —
// то есть половина поводов давала почти нечитаемый текст на самом заметном
// элементе открытки. occ.color — это цветовая палитра бренда, а не заранее
// подобранные пары "фон+текст", поэтому вместо одного фиксированного цвета
// текста здесь честный расчёт по формуле контраста: пробуем тёмный и светлый
// вариант, берём тот, что лучше, а если даже он не дотягивает до 4.5 (типичная
// история у мидтоновых пастелей — света мало что тёмному, что светлому
// тексту) — по чуть-чуть (шагами по 8 из 255 светлоты) подстраиваем фон
// именно бейджа в сторону текста, максимум на ~9%, дальше это уже был бы
// другой цвет. Сам occ.color для вазы/конверта/ленты/точки-метки не трогаем —
// правка касается только текстовых плашек, использующих этот хелпер.
function relLuminance(hex){
  const n = parseInt(hex.slice(1), 16);
  const r=(n>>16)&255, g=(n>>8)&255, b=n&255;
  const lin = v => { v/=255; return v<=0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); };
  return 0.2126*lin(r) + 0.7152*lin(g) + 0.0722*lin(b);
}
function contrastRatio(hexA, hexB){
  const L1 = relLuminance(hexA)+0.05, L2 = relLuminance(hexB)+0.05;
  return L1>L2 ? L1/L2 : L2/L1;
}
function occasionBadgeStyle(hex){
  const INK = '#2F3B2A', PAPER = '#FAF3E7';
  const inkRatio = contrastRatio(INK, hex), paperRatio = contrastRatio(PAPER, hex);
  const color = inkRatio >= paperRatio ? INK : PAPER;
  let bg = hex, ratio = Math.max(inkRatio, paperRatio), steps = 0;
  while(ratio < 4.5 && steps < 20){
    bg = color === INK ? lighten(bg, 8) : darken(bg, 8);
    ratio = contrastRatio(color, bg);
    steps++;
  }
  return { bg, color };
}
function uid(){ return 'c' + Math.random().toString(36).slice(2,10) + Date.now().toString(36).slice(-4); }
function esc(s){ return (s||'').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }
function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 2200);
}
function setPageTitle(title){
  document.title = title ? `${title} · ${BRAND}` : BRAND;
}
// обновляет og:/twitter: мета-теги, чтобы при вставке ссылки в мессенджеры и
// соцсети получатель видел осмысленное превью, а не голый URL
function setMeta(title, description){
  const setContent = (selector, value) => {
    const el = document.querySelector(selector);
    if(el) el.setAttribute('content', value);
  };
  setContent('meta[property="og:title"]', title);
  setContent('meta[name="twitter:title"]', title);
  setContent('meta[property="og:description"]', description);
  setContent('meta[name="twitter:description"]', description);
  setContent('meta[property="og:url"]', location.href);
}

/* ---- кодирование открытки прямо в ссылку (без сервера) ---- */
// превращает объект открытки в компактную безопасную для URL строку.
// TextEncoder/btoa с байтовой строкой — более надёжный способ прогнать кириллицу
// через base64, чем связка encodeURIComponent+unescape (последняя формально
// deprecated и может странно себя вести на не-UTF16 суррогатных парах, напр. эмодзи).
function encodeCardData(payload){
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  bytes.forEach(b => binary += String.fromCharCode(b));
  const b64 = btoa(binary);
  // делаем строку url-safe: btoa даёт +, /, = — их нельзя просто вставлять в hash
  return b64.replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
// делает обратное превращение: строка из ссылки -> объект открытки
function decodeCardData(str){
  let b64 = str.replace(/-/g,'+').replace(/_/g,'/');
  while(b64.length % 4) b64 += '=';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++) bytes[i] = binary.charCodeAt(i);
  const json = new TextDecoder().decode(bytes);
  return JSON.parse(json);
}

// Ссылку на открытку может прислать кто угодно, руками обрезать её или
// отредактировать — а списки OCCASIONS/VASES/ENVELOPES/BACKGROUNDS в будущем
// могут измениться. sanitizeCardData гарантирует, что renderViewer всегда
// получит данные с валидными id, а не упадёт на "cannot read property of
// undefined" где-нибудь в середине отрисовки SVG.
function sanitizeCardData(raw){
  const data = raw && typeof raw === 'object' ? raw : {};

  const occasionOk = OCCASIONS.some(o => o.id === data.occasion);
  const vaseOk = VASES.some(v => v.id === data.vase);
  const envelopeOk = ENVELOPES.some(e => e.id === data.envelope);
  const backgroundOk = BACKGROUNDS.some(b => b.id === data.background);

  const flowers = {};
  if(data.flowers && typeof data.flowers === 'object'){
    Object.keys(data.flowers).forEach(id=>{
      const ft = FLOWER_TYPES.find(f=>f.id===id);
      const entry = data.flowers[id];
      if(!ft || !entry) return;
      const count = Math.max(0, Math.min(12, parseInt(entry.count,10) || 0));
      if(count<=0) return;
      const color = typeof entry.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(entry.color)
        ? entry.color : ft.colors[0];
      flowers[id] = {color, count};
    });
  }
  if(!Object.keys(flowers).length){
    flowers.rose = {color:FLOWER_TYPES[0].colors[0], count:3};
  }

  const ribbon = typeof data.ribbon === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.ribbon)
    ? data.ribbon : RIBBONS[0];

  return {
    occasion: occasionOk ? data.occasion : OCCASIONS[1].id,
    vase: vaseOk ? data.vase : VASES[0].id,
    envelope: envelopeOk ? data.envelope : ENVELOPES[0].id,
    background: backgroundOk ? data.background : BACKGROUNDS[0].id,
    ribbon,
    flowers,
    message: typeof data.message === 'string' ? data.message.slice(0,400) : '',
    messageFont: MESSAGE_FONTS.some(f=>f.id===data.messageFont) ? data.messageFont : MESSAGE_FONTS[0].id,
    from: typeof data.from === 'string' ? data.from.slice(0,30) : '',
    to: typeof data.to === 'string' ? data.to.slice(0,30) : '',
    music: !!data.music,
    charm: !!data.charm,
    snow: !!data.snow,
    melody: MELODIES.some(m=>m.id===data.melody) ? data.melody : MELODIES[0].id,
    reveal: data.reveal && !isNaN(new Date(data.reveal).getTime()) ? data.reveal : null
  };
}

/* ====================== FLOWER SVG RENDERING ====================== */

function stemPath(x1,y1,x2,y2,bow){
  const mx = (x1+x2)/2 + bow, my=(y1+y2)/2;
  return `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`;
}

// Тёплый лепесток-"слеза": основание в (0,0), кончик на (0,-len) — так его удобно
// расставлять кольцом вокруг центра цветка через rotate(угол) + translate(0,-r0).
// Изгиб краёв (через кубические Безье) делает лепесток мягким и живым, а не
// геометрическим эллипсом — именно это отличает иллюстрацию от "значка".
function petalPath(len, width){
  const w = width/2;
  return `M0,0 C${-w},${-len*0.22} ${-w*0.9},${-len*0.78} 0,${-len} C${w*0.9},${-len*0.78} ${w},${-len*0.22} 0,0 Z`;
}
// Тот же принцип, но с неглубокой выемкой-сердечком на кончике — именно эта
// деталь на практике и читается глазом как "лепесток розы", а не форма кольца
// лепестков в целом (кольцо одинаковых лепестков у розы и пиона и так почти
// не отличалось). На маленьком размере (значок цветка/бутон в букете, где
// весь цветок — 20-40px) сама выемка тонет в сглаживании, но она всё ещё
// сказывается на контуре, поэтому используется вместе со сдвигом тона по
// кругу ниже — который-то и выживает на маленьком размере.
function rosePetalPath(len, width){
  const w = width/2;
  return `M0,0 C${-w},${-len*0.25} ${-w*0.95},${-len*0.75} ${-w*0.32},${-len*0.94}
    C${-w*0.14},${-len*1.0} ${-w*0.14},${-len*1.0} 0,${-len*0.86}
    C${w*0.14},${-len*1.0} ${w*0.14},${-len*1.0} ${w*0.32},${-len*0.94}
    C${w*0.95},${-len*0.75} ${w},${-len*0.25} 0,0 Z`;
}
// тот же принцип, но с волнистым "рюшевым" краем — для гвоздики. Раньше край
// был острым зигзагом из прямых линий и на малом размере читался как колючий
// шарик репейника, а не цветок; волна на кривых Безье даёт мягкую бахрому.
function fringedPetal(len, width){
  const w = width/2;
  return `M0,0 C${-w*0.7},${-len*0.2} ${-w},${-len*0.32} ${-w*0.55},${-len*0.42}
    C${-w*0.85},${-len*0.5} ${-w*0.7},${-len*0.62} ${-w*0.25},${-len*0.7}
    C${-w*0.5},${-len*0.8} ${-w*0.22},${-len*0.92} 0,${-len}
    C${w*0.22},${-len*0.92} ${w*0.5},${-len*0.8} ${w*0.25},${-len*0.7}
    C${w*0.7},${-len*0.62} ${w*0.85},${-len*0.5} ${w*0.55},${-len*0.42}
    C${w},${-len*0.32} ${w*0.7},${-len*0.2} 0,0 Z`;
}
// маленький глянцевый блик — на светлом полупрозрачном пятне глаз считывает объём
function glint(x, y, rot, color){
  return `<ellipse cx="${x}" cy="${y}" rx="1.7" ry="1" fill="${color}" opacity=".55" transform="rotate(${rot} ${x} ${y})"/>`;
}
// радиальный градиент вместо плоской заливки — даёт лепестку выпуклость,
// а не плоское цветовое пятно. id генерится на каждый вызов, поэтому
// несколько цветков одного типа/цвета на холсте не делят один <defs> и не
// "ловят" чужую анимацию/изменение при частичном ре-рендере.
function petalGradient(color){
  const id = 'pg' + Math.random().toString(36).slice(2,10);
  const light = lighten(color, 34);
  const mid = color;
  const edge = darken(color, 14);
  const defs = `<radialGradient id="${id}" cx="38%" cy="26%" r="82%"><stop offset="0%" stop-color="${light}"/><stop offset="60%" stop-color="${mid}"/><stop offset="100%" stop-color="${edge}"/></radialGradient>`;
  return {url:`url(#${id})`, defs};
}

function flowerHead(type, cx, cy, color, rot, scale){
  const dark = darken(color, 42);
  const light = lighten(color, 26);
  // общий радиальный градиент для этого экземпляра цветка — заменяет плоскую
  // заливку основного яруса лепестков, даёт объём (светлый "выступ" к центру,
  // затемнение к краю) вместо одноцветного пятна
  const pg = petalGradient(color);
  let g = '';
  // все фигуры лепестков рисуются вокруг локального (0,0) — это гарантирует, что
  // rotate/scale ниже вращают и масштабируют цветок ровно вокруг его собственного
  // центра, а не "сползают" к углу холста при scale < 1
  if(type==='rose'){
    // два яруса лепестков (крупный внешний + плотный внутренний) дают
    // характерную спиральную розетку розы вместо плоского "цветка-ромашки".
    // Размер выровнен с пионом (8.5/9.5 у ringA пиона ниже) — раньше внешний
    // ярус был 10/11, заметно крупнее соседей по букету. Лепестки — та же
    // rosePetalPath с неглубокой выемкой на кончике, но без переливающегося
    // перехода тона по кругу: на практике "тень" читалась лишней деталью,
    // а не объёмом, поэтому вернулись к обычному чередованию светлый/тёмный
    // через один — как у пиона/гвоздики/ромашки ниже, для единообразия.
    const outer = 8, inner = 5;
    for(let i=0;i<outer;i++){
      const a = (i/outer)*360;
      g += `<g transform="rotate(${a})"><path d="${rosePetalPath(8.5,9.5)}" fill="${i%2?pg.url:light}" stroke="${dark}" stroke-width=".5" transform="translate(0,-3)"/></g>`;
    }
    for(let i=0;i<inner;i++){
      const a = (i/inner)*360 + 18;
      g += `<g transform="rotate(${a})"><path d="${petalPath(5.5,6)}" fill="${pg.url}" stroke="${dark}" stroke-width=".45" transform="translate(0,-0.9)"/></g>`;
    }
    // Раньше центр был просто плоской точкой — тем же самым рецептом
    // (кольцо одинаковых лепестков-капель вокруг точки) рисовался и пион,
    // поэтому роза от пиона отличалась только цветом, а не силуэтом. У
    // настоящей розы характерный признак — не кольцо, а туго скрученный
    // бутон в центре. Тёмный кружок остаётся как подложка (гарантирует, что
    // между тремя лепестками сверху не будет видно фоновой дыры), а сами три
    // маленьких лепестка стоят под НЕравными углами (10°/125°/235°, а не
    // ровно через 120°) — именно нарушенная симметрия и читается как лёгкая
    // скрутка, при равных углах снова получилось бы правильное колесо.
    g += `<circle cx="0" cy="0" r="1.9" fill="${dark}"/>`;
    [10,125,235].forEach((a,i) => {
      g += `<g transform="rotate(${a})"><path d="${petalPath(3.8,4.2)}" fill="${i===1?light:pg.url}" stroke="${dark}" stroke-width=".35" transform="translate(0,-0.9)"/></g>`;
    });
    g += glint(-2, -6, -20, lighten(color,42));
  } else if(type==='peony'){
    // пышные два яруса — пион узнаётся именно по обилию рыхлых лепестков
    const ringA = 9, ringB = 7;
    for(let i=0;i<ringA;i++){
      const a = (i/ringA)*360;
      g += `<g transform="rotate(${a})"><path d="${petalPath(8.5,9.5)}" fill="${i%3===0?light:pg.url}" stroke="${dark}" stroke-width=".45" transform="translate(0,-5)"/></g>`;
    }
    for(let i=0;i<ringB;i++){
      const a = (i/ringB)*360 + 22;
      g += `<g transform="rotate(${a})"><path d="${petalPath(5.5,6.5)}" fill="${lighten(color,10)}" stroke="${dark}" stroke-width=".4" transform="translate(0,-1.5)"/></g>`;
    }
    // На настоящем пионе в центре видна жёлтая метёлка тычинок, а не более
    // тёмный оттенок лепестка (это раньше рисовалось тем же приёмом, что и
    // у розы/центр-точка) — фиксированный жёлто-золотой тон, независимый от
    // выбранного цвета лепестков, как у ромашки/подсолнуха: у настоящего
    // цветка тычинки жёлтые вне зависимости от цвета самих лепестков.
    g += `<circle cx="0" cy="0" r="1.6" fill="#F2C94C"/>`;
    for(let i=0;i<7;i++){
      const aa = (i/7)*Math.PI*2;
      g += `<circle cx="${Math.cos(aa)*1.9}" cy="${Math.sin(aa)*1.9}" r=".5" fill="#D9A441"/>`;
    }
    g += glint(-1.5, -8, -15, lighten(color,45));
  } else if(type==='tulip'){
    // Все остальные цветы рисуются "вид сверху, кольцо лепестков вокруг центра" —
    // для тюльпана это не работает: раскрытый сверху тюльпан превращается в
    // плоскую звезду, ничего общего с узнаваемым силуэтом. Поэтому тюльпан —
    // единственный, кто рисуется сбоку, закрытым бутоном. Перебрал несколько
    // неудачных вариантов: гладкий сплошной купол читался как яйцо/ягода; три
    // острых лепестка с большим разлётом расходились слишком широко и превращали
    // бутон в "трезубец"; узкий бутон с проблесками лепестков внутри контура —
    // снова гладкое яйцо, просто в полоску. Рабочий вариант — те же острые
    // лепестки-"слёзы", что и во втором варианте, но с гораздо меньшим углом
    // разлёта и большим нахлёстом: кончики остаются близко друг к другу
    // (узнаваемые три острия), а не расходятся в стороны.
    g += `<g transform="translate(-2.5,4) rotate(-13)"><path d="${petalPath(16,10)}" fill="${darken(color,10)}" stroke="${dark}" stroke-width=".5"/></g>`;
    g += `<g transform="translate(2.5,4) rotate(13)"><path d="${petalPath(16,10)}" fill="${darken(color,10)}" stroke="${dark}" stroke-width=".5"/></g>`;
    g += `<g transform="translate(0,4)"><path d="${petalPath(18,11)}" fill="${pg.url}" stroke="${dark}" stroke-width=".55"/></g>`;
    // тонкая складка по центру переднего лепестка — читается как настоящий сгиб бутона
    g += `<path d="M0,-2 C-1.5,-10 -1,-17 0,-22" stroke="${dark}" stroke-width=".5" opacity=".3" fill="none"/>`;
    g += glint(-3, -13, -12, lighten(color,48));
  } else if(type==='daisy'){
    // узкие лепестки-слёзы вместо ровных эллипсов — кончики теперь мягко заострены
    const count = 12;
    for(let i=0;i<count;i++){
      const a = (i/count)*360;
      g += `<g transform="rotate(${a})"><path d="${petalPath(10.5,4.2)}" fill="${pg.url}" stroke="${dark}" stroke-width=".35" transform="translate(0,-2.5)"/></g>`;
    }
    g += `<circle cx="0" cy="0" r="5.3" fill="#D9A441"/>`;
    for(let i=0;i<8;i++){
      const a = (i/8)*Math.PI*2;
      g += `<circle cx="${Math.cos(a)*2.7}" cy="${Math.sin(a)*2.7}" r=".55" fill="#8A5E22" opacity=".55"/>`;
    }
  } else if(type==='carnation'){
    // два яруса лепестков с мягкой волнистой бахромой — цветок стал полнее и
    // менее "колючим", чем раньше
    const outer=12, inner=8;
    for(let i=0;i<outer;i++){
      const a = (i/outer)*360;
      g += `<g transform="rotate(${a})"><path d="${fringedPetal(8,6)}" fill="${i%2?pg.url:light}" stroke="${dark}" stroke-width=".35" transform="translate(0,-2.5)"/></g>`;
    }
    for(let i=0;i<inner;i++){
      const a = (i/inner)*360 + 20;
      g += `<g transform="rotate(${a})"><path d="${fringedPetal(5.5,4.5)}" fill="${pg.url}" stroke="${dark}" stroke-width=".3" transform="translate(0,-0.5)"/></g>`;
    }
    g += `<circle cx="0" cy="0" r="2" fill="${dark}"/>`;
  } else if(type==='orchid'){
    // Раньше 5 одинаковых лепестков через равные 72° + два крупных
    // симметричных кружка-крапинки на губе визуально читались как мордочка
    // (два "глаза" над "подбородком") — классическая парейдолия, а не
    // орхидея. Настоящая орхидея (фаленопсис) устроена зеркально, а не по
    // кругу: один верхний чашелистик, два широких боковых лепестка примерно
    // на уровне центра, два узких нижних чашелистика — плюс губа снизу.
    // Верхний чашелистик
    g += `<g transform="rotate(0)"><path d="${petalPath(8,5.5)}" fill="${light}" stroke="${dark}" stroke-width=".45" transform="translate(0,-2)"/></g>`;
    // Два широких боковых лепестка, зеркально — у настоящего фаленопсиса это
    // самая заметная деталь всего цветка: не вытянутая капля, а почти круглые
    // "крылья" (ширина больше длины), доминирующие над остальными частями.
    [-1,1].forEach(s => {
      g += `<g transform="rotate(${s*58})"><path d="${petalPath(7.5,10)}" fill="${pg.url}" stroke="${dark}" stroke-width=".45" transform="translate(0,-2.2)"/></g>`;
    });
    // Два узких нижних чашелистика, зеркально
    [-1,1].forEach(s => {
      g += `<g transform="rotate(${s*132})"><path d="${petalPath(8,5)}" fill="${pg.url}" stroke="${dark}" stroke-width=".4" transform="translate(0,-1.8)"/></g>`;
    });
    // Губа (лабеллум) — вытянута вниз, с небольшим острым выступом вместо
    // гладкого блина, и только ОДНА небольшая асимметричная крапинка вместо
    // пары "глаз" — этого достаточно, чтобы разрушить эффект лица
    g += `<path d="M -4.5 3.5 C -5 7 -2 9.5 0 9.8 C 2 9.5 5 7 4.5 3.5 C 4.5 1.2 2.2 -0.8 0 -0.6 C -2.2 -0.8 -4.5 1.2 -4.5 3.5 Z" fill="${lighten(color,16)}" stroke="${dark}" stroke-width=".5"/>`;
    g += `<circle cx="1.1" cy="4.6" r=".55" fill="${darken(color,20)}" opacity=".55"/>`;
    g += `<circle cx="0" cy="0" r="1.6" fill="${dark}"/>`;
  } else if(type==='sunflower'){
    // лепестки-слёзы вместо ромбов + спиральная (золотой угол) текстура семечек
    // в середине — та же природная закономерность, что и в общей раскладке букета
    const count=13;
    for(let i=0;i<count;i++){
      const a = (i/count)*360;
      g += `<g transform="rotate(${a})"><path d="${petalPath(9,4.6)}" fill="${pg.url}" stroke="${dark}" stroke-width=".35" transform="translate(0,-4.5)"/></g>`;
    }
    g += `<circle cx="0" cy="0" r="6.8" fill="#6B4A2A"/>`;
    const GOLDEN = 137.508*Math.PI/180;
    for(let i=0;i<16;i++){
      const rr = Math.sqrt((i+0.5)/16)*5.7;
      const aa = i*GOLDEN;
      g += `<circle cx="${Math.cos(aa)*rr}" cy="${Math.sin(aa)*rr}" r=".55" fill="#4B2E3D" opacity=".45"/>`;
    }
  } else if(type==='lily'){
    // 6 широких острых лепестков в форме звезды (не плотная розетка, как у
    // розы/пиона) + тонкие изогнутые тычинки с продолговатым пыльником —
    // именно тычинки на виду и делают силуэт узнаваемо лилией, а не просто
    // крупным цветком с большими лепестками.
    const count = 6;
    for(let i=0;i<count;i++){
      const a = (i/count)*360;
      g += `<g transform="rotate(${a})"><path d="${petalPath(11,6)}" fill="${i%2?pg.url:light}" stroke="${dark}" stroke-width=".5" transform="translate(0,-3)"/></g>`;
    }
    // Пыльник — фиксированный тёпло-коричневый тон вне зависимости от цвета
    // лепестков, тот же приём, что и у жёлтой серединки пиона/ромашки: у
    // настоящей лилии пыльца именно такого тона почти всегда.
    for(let i=0;i<6;i++){
      const a = (i/6)*360 + 30, rad = a*Math.PI/180;
      const x2 = Math.sin(rad)*5.5, y2 = -Math.cos(rad)*5.5 - 1;
      g += `<path d="M0,-0.5 L${x2},${y2}" stroke="${dark}" stroke-width=".45" opacity=".7"/><ellipse cx="${x2}" cy="${y2}" rx="1" ry="1.6" fill="#8A5E22" transform="rotate(${a} ${x2} ${y2})"/>`;
    }
    g += `<circle cx="0" cy="0" r="1.3" fill="${dark}"/>`;
    g += glint(-2, -7, -18, lighten(color,45));
  } else if(type==='hydrangea'){
    // Не один цветок, а плотный шар из мелких 4-лепестковых соцветий —
    // единственный тип в наборе, устроенный так на самом деле (не
    // художественное упрощение). Раскладываем ~7 мини-цветков золотым углом
    // внутри общего радиуса головки, каждый — просто 4 лепестка-капли вокруг
    // своей точки, без общего центра на весь цветок.
    // Больше соцветий, каждое чуть крупнее и плотнее посажено (первая
    // проба на 7 мелких давала слишком дырявый, "колючий" силуэт вместо
    // плотного шара — у настоящей гортензии соцветия перекрывают друг
    // друга почти без просветов между ними).
    const florets = 11, GOLD = 137.508*Math.PI/180;
    for(let i=0;i<florets;i++){
      const rr = Math.sqrt((i+0.3)/florets)*6.4;
      const aa = i*GOLD;
      const fx = Math.cos(aa)*rr, fy = Math.sin(aa)*rr*0.92;
      const fc = i%3===0 ? light : pg.url;
      [0,90,180,270].forEach(rot=>{
        g += `<g transform="translate(${fx} ${fy}) rotate(${rot})"><path d="${petalPath(3.1,3)}" fill="${fc}" stroke="${dark}" stroke-width=".3" transform="translate(0,-1.5)"/></g>`;
      });
      g += `<circle cx="${fx}" cy="${fy}" r=".55" fill="${darken(color,25)}" opacity=".6"/>`;
    }
  } else if(type==='lavender'){
    // Единственный "не радиальный" силуэт в наборе — колос из мелких
    // бутонов, сужающийся к острию, а не кольцо лепестков вокруг центра.
    // Рисуется вдоль вертикальной оси самого цветка (локальный -y — "вверх"
    // до общего rot букета), а не вокруг точки — иначе это была бы просто
    // ещё одна круглая головка другого цвета.
    const rows = 9;
    for(let i=0;i<rows;i++){
      const yy = -2 - i*1.9;
      const w = 2.6 * (1 - i/rows*0.65);
      const budColor = i%2 ? pg.url : light;
      g += `<ellipse cx="${-w*0.55}" cy="${yy}" rx="${w*0.42}" ry="1.3" fill="${budColor}" stroke="${dark}" stroke-width=".3" transform="rotate(-18 ${-w*0.55} ${yy})"/>`;
      g += `<ellipse cx="${w*0.55}" cy="${yy}" rx="${w*0.42}" ry="1.3" fill="${budColor}" stroke="${dark}" stroke-width=".3" transform="rotate(18 ${w*0.55} ${yy})"/>`;
    }
    g += `<path d="M0,2 L0,${-2-rows*1.9+2}" stroke="#6E8B5E" stroke-width="1" opacity=".55"/>`;
  } else if(type==='iris'){
    // 3 узких приподнятых лепестка ("стандарты") + 3 более широких и
    // длинных через один ("фолсы") — разница между двумя ярусами и даёт
    // узнаваемый силуэт ириса на плоской иконке, где буквальная 3D-обвислость
    // недостижима (тот же принцип, что различает внешний/внутренний ярус у
    // розы — размером и оттенком, не позой).
    for(let i=0;i<3;i++){
      const a = i*120;
      g += `<g transform="rotate(${a})"><path d="${petalPath(7,3.6)}" fill="${light}" stroke="${dark}" stroke-width=".4" transform="translate(0,-2.5)"/></g>`;
    }
    for(let i=0;i<3;i++){
      const a = i*120 + 60;
      g += `<g transform="rotate(${a})"><path d="${petalPath(8.5,6.5)}" fill="${pg.url}" stroke="${dark}" stroke-width=".5" transform="translate(0,-3.8)"/></g>`;
    }
    g += `<path d="M-1.6,-1 L0,-4.5 L1.6,-1 Z" fill="#F2C94C" opacity=".85"/>`;
    g += `<circle cx="0" cy="0" r="1.3" fill="${dark}"/>`;
  } else if(type==='mum'){
    // Хризантема-помпон: 3 яруса очень узких плотных лепестков без видимой
    // серединки — то, что отличает её и от ромашки (широкие редкие лепестки
    // + открытый центр), и от гвоздики (рюшевая бахрома, а не гладкий
    // узкий лепесток).
    [[10,9.2,2.6,0],[7.6,7.5,2.1,14],[5.2,6,1.6,7]].forEach(([n,len,w,off],layer)=>{
      for(let i=0;i<n;i++){
        const a = (i/n)*360 + off;
        const fc = layer===0 ? (i%2?pg.url:light) : pg.url;
        g += `<g transform="rotate(${a})"><path d="${petalPath(len,w)}" fill="${fc}" stroke="${dark}" stroke-width=".3" transform="translate(0,${-1-layer*0.6})"/></g>`;
      }
    });
    g += `<circle cx="0" cy="0" r="1.1" fill="${dark}" opacity=".6"/>`;
  }
  // translate → rotate → scale, в этом порядке: сначала ставим цветок на место стебля,
  // затем крутим и масштабируем строго вокруг этой самой точки — без сюрпризов рендера.
  // <defs> с градиентом кладём тут же, рядом с использующим его <g> — в SVG defs
  // не обязаны идти перед разметкой, которая на них ссылается.
  return `<defs>${pg.defs}</defs><g transform="translate(${cx} ${cy}) rotate(${rot}) scale(${scale})">${g}</g>`;
}

// Раньше здесь был "наполнитель" букета: мелкие листики и крапинки гипсофилы,
// раскиданные между цветами золотым углом, как и сами головы букета в
// buildBouquetSVG. Убран по фидбеку — при небольшом числе цветов (когда
// вокруг мало что может его "спрятать") расчётная точка часто попадала в
// пустой промежуток без цветка или стебля рядом, и листик/крапинка читались
// случайным, ничем не объяснённым фрагментом, а не частью букета.

// пара небольших листьев у горлышка вазы — лёгкий штрих зелени, который делает
// букет собранным, а не "цветы воткнули в вазу"
function leafSpray(cx, tieY, color){
  color = color || '#6E8B5E';
  const dark = darken(color, 30);
  const leaf = (x,y,angle,len) => {
    const w = len*0.36;
    return `<g transform="translate(${x} ${y}) rotate(${angle})"><path d="M0,0 C${-w},${-len*0.3} ${-w*0.9},${-len*0.75} 0,${-len} C${w*0.9},${-len*0.75} ${w},${-len*0.3} 0,0 Z" fill="${color}" stroke="${dark}" stroke-width=".5"/><path d="M0,-1 L0,${-len+2}" stroke="${dark}" stroke-width=".4" opacity=".5"/></g>`;
  };
  return leaf(cx-15, tieY-1, -58, 21) + leaf(cx+15, tieY-1, 58, 21) + leaf(cx-6, tieY-5, -16, 25) + leaf(cx+7, tieY-7, 14, 24);
}

function vaseSvg(type, cx, topY){
  const c = {A:{fill:'#C97B5A', dark:'#9B5738'}, B:{fill:'#DCEAEE', dark:'#6E98A2'}, C:{fill:'#DCC9A3', dark:'#B39B6D'}}[type] || {fill:'#C97B5A', dark:'#9B5738'};
  if(type==='A'){
    // мягкий блик слева и тень справа поверх глины — без них ваза читалась плоским пятном
    return `<path d="M ${cx-46} ${topY} C ${cx-52} ${topY+55} ${cx-38} ${topY+90} ${cx} ${topY+92} C ${cx+38} ${topY+90} ${cx+52} ${topY+55} ${cx+46} ${topY}
      L ${cx+38} ${topY-6} L ${cx-38} ${topY-6} Z" fill="${c.fill}" stroke="${c.dark}" stroke-width="1"/>
      <path d="M ${cx-30} ${topY+6} C ${cx-34} ${topY+40} ${cx-26} ${topY+70} ${cx-6} ${topY+82}" stroke="${lighten(c.fill,22)}" stroke-width="7" fill="none" opacity=".45" stroke-linecap="round"/>
      <path d="M ${cx+30} ${topY+10} C ${cx+34} ${topY+45} ${cx+22} ${topY+72} ${cx+8} ${topY+84}" stroke="${darken(c.fill,20)}" stroke-width="9" fill="none" opacity=".22" stroke-linecap="round"/>
      <ellipse cx="${cx}" cy="${topY-6}" rx="38" ry="8" fill="${lighten(c.fill,15)}" stroke="${c.dark}" stroke-width="1"/>
      <ellipse cx="${cx}" cy="${topY-6}" rx="29" ry="5" fill="${darken(c.fill,12)}" opacity=".3"/>`;
  }
  if(type==='B'){
    // Стеклянная — раньше была той же прямой трапецией, что и мраморная, только
    // бледнее, из-за чего на маленьком чипе обе читались одним пятном. Теперь
    // отдельный силуэт (мягкий "бочонок" вместо прямых граней) + более тёмный
    // холодный контур, чтобы ваза не растворялась в кремовом фоне, + заметный
    // тон "воды" у дна вместо почти прозрачного прежнего.
    return `<path d="M ${cx-32} ${topY} C ${cx-38} ${topY+22} ${cx-36} ${topY+70} ${cx-28} ${topY+92}
      L ${cx+28} ${topY+92} C ${cx+36} ${topY+70} ${cx+38} ${topY+22} ${cx+32} ${topY} Z" fill="${c.fill}" opacity=".62" stroke="${c.dark}" stroke-width="1.4"/>
      <path d="M ${cx-30} ${topY+62} C ${cx-32} ${topY+78} ${cx-30} ${topY+90} ${cx-26} ${topY+92} L ${cx+26} ${topY+92} C ${cx+30} ${topY+90} ${cx+32} ${topY+78} ${cx+30} ${topY+62} Z" fill="#8FC4D2" opacity=".42"/>
      <path d="M ${cx-22} ${topY+8} C ${cx-26} ${topY+35} ${cx-24} ${topY+65} ${cx-18} ${topY+82}" stroke="#FFFFFF" stroke-width="4" opacity=".6" stroke-linecap="round" fill="none"/>
      <path d="M ${cx+15} ${topY+14} C ${cx+13} ${topY+35} ${cx+14} ${topY+55} ${cx+11} ${topY+66}" stroke="#FFFFFF" stroke-width="2" opacity=".4" stroke-linecap="round" fill="none"/>
      <ellipse cx="${cx}" cy="${topY}" rx="32" ry="7" fill="${lighten(c.fill,12)}" opacity=".85" stroke="${c.dark}" stroke-width="1.4"/>
      <ellipse cx="${cx}" cy="${topY-1.3}" rx="32" ry="7" fill="none" stroke="#FFFFFF" stroke-width=".8" opacity=".5"/>`;
  }
  if(type==='D'){
    // мраморная — прямые грани урны + точёная нога-пьедестал (отличает силуэт
    // от стеклянной), два тона прожилок и более тёмный контур вместо прежнего
    // почти-в-цвет-заливки, который стирал вазу на светлом фоне
    return `<path d="M ${cx-40} ${topY} L ${cx-33} ${topY+80} L ${cx+33} ${topY+80} L ${cx+40} ${topY} Z" fill="#EDEBE4" stroke="#8C8578" stroke-width="1.3"/>
      <ellipse cx="${cx}" cy="${topY+82}" rx="30" ry="6" fill="#E2DED3" stroke="#8C8578" stroke-width="1.1"/>
      <rect x="${cx-22}" y="${topY+82}" width="44" height="9" rx="2" fill="#DED9CB" stroke="#8C8578" stroke-width="1.1"/>
      <path d="M ${cx-28} ${topY+12} Q ${cx-4} ${topY+38} ${cx+16} ${topY+64}" stroke="#9C9284" stroke-width="1.3" fill="none" opacity=".8"/>
      <path d="M ${cx+24} ${topY+8} Q ${cx+8} ${topY+45} ${cx-14} ${topY+76}" stroke="#B8B0A0" stroke-width="1.1" fill="none" opacity=".6"/>
      <path d="M ${cx-20} ${topY+8} L ${cx-14} ${topY+62}" stroke="#FFFFFF" stroke-width="3" opacity=".45" stroke-linecap="round"/>
      <ellipse cx="${cx}" cy="${topY}" rx="40" ry="8" fill="#F5F3ED" stroke="#8C8578" stroke-width="1.2"/>`;
  }
  if(type==='E'){
    // плетёная корзина — прежние полосы плетения были на opacity .28, то есть
    // почти невидимы, корзина читалась плоским коричневым трапецоидом. Теперь
    // у каждой полосы есть тень+блик (это и даёт эффект "внахлёст", как у
    // настоящего плетения), плюс вертикальные рёбра для перекрёстной фактуры.
    const basket = '#C99A5B', basketDark = '#7A5A2E', basketDeep = '#5E441F', basketLight = lighten('#C99A5B', 22);
    let weave = '';
    for(let i=0;i<7;i++){
      const yy = topY + 9 + i*11.5;
      const wRatio = 1 - (i/7)*0.12; // корзина чуть сужается книзу — полосы тоже короче
      weave += `<path d="M ${cx-39*wRatio} ${yy} Q ${cx} ${yy+3} ${cx+39*wRatio} ${yy}" fill="none" stroke="${basketDeep}" stroke-width="3.2" opacity=".42" stroke-linecap="round"/>`;
      weave += `<path d="M ${cx-39*wRatio} ${yy-2.4} Q ${cx} ${yy+.6} ${cx+39*wRatio} ${yy-2.4}" fill="none" stroke="${basketLight}" stroke-width="1.4" opacity=".55" stroke-linecap="round"/>`;
    }
    let ribs = '';
    for(let i=-2;i<=2;i++){
      const frac = i/2.4;
      ribs += `<path d="M ${cx+frac*36} ${topY+6} L ${cx+frac*27} ${topY+88}" stroke="${basketDark}" stroke-width="1" opacity=".16"/>`;
    }
    return `<path d="M ${cx-40} ${topY+2} L ${cx-30} ${topY+90} L ${cx+30} ${topY+90} L ${cx+40} ${topY+2} Z" fill="${basket}" stroke="${basketDark}" stroke-width="1.3"/>
      ${ribs}
      ${weave}
      <ellipse cx="${cx}" cy="${topY}" rx="42" ry="9" fill="${basketLight}" stroke="${basketDark}" stroke-width="1.5"/>
      <ellipse cx="${cx}" cy="${topY}" rx="42" ry="9" fill="none" stroke="${basketDeep}" stroke-width=".8" opacity=".5"/>`;
  }
  if(type==='F'){
    // Банка — в отличие от вазы B (сужающийся "бочонок"), у банки прямые
    // параллельные стенки и заметный рант крышки у горлышка — именно это
    // отличает mason jar от вазы, а не просто более бледный синий тон.
    const jar = '#DCEAEE', jarDark = '#6E98A2';
    return `<path d="M ${cx-30} ${topY+4} L ${cx-30} ${topY+86} L ${cx+30} ${topY+86} L ${cx+30} ${topY+4} Z" fill="${jar}" opacity=".55" stroke="${jarDark}" stroke-width="1.3"/>
      <path d="M ${cx-30} ${topY+58} L ${cx-30} ${topY+86} L ${cx+30} ${topY+86} L ${cx+30} ${topY+58} Z" fill="#8FC4D2" opacity=".4"/>
      <path d="M ${cx-20} ${topY+12} L ${cx-20} ${topY+78}" stroke="#FFFFFF" stroke-width="4" opacity=".55" stroke-linecap="round"/>
      <rect x="${cx-32}" y="${topY-8}" width="64" height="12" rx="2" fill="${lighten(jar,20)}" stroke="${jarDark}" stroke-width="1.2"/>
      <rect x="${cx-32}" y="${topY-3}" width="64" height="4" fill="${jarDark}" opacity=".25"/>
      <ellipse cx="${cx}" cy="${topY+4}" rx="30" ry="6" fill="${lighten(jar,12)}" opacity=".85" stroke="${jarDark}" stroke-width="1.2"/>`;
  }
  if(type==='G'){
    // Открытая коробка-упаковка (первая версия — запечатанный подарок с
    // плоской крышкой и бантом СВЕРХУ — не объясняла, откуда растут стебли:
    // они как будто протыкали крышку насквозь). Теперь как у всех остальных
    // ваз — настоящее "горлышко"-рант ровно на topY, куда физически входят
    // стебли (тот же приём, что у вазы B/банки F); лента с бантом обвивает
    // корпус НИЖЕ ранта, а не поверх него, поэтому больше не спорит взглядом
    // с местом, откуда растут цветы.
    const box = '#E7DCC8', boxDark = '#B9A87E', ribbon = '#C97B86', ribbonDark = '#9B4E5C';
    return `<rect x="${cx-40}" y="${topY+4}" width="80" height="58" rx="4" fill="${box}" stroke="${boxDark}" stroke-width="1.2"/>
      <rect x="${cx-6}" y="${topY+4}" width="12" height="58" fill="${ribbon}" opacity=".9"/>
      <rect x="${cx-40}" y="${topY+28}" width="80" height="12" fill="${ribbon}" opacity=".9"/>
      <path d="M ${cx-11} ${topY+9} C ${cx-20} ${topY-1} ${cx-2} ${topY-1} ${cx} ${topY+7} C ${cx+2} ${topY-1} ${cx+20} ${topY-1} ${cx+11} ${topY+9} Z" fill="${ribbon}" stroke="${ribbonDark}" stroke-width="1"/>
      <ellipse cx="${cx}" cy="${topY}" rx="40" ry="8" fill="${lighten(box,10)}" stroke="${boxDark}" stroke-width="1.3"/>
      <ellipse cx="${cx}" cy="${topY}" rx="30" ry="5" fill="${lighten(box,24)}" opacity=".75"/>`;
  }
  if(type==='H'){
    // Оцинкованное ведёрко — та же трапеция, что у глиняной вазы A, но
    // холодный металлический тон, горизонтальные рёбра (гофра) вместо
    // глиняного блика, и дугой ручка сверху — деталь, которой ни у одной
    // другой вазы нет.
    const tin = '#B9C0C4', tinDark = '#7C8489', tinLight = '#DCE2E4';
    return `<path d="M ${cx-34} ${topY+2} L ${cx-27} ${topY+82} L ${cx+27} ${topY+82} L ${cx+34} ${topY+2} Z" fill="${tin}" stroke="${tinDark}" stroke-width="1.2"/>
      <path d="M ${cx-31} ${topY+22} L ${cx+31} ${topY+22}" stroke="${tinDark}" stroke-width="1" opacity=".4"/>
      <path d="M ${cx-29.5} ${topY+42} L ${cx+29.5} ${topY+42}" stroke="${tinDark}" stroke-width="1" opacity=".4"/>
      <path d="M ${cx-28} ${topY+62} L ${cx+28} ${topY+62}" stroke="${tinDark}" stroke-width="1" opacity=".4"/>
      <path d="M ${cx-20} ${topY+8} C ${cx-16} ${topY-14} ${cx+16} ${topY-14} ${cx+20} ${topY+8}" fill="none" stroke="${tinDark}" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="${cx}" cy="${topY+2}" rx="34" ry="7" fill="${tinLight}" stroke="${tinDark}" stroke-width="1.2"/>`;
  }
  // крафтовая — складки бумаги и верхняя светлая полоса вместо ровного прямоугольника
  return `<rect x="${cx-38}" y="${topY-4}" width="76" height="88" rx="6" fill="${c.fill}" stroke="${c.dark}" stroke-width="1"/>
    <rect x="${cx-40}" y="${topY-16}" width="80" height="16" rx="4" fill="${lighten(c.fill,10)}" stroke="${c.dark}" stroke-width="1"/>
    <path d="M ${cx-40} ${topY+10} L ${cx+40} ${topY+6}" stroke="${c.dark}" stroke-width="1" opacity=".4"/>
    <path d="M ${cx-30} ${topY+20} L ${cx-30} ${topY+80}" stroke="${c.dark}" stroke-width="1" opacity=".18"/>
    <path d="M ${cx+8} ${topY+16} L ${cx+8} ${topY+78}" stroke="${c.dark}" stroke-width="1" opacity=".18"/>
    <path d="M ${cx-38} ${topY+4} L ${cx+38} ${topY+4}" stroke="${lighten(c.fill,18)}" stroke-width="2" opacity=".5"/>`;
}

function ribbonBow(cx, y, color){
  const dark = darken(color, 35);
  const lightc = lighten(color, 22);
  // хвостики ленты с V-образным вырезом на конце — узнаваемая деталь банта
  const tail = (dx) => `<path d="M ${cx} ${y} L ${cx+dx*4} ${y+22} L ${cx+dx*9} ${y+18} L ${cx+dx*6} ${y+24} L ${cx+dx*11} ${y+21}" fill="none" stroke="${dark}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/>`;
  // каждое "крыло" банта — не эллипс, а петля-безье, поэтому выглядит как ткань, а не леденец
  const wing = (dx) => `<path d="M ${cx} ${y} C ${cx+dx*4} ${y-11} ${cx+dx*18} ${y-11} ${cx+dx*16} ${y} C ${cx+dx*18} ${y+9} ${cx+dx*4} ${y+9} ${cx} ${y} Z" fill="${color}" stroke="${dark}" stroke-width="1"/>`;
  return `<g>
    ${tail(-1)}${tail(1)}
    ${wing(-1)}${wing(1)}
    <ellipse cx="${cx-9}" cy="${y-4}" rx="2.6" ry="1.4" fill="${lightc}" opacity=".55" transform="rotate(-25 ${cx-9} ${y-4})"/>
    <ellipse cx="${cx+9}" cy="${y-4}" rx="2.6" ry="1.4" fill="${lightc}" opacity=".55" transform="rotate(25 ${cx+9} ${y-4})"/>
    <circle cx="${cx}" cy="${y}" r="5.5" fill="${dark}"/>
    <circle cx="${cx}" cy="${y}" r="5.5" fill="none" stroke="${darken(color,50)}" stroke-width=".6"/>
  </g>`;
}

// Подвеска на ленте — необязательный аксессуар (state.charm). Не пустое
// украшение: форма и цвет берутся от самого повода (та же логика, что и у
// иконок в шаге "Повод", см. OCCASION_ICON) — сердце для "Любви", звезда
// для дня рождения и т.д., так что подвеска что-то значит, а не просто висит.
const CHARM_SHAPE = {
  love:'heart', foryou:'heart',
  birthday:'star', congrats:'star',
  thanks:'gift', sorry:'leaf', justbecause:'leaf'
};
function bouquetCharmSvg(cx, y, occasionId){
  const occ = occasionById(occasionId);
  const shape = CHARM_SHAPE[occ.id] || 'heart';
  const color = occ.color, dark = darken(color, 30);
  const stringColor = '#8F6B36';
  // Металлическое колечко-крепление — тёплое золото, независимо от цвета
  // самой подвески (как у настоящей бижутерии, где эмаль/камень одного
  // цвета, а оправа/колечко — металл). Без этого штриха подвеска просто
  // "прилеплена" к нитке, а не подвешена, как физический предмет.
  const ringDark = '#8A6423';
  // Тот же радиальный градиент, что и у лепестков цветов (petalGradient) —
  // светлый блик со сдвигом к одному краю вместо плоской заливки, это и
  // отличает объёмный предмет от силуэта-стикера.
  const pg = petalGradient(color);
  const filterId = 'charmShadow' + Math.random().toString(36).slice(2,8);
  const tx = cx + 15, ty = y + 17; // чуть вбок и ниже узла, как будто подвязана отдельной нитью поверх хвостиков ленты
  const highlight = `<ellipse cx="-2.2" cy="-2.4" rx="1.5" ry=".8" fill="#FFFFFF" opacity=".5" transform="rotate(-25)"/>`;
  let body = '';
  if(shape==='heart'){
    body = `<path d="M0,7 C-8,0 -7,-8 0,-3 C7,-8 8,0 0,7 Z" fill="${pg.url}" stroke="${dark}" stroke-width="1"/>${highlight}`;
  } else if(shape==='star'){
    const pts = [];
    for(let i=0;i<5;i++){
      const a1 = -Math.PI/2 + i*(2*Math.PI/5);
      const a2 = a1 + Math.PI/5;
      pts.push(`${(7*Math.cos(a1)).toFixed(1)},${(7*Math.sin(a1)).toFixed(1)}`);
      pts.push(`${(2.8*Math.cos(a2)).toFixed(1)},${(2.8*Math.sin(a2)).toFixed(1)}`);
    }
    body = `<polygon points="${pts.join(' ')}" fill="${pg.url}" stroke="${dark}" stroke-width="1"/>${highlight}`;
  } else if(shape==='gift'){
    body = `<rect x="-6" y="-5" width="12" height="10" rx="1.5" fill="${pg.url}" stroke="${dark}" stroke-width="1"/><rect x="-1" y="-5" width="2" height="10" fill="${dark}" opacity=".7"/><rect x="-6" y="-1.5" width="12" height="2" fill="${dark}" opacity=".7"/><ellipse cx="-3.2" cy="-3" rx="1.3" ry=".8" fill="#FFFFFF" opacity=".4"/>`;
  } else { // leaf
    body = `<path d="M0,7 C-6,4 -6,-4 0,-7 C6,-4 6,4 0,7 Z" fill="${pg.url}" stroke="${dark}" stroke-width="1"/><path d="M0,6 L0,-6" stroke="${dark}" stroke-width=".5" opacity=".5"/>${highlight}`;
  }
  return `<defs>
    ${pg.defs}
    <filter id="${filterId}" x="-80%" y="-80%" width="260%" height="260%">
      <feDropShadow dx="0" dy="1" stdDeviation="1" flood-color="#2F3B2A" flood-opacity="0.35"/>
    </filter>
  </defs>
  <g>
    <path d="M ${cx+2} ${y+3} Q ${cx+10} ${y+10} ${tx} ${ty-15}" stroke="${stringColor}" stroke-width=".9" fill="none" opacity=".8"/>
    <g transform="translate(${tx} ${ty}) rotate(18)" filter="url(#${filterId})">
      <ellipse cx="0" cy="-11" rx="2.6" ry="3.4" fill="none" stroke="${ringDark}" stroke-width="1.1"/>
      ${body}
    </g>
  </g>`;
}

function buildBouquetSVG(cfg, size){
  size = size || 300;
  const cx = size/2;
  const vaseTopY = size*0.62;
  const tieY = vaseTopY - 4; // все стебли сходятся в одну точку у горлышка — как перевязанный букет
  // Ваза (vaseSvg) рисуется в фиксированных пиксельных смещениях от cx/topY,
  // не зависящих от size — на холсте ~300 (родной масштаб) это ровно то, под
  // что она нарисована, но на маленьком холсте (миниатюры сада, превью вазы
  // при сборке "всей компанией" — оба сейчас на 150) та же самая по размеру
  // ваза съедает почти весь холст и выглядит непропорционально огромной
  // рядом с честно уменьшенным куполом цветов. vaseScale стягивает вазу (и
  // её тень) к её же горлышку — единственной точке, где она должна остаться
  // на месте, ведь именно туда сходятся стебли. При size=300 и крупнее
  // scale=1 — ничего не меняется для уже работающих мест (просмотр открытки,
  // карточки на главной).
  const vaseScale = Math.min(1, size/300);

  const flowerEntries = Object.entries(cfg.flowers).filter(([,v])=>v.count>0);
  const heads = [];
  flowerEntries.forEach(([type, v])=>{
    for(let i=0;i<v.count;i++){
      heads.push({type, color:v.color});
    }
  });
  const n = heads.length;

  // купол букета: радиус растёт с количеством цветов, но всегда остаётся внутри холста.
  // Меньше прежнего — чем плотнее радиус, тем сильнее головки цветов
  // перекрывают друг друга и тем "пышнее" читается купол; широкий радиус
  // наоборот раскидывает цветы редкой россыпью с пустотами между ними.
  const domeR = n>0 ? Math.min(size*0.27, size*0.085 + Math.sqrt(n)*7.2) : 0;
  // купол подтянут ближе к вазе, но не вплотную — при большом числе цветов
  // нужен запас по высоте, иначе плотный купол ложится прямо на горлышко.
  // 0.30 (выше = ближе к верху холста): раньше было 0.33 — букет "на ногах",
  // между вазой и головками торчал заметный кусок голого стебля. 0.30 опускает
  // купол ближе к вазе, стебля видно меньше, читается как перевязанный букет.
  // При максимуме (7 типов×5=35 головок, самый большой купол) сверху всё ещё
  // ~24px запаса — без обрезки по верхнему краю холста.
  const domeCenterY = vaseTopY - size*0.30;

  const GOLDEN = 137.508 * Math.PI/180;
  const pts = heads.map((h,i)=>{
    // золотой угол раскладывает точки плотным равномерным кругом, а не рядом в линию —
    // именно так растения/бутоны укладываются в реальном собранном букете.
    // степень 0.62 (а не 0.5) стягивает точки чуть ближе к центру, чтобы бутоны
    // перекрывались и слипались в единую массу, а не просто стояли рядом
    const r = n>1 ? domeR*Math.pow((i+0.5)/n, 0.62) : 0;
    const a = i*GOLDEN;
    const x = cx + r*Math.cos(a);
    // 0.85, а не почти круглые 1.0 — купол чуть приплюснут по вертикали,
    // читается как букет, а не шар, но раньше (0.7) был слишком плоским и
    // широким: при плотной посадке цветы почти не давали высоты, только ширину
    const y = domeCenterY + r*Math.sin(a)*0.85;
    const scale = 1 - (r/(domeR||1))*0.18; // дальние бутоны чуть мельче — эффект глубины
    return {type:h.type, color:h.color, x, y, r, scale};
  });

  let stemsSvg = '', headsSvg = '';

  // стебли рисуем от дальних к ближним, все — из одной точки завязки ленты.
  // конец стебля — это сама точка центра цветка (не ниже неё), поэтому головка
  // цветка (рисуется поверх) всегда полностью скрывает стык, при любом масштабе бутона
  pts.slice().sort((a,b)=>b.r-a.r).forEach(p=>{
    const bow = (p.x-cx)*0.4;
    stemsSvg += `<path d="${stemPath(cx, tieY, p.x, p.y, bow)}" fill="none" stroke="#5C7457" stroke-width="1.6" opacity=".85"/>`;
  });

  // головки цветов — от дальних (верх купола) к ближним (низ купола), чтобы передние перекрывали задние
  pts.slice().sort((a,b)=>a.y-b.y).forEach(p=>{
    const rot = (p.x-cx)*0.3;
    // ×1.35 — головки цветов были слишком мелкими относительно вазы и
    // "терялись" в композиции; крупнее и плотнее сидящие друг к другу
    // головки — то, что отличает настоящий букет от пары воткнутых бутонов
    headsSvg += flowerHead(p.type, p.x, p.y, p.color, rot, Math.max(0.78, p.scale) * 1.35);
  });

  // Масштабируем вазу вокруг её собственного горлышка (cx, vaseTopY) — та же
  // точка, где заканчиваются стебли, поэтому даже сильно уменьшенная ваза
  // остаётся "надетой" на букет, а не съезжает и не повисает в воздухе.
  const vaseRaw = vaseSvg(cfg.vase, cx, vaseTopY);
  const vase = vaseScale === 1 ? vaseRaw
    : `<g transform="translate(${cx} ${vaseTopY}) scale(${vaseScale}) translate(${-cx} ${-vaseTopY})">${vaseRaw}</g>`;
  const leaves = n > 0 ? leafSpray(cx, tieY) : '';
  const bow = ribbonBow(cx, vaseTopY-2, cfg.ribbon);
  const charm = cfg.charm ? bouquetCharmSvg(cx, vaseTopY-2, cfg.occasion) : '';
  // мягкая тень под вазой — без неё композиция выглядела "приклеенной" к верху холста.
  // Смещение и радиусы тоже завязаны на полноразмерную вазу — уменьшаем вместе с ней.
  const shadow = `<ellipse cx="${cx}" cy="${vaseTopY+94*vaseScale}" rx="${46*vaseScale}" ry="${7*vaseScale}" fill="#000000" opacity=".08"/>`;
  // Мягкая тень под каждой головкой цветка — раньше светлые/кремовые лепестки
  // (белая ромашка/гвоздика и т.п.) визуально сливались с фоном карточки,
  // у которой похожий тёплый кремовый тон. Тень даёт край независимо от того,
  // насколько светлый выбран цвет — работает для любого оттенка, а не только
  // для конкретных "проблемных" цветов.
  const headsFilterId = 'bqShadow' + Math.random().toString(36).slice(2,8);
  // Высота холста и была ×1.15 от ширины — сама композиция (купол цветов +
  // ваза + тень) заканчивается заметно раньше низа при любой вазе (тень —
  // самая нижняя точка — это vaseTopY+101, у самой высокой вазы всего
  // vaseTopY+95), так что снизу оставался ~17% пустого холста. ×1.03 —
  // с запасом под тень, но без лишнего воздуха, из-за которого букет в
  // карточке предпросмотра выглядел мельче и пустее, чем плотная левая колонка.
  return `<svg viewBox="0 0 ${size} ${size*1.03}" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;" role="img" aria-label="${t('Букет цветов')}">
    <defs>
      <filter id="${headsFilterId}" x="-60%" y="-60%" width="220%" height="220%">
        <feDropShadow dx="0" dy="1" stdDeviation="1.6" flood-color="#2F3B2A" flood-opacity="0.4"/>
      </filter>
    </defs>
    ${shadow}
    ${stemsSvg}
    <g filter="url(#${headsFilterId})">${headsSvg}</g>
    ${vase}
    ${leaves}
    ${bow}
    ${charm}
  </svg>`;
}

// Иллюстрация для пустого "Мои открытки" — та же нарисованная от руки ваза
// (vaseSvg), что и в настоящих букетах, но НЕ через buildBouquetSVG: та
// функция замешивает вазу/стебель/тень в холст, подогнанный под её
// НЕЙТИВНЫЙ масштаб (~size 280-360, как используется по всему сайту) —
// прямой вызов с маленьким size пропорции ломает: у вазы и тени фиксированные
// пиксельные смещения от topY/cx, не зависящие от size, и при уменьшенном
// холсте они вылезают за пределы viewBox и обрезаются (так и было до
// исправления — ваза "не влезала"). Тут своя, отдельная композиция с
// заведомо согласованными координатами.
// После пары неудачных попыток анимации (увядающий/расцветающий букет —
// см. историю) решили не усложнять: просто пустой горшок, без цветов и
// анимации — сам по себе читается как "добавьте сюда открытку".
function emptyVaseSvg(){
  const cx = 85, vaseTopY = 140, tieY = vaseTopY - 2;
  const bow = ribbonBow(cx, tieY, '#C97B86');
  const vase = vaseSvg('A', cx, vaseTopY);
  const shadow = `<ellipse cx="${cx}" cy="${vaseTopY+94}" rx="46" ry="7" fill="#000000" opacity=".08"/>`;
  return `<svg viewBox="0 0 170 240" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;" aria-hidden="true">
    ${shadow}
    ${vase}
    ${bow}
  </svg>`;
}

/* ====================== WEB AUDIO CHIME ====================== */

// Три коротких сгенерированных мелодии (без аудиофайлов, только осциллятор Web
// Audio) — раньше был один жёстко зашитый перезвон, теперь выбор влияет и на
// набор нот, и на темп/тип волны, чтобы мелодии звучали заметно по-разному.
const MELODIES = [
  {id:'chime', label:{ru:'Перезвон',en:'Chime'}, notes:[523.25,659.25,783.99,1046.5], wave:'sine', step:0.18},
  {id:'bells', label:{ru:'Колокольчики',en:'Bells'}, notes:[659.25,987.77,783.99,1318.51], wave:'triangle', step:0.14},
  {id:'harp', label:{ru:'Арфа',en:'Harp'}, notes:[392.00,493.88,587.33,698.46,880.00], wave:'sine', step:0.11}
];
function melodyById(id){ return MELODIES.find(m=>m.id===id) || MELODIES[0]; }

// "Почерк" текста пожелания — раньше был всегда один и тот же Fraunces,
// теперь выбор из трёх начертаний. scale — Caveat (рукописный) визуально
// мельче засечного шрифта при том же номинальном размере (у него нет
// засечек/капительной высоты serif), поэтому крупнее компенсируем через em,
// относительно того размера, что уже задан в каждом конкретном месте
// (textarea/превью/сама открытка у получателя — три разных базовых размера).
const MESSAGE_FONTS = [
  {id:'serif', label:{ru:'Курсив',en:'Cursive'}, css:"'Fraunces',serif"},
  {id:'hand',  label:{ru:'От руки',en:'Handwritten'}, css:"'Caveat',cursive", scale:1.35},
  {id:'sans',  label:{ru:'Обычный',en:'Plain'}, css:"'Inter',sans-serif"}
];
function messageFontById(id){ return MESSAGE_FONTS.find(f=>f.id===id) || MESSAGE_FONTS[0]; }
// Инлайновая строка стиля, а не CSS-класс — так же, как остальной сайт
// повсюду вставляет вычисленные на лету значения прямо в разметку (цвет
// ленты, фон сцены и т.д.), вместо того чтобы заводить под каждую комбинацию
// отдельный класс. Используется в трёх разных местах с разным базовым
// размером текста (textarea конструктора, живой предпросмотр, сама открытка
// у получателя) — em у "От руки" масштабируется от размера каждого из них.
function messageFontStyleAttr(id){
  const f = messageFontById(id);
  return `font-family:${f.css};${f.scale?` font-size:${f.scale}em;`:''}`;
}

function playChime(melodyId){
  try{
    const melody = melodyById(melodyId);
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    const notes = melody.notes;
    notes.forEach((f,i)=>{
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type=melody.wave; o.frequency.value=f;
      o.connect(g); g.connect(ctx.destination);
      const t0 = ctx.currentTime + i*melody.step;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.09, t0+0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t0+1.1);
      o.start(t0); o.stop(t0+1.2);
    });
  }catch(e){}
}

/* ====================== A11Y HELPER ====================== */

// Общий обработчик для div-based "кнопок" (chip, swatch, bg-chip и т.п.):
// активирует элемент по Enter/Space так же, как клик мышью, и не даёт
// странице проскроллиться от пробела. Используется вместе с
// tabindex="0" role="button" на самом элементе.
function activateOnKey(event){
  if(event.key==='Enter' || event.key===' '){
    event.preventDefault();
    event.currentTarget.click();
  }
}
window.activateOnKey = activateOnKey;

// Плавное появление секций при скролле (.reveal — целиком, .reveal-stagger —
// его прямые дети по очереди, см. CSS) — вызывается в конце renderHome/
// renderCreator, после того как соответствующая разметка уже вставлена в DOM.
// Разово на элемент: как только показался — снимаем с наблюдения, повторный
// скролл вверх/вниз не должен ни прятать, ни переигрывать анимацию заново.
// Без IntersectionObserver (совсем старый браузер) или при
// prefers-reduced-motion — просто сразу показываем всё, без анимации.
function initScrollReveal(){
  const els = document.querySelectorAll('.reveal, .reveal-stagger');
  if(!els.length) return;
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduceMotion || !('IntersectionObserver' in window)){
    els.forEach(el => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if(entry.isIntersecting){
        entry.target.classList.add('in');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -60px 0px' });
  els.forEach(el => io.observe(el));
}

/* ====================== RENDER: CREATOR ====================== */

function occasionById(id){ return OCCASIONS.find(o=>o.id===id) || OCCASIONS[0]; }

// Русское склонение по числу — открытка/открытки/открыток. Ниже порога
// показа (CARD_COUNT_DISPLAY_THRESHOLD) счётчик и не запрашивается настолько
// точно, что там всегда 50+, но склонение всё равно нужно (51 — "открытка",
// 52 — "открытки", 55 — "открыток"), не одна фиксированная форма.
function pluralizeRu(n, one, few, many){
  const mod10 = n % 10, mod100 = n % 100;
  if(mod10===1 && mod100!==11) return one;
  if(mod10>=2 && mod10<=4 && (mod100<10 || mod100>=20)) return few;
  return many;
}
// Ниже этого числа счётчик на главной вообще не показываем — маленькое
// честное число ("создано 3 открытки") подрывает доверие сильнее, чем его
// отсутствие. Гостевые открытки раньше не считались вообще, так что счётчик
// стартует с нуля по факту введения этой фичи, а не подделывает прошлое.
const CARD_COUNT_DISPLAY_THRESHOLD = 50;
async function fetchHeroCardCount(){
  const el = document.getElementById('heroCardCount');
  if(!el) return;
  try{
    const res = await fetch('/api/stats');
    const json = await res.json();
    const n = json.cardsCreated || 0;
    if(n < CARD_COUNT_DISPLAY_THRESHOLD) return;
    const count = n.toLocaleString(uiLang==='ru'?'ru-RU':'en-US');
    const word = uiLang==='ru' ? pluralizeRu(n, 'открытка', 'открытки', 'открыток') : (n===1?'card':'cards');
    el.textContent = uiLang==='ru' ? `Уже создано ${count} ${word}` : `${count} ${word} created so far`;
  }catch(e){ /* тихо игнорируем — не критичная часть страницы */ }
}
// "Пинг" при успешном создании открытки — и гостевой, и сохранённой за
// аккаунтом (см. saveAndShare) — не блокирует основной поток и не важен,
// если не удался: это просто витринная цифра, а не часть сохранения открытки.
// Вместе с пингом уходит только id выбранного фона — по нему админка считает,
// какие фоны люди берут (гостевые открытки живут лишь в ссылке, иначе их не
// увидеть). Ни текста, ни получателя в пинге нет; сервер принимает id только
// из своего белого списка.
function pingCardCreated(){
  fetch('/api/stats/card-created', {
    method:'POST',
    headers:{ 'Content-Type':'application/json' },
    body: JSON.stringify({ background: state.background, recipe: cardRecipeForStats() })
  }).catch(()=>{});
}
// "Рецепт" открытки для статистики в админке (что люди выбирают): только id и
// числа — без текста пожелания, имён и адресатов. Сервер всё равно пропускает
// через белые списки (server/cardOptions.js) и бросает любое другое значение.
function cardRecipeForStats(){
  const flowers = {};
  Object.keys(state.flowers).forEach(t => { flowers[t] = { count: state.flowers[t].count }; });
  return {
    occasion: state.occasion, vase: state.vase, envelope: state.envelope, background: state.background,
    messageFont: state.messageFont, music: !!state.music, melody: state.melody, ribbon: state.ribbon,
    flowers, charm: !!state.charm, snow: !!(snowAllowed(state.occasion) && state.snow),
    reveal: !!(state.revealEnabled && state.revealDate)
  };
}
// Анонимный счётчик действий (какие шаги конструктора открывают, чем делятся,
// что делает получатель) — см. server/cardOptions.js (EVENTS) и раздел "Audience
// & actions" в админке. Не блокирует и не ломает сайт, если не удалось.
function trackEvent(name, value){
  try{
    fetch('/api/stats/event', {
      method:'POST',
      headers:{ 'Content-Type':'application/json' },
      body: JSON.stringify({ name, value }),
      keepalive: true
    }).catch(()=>{});
  }catch(e){ /* статистика не должна ломать сайт */ }
}

/* ====================== ГОТОВЫЕ ПРИМЕРЫ ======================
   Набор готовых сочетаний повод+ваза+цветы+лента для витрины на главной
   (renderHome) — по образцу открыточных/инвайт-сервисов (Evite, Punchbowl
   и т.п.), где на входе показывают готовые образцы, а не пустую форму.
   to/from/text — только для показа на самой карточке (иллюстрация готовой
   открытки), в состояние конструктора не попадают: applyExample трогает
   только визуальную часть (ваза/цветы/лента/конверт/фон), а имена и текст
   послания человек всегда пишет сам — переносить туда чужие "Насти/Максим"
   было бы странно.

   Палитра каждой карточки подобрана как единая история — лента и хотя бы
   один из цветов совпадают (или явно перекликаются) с цветом самого повода
   (occ.color здесь не меняем — это цвет ленты-заголовка), а не собраны "для
   разнообразия": разномастный букет на несочетающейся ленте выглядит
   случайным, а не витриной сервиса. 'love' — "якорь" ряда (см. featured в
   homeExampleCardHtml), крупнее остальных и почти без наклона; фон нарочно
   светлый (blush), а не тёмный — раньше стояла "Ночь", но тёмная карточка
   слишком выбивалась из общего светлого ряда, а не просто выделялась. */
// featured — крупная "якорная" карточка ряда (см. homeExampleCardHtml). tilt/
// lift подобраны вручную, а не формулой — небольшая волна вверх-вниз ±10px
// (не лестница по нарастающей: та тянула бы взгляд по диагонали вниз, а не
// читалась как веер) плюс чередующийся наклон, по образцу карточек на
// витрине Papier/Minted.
// to/from — у каждой карточки своя пара имён (не одна и та же на всех):
// одинаковые "Насти"/"Дениса" на всех 6 карточках подряд читались не как
// витрина разных готовых открыток, а как одна и та же переписка, скопированная
// шесть раз. Имена подобраны так, чтобы легко и однозначно склонялись
// ("для Софьи", "от Ивана" — без "Артёма"-подобных на слух спорных форм).
// textOverride — у 'thanks'/'congrats'/'sorry' стандартный occ.placeholder
// написан в нейтральной форме "знал(а)"/"заслужил(а)" (в самом конструкторе
// пол получателя не известен заранее). Здесь получатель у каждой из этих
// карточек — конкретное имя, поэтому нейтральную форму меняем на прямую (и
// у 'justbecause' совпадающую по роду с ЕЁ конкретным именем отправителя,
// см. "подумал" ниже) — иначе скобки откровенно читаются как незаполненный
// шаблон. Меняя to/from у thanks/congrats/sorry/justbecause — проверьте,
// что род нового имени всё ещё совпадает с родом глагола в русском
// textOverride (у английского такой проблемы нет — "you" рода не имеет).
// ru/en у to/from — НЕ транслитерации друг друга, а два независимых набора
// имён: сайт рассчитан прежде всего на зарубежную аудиторию, и для en-версии
// нужны имена, которые для неё звучат нейтрально-своими, а не как русские
// имена в английской транскрипции (Kirill/Nikolai читались бы иностранцу
// заметно "русскими", а не нейтральным "кто угодно").
const EXAMPLES = [
  // occasion остаётся 'love' — от него берутся цвет ленты/иконка/узор на
  // самой карточке, менять внешний вид не просили. applyOccasion — то, что
  // реально уйдёт в state.occasion при клике (см. applyExample): человек
  // должен попасть в конструктор с выбранным поводом "Для тебя" (его же
  // текст стоит на карточке), а не "Любовь".
  { id:'love', occasion:'love', applyOccasion:'foryou', vase:'D', ribbon:'#4B2E3D', envelope:'gold', background:'blush', charm:true,
    flowers:{ rose:{color:'#B23A4E', count:5}, peony:{color:'#D98CAE', count:3} },
    to:{ru:'Ксении',en:'Mia'}, from:{ru:'Андрея',en:'Noah'},
    labelOverride:{ru:'Для тебя',en:'For you'}, stampOverride:{ru:'Для тебя',en:'For you'},
    featured:true, tilt:-1, lift:0 },
  { id:'birthday', occasion:'birthday', vase:'B', ribbon:'#C97B86', envelope:'seal', background:'blush', charm:true,
    flowers:{ tulip:{color:'#D65B4A', count:4}, rose:{color:'#E3B7BE', count:3} },
    to:{ru:'Софьи',en:'Sophie'}, from:{ru:'Ивана',en:'Daniel'}, tilt:3, lift:-8 },
  { id:'thanks', occasion:'thanks', vase:'C', ribbon:'#B98A4A', envelope:'kraft', background:'cream', charm:false,
    flowers:{ sunflower:{color:'#F2C94C', count:4}, daisy:{color:'#E6C88A', count:3} },
    to:{ru:'Алины',en:'Grace'}, from:{ru:'Максима',en:'Michael'}, tilt:-3.5, lift:6,
    textOverride:{ru:'Хочу, чтобы ты знала, как я ценю тебя',en:'I want you to know how much I appreciate you'} },
  { id:'congrats', occasion:'congrats', vase:'E', ribbon:'#B98A4A', envelope:'pattern', background:'sage', charm:true,
    flowers:{ rose:{color:'#E6C88A', count:3}, daisy:{color:'#E3B7BE', count:4} },
    to:{ru:'Виктории',en:'Olivia'}, from:{ru:'Романа',en:'Ryan'}, tilt:2.5, lift:-10,
    textOverride:{ru:'Ты это заслужила. Горжусь тобой!',en:'You earned this. So proud of you!'} },
  // occ.color у 'justbecause' буквально совпадает с 'birthday' (#C97B86 —
  // общий цвет в самих OCCASIONS, тут не трогаем) — лента фиолетовая и фон
  // кремовый (у дня рождения — румяна), а не в цвет повода, специально
  // чтобы две карточки не читались близнецами несмотря на одинаковую ленту-
  // заголовок.
  { id:'justbecause', occasion:'justbecause', vase:'A', ribbon:'#7e4ab9', envelope:'classic', background:'cream', charm:true,
    flowers:{ peony:{color:'#F0C9D6', count:4}, tulip:{color:'#E8A03A', count:3} },
    // от "подумал" (муж.) в textOverride ниже — отправитель здесь мужского
    // рода, имя получателя может быть любым.
    to:{ru:'Полины',en:'Chloe'}, from:{ru:'Кирилла',en:'Lucas'}, tilt:-2, lift:8,
    textOverride:{ru:'Без повода. Просто подумал о тебе сегодня.',en:'No reason. Just thought of you today.'} },
  { id:'sorry', occasion:'sorry', vase:'B', ribbon:'#8CA087', envelope:'classic', background:'blush', charm:false,
    flowers:{ orchid:{color:'#E8D5F0', count:4}, daisy:{color:'#E3B7BE', count:3} },
    to:{ru:'Дарьи',en:'Hannah'}, from:{ru:'Николая',en:'Ethan'}, tilt:4, lift:-6,
    textOverride:{ru:'Просто хочу, чтобы ты знала — я рядом, что бы ни случилось.',en:"Just want you to know — I'm here, no matter what."} }
];

// Применяет визуальный пресет и переводит на конструктор (#create) — сама
// сборка происходит уже там, после смены хэша (см. renderRoute), а не здесь:
// иначе пришлось бы делать двойной renderCreator() — один сразу, другой
// повторно из-за hashchange.
function applyExample(id){
  const ex = EXAMPLES.find(e=>e.id===id);
  if(!ex) return;
  trackEvent('example', id);
  // applyOccasion — если задан, в конструктор уходит другой повод, чем тот,
  // что определяет внешний вид самой карточки (см. комментарий у EXAMPLES).
  state.occasion = ex.applyOccasion || ex.occasion;
  state.vase = ex.vase;
  state.ribbon = ex.ribbon;
  state.flowers = JSON.parse(JSON.stringify(ex.flowers));
  state.envelope = ex.envelope;
  state.background = ex.background;
  state.charm = ex.charm;
  location.hash = 'create';
  renderRoute();
}

/* ====================== ГЛАВНАЯ (МАРКЕТИНГОВЫЙ ЛЕНДИНГ) ======================
   Отдельная страница-витрина на "/": обложка + крупные примеры готовых
   открыток (с текстом, а не только цветами) + "как это работает" + тот же
   блок "О сервисе"/FAQ, что раньше был внутри конструктора — aboutSectionHtml
   переиспользуется и здесь, и в renderCreator, потому что текст FAQPage
   JSON-LD в index.html завязан на то, что реально видно на странице, а
   SEO-лендинги (/birthday-card и т.п.) по-прежнему ведут прямо в конструктор,
   минуя эту страницу. Сам конструктор теперь живёт на #create — см. renderRoute. */
// opts.group — лендинг /group-card: там ответ про регистрацию другой (подписать
// можно без аккаунта, а вот создать общую открытку — только вошедшему, иначе
// ему нечем было бы потом закрыть приём подписей).
function aboutSectionHtml(opts){
  opts = opts || {};
  const registrationAnswer = opts.group
    ? t('Чтобы подписать общую открытку, аккаунт не нужен — достаточно ссылки. А вот организатору нужно войти (это бесплатно и занимает минуту): так вы сможете сами закрыть приём подписей и вернуться к открытке с любого устройства.')
    : t('Нет — собрать и отправить открытку можно без аккаунта: вы получите ссылку, по которой её откроет получатель. Регистрация нужна, если хотите, чтобы открытки сохранялись за вами без срока и были доступны с любого устройства.');
  return `<div class="about-wrap" id="about" style="scroll-margin-top:24px;">
    <h2 class="about-heading">${t('О сервисе')}</h2>
    <p class="about-intro">${t('VivoRose — это простой способ отправить тёплые слова не пустым текстом, а живой открыткой: соберите букет из цветов, ленты и вазы на свой вкус, добавьте короткое послание и отправьте всё одной ссылкой. Получатель открывает её как настоящую открытку — с разворотом конверта и постепенным цветением букета, без установки приложений.')}</p>

    <div class="about-faq reveal-stagger">
      <div class="about-faq-item">
        <div class="icon-badge" style="--panel-accent:${HOME_BADGE_ACCENTS[0]};">${badgeIconSvg('you', HOME_BADGE_ACCENTS[0])}</div>
        <h3>${t('Нужна ли регистрация')}</h3>
        <p>${registrationAnswer}</p>
      </div>
      <div class="about-faq-item">
        <div class="icon-badge" style="--panel-accent:${HOME_BADGE_ACCENTS[1]};">${badgeIconSvg('star', HOME_BADGE_ACCENTS[1])}</div>
        <h3>${t('Это бесплатно?')}</h3>
        <p>${t('Да, полностью. Все цветы, вазы, ленты, конверты и фоны доступны бесплатно — сервис существует за счёт показа рекламных баннеров, а не платных подписок.')}</p>
      </div>
      <div class="about-faq-item">
        <div class="icon-badge" style="--panel-accent:${HOME_BADGE_ACCENTS[2]};">${badgeIconSvg('heart', HOME_BADGE_ACCENTS[2])}</div>
        <h3>${t('Для каких поводов')}</h3>
        <p>${t('Дни рождения, признания в любви, слова благодарности, поздравления, слова поддержки и соболезнования, или просто открытка "потому что вспомнили о человеке" — под каждый повод есть свой набор цветов, цвет ленты и тон открытки.')}</p>
      </div>
    </div>

    <div class="about-links">
      <h3>${t('Быстрые ссылки')}</h3>
      <p>
        <a href="/birthday-card">${t('Открытка на день рождения')}</a> ·
        <a href="/love-card">${t('Открытка с признанием в любви')}</a> ·
        <a href="/thank-you-card">${t('Открытка «Спасибо»')}</a> ·
        <a href="/congrats-card">${t('Открытка с поздравлением')}</a> ·
        <a href="/support-card">${t('Открытка со словами поддержки')}</a> ·
        <a href="/just-because-card">${t('Открытка просто так')}</a> ·
        <a href="/sympathy-card">${t('Открытка с соболезнованиями')}</a> ·
        <a href="/virtual-bouquet">${t('Просто виртуальный букет')}</a> ·
        <a href="/group-card">${t('Открытка от всей компании')}</a>
      </p>
      <p style="margin-top:10px;">
        ${t('Не знаете, что написать?')}
        <a href="/blog/${uiLang==='ru'?'':'en/'}birthday-wishes">${t('пожелания на день рождения')}</a> ·
        <a href="/blog/${uiLang==='ru'?'':'en/'}love-messages">${t('нежные слова о любви')}</a> ·
        <a href="/blog/${uiLang==='ru'?'':'en/'}thank-you-messages">${t('слова благодарности')}</a> ·
        <a href="/blog/${uiLang==='ru'?'':'en/'}congrats-wishes">${t('слова поздравления')}</a> ·
        <a href="/blog/${uiLang==='ru'?'':'en/'}support-words">${t('слова поддержки')}</a> ·
        <a href="/blog/${uiLang==='ru'?'':'en/'}just-because-messages">${t('слова просто так')}</a> ·
        <a href="/blog/${uiLang==='ru'?'':'en/'}sympathy-messages">${t('слова соболезнования')}</a> ·
        <a href="/blog/${uiLang==='ru'?'':'en/'}valentines-day-messages">${t('слова для валентинки')}</a> ·
        <a href="/blog/${uiLang==='ru'?'':'en/'}pet-loss-sympathy">${t('слова, если умер питомец')}</a> ·
        ${uiLang==='ru'
          ? '<a href="/blog/new-year-wishes">новогодние поздравления</a>'
          : '<a href="/blog/en/christmas-card-messages">Christmas card messages</a>'}
      </p>
    </div>
  </div>`;
}

// Крупная карточка-пример на витрине — в отличие от превью в самом
// конструкторе, здесь показан текст готовой открытки (получатель/от кого/
// сама фраза), а не только букет: цель — дать посетителю представление о
// готовом результате, а не голый набор цветов.
// Карточка сделана в двух слоях, как настоящий предпросмотр в конструкторе
// (.preview-stage + .preview-card) — сцена с фоном открытки снаружи, белая
// "бумажная" карточка внутри. Это не случайное совпадение стилей: цель —
// чтобы витрина выглядела как честный кадр из самого сервиса, а не как
// отдельный маркетинговый рисунок, который потом не подтвердится в
// конструкторе.
// Ряд карточек внахлёст (см. .home-examples-row) — по образцу веера открыток
// на витринах открыточных сервисов (Papier, Minted и т.п.): каждая частично
// перекрывает соседнюю, у каждой свой наклон (ex.tilt) и вертикальное
// смещение (ex.lift), первая (ex.featured) — крупнее и служит "якорем" ряда.
// z-index растёт слева направо (later cards on top), при hover/focus
// карточка выпрыгивает поверх соседей — см. .home-card:hover в CSS.
function homeExampleCardHtml(ex, i){
  const occ = occasionById(ex.occasion);
  const bg = BACKGROUNDS.find(b=>b.id===ex.background);
  const line = ex.textOverride ? tr(ex.textOverride) : tr(occ.placeholder).replace(/\.\.\.$/, '');
  const size = 298;
  // labelText/stampText — своя надпись на конкретной карточке (сейчас только
  // у 'love': "Для тебя" вместо стандартного "Любовь"), при этом ex.occasion
  // остаётся настоящим поводом 'love' — именно он уходит в applyExample при
  // клике, определяет цвет ленты/иконку внизу и т.д. Меняется только текст,
  // который человек читает на карточке, а не сам повод под капотом.
  const labelText = ex.labelOverride ? tr(ex.labelOverride) : tr(occ.label);
  const stampText = ex.stampOverride ? tr(ex.stampOverride) : tr(occ.stamp);
  // Узор светлее фона на тёмной сцене ("Ночь" — сердечки светятся, как звёзды
  // на небе) и цветом самого повода на светлых сценах (тон-в-тон с лентой
  // заголовка, а не случайный цвет).
  const patternColor = bg.dark ? '#F3EEE3' : occ.color;
  const patternOpacity = bg.dark ? 0.3 : 0.22;
  const bandStyle = occasionBadgeStyle(occ.color);
  return `<div class="home-card ${ex.featured?'featured':''}" style="--tilt:${ex.tilt}deg; --lift:${ex.lift}px; z-index:${i+1};" tabindex="0" role="button" aria-label="${t('Собрать такую открытку')}: ${labelText}" onclick="applyExample('${ex.id}')" onkeydown="activateOnKey(event)">
    <div class="home-card-stage" style="background:${bg.css}">
      ${bgSceneSvg(bg.id)}
      ${stagePatternSvg(OCCASION_ICON[ex.occasion], patternColor, patternOpacity)}
      <div class="home-card-inner">
        <div class="home-card-band" style="background:${bandStyle.bg};color:${bandStyle.color}">${stampText}</div>
        <div class="home-card-bouquet">${buildBouquetSVG(ex, size)}</div>
        <div class="home-card-msg">
          <div class="to">${t('Для')} ${esc(tr(ex.to))}</div>
          <div class="text">${esc(line)}</div>
          <div class="from">— ${esc(tr(ex.from))}</div>
        </div>
      </div>
    </div>
    <div class="home-card-foot">
      <span class="home-card-icon">${occasionIconSvg(ex.occasion, occ.color)}</span>
      <span class="home-card-label">${labelText}</span>
      <span class="home-card-cta">${t('Собрать такую')} →</span>
    </div>
  </div>`;
}

// Карточка-образец в первом экране главной (см. .home-hero / .hero-showcase
// в main.css) — та же «love»/«Для тебя» открытка, что и featured-пример в
// ленте ниже, но без нижней строки с иконкой/CTA. Клик ведёт в конструктор
// с этим же букетом (applyExample), ровно как у карточек-примеров.
function heroShowcaseCardHtml(){
  const ex = EXAMPLES.find(e=>e.id==='love');
  const occ = occasionById(ex.occasion);
  const bg = BACKGROUNDS.find(b=>b.id===ex.background);
  const bandStyle = occasionBadgeStyle(occ.color);
  const line = tr(ex.textOverride) || tr(occ.placeholder).replace(/\.\.\.$/, '');
  const patternColor = bg.dark ? '#F3EEE3' : occ.color;
  return `<div class="hero-showcase" tabindex="0" role="button" aria-label="${t('Собрать такую открытку')}: ${tr(ex.labelOverride)}" onclick="applyExample('love')" onkeydown="activateOnKey(event)">
      <div class="hero-showcase-stage" style="background:${bg.css}">
        ${bgSceneSvg(bg.id)}
        ${stagePatternSvg(OCCASION_ICON[ex.occasion], patternColor, 0.22)}
        <div class="hero-showcase-inner">
          <div class="hero-showcase-band" style="background:${bandStyle.bg};color:${bandStyle.color}">${tr(ex.stampOverride)}</div>
          <div class="hero-showcase-bouquet">${buildBouquetSVG(ex, 300)}</div>
          <div class="hero-showcase-msg">
            <div class="to">${t('Для')} ${esc(tr(ex.to))}</div>
            <div class="text">${esc(line)}</div>
            <div class="from">— ${esc(tr(ex.from))}</div>
          </div>
        </div>
      </div>
    </div>`;
}
function homeHeroHtml(){
  return `<div class="home-hero home-hero--showcase">
      <div class="home-hero-text">
        <h1>${t('Открытка, которая распускается прямо на экране')}</h1>
        <p>${t('Соберите букет из живых на вид цветов, добавьте тёплые слова — и отправьте одной ссылкой. Без доставки, без увядших цветов, без установки приложений.')}</p>
        <div class="home-hero-ctas">
          <button class="btn btn-primary" onclick="location.hash='create'">${t('Собрать открытку')} →</button>
          <a class="btn btn-ghost" href="#examples" onclick="event.preventDefault(); document.getElementById('examples').scrollIntoView({behavior:'smooth',block:'start'})">${t('Смотреть примеры')}</a>
        </div>
        <p id="heroCardCount" style="font-size:13px; color:var(--ink-mute); margin-top:14px;"></p>
      </div>
      <div class="home-hero-visual">${heroShowcaseCardHtml()}</div>
    </div>`;
}

/* ---- Рекламный баннер на главной и в конструкторе ----
   Один и тот же блок Adsterra 728x90 (iframe /x/n3.html), что и в блоге.
   Осторожности ради:
   - только гостям: iframe рекламы — того же происхождения (allow-same-origin,
     иначе скрипт сети падает), и у залогиненного человека чужой рекламный код
     теоретически мог бы дёргать наш API от его имени;
   - рубильник SITE_ADS=off на сервере (см. GET /api/config); на SEO-лендингах
     (/birthday-card и т.д.) реклама тоже есть — Google Ads на паузе, а именно
     туда приходит органический трафик из поиска;
   - конструктор перерисовывается целиком на каждый клик по поводу/вазе/
     конверту/фону — если пересоздавать iframe, реклама перезагружалась бы на
     каждый клик (мигание и накрутка показов). Поэтому узел один, а при
     перерисовке его не пересоздают, а переносят через Element.moveBefore() —
     он сохраняет состояние iframe. Там, где moveBefore нет, в конструкторе
     рекламы нет вообще (на витрине есть: она почти не перерисовывается).
   Подписи "Реклама" на экране нет (title у iframe — для скринридеров). */
let siteAdWrap = null;
let siteAdDock = null;
const CAN_MOVE_NODES = typeof Element !== 'undefined' && typeof Element.prototype.moveBefore === 'function';
function siteAdsAllowed(){
  return appConfig.siteAds && !session.user;
}
function moveSiteAdNode(parent, node){
  if(CAN_MOVE_NODES && node.isConnected){
    try{ parent.moveBefore(node, null); return; }catch(e){ /* упадём на appendChild ниже */ }
  }
  parent.appendChild(node);
}
function ensureSiteAdWrap(){
  if(siteAdWrap) return siteAdWrap;
  siteAdWrap = document.createElement('div');
  siteAdWrap.style.cssText = 'max-width:728px;margin:28px auto;text-align:center;';
  const frame = document.createElement('iframe');
  frame.src = '/x/n3.html';
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
  frame.setAttribute('loading', 'lazy');
  frame.setAttribute('scrolling', 'no');
  frame.title = uiLang === 'ru' ? 'Реклама' : 'Advertisement';
  frame.style.cssText = 'display:block;width:100%;max-width:728px;margin:0 auto;aspect-ratio:728/90;border:0;';
  siteAdWrap.appendChild(frame);
  return siteAdWrap;
}
// Вызывать ПЕРЕД app.innerHTML=...: убирает живой узел из старой разметки в
// постоянный контейнер вне #app, иначе innerHTML уничтожил бы его вместе с ней.
function parkSiteAd(){
  if(!siteAdWrap || !siteAdWrap.isConnected) return;
  if(!siteAdDock){
    siteAdDock = document.createElement('div');
    siteAdDock.setAttribute('aria-hidden', 'true');
    siteAdDock.style.cssText = 'position:absolute;left:-10000px;top:0;width:728px;height:90px;overflow:hidden;';
    document.body.appendChild(siteAdDock);
  }
  moveSiteAdNode(siteAdDock, siteAdWrap);
}
// Вызывать ПОСЛЕ: ставит узел в слот новой разметки (#siteAdSlot). frequentRerender
// — true для конструктора (см. выше про moveBefore).
function mountSiteAd(frequentRerender){
  const slot = document.getElementById('siteAdSlot');
  if(!slot || !siteAdsAllowed()) return;
  if(frequentRerender && !CAN_MOVE_NODES) return;
  moveSiteAdNode(slot, ensureSiteAdWrap());
}

function renderHome(){
  parkSiteAd();
  setPageTitle(t('Открытка с виртуальным букетом'));
  setMeta(`${BRAND} — ${t('соберите открытку с букетом')}`, siteDescription());
  document.getElementById('app').innerHTML = `
  ${topbarHtml()}
  <div class="wrap">
    ${homeHeroHtml()}

    <div class="home-examples reveal" id="examples">
      <h2>${t('Примеры открыток')}</h2>
      <p class="examples-sub">${t('Нажмите на понравившуюся — мы соберём такой же букет, а вы допишете своё послание')} <span class="examples-swipe-hint">${t('· смахните, чтобы увидеть все →')}</span></p>
    </div>
    <div class="home-examples-row-wrap reveal">
      <div class="home-examples-row">${EXAMPLES.map(homeExampleCardHtml).join('')}</div>
    </div>

    <div class="home-how">
      <h2>${t('Как это работает')}</h2>
      <div class="home-how-grid reveal-stagger">
        <div class="home-how-step">
          <div class="icon-badge" style="--panel-accent:${HOME_BADGE_ACCENTS[0]};">${badgeIconSvg('gift', HOME_BADGE_ACCENTS[0])}</div>
          <span class="home-how-num">01</span>
          <div class="home-how-title">${t('Выберите повод')}</div>
          <div class="home-how-text">${t('День рождения, любовь, спасибо, поддержка — под каждый свой тон и набор цветов.')}</div>
        </div>
        <div class="home-how-step">
          <div class="icon-badge" style="--panel-accent:${HOME_BADGE_ACCENTS[1]};">${badgeIconSvg('sprout', HOME_BADGE_ACCENTS[1])}</div>
          <span class="home-how-num">02</span>
          <div class="home-how-title">${t('Соберите букет')}</div>
          <div class="home-how-text">${t('Ваза, цветы, лента, конверт и фон — на свой вкус, за пару минут.')}</div>
        </div>
        <div class="home-how-step">
          <div class="icon-badge" style="--panel-accent:${HOME_BADGE_ACCENTS[2]};">${badgeIconSvg('envelope', HOME_BADGE_ACCENTS[2])}</div>
          <span class="home-how-num">03</span>
          <div class="home-how-title">${t('Отправьте ссылкой')}</div>
          <div class="home-how-text">${t('Получатель откроет её как настоящую открытку — с разворотом и цветением, без установки приложений.')}</div>
        </div>
      </div>
    </div>

    <div id="siteAdSlot"></div>

    <div class="dates-promo reveal">
      <div class="dates-promo-badge">${t('новое')}</div>
      <div class="dates-promo-icon">${badgeIconSvg('bell','currentColor',34)}</div>
      <h2>${t('Не пропустите ни одной важной даты')}</h2>
      <p>${t('Сохраните дни рождения близких — за 3 дня до даты пришлём письмо с прямой ссылкой в конструктор, уже с именем и поводом. Одна регистрация — и больше не забудете.')}</p>
      <button class="btn btn-primary" onclick="location.hash='dates'">${t('Добавить дату')} →</button>
    </div>

    <div class="home-final-cta reveal">
      <h2>${t('Готовы отправить что-то красивое?')}</h2>
      <button class="btn btn-primary" onclick="location.hash='create'">${t('Собрать открытку')} →</button>
    </div>

    ${aboutSectionHtml()}
  </div>
  <footer class="site-footer">${footerHtml()}</footer>
  `;
  fetchHeroCardCount();
  initScrollReveal();
  mountSiteAd(false);
}

// Свой акцентный цвет на каждую из 4 панелей формы (кружок номера, тонкая
// полоска-декор panel::before, и тот же цвет у соответствующего пункта
// .step-bar при подсветке) — одинаковые --rose кружки подряд читались
// монотонно при скролле; варьируем в пределах уже существующей палитры
// сайта, без единого нового цвета.
const PANEL_ACCENTS = ['var(--rose)', 'var(--gold)', 'var(--sage-dark)', 'var(--plum)'];
// Те же 4 цвета литералом (hex) — для самих SVG-иконок (badgeIconSvg
// собирает fill/stroke прямо в разметку, CSS-переменная там не пригодится,
// см. рассуждение у HOME_BADGE_ACCENTS) — и картинка на бейдже каждой панели,
// подарок/росток/конверт/звезда, вместо голой цифры шага.
const PANEL_ACCENT_HEX = ['#C97B86', '#B98A4A', '#5C7457', '#4B2E3D'];
// {bg,color} для кружка с номером ТЕКУЩЕГО шага (.step-bar-item.active
// .step-bar-num) — раньше это всегда был белый текст на PANEL_ACCENTS
// как есть, а первые два акцента (rose/gold) с ним дают только ~2.8:1 при
// требуемых WCAG 4.5:1 (см. дизайн-ревью, тот же класс проблемы, что и у
// штампа повода). Тот же occasionBadgeStyle — фон кружка либо остаётся как
// есть с тёмным текстом, либо чуть светлеет, если и тёмный текст не спасает.
const PANEL_ACCENT_BADGE = PANEL_ACCENT_HEX.map(occasionBadgeStyle);
const PANEL_ICONS = ['gift', 'sprout', 'envelope', 'star'];

// Разметка заголовка панели-аккордеона — иконка-бейдж (та же azбука
// badgeIconSvg, что и на главной/в FAQ) вместо голой цифры шага,
// заголовок+подзаголовок, справа — сводка выбранного (видна только пока
// панель свёрнута, см. CSS) и стрелка. Один и тот же клик на весь заголовок
// открывает панель — как и клик по соответствующему пункту .step-bar
// (тот же togglePanel).
function panelHeadHtml(idx, id, title, sub){
  return `<div class="panel-head" tabindex="0" role="button" aria-expanded="${openPanelId===id}" onclick="togglePanel('${id}')" onkeydown="activateOnKey(event)">
    <div class="icon-badge panel-icon-badge">${badgeIconSvg(PANEL_ICONS[idx], PANEL_ACCENT_HEX[idx], 20)}</div>
    <div class="panel-head-text">
      <div class="panel-title">${title}</div>
      <div class="panel-sub">${sub}</div>
    </div>
    <div class="panel-summary">${panelSummaryHtml(id)}</div>
    <span class="panel-chevron">⌄</span>
  </div>`;
}

// Раньше дёргал полный renderCreator() — вся форма (все 4 панели, флаттер
// с чипами и полями) сносилась и пересобиралась заново одним innerHTML.
// Из-за этого а) не было видно самого сворачивания/разворачивания — оно
// происходило мгновенно, между двумя разными наборами DOM-узлов, а не как
// переход одного и того же элемента (CSS-переходы такое в принципе не умеют
// анимировать — нужен ОДИН И ТОТ ЖЕ узел до и после); и б) следом ещё
// срабатывал scrollIntoView, накладывая скачок скролла поверх уже
// дёрнувшегося макета — вместе это и читалось как "резко дёргается". Тут
// вместо пересборки — точечные правки уже существующих узлов, а высоту
// .panel-body-wrap анимируют expandPanelBody/collapsePanelBody ниже.
function togglePanel(id){
  if(openPanelId === id) return; // уже развёрнута — клик по заголовку ничего не делает, а не схлопывает в пустоту
  const prevId = openPanelId;
  openPanelId = id;
  trackEvent('panel', id);

  const prevEl = document.getElementById(prevId);
  if(prevEl){
    prevEl.classList.remove('open');
    prevEl.querySelector('.panel-head').setAttribute('aria-expanded', 'false');
    // Сводка могла устареть, пока панель была открыта (например, дописали
    // текст пожелания) — обновляем её именно сейчас, в момент сворачивания.
    // innerHTML, не textContent: panelSummaryHtml уже возвращает
    // HTML-экранированный текст (esc()), рассчитанный на вставку как разметка.
    const summaryEl = prevEl.querySelector('.panel-summary');
    if(summaryEl) summaryEl.innerHTML = panelSummaryHtml(prevId);
    collapsePanelBody(prevEl.querySelector('.panel-body-wrap'));
  }
  const nextEl = document.getElementById(id);
  if(nextEl){
    nextEl.classList.add('open');
    nextEl.querySelector('.panel-head').setAttribute('aria-expanded', 'true');
    expandPanelBody(nextEl.querySelector('.panel-body-wrap'));
  }
  document.querySelectorAll('.step-bar-item').forEach(item=>{
    item.classList.toggle('active', item.dataset.panel === id);
  });
  // 'nearest', а не 'start' — если панель и так почти целиком видна (частый
  // случай: клик по заголовку соседней свёрнутой панели), лишний скачок
  // скролла только добавил бы дёргания сверху анимации раскрытия, а не помог бы.
  // Небольшая задержка — даём макету осесть после первых шагов схлопывания/
  // разворачивания (см. ниже), иначе браузер целится в позицию, которая
  // через мгновение сама сдвинется.
  if(nextEl) setTimeout(() => nextEl.scrollIntoView({ behavior:'smooth', block:'nearest' }), 30);
}

// Явная анимация высоты в пикселях, а не CSS grid-template-rows:0fr→1fr —
// стандартный трюк на 0fr/1fr в этом проекте на практике не разворачивался
// до высоты содержимого (см. историю у .panel-body-wrap в main.css), так
// что считаем пиксели сами. CSS transition для height объявлен один раз в
// стилях (.panel-step .panel-body-wrap) — он подхватывает любое следующее
// присвоение style.height на том же узле, откуда бы оно ни пришло.
//
// void el.offsetHeight между двумя присвоениями height — без него браузер
// имеет право слить оба присвоения в одно (последнее побеждает) ещё до
// перерисовки, и увидит только конечное значение без начального — тогда
// переход не с чего анимировать, он просто мгновенно "телепортируется"
// в целевую высоту. Чтение offsetHeight форсирует немедленный расчёт
// раскладки между ними, так что оба значения успевают зафиксироваться.
function expandPanelBody(wrap){
  if(!wrap) return;
  const target = wrap.scrollHeight; // натуральная высота содержимого — читается верно независимо от того, что сейчас стоит в height
  wrap.style.height = '0px';
  void wrap.offsetHeight;
  wrap.style.height = target + 'px';
  const onEnd = (e) => {
    if(e.target !== wrap || e.propertyName !== 'height') return;
    // Снимаем фиксацию в px обратно на auto — без этого дальнейший рост
    // содержимого (например, многострочный текст пожелания) обрезался бы
    // застывшей высотой, измеренной в момент открытия панели.
    wrap.style.height = 'auto';
    wrap.removeEventListener('transitionend', onEnd);
  };
  wrap.addEventListener('transitionend', onEnd);
}
function collapsePanelBody(wrap){
  if(!wrap) return;
  // Если сейчас высота 'auto' (обычный случай — панель до этого была открыта
  // и expandPanelBody уже сняла фиксацию) — сперва фиксируем ТЕКУЩУЮ
  // фактическую высоту явным числом: CSS не умеет анимировать переход ОТ
  // 'auto', а без начального числа схлопывание случилось бы мгновенно.
  wrap.style.height = wrap.getBoundingClientRect().height + 'px';
  void wrap.offsetHeight;
  wrap.style.height = '0px';
}

// Короткая сводка того, что уже выбрано в панели — видна, только пока она
// свёрнута (см. .panel-step:not(.open) .panel-summary в CSS), чтобы
// схлопнутая панель не превращалась в чёрный ящик "непонятно, что там".
function panelSummaryHtml(id){
  if(id === 'panelOccasion'){
    return esc(tr(occasionById(state.occasion).label));
  }
  if(id === 'panelBouquet'){
    const vase = VASES.find(v=>v.id===state.vase);
    const n = Object.keys(state.flowers).length;
    const word = uiLang==='ru' ? pluralizeRu(n, 'вид', 'вида', 'видов') : (n===1?'type':'types');
    return `${esc(vase?tr(vase.label):'')} · ${n} ${word}`;
  }
  if(id === 'panelMessage'){
    if(!state.message.trim()) return t('пока пусто');
    const short = state.message.length>28 ? state.message.slice(0,28).trim()+'…' : state.message;
    return state.to ? `${esc(state.to)} — «${esc(short)}»` : `«${esc(short)}»`;
  }
  if(id === 'panelExtra'){
    const parts = [state.music ? t('с мелодией') : t('без мелодии')];
    if(state.revealEnabled && state.revealDate) parts.push(t('открытие по расписанию'));
    return parts.join(' · ');
  }
  return '';
}

// Горизонтальная полоса-навигация над формой конструктора — раньше номер
// шага ("01"/"02"...) был спрятан мелким текстом внутри каждой панели и не
// работал как ориентир "где я". Теперь панели — аккордеон (openPanelId), и
// "текущий шаг" здесь буквально означает "какая панель сейчас развёрнута" —
// клик вызывает тот же togglePanel, что и клик по заголовку самой панели, а
// подсветка — это просто openPanelId===panel, без слежения за скроллом
// (раньше был отдельный IntersectionObserver под это — с аккордеоном он не
// нужен: "текущая" панель больше не определяется тем, что попало в область
// экрана, а тем, что явно раскрыто).
function stepBarHtml(){
  const steps = [
    {n:1, panel:'panelOccasion', label:t('Повод')},
    {n:2, panel:'panelBouquet', label:t('Букет')},
    {n:3, panel:'panelMessage', label:t('Послание')},
    {n:4, panel:'panelExtra', label:t('Дополнительно')}
  ];
  return `<div class="step-bar" id="stepBar">${steps.map((s,i)=>`${i>0?'<span class="step-bar-line"></span>':''}<a href="#${s.panel}" class="step-bar-item ${openPanelId===s.panel?'active':''}" style="--panel-accent:${PANEL_ACCENTS[i]};--panel-accent-badge-bg:${PANEL_ACCENT_BADGE[i].bg};--panel-accent-badge-text:${PANEL_ACCENT_BADGE[i].color};" data-panel="${s.panel}" onclick="event.preventDefault(); togglePanel('${s.panel}');"><span class="step-bar-num">${s.n}</span><span class="step-bar-label">${s.label}</span></a>`).join('')}</div>`;
}
function renderCreator(){
  parkSiteAd();
  const landing = seoLanding();
  // На SEO-лендинге заголовок/описание должны остаться теми же после
  // рендера JS, что сервер уже отдал в исходном HTML (server/index.js,
  // SEO_PAGES) — иначе Google, снявший снимок уже после выполнения JS,
  // увидит везде один и тот же общий заголовок вместо целевого запроса.
  setPageTitle(landing ? t(landing.h1) : t('Собрать открытку'));
  setMeta(landing ? t(landing.h1) : `${BRAND} — ${t('соберите открытку с букетом')}`, landing ? t(landing.sub) : siteDescription());
  const occ = occasionById(state.occasion);
  // Тот же рассыпанный узор из иконки повода, что и на карточках-примерах
  // главной (stagePatternSvg/PATTERN_SPOTS) — раньше использовался только
  // там, а пространство вокруг самой открытки в конструкторе оставалось
  // пустым. Светлее/темнее и цветом повода/светлым — та же логика выбора,
  // что и на главной (bg.dark ? светлый узор на тёмной сцене : цвет повода
  // на светлой).
  const previewBg = BACKGROUNDS.find(b=>b.id===state.background);
  const previewPatternColor = previewBg.dark ? '#F3EEE3' : occ.color;
  const previewPatternOpacity = previewBg.dark ? 0.28 : 0.2;
  const previewBandStyle = occasionBadgeStyle(occ.color);
  document.getElementById('app').innerHTML = `
  ${topbarHtml()}
  <div class="wrap">
    <div class="hero">
      <h1>${landing ? t(landing.h1) : t('Соберите букет и оставьте послание, которое захочется сохранить')}</h1>
      <p>${landing ? t(landing.sub) : t('Выберите повод, соберите цветы, добавьте пару строк — и отправьте одной ссылкой. Открывается как настоящая открытка: с разворотом и цветением.')}</p>
      ${landing && landing.blogSlug ? `<a href="/blog/${uiLang==='ru'?'':'en/'}${landing.blogSlug}" class="topbar-link" style="display:inline-block;margin-top:14px;">${t(landing.blogLabel)}</a>` : ''}
      <p id="heroCardCount" style="font-size:13px; color:var(--ink-mute); margin-top:10px;"></p>
    </div>

    <div class="builder" style="--builder-accent:${occ.color};">
      <div class="col-form">
        ${stepBarHtml()}

        <div class="panel panel-step ${openPanelId==='panelOccasion'?'open':''}" id="panelOccasion" style="--panel-accent:${PANEL_ACCENTS[0]};">
          ${panelHeadHtml(0, 'panelOccasion', t('Повод'), t('задаёт тон открытки'))}
          <div class="panel-body-wrap" style="height:${openPanelId==='panelOccasion'?'auto':'0px'};"><div class="panel-body">
            <div class="chip-row" id="occasionChips" role="group" aria-label="${t('Повод')}"></div>
          </div></div>
        </div>

        <div class="panel panel-step ${openPanelId==='panelBouquet'?'open':''}" id="panelBouquet" style="--panel-accent:${PANEL_ACCENTS[1]};">
          ${panelHeadHtml(1, 'panelBouquet', t('Букет'), t('форма вазы, цветы, лента'))}
          <div class="panel-body-wrap" style="height:${openPanelId==='panelBouquet'?'auto':'0px'};"><div class="panel-body">
            <span class="field-label" id="vaseLabel">${t('Ваза')}</span>
            <div class="vase-row" id="vaseChips" role="group" aria-labelledby="vaseLabel" style="margin-bottom:20px;"></div>
            <span class="field-label" id="flowersLabel">${t('Цветы')}</span>
            <div class="flower-summary" id="flowerSummaryBox">${flowerSummaryHtml()}</div>
            <div class="flower-modal-backdrop ${flowerPickerOpen?'show':''}" id="flowerModalBackdrop" onclick="if(event.target===this) closeFlowerPicker()">
              <div class="flower-modal" role="dialog" aria-modal="true" aria-labelledby="flowerModalTitle">
                <div class="flower-modal-head">
                  <div class="flower-modal-head-icon">${plusIconSvg()}</div>
                  <div class="flower-modal-head-text">
                    <span class="field-label" id="flowerModalTitle" style="margin-bottom:2px;">${t('Добавьте цветы в букет')}</span>
                    <span class="hint">${t('отметьте нужные, выберите цвет и количество')}</span>
                  </div>
                  <button type="button" class="flower-modal-close" onclick="closeFlowerPicker()" aria-label="${t('Закрыть')}">✕</button>
                </div>
                <div class="flower-row" id="flowerRows" role="group" aria-labelledby="flowersLabel"></div>
                <button type="button" class="btn btn-primary" onclick="closeFlowerPicker()">${t('Готово')}</button>
              </div>
            </div>
            <span class="field-label" id="ribbonLabel" style="margin-top:18px;">${t('Лента')}</span>
            <div class="swatches" id="ribbonSwatches" role="group" aria-labelledby="ribbonLabel"></div>
            <div class="toggle-line" style="margin-top:18px; padding-top:18px; border-top:1px solid var(--line);">
              <div>
                <div style="font-size:14px;" id="charmLabel">${t('Подвеска на ленте')}</div>
                <div style="font-size:12px;color:var(--ink-soft);">${t('Форма и цвет — под ваш повод: сердце, звезда, лист…')}</div>
              </div>
              <div class="switch ${state.charm?'on':''}" id="charmSwitch" tabindex="0" role="switch" aria-checked="${state.charm}" aria-labelledby="charmLabel" onclick="toggleCharm()" onkeydown="activateOnKey(event)"><div class="dot"></div></div>
            </div>
          </div></div>
        </div>

        <div class="panel panel-step ${openPanelId==='panelMessage'?'open':''}" id="panelMessage" style="--panel-accent:${PANEL_ACCENTS[2]};">
          ${panelHeadHtml(2, 'panelMessage', t('Послание'), t('кому и что хотите сказать'))}
          <div class="panel-body-wrap" style="height:${openPanelId==='panelMessage'?'auto':'0px'};"><div class="panel-body">
            <div class="row2" style="margin-bottom:12px;">
              <input type="text" id="toInput" placeholder="${t('Имя получателя')}" aria-label="${t('Имя получателя')}" maxlength="30" value="${esc(state.to)}">
              <input type="text" id="fromInput" placeholder="${t('Ваше имя')}" aria-label="${t('Ваше имя')}" maxlength="30" value="${esc(state.from)}">
            </div>
            <label for="msgInput" class="sr-only">${t('Текст пожелания')}</label>
            <textarea id="msgInput" maxlength="400" placeholder="${tr(occ.placeholder)}" style="${messageFontStyleAttr(state.messageFont)}">${esc(state.message)}</textarea>
            <div class="char-count" id="charCount">${state.message.length}/400</div>
            <span class="field-label" id="msgFontLabel" style="margin-top:14px;">${t('Почерк')}</span>
            <div class="chip-row" id="msgFontChips" role="group" aria-labelledby="msgFontLabel"></div>
          </div></div>
        </div>

        <div class="panel panel-step ${openPanelId==='panelExtra'?'open':''}" id="panelExtra" style="--panel-accent:${PANEL_ACCENTS[3]};">
          ${panelHeadHtml(3, 'panelExtra', t('Дополнительно'), t('необязательные штрихи'))}
          <div class="panel-body-wrap" style="height:${openPanelId==='panelExtra'?'auto':'0px'};"><div class="panel-body">
            <div class="toggle-line">
              <div>
                <div style="font-size:14px;" id="musicLabel">${t('Нежная мелодия при открытии')}</div>
                <div style="font-size:12px;color:var(--ink-soft);">${t('Короткий сгенерированный перезвон, без сторонних файлов')}</div>
              </div>
              <div class="switch ${state.music?'on':''}" id="musicSwitch" tabindex="0" role="switch" aria-checked="${state.music}" aria-labelledby="musicLabel" onclick="toggleMusic()" onkeydown="activateOnKey(event)"><div class="dot"></div></div>
            </div>
            <div class="sub-inline ${state.music?'show':''}" id="melodyInline">
              <span class="field-label" id="melodyLabel">${t('Мелодия')} <span class="hint">${t('нажмите, чтобы прослушать')}</span></span>
              <div class="chip-row" id="melodyChips" role="group" aria-labelledby="melodyLabel"></div>
            </div>
            <div class="toggle-line">
              <div>
                <div style="font-size:14px;" id="revealLabel">${t('Открыть в определённый момент')}</div>
                <div style="font-size:12px;color:var(--ink-soft);">${t('До этого времени получатель увидит только конверт')}</div>
              </div>
              <div class="switch ${state.revealEnabled?'on':''}" id="revealSwitch" tabindex="0" role="switch" aria-checked="${state.revealEnabled}" aria-labelledby="revealLabel" onclick="toggleReveal()" onkeydown="activateOnKey(event)"><div class="dot"></div></div>
            </div>
            <div class="date-inline ${state.revealEnabled?'show':''}" id="dateInline">
              <div class="row2">
                <label for="revealDate" class="sr-only">${t('Дата открытия')}</label>
                <input type="date" id="revealDate" value="${state.revealDate}" min="${new Date().toISOString().slice(0,10)}">
                <label for="revealTime" class="sr-only">${t('Время открытия')}</label>
                <input type="time" id="revealTime" value="${state.revealTime}">
              </div>
            </div>
            ${snowAllowed(state.occasion) ? `<div class="toggle-line">
              <div>
                <div style="font-size:14px;" id="snowLabel">${t('Падающий снег')}</div>
                <div style="font-size:12px;color:var(--ink-soft);">${t('Мягкий снегопад на фоне открытки, когда её откроют')}</div>
              </div>
              <div class="switch ${state.snow?'on':''}" id="snowSwitch" tabindex="0" role="switch" aria-checked="${state.snow}" aria-labelledby="snowLabel" onclick="toggleSnow()" onkeydown="activateOnKey(event)"><div class="dot"></div></div>
            </div>` : ''}
          </div></div>
        </div>

        ${(!session.user && appConfig.turnstileSiteKey) ? '<div id="createTurnstile" style="margin-top:16px;"></div>' : ''}
        <div class="cta-row">
          <button class="btn btn-primary" onclick="saveAndShare()">${t('Создать ссылку')}</button>
          <button class="btn btn-ghost" onclick="randomizeBouquet()" style="display:inline-flex;align-items:center;gap:7px;">${diceIconSvg()}${t('Собрать наугад')}</button>
        </div>
        <a href="#group-new" class="topbar-link" style="display:inline-block;margin-top:16px;">${t('Или соберите её всей компанией →')}</a>
      </div>

      <div class="col-preview">
        <div class="preview-stage ${previewBg.dark?'stage-dark':''} stage-${previewBg.id}" id="previewStage" style="background:${previewBg.css}">
          <div class="preview-hero">
            ${bgSceneSvg(state.background)}
            ${previewBg.id==='cream' ? stagePatternSvg(OCCASION_ICON[occ.id], previewPatternColor, previewPatternOpacity) : ''}
            <div class="preview-card">
              <div class="preview-occasion-band" id="pvBand" style="background:${previewBandStyle.bg};color:${previewBandStyle.color}">${tr(occ.stamp)}</div>
              <div class="preview-bouquet-wrap" id="pvBouquetWrap"><div class="preview-bouquet" id="pvBouquet"></div></div>
              <div class="preview-msg">
                <div class="to" id="pvTo"></div>
                <div class="text" id="pvText" style="${messageFontStyleAttr(state.messageFont)}">${esc(state.message)||`<span class="ph">${t('Текст пожелания появится здесь…')}</span>`}</div>
                <div class="from" id="pvFrom"></div>
              </div>
              <div class="preview-envelope-overlay" id="pvEnvelopeOverlay" aria-hidden="true">${envelopeSvg(occ.color, state.envelope, 150, 108)}</div>
            </div>
            <button class="pv-replay" onclick="replayPreview()">${t('↻ Показать анимацию открытия')}</button>
            <div class="preview-note">${t('Живой предпросмотр открытки. Получатель увидит анимацию раскрытия.')}</div>
          </div>

          <div class="scene-picker">
            <span class="field-label" id="bgLabel">${t('Фон сцены')} <span class="hint">${t('получатель увидит такой же')}</span></span>
            <div class="bg-row" id="bgChips" role="group" aria-labelledby="bgLabel"></div>
          </div>

          <div class="envelope-picker">
            <span class="field-label" id="envLabel">${t('Конверт')}</span>
            <div class="envelope-row" id="envelopeChips" role="group" aria-labelledby="envLabel"></div>
          </div>
        </div>
      </div>
    </div>

    <div id="siteAdSlot"></div>

    ${aboutSectionHtml()}
  </div>
  <footer class="site-footer">${footerHtml()}</footer>
  `;
  mountSiteAd(true);

  document.getElementById('occasionChips').innerHTML = OCCASIONS.map(o =>
    `<div class="chip ${state.occasion===o.id?'active':''}" tabindex="0" role="button" aria-pressed="${state.occasion===o.id}" onclick="setOccasion('${o.id}')" onkeydown="activateOnKey(event)">
      <span class="chip-ic">${occasionIconSvg(o.id, state.occasion===o.id ? '#FAF3E7' : o.color)}</span>${tr(o.label)}
    </div>`
  ).join('');

  document.getElementById('vaseChips').innerHTML = VASES.map(v =>
    `<div class="vase-chip ${state.vase===v.id?'active':''}" tabindex="0" role="button" aria-pressed="${state.vase===v.id}" aria-label="${tr(v.label)}" onclick="setVase('${v.id}')" onkeydown="activateOnKey(event)">
      ${vaseThumbSvg(v.id)}<span>${tr(v.label)}</span>
    </div>`
  ).join('');

  document.getElementById('flowerRows').innerHTML = flowerRowsHtml();

  // Последний "своп" — не фиксированный цвет, а native <input type=color>:
  // лента может быть в тон повода/наряда получателя, а не только одним из
  // 6 заранее выбранных оттенков. Сама метка-кружок красится либо в уже
  // выбранный кастомный цвет (если он активен), либо в радужный градиент —
  // подсказка "тут можно выбрать свой", а не просто ещё один непонятный
  // серый кружок среди цветных.
  const isCustomRibbon = !RIBBONS.includes(state.ribbon);
  document.getElementById('ribbonSwatches').innerHTML = RIBBONS.map((c,i)=>
    `<div class="swatch ${state.ribbon===c?'sel':''}" style="background:${c}" tabindex="0" role="button" aria-label="${t('Цвет')} ${t('Лента').toLowerCase()} №${i+1}" aria-pressed="${state.ribbon===c}" onclick="setRibbon('${c}')" onkeydown="activateOnKey(event)"></div>`
  ).join('') + `<label class="swatch swatch-custom ${isCustomRibbon?'sel':''}" style="${isCustomRibbon?`background:${state.ribbon};`:''}" title="${t('Свой цвет ленты')}">
      <input type="color" value="${isCustomRibbon?state.ribbon:'#C97B86'}" oninput="setRibbon(this.value)" aria-label="${t('Свой цвет ленты')}">
    </label>`;

  document.getElementById('bgChips').innerHTML = BACKGROUNDS.map(b=>
    `<div class="bg-chip ${state.background===b.id?'active':''}" style="background:${b.css}" tabindex="0" role="button" aria-label="${t('Фон сцены')}: ${tr(b.label)}" aria-pressed="${state.background===b.id}" onclick="setBackground('${b.id}')" onkeydown="activateOnKey(event)"></div>`
  ).join('');

  document.getElementById('envelopeChips').innerHTML = ENVELOPES.map(en=>
    `<div class="envelope-chip ${state.envelope===en.id?'active':''}" tabindex="0" role="button" aria-pressed="${state.envelope===en.id}" aria-label="${tr(en.label)}" onclick="setEnvelope('${en.id}')" onkeydown="activateOnKey(event)">
      ${envelopeSvg(occ.color, en.id, 44, 32)}
      <span>${tr(en.label)}</span>
    </div>`
  ).join('');

  document.getElementById('melodyChips').innerHTML = MELODIES.map(m =>
    `<div class="chip ${state.melody===m.id?'active':''}" tabindex="0" role="button" aria-pressed="${state.melody===m.id}" onclick="setMelody('${m.id}')" onkeydown="activateOnKey(event)">${tr(m.label)}</div>`
  ).join('');

  document.getElementById('msgFontChips').innerHTML = MESSAGE_FONTS.map(f =>
    `<div class="chip ${state.messageFont===f.id?'active':''}" style="font-family:${f.css};" tabindex="0" role="button" aria-pressed="${state.messageFont===f.id}" onclick="setMessageFont('${f.id}')" onkeydown="activateOnKey(event)">${tr(f.label)}</div>`
  ).join('');

  document.getElementById('toInput').oninput = e=>{ state.to=e.target.value; updatePreviewText(); };
  document.getElementById('fromInput').oninput = e=>{ state.from=e.target.value; updatePreviewText(); };
  document.getElementById('msgInput').oninput = e=>{
    state.message=e.target.value; updatePreviewText();
    const cc = document.getElementById('charCount');
    cc.textContent = state.message.length+'/400';
    cc.classList.toggle('warn', state.message.length>360);
  };
  const rd = document.getElementById('revealDate'); if(rd) rd.onchange = e=>{ state.revealDate = e.target.value; };
  const rt = document.getElementById('revealTime'); if(rt) rt.onchange = e=>{ state.revealTime = e.target.value; };

  renderPreviewBouquet();
  updatePreviewText();
  syncPreviewSnow();
  fetchHeroCardCount();
  initScrollReveal();

  // Капча — только для гостей (см. комментарий у createTurnstileId ниже):
  // вошедший в аккаунт уже проходил её при регистрации.
  createTurnstileId = null;
  if(!session.user && appConfig.turnstileSiteKey){
    renderTurnstile('createTurnstile').then(id => { createTurnstileId = id; });
  }
}

function leafIcon(){
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" style="margin-right:2px;" aria-hidden="true"><path d="M4 20C4 12 9 4 20 4C20 15 12 20 4 20Z" fill="#8CA087" stroke="#5C7457" stroke-width="1"/><path d="M4 20C8 15 12 11 18 6" stroke="#5C7457" stroke-width="1"/></svg>`;
}

// Открыта ли выпадающая панель "ещё" в шапке на узких экранах (RU/EN, тема,
// "О сервисе", "Мои открытки") — см. topbarHtml() и .topbar-more в main.css.
let topbarMenuOpen = false;
function toggleTopbarMenu(){ topbarMenuOpen = !topbarMenuOpen; renderRoute(); }
function closeTopbarMenu(){ if(topbarMenuOpen){ topbarMenuOpen = false; renderRoute(); } }
function menuIconSvg(){
  return `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6H17M3 10H17M3 14H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
}

// Общий топбар для всех "внутренних" страниц (конструктор, мои открытки,
// аккаунт, юридические страницы) — держит навигацию и состояние входа
// в одном месте, чтобы не дублировать разметку по страницам.
// Какой пункт шапки соответствует текущему экрану — его отмечаем
// aria-current="page" (для скринридеров; в новогоднем оформлении под ним
// ещё рисуется треугольник, см. html.ny в main.css). Пункты внутри
// выпадающего меню ("Мои открытки" и т.п.) не отмечаем — они скрыты за кнопкой.
function topbarCurrent(){
  const h = location.hash;
  if(h === '#dates') return 'dates';
  if(h === '#login' || h === '#register' || h === '#forgot' || h === '#account' || h.startsWith('#reset=')) return 'account';
  return '';
}
function topbarHtml(){
  const cur = topbarCurrent();
  const curAttr = (name) => cur === name ? ' aria-current="page"' : '';
  return `<div class="topbar">
    <div class="brand" tabindex="0" role="link" onclick="goHome()" onkeydown="activateOnKey(event)" style="cursor:pointer;">${leafIcon()}${BRAND}</div>
    <div class="topbar-actions">
      <button class="theme-toggle" onclick="toggleTheme()" aria-label="${uiTheme==='dark'?t('Включить светлую тему'):t('Включить тёмную тему')}" title="${uiTheme==='dark'?t('Включить светлую тему'):t('Включить тёмную тему')}">${themeIconSvg(uiTheme)}</button>
      <a class="topbar-pill" href="#dates"${curAttr('dates')} aria-label="${t('Важные даты')}">${badgeIconSvg('bell','currentColor',16)}<span class="topbar-pill-label">${t('Важные даты')}</span><span class="topbar-new-badge">${t('новое')}</span></a>
      <a class="topbar-pill topbar-support-btn" href="https://ko-fi.com/vivorose" target="_blank" rel="noopener noreferrer" aria-label="${t('Поддержать')}">${badgeIconSvg('coffee','currentColor',16)}<span class="topbar-pill-label">${t('Поддержать')}</span></a>
      <div class="topbar-more ${topbarMenuOpen?'open':''}" id="topbarMore">
        <button class="topbar-menu-btn" onclick="toggleTopbarMenu()" aria-expanded="${topbarMenuOpen}" aria-label="${t('Меню')}">${menuIconSvg()}</button>
        <div class="topbar-more-backdrop" onclick="if(event.target===this) closeTopbarMenu()"></div>
        <div class="topbar-more-panel">
          <div class="topbar-more-lang">
            <div class="lang-switch" role="group" aria-label="Language / Язык">
              <button class="lang-btn ${uiLang==='ru'?'active':''}" aria-pressed="${uiLang==='ru'}" onclick="closeTopbarMenu();setLang('ru')">RU</button>
              <button class="lang-btn ${uiLang==='en'?'active':''}" aria-pressed="${uiLang==='en'}" onclick="closeTopbarMenu();setLang('en')">EN</button>
            </div>
          </div>
          <a class="topbar-pill" href="#" onclick="event.preventDefault();closeTopbarMenu();scrollToAbout()">${badgeIconSvg('info','currentColor',16)}${t('О сервисе')}</a>
          <a class="topbar-pill" href="#mine" onclick="closeTopbarMenu()">${badgeIconSvg('envelope','currentColor',16)}${t('Мои открытки')}</a>
          <a class="topbar-pill" href="/group-card">${badgeIconSvg('gift','currentColor',16)}${t('Собрать всей компанией')}</a>
        </div>
      </div>
      ${session.user
        ? `<button class="topbar-pill"${curAttr('account')} onclick="location.hash='account'">${badgeIconSvg('you','currentColor',16)}${esc(session.user.name || session.user.email.split('@')[0])}</button>`
        : `<button class="topbar-pill"${curAttr('account')} onclick="location.hash='login'">${badgeIconSvg('you','currentColor',16)}${t('Войти')}</button>`}
    </div>
  </div>`;
}
// Ссылка "О сервисе" в шапке доступна на любой странице сайта — сам блок
// с описанием есть только на главной (renderCreator), поэтому если мы не там,
// сперва уходим на главную (как goHome), и только потом скроллим к блоку —
// иначе на, например, странице входа просто ничего не произошло бы.
function scrollToAbout(){
  const scroll = () => {
    const el = document.getElementById('about');
    if(el) el.scrollIntoView({behavior:'smooth', block:'start'});
  };
  if(location.pathname !== '/' || location.hash || location.search){
    history.replaceState(null, '', '/');
    renderRoute();
    requestAnimationFrame(scroll);
  } else {
    scroll();
  }
}
function footerHtml(){
  // /blog(/en) — реальный путь вне SPA (статические файлы, см. public/blog/),
  // поэтому обычная ссылка, а не хэш-роут.
  const blogHref = uiLang === 'ru' ? '/blog/' : '/blog/en/';
  return `${BRAND} — ${t('соберите открытку за пару минут и отправьте ссылкой')} · <a href="${blogHref}">${t('Блог')}</a> · <a href="#privacy">${t('Конфиденциальность')}</a> · <a href="#terms">${t('Условия использования')}</a> · <a href="mailto:vivorosesupport@gmail.com">${t('Написать нам')}</a> · <a href="https://ko-fi.com/vivorose" target="_blank" rel="noopener noreferrer">☕ ${t('Поддержать проект')}</a>`;
}

const OCCASION_ICON = {birthday:'cake',foryou:'you', love:'heart', thanks:'gift', congrats:'star', sorry:'feather', justbecause:'sprout', sympathy:'leaf'};
// Цвета декоративных бейджей вне контекста повода ("Как это работает", FAQ на
// главной, "всей компанией") — три фирменных акцента: роза / золото / шалфей,
// те же, что у первых панелей конструктора (PANEL_ACCENT_HEX). Раньше тут был
// один розовый на все 6 кружков подряд — читались одним пятном; теперь по
// одному на шаг/вопрос, в пределах уже существующей палитры.
// Литералы hex, а не var(--rose) и т.п.: значения inline-SVG собираются в JS
// до вставки в DOM, где CSS-переменные не читаются; эти акценты в тёмной теме
// не переопределяются (см. :root[data-theme="dark"] в main.css), так что не
// "разъедутся".
const HOME_BADGE_ACCENTS = ['#C97B86', '#B98A4A', '#5C7457'];
// Сами фигуры (в системе координат 0..16) вынесены отдельно от occasionIconSvg —
// нужны в двух местах: маленькая иконка повода (чипы, подпись под карточкой)
// и рассыпанный узор на карточках-примерах на витрине (см. stagePatternSvg).
// Один и тот же нарисованный вручную язык иконок в обоих масштабах — чтобы
// узор на фоне не выглядел вставкой из другого источника.
function iconShapeMarkup(name, color){
  const paths = {
    cake:`<path d="M2 9 Q8 6.2 14 9" fill="none" stroke="${color}" stroke-width="1.3" stroke-linecap="round"/><rect x="2" y="9" width="12" height="5" rx="1" fill="none" stroke="${color}" stroke-width="1.3"/><line x1="8" y1="6" x2="8" y2="2.5" stroke="${color}" stroke-width="1.2" stroke-linecap="round"/><circle cx="8" cy="1.6" r="1" fill="${color}"/>`,
    heart:`<path d="M8 13.4C3 10 1.5 6.6 3.4 4.4C5 2.5 8 3.3 8 6C8 3.3 11 2.5 12.6 4.4C14.5 6.6 13 10 8 13.4Z" fill="${color}"/>`,
    gift:`<rect x="2.2" y="6.5" width="11.6" height="7" rx=".5" fill="none" stroke="${color}" stroke-width="1.2"/><line x1="2.2" y1="9.2" x2="13.8" y2="9.2" stroke="${color}" stroke-width="1.1"/><line x1="8" y1="6.5" x2="8" y2="13.5" stroke="${color}" stroke-width="1.1"/><path d="M8 6.5C6.3 6.5 5.4 4.8 6.3 3.8C7.2 3.2 8 4.6 8 6.5C8 4.6 8.8 3.2 9.7 3.8C10.6 4.8 9.7 6.5 8 6.5Z" fill="none" stroke="${color}" stroke-width="1.1"/>`,
    star:`<path d="M8 1.4L9.3 6.1L14 6.4L10.3 9.2L11.6 13.8L8 11L4.4 13.8L5.7 9.2L2 6.4L6.7 6.1Z" fill="${color}"/>`,
    you:`<circle cx="8" cy="4.2" r="2.3" fill="${color}"/><path d="M8 6.8C5.2 6.8 3.5 9 3.8 12.5L4.6 15L11.4 15L12.2 12.5C12.5 9 10.8 6.8 8 6.8Z" fill="${color}"/>`,
    feather:`<path d="M13 2.2C9.4 3 5.6 6.6 3.4 12.6M13 2.2C11.2 5 9.4 6.8 6.6 8.6M13 2.2C10.4 4 8.4 5 5.6 5.8" fill="none" stroke="${color}" stroke-width="1.1" stroke-linecap="round"/>`,
    sprout:`<circle cx="8" cy="8" r="1.6" fill="#B98A4A"/>${[0,60,120,180,240,300].map(a=>`<ellipse cx="${8+Math.cos(a*Math.PI/180)*4.2}" cy="${8+Math.sin(a*Math.PI/180)*4.2}" rx="2.6" ry="1.7" fill="${color}" transform="rotate(${a} ${8+Math.cos(a*Math.PI/180)*4.2} ${8+Math.sin(a*Math.PI/180)*4.2})"/>`).join('')}`,
    leaf:`<path d="M8 13.6C4 13.2 2.3 9.4 3.4 5C5 5.4 6.8 6.6 8 9C8 5.8 9.7 3.8 12.7 2.4C14.5 6.6 13 12.2 8.4 13.5C8.3 13.55 8.15 13.58 8 13.6Z" fill="none" stroke="${color}" stroke-width="1.2" stroke-linejoin="round"/><path d="M8 13C8 9.6 8.4 6.8 12 3" fill="none" stroke="${color}" stroke-width="1" stroke-linecap="round" opacity=".55"/>`,
    // Не привязан ни к одному поводу (нет в OCCASION_ICON) — используется
    // только как самостоятельная декоративная иконка "отправки" (см.
    // badgeIconSvg/шаг "Отправьте ссылкой" на главной).
    envelope:`<rect x="1.6" y="3.6" width="12.8" height="9" rx="1.2" fill="none" stroke="${color}" stroke-width="1.2"/><path d="M2.2 4.3L8 9L13.8 4.3" fill="none" stroke="${color}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    // Ниже — иконки для шапки сайта (topbarHtml), не поводов: раньше три из
    // пяти кнопок были голым текстом без иконки, а две другие — с эмодзи
    // (☕/🔔) вместо нарисованной вручную "азбуки" фигур, что и создавало
    // ощущение вразнобой (разные шрифты/цвета эмодзи против монохромных
    // иконок). Теперь все пять — один и тот же рисованный язык.
    info:`<circle cx="8" cy="8" r="6.3" fill="none" stroke="${color}" stroke-width="1.2"/><circle cx="8" cy="5.1" r=".9" fill="${color}"/><line x1="8" y1="7.4" x2="8" y2="11.4" stroke="${color}" stroke-width="1.3" stroke-linecap="round"/>`,
    bell:`<path d="M8 2.3C5.6 2.3 4.8 4.6 4.8 7.2C4.8 9.6 4.2 10.6 3.4 11.3H12.6C11.8 10.6 11.2 9.6 11.2 7.2C11.2 4.6 10.4 2.3 8 2.3Z" fill="none" stroke="${color}" stroke-width="1.2" stroke-linejoin="round"/><path d="M6.5 12.6C6.5 13.5 7.2 14.1 8 14.1C8.8 14.1 9.5 13.5 9.5 12.6" fill="none" stroke="${color}" stroke-width="1.2" stroke-linecap="round"/>`,
    coffee:`<path d="M3.2 6.2H10.8V10.2C10.8 11.6 9.7 12.6 8.4 12.6H5.6C4.3 12.6 3.2 11.6 3.2 10.2V6.2Z" fill="none" stroke="${color}" stroke-width="1.2"/><path d="M10.8 7.3H11.7C12.6 7.3 13.2 8 13.2 8.8C13.2 9.6 12.6 10.3 11.7 10.3H10.8" fill="none" stroke="${color}" stroke-width="1.1"/><path d="M5.6 4.6C5.6 4 6.1 3.8 6.1 3.2C6.1 2.8 5.8 2.6 5.8 2.2" stroke="${color}" stroke-width=".9" stroke-linecap="round" fill="none" opacity=".6"/><path d="M8.4 4.6C8.4 4 8.9 3.8 8.9 3.2C8.9 2.8 8.6 2.6 8.6 2.2" stroke="${color}" stroke-width=".9" stroke-linecap="round" fill="none" opacity=".6"/>`
  };
  return paths[name] || '';
}
function occasionIconSvg(id, color){
  return `<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">${iconShapeMarkup(OCCASION_ICON[id], color)}</svg>`;
}
// Та же нарисованная вручную "азбука" фигур, что и у occasionIconSvg, но не
// привязана к конкретному поводу — для декоративных бейджей в местах, где
// иконка иллюстрирует шаг/ответ, а не конкретный повод ("Как это работает"
// и карточки FAQ в aboutSectionHtml). Крупнее (24×24 по умолчанию), но та же
// координатная сетка 0..16, что и у мелких иконок — контур не "плывёт".
function badgeIconSvg(name, color, size = 24){
  return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true">${iconShapeMarkup(name, color)}</svg>`;
}
// Рассыпанные по кольцу вдоль краёв сцены иконки (см. homeExampleCardHtml) —
// фиксированные координаты/поворот/размер, а не Math.random(): иначе узор
// "прыгал" бы при каждой перерисовке (смена языка/темы). Кольцо, а не вся
// площадь — середину сцены всё равно закрывает "бумажная" карточка сверху.
//
// Раньше все точки садились почти у самого края (x/y≈0.5/99.5) — при таком
// маленьком отступе от 0/100 бОльшая часть крупной иконки уходила уже за
// пределы 0..100%, то есть обрезалась не карточкой, а собственным
// overflow:hidden самой сцены (скруглённый угол буквально отрезал половину
// фигурки) — отсюда и жалоба "почти не видно, обрезаны". Теперь два вида
// точек:
//  - full:true — целиком помещается в поле у края (центр на half-размера
//    от 0/100, сама фигурка ни разу не пересекает ни край сцены, ни край
//    "бумажной" карточки) — видна на 100%;
//  - остальные — крупнее, центр ровно у самого края сцены (не заходит за
//    0/100), но краем задевает "бумажную" карточку — заметная её бОльшая
//    часть видна, меньшая тонет за карточкой, как будто иконка выглядывает
//    из-за неё, а не обрублена углом.
const PATTERN_SPOTS = [
  // видны целиком — маленький угол поворота нарочно (у повёрнутого квадрата
  // фактический охват по осям больше самого размера — на угле ~15° почти на
  // четверть; при поле в 5-6.5% крупный поворот сам по себе утаскивал край
  // фигурки под карточку, даже когда сам size с запасом умещался). Значения
  // подобраны и перепроверены через offsetLeft/offsetTop/offsetWidth прямо
  // в браузере на двух карточках с разной длиной текста (там, где поле у́же
  // всего) — а не через getBoundingClientRect: та возвращает уже повёрнутый
  // прямоугольник, и для карточки с собственным наклоном (--tilt) сравнение
  // через неё врёт (может показывать 100% перекрытия там, где на самом деле
  // 0%) — тем самым же поворотом, что и сама карточка, тем же образом
  // повёрнута и "бумажная" карточка внутри, поэтому их взаимное
  // расположение в СВОИХ координатах (не считая transform) — то, что
  // реально нужно сравнивать.
  {x:1.5,y:20, r:-4, size:4.83, full:true},
  {x:1.5,y:80, r:4,  size:4.83, full:true},
  {x:94, y:22, r:4,  size:4.83, full:true},
  {x:94, y:78, r:-4, size:4.83, full:true},
  {x:35, y:1.4,r:4,  size:4.14, full:true},
  {x:65, y:95, r:-4, size:4.14, full:true},
  // крупнее, слегка выглядывают из-за карточки
  {x:2,  y:50, r:5,  size:9.66},
  {x:89, y:50, r:-5, size:9.66},
  {x:50, y:2,  r:5,  size:8.97},
  {x:50, y:94, r:-5, size:8.28},
  {x:20, y:2,  r:-5, size:8.97},
  {x:80, y:94, r:5,  size:8.28}
];
// Раньше все фигурки лежали в одном общем <svg viewBox="0 0 100 100"
// preserveAspectRatio="none"> — а сцена не квадратная (заметно выше, чем
// шире), и "none" растягивал этот viewBox под её реальные пропорции сильнее
// по одной оси, чем по другой. Значит и каждая фигурка внутри (нарисованная
// в квадратных координатах 16×16) растягивалась вместе с ним — сердечки и
// звёзды выходили вытянутыми. Теперь у каждой иконки свой собственный
// квадратный <svg> (позиционирован процентами через CSS, .home-card-pattern-icon
// в main.css) — масштабируется только целиком, без перекоса пропорций.
function stagePatternSvg(iconName, color, opacity){
  const items = PATTERN_SPOTS.map(p =>
    `<span class="home-card-pattern-icon" style="left:${p.x}%; top:${p.y}%; width:${p.size}%; transform:translate(-50%,-50%) rotate(${p.r}deg); opacity:${opacity};">
      <svg viewBox="0 0 16 16" aria-hidden="true">${iconShapeMarkup(iconName, color)}</svg>
    </span>`
  ).join('');
  return `<div class="home-card-pattern" aria-hidden="true">${items}</div>`;
}

// "Настоящее место" за карточкой, привязанное к выбранному ФОНУ (BACKGROUNDS),
// а не к поводу (тем занимается stagePatternSvg выше, оба слоя сосуществуют
// на одной сцене) — намёк на подоконник/ночное небо/сад/снег вместо
// плоской заливки. .bg-scene-dot — свой квадратный SVG на каждый акцент
// с процентным left/top (тот же приём против перекоса пропорций, что и у
// PATTERN_SPOTS выше); "полоса" внизу (сугроб/трава/горизонт) — отдельный
// широкий и низкий SVG на всю ширину сцены, растяжение по X ей не вредит,
// в отличие от круглых фигур.
function bgSceneSvg(bgId){
  // Уникальный id на каждый вызов (та же причина, что у petalGradient в
  // flowerHead) — сцена одного и того же фона рисуется на странице не один
  // раз (несколько карточек-примеров с одинаковым background), и общий id
  // градиента переопределял бы себя между вызовами.
  const rid = () => 'sc'+Math.random().toString(36).slice(2,9);
  const strip = (defs, d) => `<svg class="bg-scene-strip" viewBox="0 0 300 30" preserveAspectRatio="none" aria-hidden="true"><defs>${defs}</defs>${d}</svg>`;
  // Линейный градиент вместо плоской opacity-заливки — низ (ближе к
  // зрителю) плотнее, верх сходит в прозрачность, как у настоящего сугроба/
  // травы/дымки у горизонта, а не ровный залитый прямоугольник.
  const stripFade = (id, color, opBottom) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0"/><stop offset="100%" stop-color="${color}" stop-opacity="${opBottom}"/></linearGradient>`;
  // overflow:visible — без него SVG по умолчанию обрезает содержимое ровно
  // по границе viewBox; blur-свечение (у луны/солнца/звёзд ниже) физически
  // красится и ЗА пределами своей фигуры, и без этого атрибута обрезалось
  // плоским краем viewBox — выглядело как светящийся ПРЯМОУГОЛЬНИК вместо
  // мягкого ореола (сам blur никуда не делся, просто его срезало по рамке).
  const dot = (x,y,size,inner) => `<span class="bg-scene-dot" style="left:${x}%; top:${y}%; width:${size}%;"><svg viewBox="0 0 10 10" style="overflow:visible" aria-hidden="true">${inner}</svg></span>`;
  const star = (c,o,glow) => {
    const g = glow ? `<circle cx="5" cy="5" r="3" fill="${c}" opacity="${o*.35}" style="filter:blur(1.2px)"/>` : '';
    return `${g}<path d="M5 0L6.2 3.8L10 5L6.2 6.2L5 10L3.8 6.2L0 5L3.8 3.8Z" fill="${c}" opacity="${o}"/>`;
  };
  const flake = (c,o,rot) => `<path d="M5 0V10M0 5H10M1.5 1.5L8.5 8.5M1.5 8.5L8.5 1.5" stroke="${c}" stroke-width="1" stroke-linecap="round" opacity="${o}" transform="rotate(${rot} 5 5)"/><circle cx="5" cy="5" r=".6" fill="${c}" opacity="${o}"/>`;
  // Тот же трёхстопный градиент, что petalGradient у настоящих цветов —
  // и не просто "по той же логике", а буквально важная деталь, которую
  // раньше упустил: там 0%→light, 60%→САМ ЦВЕТ, 100%→dark, то есть на
  // всей средней части фигуры лежит настоящий, узнаваемый цвет, а блик —
  // маленькое яркое пятно, а не основа. Двухстопный вариант (0%→light,
  // 100%→dark) на уже светлых пастельных тонах (розовый сакуры, светлый
  // акцент) высветлял центр почти до белого — на маленьком размере вся
  // фигура читалась белёсым пятном/жемчужиной, а не цветным лепестком:
  // тон был не по краям, а буквально не показан почти нигде.
  const shaded = (color) => {
    const id = rid();
    const light = lighten(color, 16), dark = darken(color, 16);
    return {
      defs: `<radialGradient id="${id}" cx="35%" cy="28%" r="80%"><stop offset="0%" stop-color="${light}"/><stop offset="55%" stop-color="${color}"/><stop offset="100%" stop-color="${dark}"/></radialGradient>`,
      fill: `url(#${id})`
    };
  };
  const petal = (color,o) => {
    const s = shaded(color);
    return `<defs>${s.defs}</defs><ellipse cx="5" cy="5" rx="4.4" ry="2.8" fill="${s.fill}" opacity="${o}" transform="rotate(-35 5 5)"/>`;
  };

  // --- Общие «кирпичики» сложных сцен («Новый год», «Ночь», «Зима») ---
  // Снежинка в квадрате 10×10 той же формы, что в новогодней шапке сайта (три
  // штриха + «ёлочки» на концах лучей). v: 1 — как в шапке; 2 — со второй
  // «ёлочкой» ближе к центру; 3 — шестиугольник в середине и бусины на кончиках.
  // Под основным рисунком — потолще и размытая копия (glowColor/glowOp): на тёмной
  // сцене это свечение, на светлой — морозная белая кайма вокруг синих штрихов.
  const R6 = 4.5;
  const flake6 = (o, rot, v, color, glowColor, glowOp) => {
    let d = '';
    for(const a of [0,60,120]) d += `<path d="M5 ${5-R6}V${5+R6}" transform="rotate(${a} 5 5)"/>`;
    for(let i=0;i<6;i++){
      d += `<path d="M3.75 ${(5-R6*0.74).toFixed(2)}L5 ${(5-R6*0.5).toFixed(2)}L6.25 ${(5-R6*0.74).toFixed(2)}" transform="rotate(${i*60} 5 5)"/>`;
      if(v===2) d += `<path d="M4.15 ${(5-R6*0.42).toFixed(2)}L5 ${(5-R6*0.26).toFixed(2)}L5.85 ${(5-R6*0.42).toFixed(2)}" transform="rotate(${i*60} 5 5)"/>`;
    }
    let extra = '';
    if(v===3){
      extra = `<path d="M5 3.6L6.2 4.3V5.7L5 6.4L3.8 5.7V4.3Z"/>`;
      for(let i=0;i<6;i++) extra += `<circle cx="5" cy="${(5-R6-0.1).toFixed(2)}" r=".38" fill="${color}" stroke="none" transform="rotate(${i*60} 5 5)"/>`;
    }
    const body = d + extra;
    return `<g transform="rotate(${rot} 5 5)" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="${o}">
        <g stroke="${glowColor}" stroke-width="1.5" opacity="${glowOp}" style="filter:blur(.45px)">${body}</g>
        <g stroke="${color}" stroke-width=".55">${body}</g>
      </g>`;
  };
  // scene-flake — крючок для CSS: у открытой открытки такие снежинки приглушаются
  // (чтобы не ложиться на строки пожелания), а звёзды, боке и ёлки остаются как есть.
  const fl = (x,y,size,o,rot,v,color,glowColor,glowOp) =>
    dot(x,y,size,flake6(o,rot,v,color,glowColor,glowOp)).replace('class="bg-scene-dot"', 'class="bg-scene-dot scene-flake"');
  const bokeh = (c,o,r) => `<circle cx="5" cy="5" r="${r}" fill="${c}" opacity="${o}" style="filter:blur(1.1px)"/>`;
  // Ёлка — три яруса и ствол в квадрате 10×10 (низ квадрата = земля), снежная
  // шапочка на макушке (cap).
  const fir = (shade, cap) => `<path d="M5 .4L7.4 3.4H6.2L8.2 6.2H6.8L8.9 9.2H1.1L3.2 6.2H1.8L3.8 3.4H2.6Z" fill="${shade}"/><rect x="4.5" y="9.1" width="1" height=".9" fill="${shade}"/><path d="M5 .4L6.3 2.1L5 1.6L3.7 2.1Z" fill="${cap || '#fff'}" opacity=".75"/>`;
  // Мерцание звезды: класс bg-twinkle + индивидуальные период и сдвиг (CSS-переменные),
  // чтобы не мигали хором. Под prefers-reduced-motion мерцание выключено (main.css).
  const twinkle = (html, dur, delay) => html.replace('class="bg-scene-dot" style="', `class="bg-scene-dot bg-twinkle" style="--tw:${dur}s;--twd:${delay}s;`);

  if(bgId==='night'){
    // Богаче, чем «луна и пять звёзд» — слои, как у настоящей ночной открытки
    // (сзади вперёд): свечения неба и ореол луны (в самом фоне, BACKGROUNDS.night) →
    // звёздная пыль → крупные мерцающие искры → луна (ореол — в фоне, см. BACKGROUNDS.night) →
    // падающая звезда → горы в два слоя. Серп вырезан маской (а не кругом цвета
    // фона, как раньше): с широким ореолом закрашенный «откус» был бы виден
    // тёмным диском на светлом свечении.
    const moonBody = rid(), cut = rid(), far = rid(), near = rid(), streak = rid();
    const S = '#F3EEE3', LAV = '#C9D2FF';
    // Звёздная пыль — детерминированно (простой генератор с фиксированным зерном):
    // рисунок одинаков при каждой отрисовке, а не «прыгает» при перерисовке.
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let dust = '';
    for(let i=0;i<38;i++){
      const x = (2 + rnd()*96).toFixed(1), y = (2 + rnd()*68).toFixed(1), sz = (0.9 + rnd()*0.9).toFixed(2), o = (0.22 + rnd()*0.55).toFixed(2);
      dust += dot(x, y, sz, `<circle cx="5" cy="5" r="2.6" fill="${rnd() > .8 ? LAV : S}" opacity="${o}"/>`);
    }
    const sparkles =
      twinkle(dot(18,14,4.2,star(S,'.95',true)), 3.6, -1.1) + twinkle(dot(7,38,3,star(LAV,'.75',true)), 4.4, -2.6) +
      twinkle(dot(36,7,2.8,star(S,'.8',true)), 3.1, -0.4) + twinkle(dot(61,21,3.4,star(S,'.85',true)), 5, -3.2) +
      dot(93,47,3.2,star(LAV,'.7',true)) + dot(47,31,2.2,star(S,'.5',false)) + twinkle(dot(26,57,2.6,star(LAV,'.6',true)), 3.8, -1.9);
    // Горы: форма намеренно пологая — слой растягивается на всю ширину сцены
    // (preserveAspectRatio="none"), и крутые пики на узком телефоне стали бы шипами.
    const mountains = strip(
      `<linearGradient id="${far}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#5B518F"/><stop offset="100%" stop-color="#2C2A54"/></linearGradient><linearGradient id="${near}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1F2142"/><stop offset="100%" stop-color="#14162E"/></linearGradient>`,
      `<path d="M0,30 L0,22 L22,16 L40,20 L62,12 L86,19 L112,14 L136,21 L162,13 L190,20 L218,12 L246,19 L272,15 L300,20 L300,30 Z" fill="url(#${far})" opacity=".92"/><path d="M0,30 L0,26 L30,22 L56,25 L92,20 L122,25 L152,23 L186,26 L224,21 L258,25 L300,22 L300,30 Z" fill="url(#${near})"/>`
    );
    return `<div class="bg-scene bg-scene--night" aria-hidden="true">
    ${dust}
    <svg class="bg-scene-moon" viewBox="0 0 20 20" style="overflow:visible" aria-hidden="true">
      <defs>
        <radialGradient id="${moonBody}" cx="32%" cy="28%" r="75%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="65%" stop-color="${S}"/><stop offset="100%" stop-color="#DACFBB"/></radialGradient>
        <mask id="${cut}" maskUnits="userSpaceOnUse" x="-5" y="-5" width="30" height="30"><rect x="-5" y="-5" width="30" height="30" fill="#fff"/><circle cx="13" cy="8" r="8" fill="#000"/></mask>
      </defs>
      <circle cx="10" cy="10" r="9" fill="${S}" opacity=".12" style="filter:blur(2px)"/>
      <g mask="url(#${cut})">
        <circle cx="10" cy="10" r="8" fill="url(#${moonBody})"/>
        <circle cx="5.3" cy="12" r=".9" fill="#B9AE98" opacity=".35"/><circle cx="7.6" cy="15.3" r=".6" fill="#B9AE98" opacity=".3"/><circle cx="4.7" cy="8.7" r=".5" fill="#B9AE98" opacity=".3"/>
      </g>
    </svg>
    ${sparkles}
    <svg viewBox="0 0 40 4" style="position:absolute;left:22%;top:21%;width:17%;transform:rotate(-22deg);overflow:visible" aria-hidden="true">
      <defs><linearGradient id="${streak}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".85"/></linearGradient></defs>
      <rect x="0" y="1.4" width="39" height=".9" rx=".45" fill="url(#${streak})"/><circle cx="39.4" cy="1.85" r="1.2" fill="#fff" style="filter:blur(.35px)"/>
    </svg>
    ${mountains}
  </div>`;
  }
  if(bgId==='snow'){
    // «Зима» — светлая сцена. Раньше: белые снежинки на почти белом (еле видны)
    // и один сугроб. Теперь (сзади вперёд): мягкие облака → морозные углы и тёплый
    // рассвет у горизонта (CSS, .bg-scene--snow::before) → синие снежинки с
    // белой каймой (на светлом фоне белые не читаются) → холмы, снежные ёлки и
    // искры на снегу.
    const g = rid(), hb = rid(), cf = rid(), cblur = rid();
    const FR = '#6E88B6';
    const fS = (x,y,size,o,rot,v) => fl(x,y,size,o,rot,v,FR,'#FFFFFF',.95);
    // Облако — ОДИН силуэт (плоское основание + три шапки), а не стопка эллипсов
    // с собственным градиентом у каждого: раньше у каждого эллипса был виден свой
    // край, и облако читалось связкой шаров. Градиент общий (userSpaceOnUse), так
    // что вся группа красится как одна фигура, а лёгкое размытие убирает жёсткий
    // контур.
    const cloud = (x,y,s,o) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}" filter="url(#${cblur})"><g fill="url(#${cf})"><rect x="-15" y="-1" width="30" height="7" rx="3.5"/><circle cx="-7" cy="-1" r="5.5"/><circle cx="2" cy="-4" r="8"/><circle cx="11" cy="0" r="5"/></g></g>`;
    const clouds = `<svg class="bg-scene-clouds" viewBox="0 0 100 60" aria-hidden="true">
      <defs>
        <linearGradient id="${cf}" gradientUnits="userSpaceOnUse" x1="0" y1="-12" x2="0" y2="6"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#F4F8FC"/><stop offset="1" stop-color="#D3E1EF"/></linearGradient>
        <filter id="${cblur}" x="-25%" y="-40%" width="150%" height="190%"><feGaussianBlur stdDeviation=".7"/></filter>
      </defs>
      ${cloud(80,14,1,.55)}${cloud(22,25,1.3,.8)}${cloud(52,7,.6,.4)}
    </svg>`;
    const hills = strip(
      `<linearGradient id="${hb}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#B4CCE3" stop-opacity="0"/><stop offset="100%" stop-color="#B4CCE3" stop-opacity=".85"/></linearGradient><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFFFFF" stop-opacity=".9"/><stop offset="100%" stop-color="#E3EEF7" stop-opacity="1"/></linearGradient>`,
      `<path d="M0,15 Q50,5 110,13 Q180,22 240,9 Q275,5 300,11 L300,30 L0,30 Z" fill="url(#${hb})"/><path d="M0,24 Q75,10 150,22 Q225,32 300,14 L300,30 L0,30 Z" fill="url(#${g})"/>`
    );
    return `<div class="bg-scene bg-scene--snow" aria-hidden="true">
    ${clouds}
    ${hills}
    ${dot(9,91,7,fir('#8ea8c6','#fff'))}${dot(16,94,4.8,fir('#9fb6cf','#fff'))}${dot(86,92,7.5,fir('#8ea8c6','#fff'))}${dot(93,95,5,fir('#9fb6cf','#fff'))}${dot(32,96,3.8,fir('#a9bdd3','#fff'))}${dot(68,96,4.2,fir('#a9bdd3','#fff'))}
    ${dot(24,97,2,star('#9db6d9','.9',false))}${dot(52,95,1.8,star('#9db6d9','.8',false))}${dot(78,97,2.2,star('#9db6d9','.9',false))}${dot(42,98,1.6,star('#9db6d9','.7',false))}
    ${fS(7,9,7.5,.95,12,3)}${fS(90,13,7,.9,-8,2)}${fS(93,58,7.5,.9,20,1)}${fS(5,56,6.5,.85,-14,2)}${fS(82,84,6.2,.8,6,3)}
    ${fS(24,6,4.6,.8,-20,1)}${fS(43,12,4,.7,25,2)}${fS(66,5,4.8,.8,10,3)}${fS(12,30,4.4,.75,18,1)}${fS(88,34,4.2,.75,-12,3)}${fS(18,72,4.6,.7,-6,2)}${fS(75,70,4,.7,14,1)}
    ${fS(34,22,2.8,.5,0,1)}${fS(58,24,2.6,.45,30,2)}${fS(52,40,2.4,.4,-18,1)}${fS(30,52,2.6,.4,10,3)}${fS(70,50,2.4,.4,22,2)}${fS(46,66,2.6,.38,0,1)}${fS(60,80,2.6,.4,-24,2)}${fS(28,88,2.8,.45,8,1)}
  </div>`;
  }
  if(bgId==='newyear'){
    // Богаче, чем просто "снежинки на градиенте" — слои, как у настоящей
    // новогодней открытки (сзади вперёд): холодное свечение за центром (CSS,
    // .bg-scene--newyear::before) → тёплые размытые огни-боке (гирлянда не в
    // фокусе) → снежинки трёх узоров и трёх размеров → золотые звёзды → холмы,
    // ёлки и сугроб внизу. Снежинки — той же формы, что в новогодней шапке
    // сайта (три штриха + «ёлочки» на концах лучей): раньше тут были
    // восьмилучевые «крестики» (flake() выше), рядом с шапкой это смотрелось
    // грубо. Центр (где потом лежит текст) оставлен спокойным: крупное и яркое
    // — по краям, в середине только мелкое и бледное.
    const g = rid(), back = rid();
    const W = '#FFFFFF', GOLD = '#F2D58A', ROSE = '#F4A3AE', ICE = '#9DC4F5';
    // Снежинки сцены — общие flake6/fl (см. выше): белые, со свечением.
    const fN = (x,y,size,o,rot,v) => fl(x,y,size,o,rot,v,W,W,.28);
    const hills = strip(
      stripFade(g,'#8FB0DA',.30) + `<linearGradient id="${back}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0D2440" stop-opacity="0"/><stop offset="100%" stop-color="#0D2440" stop-opacity=".62"/></linearGradient>`,
      `<path d="M0,16 Q50,6 110,14 Q180,22 240,10 Q275,6 300,12 L300,30 L0,30 Z" fill="url(#${back})"/><path d="M0,24 Q75,10 150,22 Q225,32 300,14 L300,30 L0,30 Z" fill="url(#${g})"/>`
    );
    // bg-scene--newyear — ещё и крючок для CSS: свечение за центром (::before) и
    // приглушение снежинок у открытой открытки (.view-stage.is-open, см. openCard).
    return `<div class="bg-scene bg-scene--newyear" aria-hidden="true">
    ${dot(6,80,10,bokeh(GOLD,.22,4.2))}${dot(16,92,7,bokeh(ROSE,.2,4))}${dot(92,78,11,bokeh(GOLD,.2,4.2))}${dot(84,92,8,bokeh(ROSE,.18,4))}${dot(4,40,8,bokeh(ICE,.2,4))}${dot(95,44,9,bokeh(GOLD,.16,4))}${dot(30,4,8,bokeh(ICE,.14,4))}${dot(72,3,9,bokeh(ROSE,.12,4))}
    ${hills}
    ${dot(9,91,7,fir('#0b2038'))}${dot(16,94,4.8,fir('#0e2a46'))}${dot(86,92,7.5,fir('#0b2038'))}${dot(93,95,5,fir('#0e2a46'))}${dot(32,96,3.8,fir('#12304f'))}${dot(68,96,4.2,fir('#12304f'))}
    ${fN(7,9,7.5,.95,12,3)}${fN(90,13,7,.9,-8,2)}${fN(93,58,7.5,.9,20,1)}${fN(5,56,6.5,.85,-14,2)}${fN(82,84,6.2,.8,6,3)}
    ${fN(24,6,4.6,.8,-20,1)}${fN(43,12,4,.7,25,2)}${fN(66,5,4.8,.8,10,3)}${fN(12,30,4.4,.75,18,1)}${fN(88,34,4.2,.75,-12,3)}${fN(18,72,4.6,.7,-6,2)}${fN(75,70,4,.7,14,1)}
    ${fN(34,22,2.8,.5,0,1)}${fN(58,24,2.6,.45,30,2)}${fN(52,40,2.4,.4,-18,1)}${fN(30,52,2.6,.4,10,3)}${fN(70,50,2.4,.4,22,2)}${fN(46,66,2.6,.38,0,1)}${fN(60,80,2.6,.4,-24,2)}${fN(28,88,2.8,.45,8,1)}
    ${dot(20,20,4,star(GOLD,'.95',true))}${dot(80,26,3.2,star(GOLD,'.8',true))}${dot(50,3.5,2.6,star(GOLD,'.7',true))}
  </div>`;
  }
  if(bgId==='sakura'){
    // Сзади вперёд: розовая дымка (CSS, .bg-scene--sakura::before) → дальний хребет в
    // дымке и холм с опавшими лепестками (горизонт) → две цветущие ветки в верхних
    // углах → падающие лепестки → два размытых цветка на переднем плане (глубина
    // резкости). Цветок — пять лепестков С ВЫЕМКОЙ на кончике (главный признак
    // сакуры), у основания лепесток темнее, посередине тычинки. Один общий
    // градиент лепестка (по высоте самого лепестка), а не свой на каждый цветок.
    const pg = rid(), hf = rid(), hn = rid();
    const notch = r => `M0,0 C${(-r*.5).toFixed(2)},${(-r*.3).toFixed(2)} ${(-r*.66).toFixed(2)},${(-r*.92).toFixed(2)} ${(-r*.17).toFixed(2)},${(-r).toFixed(2)} L0,${(-r*.86).toFixed(2)} L${(r*.17).toFixed(2)},${(-r).toFixed(2)} C${(r*.66).toFixed(2)},${(-r*.92).toFixed(2)} ${(r*.5).toFixed(2)},${(-r*.3).toFixed(2)} 0,0Z`;
    const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="${pg}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#E37FA6"/><stop offset=".38" stop-color="#F3B4CB"/><stop offset=".8" stop-color="#FBE3EC"/><stop offset="1" stop-color="#FFF4F8"/></linearGradient></defs></svg>`;
    const blossom = (cx,cy,r,rot,o) => {
      let p = '', st = '';
      for(let i=0;i<5;i++) p += `<path transform="rotate(${i*72})" d="${notch(r)}" fill="url(#${pg})" stroke="#D56F98" stroke-opacity=".35" stroke-width="${(r*.035).toFixed(3)}"/>`;
      for(let i=0;i<7;i++){
        const a = (i*51+12)*Math.PI/180, l = r*.5, x = Math.sin(a)*l, y = -Math.cos(a)*l;
        st += `<path d="M0 0L${x.toFixed(2)} ${y.toFixed(2)}" stroke="#D9608D" stroke-width="${(r*.028).toFixed(3)}" opacity=".8"/><circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(r*.05).toFixed(3)}" fill="#C23F6E"/>`;
      }
      return `<g transform="translate(${cx} ${cy}) rotate(${rot})" opacity="${o}">${p}${st}<circle r="${(r*.1).toFixed(2)}" fill="#C94F7C" opacity=".85"/></g>`;
    };
    const BARK = '#6B4A58';
    const twig = (d,w) => `<path d="${d}" fill="none" stroke="${BARK}" stroke-width="${w}" stroke-linecap="round" opacity=".78"/>`;
    const bud = (x,y,rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse cx="0" cy="-.9" rx=".62" ry=".95" fill="#E98DB0"/><ellipse cx="0" cy="-1.2" rx=".34" ry=".5" fill="#F6C3D6" opacity=".8"/></g>`;
    const branchMain = `<svg class="bg-scene-branch" viewBox="0 0 40 40" aria-hidden="true">
      ${twig('M41.5,-1 C35,6 28.5,9.5 21,17 C16.5,21.5 13.5,26.5 10.5,34',1.7)}${twig('M10.5,34 C10,35.6 9.7,36.6 9.4,37.6',.6)}
      ${twig('M31,7.4 C29,4.2 26,2.8 22.2,3.4',.9)}${twig('M25,12.6 C27.5,15.5 28.5,19 28.2,23.6',.9)}${twig('M17.8,20.8 C14,19.6 10.2,19.8 6.2,21.4',.8)}${twig('M35.3,3.8 C37,6 38,8.5 38.3,11.5',.7)}
      ${bud(25,3.2,-70)}${bud(28.9,18,15)}${bud(11,19.6,-80)}${bud(33.3,9.8,30)}
      ${blossom(11.8,31,2,15,.9)}${blossom(15.2,24.4,2.5,-20,.92)}${blossom(6.2,21.4,2.3,35,.9)}${blossom(28.2,23.6,2.6,-35,.92)}
      ${blossom(21,17,2.9,20,.95)}${blossom(38.3,11.5,2.1,55,.9)}${blossom(26.4,12,3.4,-15,.96)}${blossom(22.2,3.4,2.8,10,.94)}
      ${blossom(31.6,7.8,3.1,35,.96)}${blossom(36.6,3.7,3.3,-10,.97)}
    </svg>`;
    const branchSmall = `<svg class="bg-scene-branch-left bg-scene-branch-left--sm" viewBox="0 0 40 40" aria-hidden="true">
      ${twig('M41,0 C34,4 28,8 22,15 C18,19 15,24 13,30',1.5)}${twig('M28,7.5 C27,4 24.5,2.5 21.5,3',.8)}${twig('M20.5,17 C23,19.5 24,22.5 23.5,26',.7)}
      ${bud(24.2,16.5,25)}
      ${blossom(13.6,29,1.9,30,.85)}${blossom(23.5,26,2.2,-40,.85)}${blossom(16.5,21.5,2.5,10,.88)}${blossom(21.6,3.2,2.4,0,.88)}
      ${blossom(22.5,14.6,3.1,40,.9)}${blossom(28.5,8.2,2.8,-25,.92)}${blossom(35,4.2,3,20,.93)}
    </svg>`;
    // Отдельный лепесток (10×10, основание внизу). bl — размытие (передний план).
    const loose = (x,y,size,rot,o,bl,ground) => {
      const html = dot(x,y,size,`<g transform="translate(5 8.6) rotate(${rot})" opacity="${o}"${bl ? ` style="filter:blur(${bl}px)"` : ''}><path d="${notch(7.6)}" fill="url(#${pg})" stroke="#D56F98" stroke-opacity=".3" stroke-width=".12"/></g>`);
      return ground ? html : html.replace('class="bg-scene-dot"', 'class="bg-scene-dot scene-drift"');
    };
    const bokehBlossom = (x,y,size,rot,o) => dot(x,y,size,`<g style="filter:blur(.9px)">${blossom(5,5,4.2,rot,o)}</g>`).replace('class="bg-scene-dot"', 'class="bg-scene-dot scene-drift"');
    const horizon = `<div class="bg-scene-horizon">
      <svg class="bg-scene-hill" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${hf}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D8BEDD" stop-opacity=".5"/><stop offset="1" stop-color="#E8CFE2" stop-opacity=".8"/></linearGradient></defs><path d="M0,30 Q30,24 70,27 Q105,29 140,21 Q165,12 190,19 Q225,27 260,22 Q285,19 300,23 L300,50 L0,50Z" fill="url(#${hf})"/></svg>
      <svg class="bg-scene-hill" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${hn}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6CFDD" stop-opacity=".92"/><stop offset="1" stop-color="#F0BBD0" stop-opacity=".97"/></linearGradient></defs><path d="M0,38 Q60,31 120,36 Q190,42 245,34 Q275,30 300,33 L300,50 L0,50Z" fill="url(#${hn})"/></svg>
      ${loose(12,88,1.8,75,.8,0,true)}${loose(25,80,1.5,-40,.75,0,true)}${loose(38,92,2,20,.8,0,true)}${loose(52,84,1.4,110,.7,0,true)}${loose(63,90,1.9,-65,.8,0,true)}${loose(76,82,1.6,35,.75,0,true)}${loose(88,90,2,-15,.8,0,true)}${loose(95,80,1.4,70,.7,0,true)}
    </div>`;
    return `<div class="bg-scene bg-scene--sakura" aria-hidden="true">
    ${defs}
    ${horizon}
    ${branchSmall}
    ${branchMain}
    ${loose(14,38,3.4,-30,.85)}${loose(86,44,3,40,.8)}${loose(22,62,2.6,100,.75)}${loose(78,70,3.6,-70,.8)}${loose(40,15,2.4,20,.7)}${loose(60,10,2.2,-110,.65)}
    ${loose(10,75,3,60,.7)}${loose(92,82,2.6,-20,.7)}${loose(34,84,2,140,.6)}${loose(66,90,2.2,-50,.6)}${loose(48,48,1.8,70,.4)}${loose(30,40,1.6,-10,.35)}${loose(70,36,1.7,120,.38)}
    ${loose(8,52,5.6,15,.55,.8)}${loose(95,22,5,-35,.55,.8)}
    ${bokehBlossom(4,93,16,25,.5)}${bokehBlossom(98,64,11,-30,.45)}
  </div>`;
  }
  if(bgId==='sunset'){
    // Сзади вперёд: небо (фон + лиловая дымка сверху, CSS .bg-scene--sunset::before)
    // → лучи от солнца (CSS) → вытянутые облака-полосы с розовым «подбрюшьем» →
    // птицы → ГОРИЗОНТ: солнце с широким ореолом наполовину за дальними холмами,
    // потом ближние холмы и кипарисы → золотая пыль и искры. Горизонт собран в
    // одном блоке .bg-scene-horizon, размер которого задан шириной сцены (а не
    // высотой): у открытки на телефоне сцена вытянута вверх, и когда солнце и
    // холмы считались от высоты, солнце то висело в воздухе, то пряталось целиком.
    const sunBody = rid(), halo = rid(), hf = rid(), hn = rid(), cblur = rid();
    const bird = (c,o) => `<path d="M.8 5.6Q2.7 3.4 5 5.3Q7.3 3.4 9.2 5.6" fill="none" stroke="${c}" stroke-width=".75" stroke-linecap="round" stroke-linejoin="round" opacity="${o}"/>`;
    const cypress = c => `<path d="M5 .2C7 2.6 7.5 6.6 6.4 9.9H3.6C2.5 6.6 3 2.6 5 .2Z" fill="${c}"/>`;
    // Дерево на холме: base — линия земли в % высоты горизонта (высота квадрата в
    // этих единицах = size*6, потому что горизонт в 6 раз уже, чем широк).
    const tree = (x,base,size,c) => dot(x, base - size*3 + 2, size, cypress(c));
    const streak = (cx,cy,rx,ry,c,o) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${c}" opacity="${o}"/>`;
    const clouds = `<svg class="bg-scene-clouds" viewBox="0 0 100 60" aria-hidden="true">
      <defs><filter id="${cblur}" x="-10%" y="-100%" width="120%" height="300%"><feGaussianBlur stdDeviation=".55"/></filter></defs>
      <g filter="url(#${cblur})">
        ${streak(26,11,22,1.5,'#FFE6C9',.7)}${streak(30,13.2,17,1.1,'#E58E86',.5)}
        ${streak(80,18,18,1.3,'#FFE6C9',.6)}${streak(76,20,13,.9,'#E58E86',.45)}
        ${streak(14,26,13,1,'#FFE6C9',.5)}${streak(18,27.8,9,.8,'#E58E86',.4)}
      </g>
    </svg>`;
    const BD = '#7B4651';
    const horizon = `<div class="bg-scene-horizon">
      <div class="bg-scene-rays"></div>
      <svg class="bg-scene-sun" viewBox="0 0 20 20" style="overflow:visible" aria-hidden="true">
        <defs>
          <radialGradient id="${halo}" cx="10" cy="10" r="26" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFE9B8" stop-opacity=".78"/><stop offset=".25" stop-color="#FFDFA0" stop-opacity=".5"/><stop offset=".45" stop-color="#FFD0A0" stop-opacity=".26"/><stop offset=".65" stop-color="#FFC09A" stop-opacity=".1"/><stop offset=".85" stop-color="#FFC09A" stop-opacity=".03"/><stop offset="1" stop-color="#FFC09A" stop-opacity="0"/></radialGradient>
          <radialGradient id="${sunBody}" cx="38%" cy="34%" r="70%"><stop offset="0%" stop-color="#FFF6DC"/><stop offset="60%" stop-color="#FBE3B0"/><stop offset="100%" stop-color="#F4C98A"/></radialGradient>
        </defs>
        <circle cx="10" cy="10" r="26" fill="url(#${halo})"/>
        <circle cx="10" cy="10" r="8.6" fill="#FFF1CF" opacity=".35" style="filter:blur(1.2px)"/>
        <circle cx="10" cy="10" r="8" fill="url(#${sunBody})"/>
      </svg>
      <svg class="bg-scene-hill" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${hf}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EDB59F" stop-opacity=".92"/><stop offset="1" stop-color="#E39F8C" stop-opacity=".97"/></linearGradient></defs><path d="M0,24 Q35,14 80,20 Q120,26 165,15 Q215,6 255,16 Q282,21 300,15 L300,50 L0,50Z" fill="url(#${hf})"/></svg>
      <svg class="bg-scene-hill" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${hn}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E39F8C" stop-opacity=".94"/><stop offset="1" stop-color="#D78B7E" stop-opacity=".97"/></linearGradient></defs><path d="M0,38 Q50,28 105,35 Q165,43 220,32 Q265,26 300,31 L300,50 L0,50Z" fill="url(#${hn})"/></svg>
      ${tree(8,68,5,'#B86A6C')}${tree(13,66,3.6,'#C07A78')}${tree(90,58,5.4,'#B86A6C')}${tree(95,58,3.8,'#C07A78')}
    </div>`;
    return `<div class="bg-scene bg-scene--sunset" aria-hidden="true">
    ${clouds}
    ${dot(22,31,3.2,bird(BD,.75))}${dot(27,27,2.6,bird(BD,.7))}${dot(17,35,2.2,bird(BD,.65))}${dot(30,34,1.8,bird(BD,.6))}${dot(74,22,2.8,bird(BD,.72))}${dot(79,25,2.2,bird(BD,.66))}${dot(70,26,1.8,bird(BD,.6))}
    ${horizon}
    ${dot(18,52,5,bokeh('#FFE9B8',.5,3.4))}${dot(82,48,4,bokeh('#FFE9B8',.45,3.4))}${dot(30,70,3,bokeh('#FFE9B8',.4,3.4))}${dot(70,66,6,bokeh('#FFE9B8',.4,3.4))}${dot(12,18,3.4,bokeh('#FFE9B8',.4,3.4))}${dot(90,12,5,bokeh('#FFE9B8',.4,3.4))}${dot(50,28,2.4,bokeh('#FFE9B8',.3,3.4))}${dot(62,80,3.2,bokeh('#FFE9B8',.4,3.4))}
    ${twinkle(dot(36,40,2.4,star('#FFF3D6','.9',true)),4.2,0)}${twinkle(dot(64,34,2,star('#FFF3D6','.8',true)),5,1.4)}${twinkle(dot(46,60,1.8,star('#FFF3D6','.7',true)),3.6,.7)}
  </div>`;
  }
  if(bgId==='sage'){
    // «Шалфей» — луг с эвкалиптовой веткой. Сзади вперёд: светлая дымка (в самом фоне,
    // BACKGROUNDS.sage) → две ветки в верхних углах (круглые листья парами вдоль
    // стебля, у каждого жилка и свой оттенок: зелёный, светлый, голубовато-зелёный) →
    // падающие листья, бабочка, пыльца → «горизонт»: два зелёных холма, пучки травы и
    // ромашки. Листья растут не «веером в одну точку», а от стебля вперёд, к кончику
    // ветки — честная геометрия по касательной кривой, как у настоящей ветки.
    const gA = rid(), gB = rid(), gC = rid(), hf = rid(), hn = rid();
    const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      <linearGradient id="${gA}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#7E9A78"/><stop offset="1" stop-color="#ADC3A5"/></linearGradient>
      <linearGradient id="${gB}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#8DA88A"/><stop offset="1" stop-color="#BDD0B4"/></linearGradient>
      <linearGradient id="${gC}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#86A39A"/><stop offset="1" stop-color="#B6CCC3"/></linearGradient>
    </defs></svg>`;
    const GR = [gA,gB,gC,gB];
    const f2 = v => v.toFixed(2);
    // Круглый лист «монеткой» (как у эвкалипта): основание в (0,0), кончик вверх.
    const leafPath = r => `M0,0 C${f2(-r*.9)},${f2(-r*.3)} ${f2(-r*.95)},${f2(-r*1.45)} 0,${f2(-r*1.75)} C${f2(r*.95)},${f2(-r*1.45)} ${f2(r*.9)},${f2(-r*.3)} 0,0Z`;
    const leaf = (x,y,ang,r,gi,o) => `<g transform="translate(${f2(x)} ${f2(y)}) rotate(${ang.toFixed(1)})" opacity="${o}"><path d="${leafPath(r)}" fill="url(#${GR[gi%4]})" stroke="#6F8A68" stroke-opacity=".28" stroke-width="${(r*.04).toFixed(3)}"/><path d="M0,${f2(-r*.12)} L0,${f2(-r*1.5)}" stroke="#6F8A68" stroke-opacity=".4" stroke-width="${(r*.045).toFixed(3)}" stroke-linecap="round"/></g>`;
    // Ветка: кубическая кривая p[0..3]; n пар листьев вдоль неё, размер от rMax к rMin.
    const euc = (p, n, rMax, rMin, sw) => {
      const pt = t => { const u = 1-t; return [u*u*u*p[0][0]+3*u*u*t*p[1][0]+3*u*t*t*p[2][0]+t*t*t*p[3][0], u*u*u*p[0][1]+3*u*u*t*p[1][1]+3*u*t*t*p[2][1]+t*t*t*p[3][1]]; };
      const tg = t => { const u = 1-t; return [3*u*u*(p[1][0]-p[0][0])+6*u*t*(p[2][0]-p[1][0])+3*t*t*(p[3][0]-p[2][0]), 3*u*u*(p[1][1]-p[0][1])+6*u*t*(p[2][1]-p[1][1])+3*t*t*(p[3][1]-p[2][1])]; };
      const dirOf = t => { const d = tg(t); return Math.atan2(d[0], -d[1]) * 180 / Math.PI; };
      let out = `<path d="M${p[0]} C${p[1]} ${p[2]} ${p[3]}" fill="none" stroke="#6F8A68" stroke-width="${sw}" stroke-linecap="round" opacity=".8"/>`;
      for(let i=0;i<n;i++){
        const t = .1 + .82*(n>1 ? i/(n-1) : 0), r = rMax - (rMax-rMin)*(n>1 ? i/(n-1) : 0), a = dirOf(t), q = pt(t);
        out += leaf(q[0],q[1], a-58-(i%3)*4, r, i, .93) + leaf(q[0],q[1], a+58+(i%2)*5, r*.92, i+1, .9);
      }
      const e = pt(1);
      return out + leaf(e[0],e[1], dirOf(1), rMin*1.1, 0, .93);
    };
    const branchMain = `<svg class="bg-scene-branch-left" viewBox="0 0 40 40" aria-hidden="true">
      ${euc([[41,-1],[33,6],[21,13],[11,34]], 8, 2.7, 1.5, 1.2)}
      ${euc([[31.4,6.95],[29,3.5],[25,1.5],[20,2]], 4, 2, 1.3, .8)}
    </svg>`;
    const branchSmall = `<svg class="bg-scene-branch bg-scene-branch--sm" viewBox="0 0 40 40" aria-hidden="true">
      ${euc([[41,-1],[35,4],[28,8],[20,17]], 5, 2.5, 1.5, 1.1)}
    </svg>`;
    const drift = h => h.replace('class="bg-scene-dot"', 'class="bg-scene-dot scene-drift"');
    // Отдельный лист (10×10, основание внизу); bl — размытие (передний план).
    const loose = (x,y,size,rot,o,gi,bl) => drift(dot(x,y,size,`<g transform="translate(5 8.4) rotate(${rot})" opacity="${o}"${bl ? ` style="filter:blur(${bl}px)"` : ''}><path d="${leafPath(4.6)}" fill="url(#${GR[gi%4]})" stroke="#6F8A68" stroke-opacity=".28" stroke-width=".14"/><path d="M0,-.6 L0,-6.6" stroke="#6F8A68" stroke-opacity=".4" stroke-width=".18" stroke-linecap="round"/></g>`));
    const butterfly = `<g transform="rotate(18 5 5)"><path d="M5 5C3.6 2.2 1 1.4 .8 3.4C.6 5 2.6 6 5 5Z" fill="#F4DE9A" stroke="#B89A4A" stroke-width=".25"/><path d="M5 5C6.4 2.2 9 1.4 9.2 3.4C9.4 5 7.4 6 5 5Z" fill="#F4DE9A" stroke="#B89A4A" stroke-width=".25"/><path d="M5 5.2C3.8 6.4 2.4 8.4 3.6 8.8C4.6 9 5 7 5 5.2Z" fill="#EBCB78" stroke="#B89A4A" stroke-width=".25"/><path d="M5 5.2C6.2 6.4 7.6 8.4 6.4 8.8C5.4 9 5 7 5 5.2Z" fill="#EBCB78" stroke="#B89A4A" stroke-width=".25"/><path d="M5 3.8V7.2" stroke="#6B5632" stroke-width=".5" stroke-linecap="round"/></g>`;
    const daisy = (cx,cy,r) => { let p = ''; for(let i=0;i<6;i++) p += `<ellipse cx="${cx}" cy="${f2(cy-r*.62)}" rx="${f2(r*.3)}" ry="${f2(r*.62)}" fill="#fff" transform="rotate(${i*60} ${cx} ${cy})"/>`; return p + `<circle cx="${cx}" cy="${cy}" r="${f2(r*.3)}" fill="#F2C94C"/>`; };
    const tuft = c => `<path d="M1 10Q2 5.5 1.4 2.2Q3.4 6 4 10ZM3.6 10Q4.4 3.4 5.4 .6Q6.6 4.4 6.6 10ZM6 10Q7.4 5.4 8.8 3.2Q8.4 7 8.6 10Z" fill="${c}"/>`;
    const flowerStem = `<path d="M5 10C5.2 7 4.6 4.6 5 2.8" stroke="#7C9976" stroke-width=".5" fill="none" stroke-linecap="round"/><path d="M5 7.2Q3.2 6.4 2.6 5.2Q4.2 5.4 5 6.6Z" fill="#8FAA89"/>${daisy(5,2,1.9)}`;
    // Дерево/пучок на холме: base — линия земли в % высоты горизонта (высота квадрата
    // в этих единицах = size*6, потому что горизонт в 6 раз уже, чем широк).
    const onHill = (x,base,size,inner) => dot(x, base - size*3 + 2, size, inner);
    const horizon = `<div class="bg-scene-horizon">
      <svg class="bg-scene-hill" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${hf}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#CADBC2" stop-opacity=".85"/><stop offset="1" stop-color="#BBD0B2" stop-opacity=".97"/></linearGradient></defs><path d="M0,24 Q35,14 80,20 Q120,26 165,15 Q215,6 255,16 Q282,21 300,15 L300,50 L0,50Z" fill="url(#${hf})"/></svg>
      <svg class="bg-scene-hill" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${hn}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B4CAAB" stop-opacity=".94"/><stop offset="1" stop-color="#A5BD9C" stop-opacity=".98"/></linearGradient></defs><path d="M0,38 Q50,28 105,35 Q165,43 220,32 Q265,26 300,31 L300,50 L0,50Z" fill="url(#${hn})"/></svg>
      ${onHill(25,65,3.4,tuft('#8FAA89'))}${onHill(40,73,2.8,tuft('#97B091'))}${onHill(60,75,3,tuft('#8FAA89'))}${onHill(75,62,3.2,tuft('#97B091'))}
      ${onHill(6,68,5.6,flowerStem)}${onHill(11,66,4.2,flowerStem)}${onHill(92,58,5.8,flowerStem)}
      ${dot(18,80,1.4,daisy(5,5,4.2))}${dot(33,86,1.5,daisy(5,5,4.2))}${dot(47,90,1.3,daisy(5,5,4.2))}${dot(55,88,1.4,daisy(5,5,4.2))}${dot(68,84,1.5,daisy(5,5,4.2))}${dot(82,78,1.4,daisy(5,5,4.2))}${dot(10,86,1.3,daisy(5,5,4.2))}${dot(95,74,1.3,daisy(5,5,4.2))}
    </div>`;
    return `<div class="bg-scene bg-scene--sage" aria-hidden="true">
    ${defs}
    ${horizon}
    ${branchMain}
    ${branchSmall}
    ${loose(16,42,3.4,-30,.85,0)}${loose(84,48,3,40,.8,2)}${loose(24,64,2.6,100,.75,1)}${loose(78,72,3.4,-70,.8,0)}${loose(42,16,2.4,20,.7,2)}${loose(62,10,2.2,-110,.65,1)}
    ${loose(10,78,2.8,60,.7,2)}${loose(92,84,2.4,-20,.7,0)}${loose(46,50,1.8,70,.4,1)}${loose(32,36,1.6,-10,.35,0)}
    ${loose(7,56,5.4,15,.5,1,.8)}${loose(96,26,5,-35,.5,0,.8)}
    ${drift(dot(72,36,4.4,butterfly))}
    ${dot(22,24,3,bokeh('#F6F0C4',.5,3.2))}${dot(70,58,4,bokeh('#F6F0C4',.4,3.2))}${dot(52,34,2.4,bokeh('#F6F0C4',.4,3.2))}${dot(38,70,3.2,bokeh('#F6F0C4',.4,3.2))}${dot(88,14,3,bokeh('#F6F0C4',.4,3.2))}
    ${twinkle(dot(30,48,2,star('#FFFFFF','.9',true)),4.4,0)}${twinkle(dot(60,26,1.8,star('#FFFFFF','.8',true)),5.2,1.3)}${twinkle(dot(80,62,1.6,star('#FFFFFF','.8',true)),3.8,.6)}
  </div>`;
  }
  if(bgId==='blush'){
    // «Румяна» — нежная сладкая сцена. Сзади вперёд: румяная дымка (в самом фоне,
    // BACKGROUNDS.blush) → облака-«сахарная вата» (цельные силуэты, не стопка
    // эллипсов) → парящие сердечки разного размера, два размытых на переднем плане →
    // искры → «горизонт»: мягкий холм и ажурная кромка-«зубчики» с сердечками на земле.
    const hg = rid(), cf = rid(), cl = rid(), cblur = rid(), hf = rid(), hn = rid();
    const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="${hg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F9C3D3"/><stop offset="1" stop-color="#E98BAA"/></linearGradient></defs></svg>`;
    const drift = h => h.replace('class="bg-scene-dot"', 'class="bg-scene-dot scene-drift"');
    const HEART = 'M5 8.8C1.1 6.1 .7 3.2 2.8 2C4 1.3 4.8 2 5 2.9C5.2 2 6 1.3 7.2 2C9.3 3.2 8.9 6.1 5 8.8Z';
    const heartInner = (rot,o,bl) => `<g transform="rotate(${rot} 5 5)" opacity="${o}"${bl ? ` style="filter:blur(${bl}px)"` : ''}><path d="${HEART}" fill="url(#${hg})" stroke="#D96F92" stroke-opacity=".35" stroke-width=".15"/><ellipse cx="3.4" cy="3.3" rx=".9" ry=".55" fill="#fff" opacity=".6" transform="rotate(-30 3.4 3.3)"/></g>`;
    const heart = (x,y,size,rot,o,bl) => drift(dot(x,y,size,heartInner(rot,o,bl)));
    const cloud = (x,y,s,o,g) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}" filter="url(#${cblur})"><g fill="url(#${g})"><rect x="-15" y="-1" width="30" height="7" rx="3.5"/><circle cx="-7" cy="-1" r="5.5"/><circle cx="2" cy="-4" r="8"/><circle cx="11" cy="0" r="5"/></g></g>`;
    const clouds = `<svg class="bg-scene-clouds" viewBox="0 0 100 60" aria-hidden="true">
      <defs>
        <linearGradient id="${cf}" gradientUnits="userSpaceOnUse" x1="0" y1="-12" x2="0" y2="6"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#FDEFF4"/><stop offset="1" stop-color="#F3D3E1"/></linearGradient>
        <linearGradient id="${cl}" gradientUnits="userSpaceOnUse" x1="0" y1="-12" x2="0" y2="6"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="#F6EEF9"/><stop offset="1" stop-color="#E4D8F0"/></linearGradient>
        <filter id="${cblur}" x="-25%" y="-40%" width="150%" height="190%"><feGaussianBlur stdDeviation=".7"/></filter>
      </defs>
      ${cloud(80,14,1,.6,cl)}${cloud(22,25,1.3,.8,cf)}${cloud(52,7,.6,.45,cf)}
    </svg>`;
    let scallop = 'M0,36';
    for(let x=0;x<300;x+=20) scallop += ` Q${x+10},29 ${x+20},36`;
    const groundHeart = (x,y,size,rot,o) => dot(x,y,size,heartInner(rot,o,0));
    const horizon = `<div class="bg-scene-horizon">
      <svg class="bg-scene-hill" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${hf}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F0D3E3" stop-opacity=".6"/><stop offset="1" stop-color="#EBC8DC" stop-opacity=".9"/></linearGradient></defs><path d="M0,28 Q40,18 90,25 Q140,31 190,20 Q240,12 300,22 L300,50 L0,50Z" fill="url(#${hf})"/></svg>
      <svg class="bg-scene-hill" viewBox="0 0 300 50" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${hn}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8D0DB" stop-opacity=".97"/><stop offset="1" stop-color="#F0B7C7" stop-opacity=".98"/></linearGradient></defs><path d="${scallop} L300,50 L0,50Z" fill="url(#${hn})"/><path d="${scallop}" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width=".6"/></svg>
      ${groundHeart(14,86,2.2,-15,.85)}${groundHeart(30,92,1.8,12,.8)}${groundHeart(52,88,2.4,-8,.85)}${groundHeart(70,92,1.8,18,.8)}${groundHeart(86,86,2.2,-12,.85)}
    </div>`;
    return `<div class="bg-scene bg-scene--blush" aria-hidden="true">
    ${defs}
    ${clouds}
    ${horizon}
    ${heart(14,40,4.2,-18,.85)}${heart(86,36,3.6,14,.8)}${heart(24,62,3,22,.75)}${heart(78,66,4,-14,.8)}${heart(40,14,2.6,10,.7)}${heart(62,9,2.4,-20,.65)}
    ${heart(9,76,3.2,16,.7)}${heart(93,80,2.8,-10,.7)}${heart(34,82,2.2,24,.6)}${heart(66,86,2.4,-18,.6)}${heart(48,48,1.8,8,.4)}${heart(30,36,1.6,-12,.35)}${heart(70,30,1.7,20,.38)}${heart(56,70,1.6,-8,.35)}
    ${heart(6,54,6.2,12,.5,.8)}${heart(96,22,5.6,-16,.5,.8)}
    ${dot(20,20,3,bokeh('#FFFFFF',.55,3.2))}${dot(74,52,4,bokeh('#F6B6CA',.4,3.2))}${dot(52,30,2.4,bokeh('#FFFFFF',.45,3.2))}${dot(88,12,3.4,bokeh('#F6B6CA',.4,3.2))}${dot(36,70,3.2,bokeh('#FFFFFF',.45,3.2))}
    ${twinkle(dot(32,26,2.4,star('#FFFFFF','.95',true)),4,0)}${twinkle(dot(66,40,2,star('#F2C879','.85',true)),5,1.2)}${twinkle(dot(46,58,1.8,star('#FFFFFF','.9',true)),3.6,.5)}${twinkle(dot(82,22,1.8,star('#F2C879','.8',true)),4.6,2)}
  </div>`;
  }
  // cream — стандартный фон, поэтому без декора и без «сцены»: только тонкая рамка
  // «почтовой бумаги» — двойная линия цвета выцветшего золота и четыре ромбика по
  // углам. Рамка намеренно еле заметная (линии 26% и 13% непрозрачности): фон стоит у
  // большинства открыток, и он должен остаться тихим. Раньше тут был мягкий
  // кружок-свечение — он читался как «тот же кружок, что луна/солнце» и только путал;
  // рамка у самого края с другими сценами не спорит.
  if(bgId==='cream'){
    return `<div class="bg-scene bg-scene--cream" aria-hidden="true"><div class="bg-scene-frame"><i></i><i></i><i></i><i></i></div></div>`;
  }
  return '';
}
// crossedOut=false — глаз (пароль сейчас скрыт, клик покажет), true — глаз
// с чертой (пароль сейчас показан, клик снова скроет). См. passwordFieldHtml.
function eyeIconSvg(crossedOut){
  return `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M1.5 10C1.5 10 4.5 4 10 4C15.5 4 18.5 10 18.5 10C18.5 10 15.5 16 10 16C4.5 16 1.5 10 1.5 10Z" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.4"/>${crossedOut ? '<line x1="3" y1="17" x2="17" y2="3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' : ''}</svg>`;
}
// Единая разметка для поля пароля с кнопкой "показать/скрыть" — переиспользуется
// на входе, регистрации (пароль и повтор) и сбросе пароля, чтобы не дублировать
// разметку+обработчик в четырёх местах. minlength/required/autocomplete
// параметризованы, а не зашиты — у "повтора пароля" на регистрации, например,
// нет смысла в отдельном autocomplete=new-password (браузер и так предложит то
// же значение, что и в первом поле).
function passwordFieldHtml(id, placeholder, autocomplete){
  return `<div class="password-field">
    <input type="password" id="${id}" placeholder="${placeholder}" required minlength="8" autocomplete="${autocomplete}">
    <button type="button" class="password-toggle" aria-label="${t('Показать пароль')}" onclick="togglePasswordVisibility('${id}', this)">${eyeIconSvg(false)}</button>
  </div>`;
}
function togglePasswordVisibility(id, btn){
  const input = document.getElementById(id);
  const willShow = input.type === 'password';
  input.type = willShow ? 'text' : 'password';
  btn.innerHTML = eyeIconSvg(willShow);
  btn.setAttribute('aria-label', willShow ? t('Скрыть пароль') : t('Показать пароль'));
}

function plusIconSvg(){
  return `<svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2V14M2 8H14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
}
function editIconSvg(){
  return `<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M11.5 2.5L13.5 4.5L5 13L2 14L3 11L11.5 2.5Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>`;
}
function diceIconSvg(){
  return `<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="5" cy="5" r="1.1" fill="currentColor"/><circle cx="11" cy="5" r="1.1" fill="currentColor"/><circle cx="8" cy="8" r="1.1" fill="currentColor"/><circle cx="5" cy="11" r="1.1" fill="currentColor"/><circle cx="11" cy="11" r="1.1" fill="currentColor"/></svg>`;
}
// Кнопка показывает иконку того, во что переключит клик (не текущее состояние) —
// в светлой теме показываем луну ("нажми — станет тёмно"), в тёмной — солнце.
// Раньше иконка была тонким контуром 16px и терялась в интерфейсе — тут заливка
// сплошным цветом и покрупнее, чтобы кнопка сразу читалась как переключатель.
function themeIconSvg(theme){
  if(theme==='dark'){
    return `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="4.3" fill="currentColor"/><g stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="10" y1="1.2" x2="10" y2="3.6"/><line x1="10" y1="16.4" x2="10" y2="18.8"/><line x1="1.2" y1="10" x2="3.6" y2="10"/><line x1="16.4" y1="10" x2="18.8" y2="10"/><line x1="3.9" y1="3.9" x2="5.6" y2="5.6"/><line x1="14.4" y1="14.4" x2="16.1" y2="16.1"/><line x1="3.9" y1="16.1" x2="5.6" y2="14.4"/><line x1="14.4" y1="5.6" x2="16.1" y2="3.9"/></g></svg>`;
  }
  return `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M17.5 12.8A7.3 7.3 0 1 1 7.2 2.5 5.8 5.8 0 0 0 17.5 12.8Z" fill="currentColor"/></svg>`;
}

function vaseThumbSvg(type){
  if(type==='A') return `<svg width="34" height="38" viewBox="0 0 34 38" aria-hidden="true"><path d="M6 6C4 18 6 32 17 32C28 32 30 18 28 6L23 3L11 3Z" fill="#C97B5A" stroke="#9B5738" stroke-width="1"/><ellipse cx="17" cy="6" rx="6" ry="1.6" fill="#E3A583"/></svg>`;
  if(type==='B') return `<svg width="34" height="38" viewBox="0 0 34 38" aria-hidden="true"><path d="M11 4C8 12 8 26 10 32L24 32C26 26 26 12 23 4Z" fill="#DCEAEE" opacity=".68" stroke="#6E98A2" stroke-width="1.2"/><path d="M10.5 22C10 26 10.5 30 11.5 32L22.5 32C23.5 30 24 26 23.5 22Z" fill="#8FC4D2" opacity=".4"/><path d="M13 8C11.5 14 11.5 22 12.5 29" stroke="#FFFFFF" stroke-width="1.6" opacity=".65" stroke-linecap="round" fill="none"/><ellipse cx="17" cy="4" rx="6.5" ry="1.7" fill="#EFF7F8" stroke="#6E98A2" stroke-width="1"/></svg>`;
  if(type==='D') return `<svg width="34" height="38" viewBox="0 0 34 38" aria-hidden="true"><path d="M9 8L7 28L27 28L25 8Z" fill="#EDEBE4" stroke="#8C8578" stroke-width="1.2"/><rect x="10" y="28" width="14" height="4" rx="1" fill="#DED9CB" stroke="#8C8578" stroke-width="1"/><path d="M11 13Q17 20 20 26" stroke="#9C9284" stroke-width="1.2" fill="none" opacity=".8"/><path d="M22 12Q17 20 14 27" stroke="#B8B0A0" stroke-width="1" fill="none" opacity=".55"/><ellipse cx="17" cy="8" rx="9" ry="1.8" fill="#F5F3ED" stroke="#8C8578" stroke-width="1.1"/></svg>`;
  if(type==='E') return `<svg width="34" height="38" viewBox="0 0 34 38" aria-hidden="true"><path d="M8 8L6 32L28 32L26 8Z" fill="#C99A5B" stroke="#7A5A2E" stroke-width="1.2"/><path d="M13 9L11.6 31" stroke="#7A5A2E" stroke-width="1" opacity=".3"/><path d="M21 9L22.4 31" stroke="#7A5A2E" stroke-width="1" opacity=".3"/><path d="M8 15Q17 18 26 15" stroke="#5E441F" stroke-width="1.6" opacity=".5" fill="none"/><path d="M7.3 22.5Q17 25.5 26.7 22.5" stroke="#5E441F" stroke-width="1.6" opacity=".5" fill="none"/><ellipse cx="17" cy="8" rx="9" ry="1.8" fill="#DDB876" stroke="#7A5A2E" stroke-width="1.2"/></svg>`;
  if(type==='F') return `<svg width="34" height="38" viewBox="0 0 34 38" aria-hidden="true"><path d="M9 10L9 32L25 32L25 10Z" fill="#DCEAEE" opacity=".6" stroke="#6E98A2" stroke-width="1.1"/><path d="M9 24L9 32L25 32L25 24Z" fill="#8FC4D2" opacity=".4"/><rect x="7" y="4" width="20" height="6" rx="1.5" fill="#EFF7F8" stroke="#6E98A2" stroke-width="1"/><ellipse cx="17" cy="10" rx="8" ry="1.8" fill="#EFF7F8" opacity=".8" stroke="#6E98A2" stroke-width="1"/></svg>`;
  if(type==='G') return `<svg width="34" height="38" viewBox="0 0 34 38" aria-hidden="true"><rect x="6" y="13" width="22" height="19" rx="2" fill="#E7DCC8" stroke="#B9A87E" stroke-width="1"/><rect x="15" y="13" width="4" height="19" fill="#C97B86" opacity=".9"/><rect x="6" y="21" width="22" height="4" fill="#C97B86" opacity=".9"/><ellipse cx="17" cy="13" rx="11" ry="2.4" fill="#F0E8D8" stroke="#B9A87E" stroke-width="1"/></svg>`;
  if(type==='H') return `<svg width="34" height="38" viewBox="0 0 34 38" aria-hidden="true"><path d="M8 9L10 30L24 30L26 9Z" fill="#B9C0C4" stroke="#7C8489" stroke-width="1"/><path d="M10 15L24 15" stroke="#7C8489" stroke-width=".8" opacity=".4"/><path d="M10 21L24 21" stroke="#7C8489" stroke-width=".8" opacity=".4"/><path d="M12 3Q17 -2 22 3" fill="none" stroke="#7C8489" stroke-width="1.6" stroke-linecap="round"/><ellipse cx="17" cy="9" rx="9" ry="1.8" fill="#DCE2E4" stroke="#7C8489" stroke-width="1"/></svg>`;
  return `<svg width="34" height="38" viewBox="0 0 34 38" aria-hidden="true"><rect x="6" y="9" width="22" height="23" rx="3" fill="#DCC9A3" stroke="#B39B6D" stroke-width="1"/><rect x="5" y="4" width="24" height="7" rx="2" fill="#EAD9B0" stroke="#B39B6D" stroke-width="1"/></svg>`;
}

function flowerThumbSvg(type, color){
  return `<svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true">${flowerHead(type, 23, 24, color, 0, 1)}</svg>`;
}

function renderPreviewBouquet(){
  document.getElementById('pvBouquet').innerHTML = buildBouquetSVG(state, 300);
}
function updatePreviewText(){
  const occ = occasionById(state.occasion);
  document.getElementById('pvTo').textContent = state.to ? forLabel(state.to) : '';
  document.getElementById('pvText').innerHTML = esc(state.message) || `<span class="ph">${t('Текст пожелания появится здесь…')}</span>`;
  document.getElementById('pvFrom').textContent = state.from ? `— ${state.from}` : '';
  const bandStyle = occasionBadgeStyle(occ.color);
  document.getElementById('pvBand').style.background = bandStyle.bg;
  document.getElementById('pvBand').style.color = bandStyle.color;
  document.getElementById('pvBand').textContent = tr(occ.stamp);
}

function setOccasion(id){ state.occasion=id; renderCreator(); }
function setVase(id){
  state.vase=id; renderPreviewBouquet();
  document.querySelectorAll('#vaseChips .vase-chip').forEach(c=>{c.classList.remove('active'); c.setAttribute('aria-pressed','false');});
  const el = event.currentTarget.closest('.vase-chip');
  el.classList.add('active'); el.setAttribute('aria-pressed','true');
}
function setRibbon(c){
  state.ribbon=c; renderPreviewBouquet();
  document.querySelectorAll('#ribbonSwatches .swatch').forEach(s=>{s.classList.remove('sel'); s.setAttribute('aria-pressed','false');});
  // Фиксированные свопы кликают сами по себе (currentTarget === .swatch),
  // а кастомный цвет — через вложенный <input type=color>, у него
  // currentTarget — сам инпут, поэтому берём ближайший .swatch (это его
  // <label>-обёртку) и вдобавок сразу красим саму метку в выбранный цвет —
  // без этого кружок-подсказка продолжал бы показывать радужный градиент
  // вместо реально выбранного оттенка до следующей полной перерисовки.
  const target = event.currentTarget;
  const swatchEl = target.classList.contains('swatch') ? target : target.closest('.swatch');
  if(swatchEl){
    swatchEl.classList.add('sel'); swatchEl.setAttribute('aria-pressed','true');
    if(swatchEl.classList.contains('swatch-custom')) swatchEl.style.background = c;
  }
}
function setBackground(id){
  state.background = id;
  const bg = BACKGROUNDS.find(b=>b.id===id);
  const stage = document.getElementById('previewStage');
  stage.style.background = bg.css;
  stage.classList.toggle('stage-dark', !!bg.dark);
  // stage-<id> — крючок для правок под конкретный фон (см. .stage-sunset в main.css)
  BACKGROUNDS.forEach(b => stage.classList.remove('stage-'+b.id));
  stage.classList.add('stage-'+id);
  document.querySelectorAll('#bgChips .bg-chip').forEach(c=>{c.classList.remove('active'); c.setAttribute('aria-pressed','false');});
  event.currentTarget.classList.add('active'); event.currentTarget.setAttribute('aria-pressed','true');
  // Точечное обновление, как и остальное в этой функции (не renderCreator()
  // целиком) — но decor-слой сцены (bgSceneSvg) живёт вне этого набора
  // точечных правок, поэтому раньше при клике по свопу оставался от ПРЕЖНЕГО
  // фона (а если сцена начиналась с 'cream', для которого bgSceneSvg
  // возвращает '' — то есть .bg-scene вообще не существовал в разметке —
  // не появлялся вовсе, при переключении на любой другой фон). Пересоздаём
  // его так же явно, как стиль и класс stage-dark выше.
  const oldScene = document.querySelector('#previewStage .bg-scene');
  const sceneHtml = bgSceneSvg(id);
  if(oldScene) oldScene.remove();
  if(sceneHtml) document.querySelector('#previewStage .preview-hero').insertAdjacentHTML('afterbegin', sceneHtml);
  // Рассыпанный узор иконки повода (stagePatternSvg) теперь живёт только на
  // кремовом фоне — на остальных у сцены уже есть своя декорация (звёзды,
  // ветка сакуры и т.д.), и оба узора поверх друг друга читались как каша.
  // Та же логика, что и в шаблоне renderCreator (previewBg.id==='cream'),
  // просто применённая точечно при живом переключении свопа.
  const oldPattern = document.querySelector('#previewStage .home-card-pattern');
  if(oldPattern) oldPattern.remove();
  if(id === 'cream'){
    const occ = occasionById(state.occasion);
    document.querySelector('#previewStage .preview-hero').insertAdjacentHTML('afterbegin', stagePatternSvg(OCCASION_ICON[occ.id], occ.color, 0.2));
  }
}
function setEnvelope(id){ state.envelope = id; renderCreator(); }
function openFlowerPicker(){ trackEvent('action', 'flower_picker'); flowerPickerOpen = true; renderCreator(); }
function closeFlowerPicker(){ flowerPickerOpen = false; renderCreator(); }

// Разметка списка цветов внутри окошка и сводки-кнопки снаружи — вынесены в
// отдельные функции, чтобы toggleFlower/setFlowerColor/stepFlower могли
// точечно обновлять только эти два узла (см. ниже), а не весь renderCreator().
// Раньше выбор цветка внутри уже открытого окошка перерисовывал вообще всю
// страницу — окошко пересоздавалось заново и его css-анимация появления
// проигрывалась повторно, из-за чего оно заметно "мигало" при каждом клике.
function flowerRowsHtml(){
  return FLOWER_TYPES.map(f=>{
    const sel = state.flowers[f.id];
    const on = !!sel;
    const color = sel ? sel.color : f.colors[0];
    const count = sel ? sel.count : 3;
    const label = tr(f.label);
    return `<div class="flower-item ${on?'on':''}" id="fi-${f.id}">
      <div class="fi-thumb" tabindex="0" role="button" aria-pressed="${on}" aria-label="${(on?t('Убрать'):t('Добавить'))+' '+label.toLowerCase()}" onclick="toggleFlower('${f.id}')" onkeydown="activateOnKey(event)">
        ${flowerThumbSvg(f.id, color)}
        ${on?'<div class="fi-badge">✓</div>':''}
      </div>
      <div class="fi-body">
        <div class="fi-name" tabindex="0" role="button" aria-pressed="${on}" onclick="toggleFlower('${f.id}')" onkeydown="activateOnKey(event)">${label}</div>
        <div class="swatches">${f.colors.map((c,i)=>`<div class="swatch ${on&&color===c?'sel':''}" style="background:${c}" tabindex="0" role="button" aria-label="${t('Цвет')} ${label.toLowerCase()} №${i+1}" aria-pressed="${on&&color===c}" onclick="setFlowerColor('${f.id}','${c}')" onkeydown="activateOnKey(event)"></div>`).join('')}</div>
      </div>
      <div class="stepper">
        <button aria-label="${t('Меньше')} ${label.toLowerCase()}" onclick="stepFlower('${f.id}',-1)" ${!on?'disabled':''}>−</button>
        <span aria-live="polite">${count}</span>
        <button aria-label="${t('Больше')} ${label.toLowerCase()}" onclick="stepFlower('${f.id}',1)" ${(!on||count>=MAX_FLOWERS_PER_TYPE)?'disabled':''}>+</button>
      </div>
    </div>`;
  }).join('');
}
function flowerSummaryHtml(){
  const chosen = Object.keys(state.flowers).length;
  const dots = chosen
    ? FLOWER_TYPES.filter(f=>state.flowers[f.id]).map(f=>
        `<span class="flower-summary-dot" style="background:${state.flowers[f.id].color}" title="${tr(f.label)} ×${state.flowers[f.id].count}"></span>`
      ).join('')
    : `<span class="flower-summary-empty">${t('Цветы ещё не добавлены')}</span>`;
  return `${dots}
    <button type="button" class="flower-pick-btn" onclick="openFlowerPicker()">
      <span class="flower-pick-btn-icon">${chosen ? editIconSvg() : plusIconSvg()}</span>
      ${chosen ? t('Изменить цветы') : t('Добавить цветы')}
    </button>`;
}
function renderFlowerRows(){
  const el = document.getElementById('flowerRows');
  if(el) el.innerHTML = flowerRowsHtml();
}
function renderFlowerSummary(){
  const el = document.getElementById('flowerSummaryBox');
  if(el) el.innerHTML = flowerSummaryHtml();
}

function toggleFlower(id){
  if(state.flowers[id]) delete state.flowers[id];
  else { const f=FLOWER_TYPES.find(x=>x.id===id); state.flowers[id]={color:f.colors[0], count:3}; }
  renderFlowerRows(); renderFlowerSummary(); renderPreviewBouquet();
}
function setFlowerColor(id,c){
  if(!state.flowers[id]) return;
  state.flowers[id].color=c;
  renderFlowerRows(); renderFlowerSummary(); renderPreviewBouquet();
}
function stepFlower(id, d){
  if(!state.flowers[id]) return;
  const v = state.flowers[id].count + d;
  state.flowers[id].count = Math.max(0, Math.min(MAX_FLOWERS_PER_TYPE, v));
  if(state.flowers[id].count===0) delete state.flowers[id];
  renderFlowerRows(); renderFlowerSummary(); renderPreviewBouquet();
}
function toggleMusic(){
  state.music=!state.music;
  const el = document.getElementById('musicSwitch');
  el.classList.toggle('on'); el.setAttribute('aria-checked', state.music);
  document.getElementById('melodyInline').classList.toggle('show');
}
function toggleCharm(){
  state.charm=!state.charm;
  const el = document.getElementById('charmSwitch');
  el.classList.toggle('on'); el.setAttribute('aria-checked', state.charm);
  renderPreviewBouquet(); // сама подвеска рисуется внутри букета — превью нужно перерисовать
}
// Падающий снег — свой выбор отправителя, а не сезонная авто-функция: включается
// переключателем в «Дополнительно» и от даты не зависит. Для «Соболезнований»
// переключателя нет вовсе (и на стороне получателя там снег не рисуется).
function snowAllowed(occasionId){ return occasionId !== 'sympathy'; }
function toggleSnow(){
  state.snow = !state.snow;
  const el = document.getElementById('snowSwitch');
  el.classList.toggle('on'); el.setAttribute('aria-checked', state.snow);
  syncPreviewSnow();
}
// Слой снега в превью — внутри .preview-hero, в конец (DOM позже слоя сцены
// bgSceneSvg, оба z-index:-1, поэтому снег ложится над фоном, но под карточкой).
// --fall (px) задаём из реальной высоты превью: у слоя-коробки нет vh-ориентира,
// как у полноэкранного снега получателя.
function syncPreviewSnow(){
  const hero = document.querySelector('#previewStage .preview-hero');
  if(!hero) return;
  const old = hero.querySelector('.snowfall');
  if(old) old.remove();
  if(!(state.snow && snowAllowed(state.occasion))) return;
  hero.insertAdjacentHTML('beforeend', snowfallHtml(true));
  hero.querySelector('.snowfall').style.setProperty('--fall', (hero.clientHeight + 40) + 'px');
}
function setMelody(id){
  state.melody = id;
  document.querySelectorAll('#melodyChips .chip').forEach(c=>{c.classList.remove('active'); c.setAttribute('aria-pressed','false');});
  event.currentTarget.classList.add('active'); event.currentTarget.setAttribute('aria-pressed','true');
  playChime(id); // сразу даём услышать выбранную мелодию
}
function setMessageFont(id){
  state.messageFont = id;
  document.querySelectorAll('#msgFontChips .chip').forEach(c=>{c.classList.remove('active'); c.setAttribute('aria-pressed','false');});
  event.currentTarget.classList.add('active'); event.currentTarget.setAttribute('aria-pressed','true');
  const f = messageFontById(id);
  [document.getElementById('msgInput'), document.getElementById('pvText')].forEach(el=>{
    if(!el) return;
    el.style.fontFamily = f.css;
    el.style.fontSize = f.scale ? f.scale+'em' : '';
  });
}
function toggleReveal(){
  state.revealEnabled=!state.revealEnabled;
  const el = document.getElementById('revealSwitch');
  el.classList.toggle('on'); el.setAttribute('aria-checked', state.revealEnabled);
  document.getElementById('dateInline').classList.toggle('show');
}

function randomizeBouquet(){
  trackEvent('action', 'random');
  state.vase = VASES[Math.floor(Math.random()*VASES.length)].id;
  state.ribbon = RIBBONS[Math.floor(Math.random()*RIBBONS.length)];
  state.charm = Math.random() < 0.4;
  state.flowers = {};
  const shuffled = [...FLOWER_TYPES].sort(()=>Math.random()-.5);
  const pickCount = 2 + Math.floor(Math.random()*2); // 2-3 types
  shuffled.slice(0, pickCount).forEach(f=>{
    const c = f.colors[Math.floor(Math.random()*f.colors.length)];
    state.flowers[f.id] = {color:c, count: 2+Math.floor(Math.random()*3)};
  });
  if(!Object.keys(state.flowers).length){
    state.flowers.rose = {color:FLOWER_TYPES[0].colors[0], count:3};
  }
  renderCreator();
  showToast(t('Собрали для вас новый вариант'));
}

// Раньше кнопка просто дёргала букет (scale-пульс) поверх уже открытой
// карточки — превью никогда не показывало то, что реально увидит получатель
// (конверт, затем распускание букета и текста по очереди, частицы). Теперь
// это честная мини-версия настоящего открытия: карточка на миг гасится и
// накрывается конвертом (мгновенно, без transition — как "сброс" перед
// повтором), а затем проигрывается та же последовательность, что и в
// openCard() для реального получателя.
let previewReplayTimers = [];
function replayPreview(){
  const overlay = document.getElementById('pvEnvelopeOverlay');
  const bouquetWrap = document.getElementById('pvBouquetWrap');
  const band = document.getElementById('pvBand');
  const to = document.getElementById('pvTo');
  const text = document.getElementById('pvText');
  const from = document.getElementById('pvFrom');
  const stage = document.getElementById('previewStage');
  if(!overlay || !bouquetWrap || !band) return;
  trackEvent('action', 'replay');

  // Повторный клик посреди уже идущей анимации отменяет предыдущую очередь
  // таймеров, а не накладывает два "открытия" друг на друга.
  previewReplayTimers.forEach(clearTimeout);
  previewReplayTimers = [];

  // Пилюля повода гаснет вместе с остальным: у получателя до открытия виден только конверт.
  [band, bouquetWrap, to, text, from].forEach(el => { el.style.transition = 'none'; el.style.opacity = '0'; });
  bouquetWrap.style.transform = 'scale(.85)';
  overlay.classList.add('show');

  previewReplayTimers.push(setTimeout(() => {
    overlay.classList.remove('show');
    [band, bouquetWrap, to, text, from].forEach(el => { el.style.transition = ''; });
    // форсируем reflow между снятием transition:none и заданием новой цели —
    // иначе браузер схлопывает оба изменения в один кадр и переход не играет
    // (тот же приём, что и в expandPanelBody/collapsePanelBody)
    void bouquetWrap.offsetWidth;
    band.style.opacity = '1';
    bouquetWrap.style.opacity = '1';
    bouquetWrap.style.transform = 'scale(1)';
    const occ = occasionById(state.occasion);
    if(state.music) playChime(state.melody);
    if(stage) dropParticles(occ.anim, stage);
  }, 500));

  // Приглушённость "Для кого"/"от кого" теперь несёт сам цвет (--ink-soft в
  // CSS), а не opacity — на анимации открытия просто доводим до полной
  // непрозрачности, как и текст сообщения.
  previewReplayTimers.push(setTimeout(() => { to.style.opacity = '1'; text.style.opacity = '1'; }, 950));
  previewReplayTimers.push(setTimeout(() => { from.style.opacity = '1'; }, 1150));
}

/* ====================== SAVE + SHARE (без сервера — данные лежат прямо в ссылке) ====================== */

async function saveAndShare(){
  if(!state.message.trim()){
    showToast(t('Добавьте текст пожелания'));
    return;
  }
  // Тумблер "Открыть в определённый момент" включён, но дата не выбрана —
  // раньше это молча превращалось в reveal:null (то есть открытка уходила
  // БЕЗ блокировки конверта, хотя отправитель включил её и мог быть уверен,
  // что она сработает). Останавливаем и просим дату явно, а не тихо теряем
  // намерение отправителя.
  if(state.revealEnabled && !state.revealDate){
    showToast(t('Укажите дату отложенного открытия или выключите переключатель'));
    return;
  }
  const payload = {
    occasion: state.occasion, vase: state.vase, ribbon: state.ribbon,
    flowers: state.flowers, message: state.message, messageFont: state.messageFont, from: state.from, to: state.to,
    music: state.music, melody: state.melody, charm: state.charm,
    ...(snowAllowed(state.occasion) && state.snow ? { snow: true } : {}),
    envelope: state.envelope, background: state.background,
    reveal: state.revealEnabled ? (state.revealDate ? (state.revealDate+'T'+(state.revealTime||'00:00')) : null) : null,
    createdAt: Date.now()
  };

  let encoded;
  try{
    encoded = encodeCardData(payload);
  }catch(e){
    showToast(t('Не удалось создать ссылку, попробуйте ещё раз'));
    return;
  }

  // ?data= (query-строка), а не #data= (хэш) — хэш никогда не уходит на сервер,
  // поэтому боты мессенджеров (WhatsApp/Telegram и т.д.) не могли увидеть
  // персональный og:title/og:description при вставке ссылки. Сама открытка
  // при этом всё ещё целиком лежит в самой ссылке — сервер её не обязан хранить.
  const longUrl = location.origin + location.pathname + '?data=' + encoded;

  if(session.user){
    // Вошли в аккаунт — открытка сохраняется на сервере (доступна с любого
    // устройства), и это же даёт короткую ссылку /c/<id> вместо длинной
    // "?data=..." — сервер уже хранит открытку, отдавать ту же копию в самой
    // ссылке смысла нет. У гостей сервер открытку не видит и не хранит,
    // поэтому для них ссылка остаётся длинной (см. ветку else ниже).
    try{
      const res = await fetch('/api/cards', {
        method: 'POST', headers: {'Content-Type':'application/json', 'X-Lang':uiLang},
        body: JSON.stringify({ encodedData: encoded, occasion: state.occasion, to: state.to, from: state.from })
      });
      if(res.ok){
        const json = await res.json();
        if(json.card && json.card.shortId){
          renderShareScreen(location.origin + '/c/' + json.card.shortId);
          return;
        }
      } else if(res.status === 403){
        // Лимит открыток на аккаунт — не тихий фолбэк на длинную ссылку
        // (это выглядело бы как "сохранилось", хотя на деле нет), а явное
        // сообщение с подсказкой удалить старую открытку.
        const json = await res.json().catch(() => ({}));
        showToast(json.error || t('Достигнут лимит открыток'));
        return;
      }
    }catch(e){ /* сеть недоступна — используем длинную ссылку как запасной вариант */ }
    renderShareScreen(longUrl);
    return;
  }

  // гость — "Мои открытки" храним локально в этом браузере (localStorage)
  // независимо от того, получится ли короткая ссылка ниже
  try{
    let list = [];
    try{ list = JSON.parse(localStorage.getItem('my-cards') || '[]'); }catch(e){ list = []; }
    list.unshift({ id: uid(), occasion: state.occasion, to: state.to, createdAt: payload.createdAt, data: encoded });
    localStorage.setItem('my-cards', JSON.stringify(list.slice(0,50)));
  }catch(e){ /* не критично, если локальное хранилище недоступно */ }

  // Короткая ссылка и для гостей — сервер хранит открытку временно, без
  // привязки к аккаунту (см. server/routes/guestCards.js), и сам удалит её
  // по истечении срока. Это удобство, не обещанная функция — если запрос не
  // прошёл (лимит запросов, сеть недоступна), молча остаёмся на длинной
  // самодостаточной ссылке, как и раньше.
  try{
    const res = await fetch('/api/guest-cards', {
      method: 'POST', headers: {'Content-Type':'application/json', 'X-Lang':uiLang},
      body: JSON.stringify({ encodedData: encoded, occasion: state.occasion, to: state.to, from: state.from, turnstileToken: getTurnstileToken(createTurnstileId) })
    });
    if(res.ok){
      const json = await res.json();
      if(json.card && json.card.shortId){
        renderShareScreen(location.origin + '/c/' + json.card.shortId, json.card.expiresAt);
        return;
      }
    }
  }catch(e){ /* сеть недоступна — используем длинную ссылку как запасной вариант */ }

  renderShareScreen(longUrl);
}

// Дату истечения гостевой ссылки форматируем на клиенте (а не шлём готовую
// строку с сервера) — сервер уже локализует ошибки через X-Lang, но здесь
// проще переиспользовать текущий uiLang напрямую, без похода на бэкенд.
function guestExpiryText(expiresAt){
  if(!expiresAt) return t('Открытка хранится на сервере ограниченное время и будет автоматически удалена.');
  const dateStr = new Date(expiresAt).toLocaleDateString(uiLang === 'ru' ? 'ru-RU' : 'en-US', { day:'numeric', month:'long', year:'numeric' });
  const trailingDot = dateStr.endsWith('.') ? '' : '.';
  return t('Ссылка временная: открытка будет автоматически удалена с сервера') + ' ' + dateStr + trailingDot;
}
function shareFootnote(isShortLink, isGuestShortLink){
  if(isShortLink && !isGuestShortLink){
    return t('Это короткая ссылка: сама открытка хранится на сервере в вашем аккаунте, а ссылка лишь указывает на неё.')
      + ' ' + t('Копия также сохранена в разделе «Мои открытки» вашего аккаунта.');
  }
  if(isGuestShortLink){
    return t('Это короткая ссылка: открытка временно хранится на сервере без привязки к аккаунту, а ссылка лишь указывает на неё.')
      + ' ' + t('Войдите в аккаунт, чтобы открытка сохранялась без срока и не потерялась.');
  }
  return t('Ссылка полностью самодостаточна: вся открытка «зашита» в неё, отдельный сервер для её открытия не нужен.')
    + (session.user ? '' : ' ' + t('Войдите в аккаунт, чтобы копия сохранялась и не терялась при очистке браузера.'));
}
function renderShareScreen(url, expiresAt){
  // Единая точка для всех путей saveAndShare (аккаунт/гость/сетевой фолбэк на
  // длинную ссылку) — открытка успешно собрана и готова к отправке, значит
  // "создана" независимо от того, какой именно веткой сюда попали.
  // expiresAt приходит только для гостевой короткой ссылки (см. вызов в
  // saveAndShare) — открытки за аккаунтом и длинные самодостаточные ссылки
  // не истекают, поэтому для них он не передаётся.
  pingCardCreated();
  setPageTitle(t('Открытка готова'));
  // Экран "готово" — отдельный шаг в истории: кнопка "Назад" (особенно на
  // телефоне) возвращает в конструктор с уже собранной открыткой, а не уводит
  // со страницы вовсе. state живёт в памяти, поэтому renderCreator() через
  // popstate → renderRoute() показывает то же, что человек только что собрал.
  if(!(history.state && history.state.share)) history.pushState({ share:true }, '', location.href);
  const isLong = url.length > LINK_WARN_LENGTH;
  const isShortLink = /\/c\/[A-Za-z0-9]+$/.test(url);
  const isGuestShortLink = isShortLink && !session.user;
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="share-wrap">
      <div class="eyebrow">${t('готово')}</div>
      <h1 style="font-size:30px;margin-top:8px;">${t('Открытка собрана')}</h1>
      <p style="color:var(--ink-soft);margin-top:10px;">${t('Отправьте эту ссылку — она откроется как раскрывающаяся открытка с вашим букетом.')}</p>
      <div class="link-box">
        <label for="shareUrl" class="sr-only">${t('Ссылка на открытку')}</label>
        <input type="text" id="shareUrl" readonly value="${url}">
        <button class="btn btn-primary" style="padding:9px 16px;" onclick="copyLink()">${t('Копировать')}</button>
      </div>
      ${isLong ? `<div class="link-warn">${t('Ссылка получилась длинной')} (${url.length} ${t('симв.')}) — ${t('некоторые мессенджеры или SMS могут обрезать её. Если получатель не сможет открыть, попробуйте отправить QR-код ниже или сократить текст пожелания.')}</div>` : ''}
      ${isGuestShortLink ? `<div class="link-warn">${guestExpiryText(expiresAt)}</div>` : ''}
      ${shareChannelsHtml(url)}
      <div class="cta-row" style="justify-content:center;flex-wrap:wrap;">
        <button class="btn btn-ghost" onclick="openView('${url}')">${t('Предпросмотреть')}</button>
        <button class="btn btn-ghost" id="shareBtn" onclick="shareLink('${url}')">${t('Поделиться')}</button>
        <button class="btn btn-ghost" onclick="backToEditor()">${t('Редактировать')}</button>
        <button class="btn btn-ghost" onclick="location.href=location.pathname">${t('Создать ещё одну')}</button>
        ${state.occasion !== 'sympathy' ? `<button class="btn btn-ghost" onclick="downloadReminderIcs()">${t('Напомнить в следующем году')}</button>` : ''}
      </div>
      ${state.occasion !== 'sympathy' ? `<p style="font-size:12.5px;color:var(--ink-soft);margin-top:10px;text-align:center;">${t('Скачается файл-напоминание — откройте его, и он сам добавится в ваш календарь: через год в этот день придёт обычное напоминание собрать открытку снова.')}</p>` : ''}
      <details class="qr-details" id="qrBox"${isLong ? ' open' : ''}>
        <summary>${t('Показать QR-код')}</summary>
        <div class="qr-box">
          <div id="qrcode"></div>
          <div class="qr-label">${t('Отсканируйте с телефона')}</div>
        </div>
      </details>
      <p style="font-size:12.5px;color:var(--ink-mute);margin-top:30px;">${shareFootnote(isShortLink, isGuestShortLink)}</p>
    </div>
  `;
  try{
    if(window.QRCode){
      // typeNumber:0 — библиотека сама подбирает минимальную версию QR под
      // длину ссылки (по умолчанию она фиксирована и мала, а гостевые ссылки
      // могут быть по 500-1500+ символов — не помещались и давали то ли
      // ошибку, то ли код с тысячами модулей). correctLevel:L — минимальная
      // избыточность, оставляет больше места под сами данные. Размер 220px —
      // без него при таком количестве модулей код физически нечитаем камерой,
      // как бы верно он ни был закодирован.
      new QRCode(document.getElementById('qrcode'), {
        text:url, width:300, height:300,
        colorDark:'#4B2E3D', colorLight:'#FAF3E7',
        typeNumber:0, correctLevel:QRCode.CorrectLevel.L
      });
    } else {
      document.getElementById('qrBox').style.display='none';
    }
  }catch(e){ document.getElementById('qrBox').style.display='none'; }
  if(!navigator.share) document.getElementById('shareBtn').style.display='none';
}

// Генерируем .ics прямо в браузере (без похода на сервер) — календарь сам
// напомнит через год собрать новую открытку тому же человеку. Дата — ровно
// через год от сегодня, а не от state.reveal: напоминание про следующий раз,
// а не про отложенное открытие уже созданной открытки.
function icsEscape(s){
  return String(s == null ? '' : s).replace(/[\\;,]/g, m => '\\'+m).replace(/\n/g, '\\n');
}
function downloadReminderIcs(){
  const occ = occasionById(state.occasion);
  const now = new Date();
  const next = new Date(now.getFullYear()+1, now.getMonth(), now.getDate());
  const pad = n => String(n).padStart(2,'0');
  const dateStr = `${next.getFullYear()}${pad(next.getMonth()+1)}${pad(next.getDate())}`;
  const stampNow = now.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const uid = 'vivorose-' + now.getTime() + '-' + Math.random().toString(36).slice(2) + '@vivorose.com';
  const summary = t('Собрать открытку') + (state.to ? ': ' + state.to : ` (${tr(occ.label)})`);
  const description = t('Самое время собрать новую открытку с букетом на VivoRose.') + ' ' + location.origin;
  const ics = [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//VivoRose//Card Reminder//EN','CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stampNow}`,
    `DTSTART;VALUE=DATE:${dateStr}`,
    `SUMMARY:${icsEscape(summary)}`,
    `DESCRIPTION:${icsEscape(description)}`,
    'END:VEVENT','END:VCALENDAR',''
  ].join('\r\n');
  const blob = new Blob([ics], {type:'text/calendar;charset=utf-8'});
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl; a.download = 'vivorose-reminder.ics';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(blobUrl), 4000);
  showToast(t('Файл-напоминание скачан — добавьте его в свой календарь'));
}
function copyLink(){
  trackEvent('share', 'copy');
  const el = document.getElementById('shareUrl');
  el.select(); el.setSelectionRange(0, 99999);
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(el.value).then(()=>showToast(t('Ссылка скопирована'))).catch(()=>fallbackCopy());
  } else {
    fallbackCopy();
  }
  function fallbackCopy(){
    try{ document.execCommand('copy'); showToast(t('Ссылка скопирована')); }
    catch(e){ showToast(t('Скопируйте ссылку вручную')); }
  }
}
function shareLink(url){
  trackEvent('share', 'native');
  if(navigator.share){
    navigator.share({title: BRAND, text: t('Вам открытка с букетом 🌿'), url}).catch(()=>{});
  }
}

// Прямые ссылки в конкретные мессенджеры — обычный Web Share API (кнопка
// "Поделиться" выше) на десктопе часто просто недоступен, а получатели
// в основном ждут именно WhatsApp/Telegram/VK, а не системный шеринг-лист.
// opts.text — своя подпись к ссылке (для групповых открыток — без имени
// получателя в предложной конструкции, чтобы не склонять его самим),
// opts.pin === false — убрать Pinterest: для "приглашения подписать" картинка
// сайта вместо конкретного букета не нужна.
function shareChannelsHtml(url, opts){
  opts = opts || {};
  const text = opts.text || t('Вам открытка с букетом 🌿');
  const wa = 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + url);
  const tg = 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text);
  const vk = 'https://vk.com/share.php?url=' + encodeURIComponent(url) + '&title=' + encodeURIComponent(text);
  // Pinterest — единственная из этих сетей, у которой "поделиться" это в
  // первую очередь картинка, а не текст со ссылкой: как раз формат самой
  // открытки (нарисованный букет), поэтому канал добавлен отдельно, не
  // просто "ещё одна кнопка". media обязателен для их pin/create/button —
  // персональной картинки именно ЭТОГО букета сайт пока не рендерит в PNG
  // (это отдельная задача на сервер), поэтому временно берём общий
  // og-image сайта; можно будет заменить на персональный рендер конкретной
  // открытки, когда появится такой эндпоинт.
  const pinMedia = location.origin + '/og-image.jpg';
  const pin = 'https://www.pinterest.com/pin/create/button/?url=' + encodeURIComponent(url) + '&media=' + encodeURIComponent(pinMedia) + '&description=' + encodeURIComponent(text);
  // pin === false — это приглашение подписать групповую открытку, а не готовая
  // открытка: считаем их отдельно (group_wa / wa и т.д.)
  const ev = opts.pin === false ? 'group_' : '';
  return `<div class="share-channels">
    <a class="share-channel-btn wa" href="${wa}" target="_blank" rel="noopener noreferrer" onclick="trackEvent('share','${ev}wa')">WhatsApp</a>
    <a class="share-channel-btn tg" href="${tg}" target="_blank" rel="noopener noreferrer" onclick="trackEvent('share','${ev}tg')">Telegram</a>
    <a class="share-channel-btn vk" href="${vk}" target="_blank" rel="noopener noreferrer" onclick="trackEvent('share','${ev}vk')">${uiLang==='ru'?'ВКонтакте':'VK'}</a>
    ${opts.pin === false ? '' : `<a class="share-channel-btn pin" href="${pin}" target="_blank" rel="noopener noreferrer" onclick="trackEvent('share','pin')">Pinterest</a>`}
  </div>`;
}
// "Редактировать" на экране "готово": если сюда пришли через pushState выше —
// просто шаг назад по истории (так в ней не копятся лишние записи конструктора),
// иначе — прямая перерисовка.
function backToEditor(){
  if(history.state && history.state.share) history.back();
  else renderCreator();
}
function openView(url){
  trackEvent('action', 'preview_open');
  const data = new URL(url).searchParams.get('data');
  if(data) openCardLink(data);
}

/* ====================== GROUP CARD (открытка всей компанией) ======================
   Организатор (обязательно вошедший в аккаунт — см. server/routes/group.js)
   задаёт только повод и вазу — сообщение и цветы приходят от участников по
   ссылке-приглашению (/group/<id>), подписать может кто угодно без аккаунта.
   Черновик живёт на сервере (см. server/db.js), поэтому у экрана два
   состояния: "открыта для подписей" (форма добавления + список кто уже
   подписал, и кнопка закрытия у организатора) и "закрыта" (просмотр, как
   обычная открытка, но с несколькими сообщениями вместо одного). Закрывает
   организатор сам, вручную, с любого устройства — не по заранее выбранному
   сроку. v1: без модерации подписей. */

// SEO-лендинг под /group-card (server/index.js, SEO_PAGES) — у самой функции
// "открытка всей компанией" раньше не было страницы под поисковый запрос,
// только форма создания за хэшем #group-new, которая: а) не индексируется
// (хэш), б) сразу требует входа в аккаунт — человеку, который ещё не знает,
// что это такое, показывать форму логина рано. Здесь просто объясняем, как
// это работает, и ведём в ту же форму по клику на кнопку.
function renderGroupLanding(){
  const title = t('Открытка от всей компании — общий букет');
  setPageTitle(title);
  setMeta(title, t('Отправьте ссылку — и каждый добавит своё имя, пожелание и один цветок. Букет соберётся из вклада всех участников, а закрыть приём подписей сможете в любой момент.'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="wrap">
      <div class="home-hero">
        <div class="eyebrow">${t('вместе')}</div>
        <h1>${title}</h1>
        <p>${t('Вы задаёте основу — повод и вазу. Дальше отправьте ссылку остальным: каждый добавит своё имя, пожелание и один цветок. Букет соберётся из цветов всех участников — вы сами закроете приём подписей, когда решите, что открытка готова.')}</p>
        <div class="home-hero-ctas">
          <button class="btn btn-primary" onclick="location.hash='group-new'">${t('Создать общую открытку')} →</button>
        </div>
      </div>

      <div class="home-how">
        <h2>${t('Как это работает')}</h2>
        <div class="home-how-grid reveal-stagger">
          <div class="home-how-step">
            <div class="icon-badge" style="--panel-accent:${HOME_BADGE_ACCENTS[0]};">${badgeIconSvg('gift', HOME_BADGE_ACCENTS[0])}</div>
            <span class="home-how-num">01</span>
            <div class="home-how-title">${t('Задайте основу')}</div>
            <div class="home-how-text">${t('Выберите повод и вазу — это увидит каждый, кто подпишет открытку.')}</div>
          </div>
          <div class="home-how-step">
            <div class="icon-badge" style="--panel-accent:${HOME_BADGE_ACCENTS[1]};">${badgeIconSvg('sprout', HOME_BADGE_ACCENTS[1])}</div>
            <span class="home-how-num">02</span>
            <div class="home-how-title">${t('Разошлите ссылку')}</div>
            <div class="home-how-text">${t('Каждый по ссылке добавляет своё имя, пожелание и один цветок — без регистрации.')}</div>
          </div>
          <div class="home-how-step">
            <div class="icon-badge" style="--panel-accent:${HOME_BADGE_ACCENTS[2]};">${badgeIconSvg('envelope', HOME_BADGE_ACCENTS[2])}</div>
            <span class="home-how-num">03</span>
            <div class="home-how-title">${t('Закройте и отправьте')}</div>
            <div class="home-how-text">${t('Букет растёт по мере того, как подписывают открытку. Закройте приём подписей, когда решите, что готово, и отправьте получателю.')}</div>
          </div>
        </div>
      </div>

      <div class="home-final-cta reveal">
        <h2>${t('Собрать открытку всей компанией')}</h2>
        <button class="btn btn-primary" onclick="location.hash='group-new'">${t('Создать общую открытку')} →</button>
      </div>

      ${aboutSectionHtml({ group:true })}
    </div>
    <footer class="site-footer">${footerHtml()}</footer>
  `;
  initScrollReveal();
}

const groupState = { to:'', occasion:'birthday', vase:'A' };

function renderGroupCreate(){
  // Создавать открытку "всей компанией" может только вошедший в аккаунт
  // организатор (см. server/routes/group.js) — иначе закрыть её позже было бы
  // просто неоткуда. Подписывать открытку по ссылке аккаунт по-прежнему не нужен.
  // На регистрацию, а не на "Вход": на эту страницу приходят из поиска с
  // вопросом "как сделать общую открытку", а не уже зарегистрированные люди —
  // раньше им приходилось ещё и искать ссылку "Зарегистрироваться" под формой
  // входа. У тех, у кого аккаунт есть, внизу формы есть "Уже есть аккаунт? Войти".
  if(!session.user){ pendingRoute = 'group-new'; location.hash = 'register'; return; }
  setPageTitle(t('Собрать всей компанией'));
  const occ = occasionById(groupState.occasion);
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="mine-wrap">
      <div class="eyebrow">${t('вместе')}</div>
      <h1 style="font-size:26px;margin-top:8px;">${t('Собрать открытку всей компанией')}</h1>
      <p style="color:var(--ink-soft);margin-top:8px;font-size:14px;line-height:1.6;">${t('Вы задаёте основу — повод и вазу. Дальше отправьте ссылку остальным: каждый добавит своё имя, пожелание и один цветок. Букет соберётся из цветов всех участников — вы сами закроете приём подписей, когда решите, что открытка готова.')}</p>

      <div class="panel" style="margin-top:24px;">
        <span class="field-label">${t('Кому')}</span>
        <input type="text" id="groupTo" maxlength="30" placeholder="${t('Имя получателя')}" value="${esc(groupState.to)}">
      </div>

      <div class="panel">
        <span class="field-label">${t('Повод')}</span>
        <div class="chip-row" id="groupOccasionChips"></div>
      </div>

      <div class="panel">
        <span class="field-label">${t('Ваза')}</span>
        <div class="vase-row" id="groupVaseChips"></div>
      </div>

      <div style="max-width:180px;margin:4px auto 0;text-align:center;">
        <div class="preview-card" style="padding:16px 12px;" id="groupCreatePreview"></div>
        <p style="color:var(--ink-mute);font-size:12px;margin-top:8px;line-height:1.5;">${t('Букет пока пуст — его наполнят цветами те, кто подпишет открытку')}</p>
      </div>

      <div class="cta-row">
        <button class="btn btn-primary" id="groupCreateBtn" onclick="createGroupCardSubmit()">${t('Создать ссылку-приглашение')}</button>
      </div>
      <div class="auth-error" id="groupCreateError"></div>
    </div>
    <footer class="site-footer">${footerHtml()}</footer>
  `;

  document.getElementById('groupTo').oninput = e => { groupState.to = e.target.value; };

  document.getElementById('groupOccasionChips').innerHTML = OCCASIONS.map(o =>
    `<div class="chip ${groupState.occasion===o.id?'active':''}" tabindex="0" role="button" aria-pressed="${groupState.occasion===o.id}" onclick="setGroupOccasion('${o.id}')" onkeydown="activateOnKey(event)">
      <span class="chip-ic">${occasionIconSvg(o.id, groupState.occasion===o.id ? '#FAF3E7' : o.color)}</span>${tr(o.label)}
    </div>`
  ).join('');

  document.getElementById('groupVaseChips').innerHTML = VASES.map(v =>
    `<div class="vase-chip ${groupState.vase===v.id?'active':''}" tabindex="0" role="button" aria-pressed="${groupState.vase===v.id}" aria-label="${tr(v.label)}" onclick="setGroupVase('${v.id}')" onkeydown="activateOnKey(event)">
      ${vaseThumbSvg(v.id)}<span>${tr(v.label)}</span>
    </div>`
  ).join('');

  // Пустой букет (ещё без цветов от участников) — только чтобы организатор
  // сразу видел выбранную вазу/ленту, а не гадал вслепую до самой отправки.
  document.getElementById('groupCreatePreview').innerHTML = buildBouquetSVG({ flowers:{}, vase: groupState.vase, ribbon: occ.color }, 150);
}
function setGroupOccasion(id){ groupState.occasion=id; renderGroupCreate(); }
function setGroupVase(id){ groupState.vase=id; renderGroupCreate(); }

async function createGroupCardSubmit(){
  const to = groupState.to.trim();
  const errEl = document.getElementById('groupCreateError');
  errEl.textContent = '';
  if(!to){ errEl.textContent = t('Введите имя получателя'); return; }
  const btn = document.getElementById('groupCreateBtn');
  btn.disabled = true;
  try{
    const res = await fetch('/api/group', {
      method:'POST',
      headers:{'Content-Type':'application/json','X-Lang':uiLang},
      body: JSON.stringify({ to, occasion: groupState.occasion, vase: groupState.vase })
    });
    const json = await res.json();
    if(!res.ok) throw new Error(json.error || t('Не удалось создать открытку'));
    groupJustCreated = json.group.shortId;
    history.pushState(null, '', '/group/' + json.group.shortId);
    renderRoute();
  }catch(e){
    errEl.textContent = e.message;
  }finally{
    btn.disabled = false;
  }
}

// Собирает cfg.flowers для buildBouquetSVG из подписей: у формата buildBouquetSVG
// один цвет на тип цветка, а не на подпись — если двое выбрали один и тот же
// тип разными цветами, в букете останется цвет последнего (упрощение для v1:
// букет всё равно растёт с каждой подписью, просто не у каждого лепестка свой
// оттенок при совпадении типа).
function mergeGroupFlowers(contributions){
  const flowers = {};
  contributions.forEach(c => {
    flowers[c.flowerType] = { color: c.flowerColor, count: (flowers[c.flowerType] ? flowers[c.flowerType].count : 0) + 1 };
  });
  return flowers;
}

const groupJoinPick = { name:'', message:'', flowerType: FLOWER_TYPES[0].id, flowerColor: FLOWER_TYPES[0].colors[0] };

async function renderGroupPage(shortId){
  setPageTitle(t('Открытка всей компанией'));
  document.getElementById('app').innerHTML = `${topbarHtml()}<div class="mine-wrap" id="groupPageBody"><p style="color:var(--ink-soft);">${t('Загрузка…')}</p></div><footer class="site-footer">${footerHtml()}</footer>`;
  try{
    const res = await fetch('/api/group/' + encodeURIComponent(shortId));
    if(!res.ok) throw new Error('not_found');
    const json = await res.json();
    renderGroupPageBody(shortId, json.group);
  }catch(e){
    const body = document.getElementById('groupPageBody');
    if(body) body.innerHTML = `<div style="text-align:center;">
      ${notFoundIllustrationSvg()}
      <h1 style="font-size:22px;">${t('Открытка не найдена')}</h1>
      <p style="color:var(--ink-soft);margin-top:8px;">${t('Ссылка повреждена или открытка уже удалена.')}</p>
    </div>`;
  }
}

// "3 подписи" / "1 signature" — раньше было "3 подписал(и)" (одна и та же
// форма на любое число, читалось как заготовка текста).
function groupCountText(n){
  if(uiLang === 'ru') return `${n} ${pluralizeRu(n, 'подпись', 'подписи', 'подписей')}`;
  return `${n} ${n === 1 ? 'signature' : 'signatures'}`;
}
// Гость не авторизован, поэтому "я уже подписывал" помним только на этом
// устройстве — это не защита от накрутки (её держат лимиты и капча), а
// подсказка человеку, который вернулся по той же ссылке и иначе увидел бы
// пустую форму, как будто его подпись не сохранилась.
function hasSignedGroup(shortId){
  try{ return localStorage.getItem('group-signed-' + shortId) === '1'; }catch(e){ return false; }
}
function markSignedGroup(shortId){
  try{ localStorage.setItem('group-signed-' + shortId, '1'); }catch(e){ /* приватный режим — не критично */ }
}
// shortId группы, только что созданной с этого экрана: страница организатора
// показывает ему приветственную подсказку "осталось разослать ссылку" ровно
// один раз, а не при каждом возврате к открытке.
let groupJustCreated = null;
// Организатор/подписавший, нажавший "Добавить ещё одну подпись" — иначе форму
// скрывает пометка "вы уже подписали".
const groupFormShown = {};
// Последняя отрисованная группа — чтобы перерисовать страницу без запроса к
// серверу (кнопка "Добавить ещё одну подпись").
let groupLast = null;

function groupInviteUrl(shortId){ return location.origin + '/group/' + shortId; }

// Ссылка + кнопки мессенджеров. withLinkBox=false — у подписавшегося, который
// зовёт друзей, поле со ссылкой не нужно (оно уже есть в панели организатора
// либо человеку хватит кнопок).
function groupShareBlockHtml(shortId, text, withLinkBox){
  const url = groupInviteUrl(shortId);
  return `${withLinkBox ? `<div class="link-box" style="margin-top:12px;">
      <label for="groupLinkInput" class="sr-only">${t('Ссылка на открытку')}</label>
      <input type="text" id="groupLinkInput" readonly value="${url}" onfocus="this.select()">
      <button class="btn btn-primary" style="padding:9px 16px;" onclick="copyGroupInviteLink('${shortId}')">${t('Копировать')}</button>
    </div>` : ''}
    ${shareChannelsHtml(url, { text, pin:false })}`;
}

function groupNoteHtml(shortId, c, isOwner){
  return `<div class="group-note">
    <span class="group-note-dot" style="background:${esc(c.flowerColor)}"></span>
    <div class="group-note-body">
      <div class="group-note-msg">${esc(c.message)}</div>
      <div class="group-note-name">— ${esc(c.name)}</div>
    </div>
    ${isOwner ? `<button class="group-note-remove" data-short="${esc(shortId)}" data-cid="${esc(c.id)}" onclick="removeGroupSignature(this)">${t('Удалить')}</button>` : ''}
  </div>`;
}

function renderGroupPageBody(shortId, group, opts){
  opts = opts || {};
  const el = document.getElementById('groupPageBody');
  if(!el) return; // ушли со страницы, пока грузился fetch
  groupLast = { shortId, group };
  // Перерисовка на месте (удалили подпись, подписали, развернули форму) не
  // должна утаскивать человека к началу страницы.
  const keepY = opts.noAnim ? window.scrollY : null;
  const occ = occasionById(group.occasion);
  const n = group.contributions.length;
  const bouquetSvg = buildBouquetSVG({ flowers: mergeGroupFlowers(group.contributions), vase: group.vase, ribbon: occ.color }, 260);
  const bandStyle = occasionBadgeStyle(occ.color);
  const bandHtml = `<div style="text-align:center;margin-top:8px;">
      <div class="view-occasion-band" style="background:${bandStyle.bg};color:${bandStyle.color};">${tr(occ.stamp)}</div>
    </div>`;

  if(group.closed){
    // Закрытая открытка — это то, что получатель увидит по той же ссылке,
    // что организатор раньше рассылал для подписей: поэтому здесь не просто
    // список, а законченный экран (повод, расцветающий букет, подписи
    // карточками и кнопка "создать свою").
    el.innerHTML = `
      <div class="eyebrow" style="text-align:center;display:block;">${t('вместе')}</div>
      ${bandHtml}
      <h1 style="font-size:26px;margin-top:6px;text-align:center;">${esc(group.to)}</h1>
      <div class="view-bouquet-wrap${opts.noAnim ? ' bloom' : ''}" id="groupBloom">
        <div class="preview-card" style="max-width:280px;margin:16px auto 0;padding:18px;">${bouquetSvg}</div>
      </div>
      <p style="color:var(--ink-soft);font-size:13px;margin-top:10px;text-align:center;">${t('Приём подписей завершён')} · ${groupCountText(n)}</p>

      ${group.isOwner ? `
      <div class="panel" style="margin-top:22px;">
        <span class="panel-title" style="display:block;">${t('Открытка готова — отправьте её получателю')}</span>
        <p class="group-hint">${t('Это та же ссылка, что вы рассылали участникам: теперь по ней открывается готовая открытка со всеми подписями.')}</p>
        ${groupShareBlockHtml(shortId, t('Вам общая открытка 🌿'), true)}
      </div>` : ''}

      <div class="group-notes reveal-stagger" style="margin-top:24px;">
        ${n ? group.contributions.map(c => groupNoteHtml(shortId, c, group.isOwner)).join('') : `<p style="text-align:center;color:var(--ink-soft);">${t('В этой открытке нет подписей')}</p>`}
      </div>

      <div class="view-footer">
        <button class="btn btn-primary" onclick="trackEvent('viewer','cta_create');goCreate()">${t('Создать свою открытку')}</button>
        <div class="view-footer-note">${t('Собрать букет и отправить ссылкой можно бесплатно и без регистрации.')}</div>
      </div>
    `;
    if(!opts.noAnim){
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const b = document.getElementById('groupBloom');
        if(b) b.classList.add('bloom');
      }));
    }
    initScrollReveal();
    if(keepY != null) window.scrollTo(0, keepY);
    return;
  }

  const fresh = group.isOwner && groupJustCreated === shortId;
  if(fresh) groupJustCreated = null;
  // Имя вошедшего человека подставляем сами — он не должен печатать его заново
  // под каждой общей открыткой; поле по-прежнему можно поменять.
  if(!groupJoinPick.name && session.user && session.user.name) groupJoinPick.name = String(session.user.name).slice(0, 30);
  const signed = hasSignedGroup(shortId) && !groupFormShown[shortId];
  const inviteText = `${t('Общая открытка')}: ${group.to} 🌿`;
  // Организатору панель "разошлите ссылку" идёт ПЕРЕД букетом: сразу после создания
  // пустая ваза занимала весь первый экран телефона, а кнопки WhatsApp/Telegram
  // оказывались ниже сгиба — главное действие приходилось искать прокруткой.
  const bouquetBlock = `
    <p style="text-align:center;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--ink-mute);margin-top:22px;">${t('Букет')} · ${groupCountText(n)}</p>
    <div class="preview-card" style="max-width:${group.isOwner && !n ? 160 : 220}px;margin:8px auto 0;padding:16px;">${bouquetSvg}</div>
    <p style="text-align:center;color:var(--ink-soft);font-size:13px;margin-top:8px;">
      ${n ? group.contributions.map(c=>esc(c.name)).join(', ') : (group.isOwner ? '' : t('Пока никто не подписал — станьте первым'))}
    </p>`;

  el.innerHTML = `
    <div class="eyebrow" style="text-align:center;display:block;">${t('вместе')}</div>
    ${bandHtml}
    <h1 style="font-size:24px;margin-top:6px;text-align:center;">${esc(group.to)}</h1>
    <p style="color:var(--ink-soft);font-size:13px;margin-top:4px;text-align:center;">${t('Открыта для подписей')}</p>

    ${group.isOwner ? '' : bouquetBlock}

    ${group.isOwner ? `
    <div class="panel" style="margin-top:24px;">
      <span class="panel-title" style="display:block;">${t('Вы организатор')}</span>
      ${fresh ? `<div class="group-fresh">${t('Открытка создана! Осталось разослать ссылку тем, кто хочет её подписать.')}</div>` : ''}
      <div class="group-step"><span class="group-step-num">1</span>${t('Разошлите ссылку участникам')}</div>
      <p class="group-hint">${t('Каждый, у кого есть ссылка, добавит своё имя, пожелание и цветок — без регистрации.')}</p>
      ${groupShareBlockHtml(shortId, inviteText, true)}
      <div class="group-step" style="margin-top:26px;"><span class="group-step-num">2</span>${t('Когда все подпишутся — закройте приём')}</div>
      <p class="group-hint">${t('Закрыть можно один раз и навсегда: новые подписи принять будет нельзя, а эта же ссылка превратится в готовую открытку, которую вы отправите получателю.')}</p>
      <button class="btn btn-ghost" style="width:100%;margin-top:12px;" id="groupCloseBtn" onclick="groupCloseClick(this,'${shortId}')">${t('Закрыть приём подписей')}</button>
    </div>
    ${bouquetBlock}
    ${n ? `
    <div class="panel">
      <span class="panel-title" style="display:block;">${t('Подписи')} · ${n}</span>
      <p class="group-hint">${t('Вы можете убрать любую подпись — например, если она не к месту.')}</p>
      <div class="group-notes" style="margin-top:12px;">${group.contributions.map(c => groupNoteHtml(shortId, c, true)).join('')}</div>
    </div>` : ''}` : ''}

    ${signed ? `
    <div class="panel"${group.isOwner ? '' : ' style="margin-top:24px;"'}>
      <span class="panel-title" style="display:block;">${t('Вы уже подписали эту открытку')}</span>
      ${group.isOwner ? '' : `<p class="group-hint">${t('Спасибо! Позовите ещё друзей — чем больше подписей, тем богаче букет.')}</p>
      ${groupShareBlockHtml(shortId, inviteText, false)}
      <button class="btn btn-primary" style="width:100%;margin-top:14px;" onclick="trackEvent('viewer','cta_create');goCreate()">${t('Создать свою открытку')}</button>`}
      <button class="btn btn-ghost" style="width:100%;margin-top:14px;" onclick="showGroupJoinForm('${shortId}')">${t('Добавить ещё одну подпись')}</button>
    </div>` : `
    <div class="panel"${group.isOwner ? '' : ' style="margin-top:24px;"'}>
      <span class="panel-title" style="display:block;margin-bottom:6px;">${t('Добавить свою подпись')}</span>
      <p style="color:var(--ink-soft);font-size:12.5px;margin-bottom:14px;line-height:1.5;">${t('Каждый добавляет своё имя, пожелание и один цветок — вместе они и складываются в букет выше.')}</p>
      <label class="sr-only" for="groupJoinName">${t('Ваше имя')}</label>
      <input type="text" id="groupJoinName" maxlength="30" placeholder="${t('Ваше имя')}" value="${esc(groupJoinPick.name)}" style="margin-bottom:12px;">
      <label class="sr-only" for="groupJoinMessage">${t('Ваше пожелание')}</label>
      <textarea id="groupJoinMessage" maxlength="300" placeholder="${t('Ваше пожелание')}" style="margin-bottom:16px;">${esc(groupJoinPick.message)}</textarea>

      <span class="field-label">${t('Выберите один цветок в букет')}</span>
      <div class="vase-row flower-pick-grid" id="groupFlowerTypeChips"></div>
      <div class="swatches" id="groupFlowerColorSwatches" style="margin-top:12px;"></div>

      ${appConfig.turnstileSiteKey ? '<div id="groupJoinTurnstile" style="margin-top:16px;"></div>' : ''}
      <button class="btn btn-primary" style="width:100%;margin-top:18px;" id="groupJoinBtn" onclick="submitGroupJoin('${shortId}')">${t('Добавить в открытку')}</button>
      <div class="auth-error" id="groupJoinError"></div>
    </div>`}
  `;

  groupJoinTurnstileId = null;
  if(!signed){
    document.getElementById('groupJoinName').oninput = e => { groupJoinPick.name = e.target.value; };
    document.getElementById('groupJoinMessage').oninput = e => { groupJoinPick.message = e.target.value; };
    if(appConfig.turnstileSiteKey) renderTurnstile('groupJoinTurnstile').then(id => { groupJoinTurnstileId = id; });
    renderGroupFlowerPicker(shortId);
  }
  if(keepY != null) window.scrollTo(0, keepY);
}

function showGroupJoinForm(shortId){
  groupFormShown[shortId] = true;
  if(groupLast && groupLast.shortId === shortId) renderGroupPageBody(shortId, groupLast.group, { noAnim:true });
}

// Закрытие необратимо (см. db.closeGroupCard — открыть приём заново нельзя), а
// кнопка стоит на самой странице рядом с обычными, поэтому первый клик только
// "взводит" её — тот же приём, что у удаления открытки (deleteMineCard).
function groupCloseClick(btn, shortId){
  armedClick(btn, t('Закрыть навсегда? Нажмите ещё раз'), () => closeGroupCardSubmit(shortId));
}
function removeGroupSignature(btn){
  const shortId = btn.dataset.short, cid = btn.dataset.cid;
  armedClick(btn, t('Точно?'), async () => {
    try{
      const res = await fetch('/api/group/' + encodeURIComponent(shortId) + '/contributions/' + encodeURIComponent(cid), {
        method:'DELETE',
        headers:{'X-Lang':uiLang}
      });
      const json = await res.json();
      if(!res.ok) throw new Error(json.error || t('Не удалось удалить подпись'));
      showToast(t('Подпись удалена'));
      renderGroupPageBody(shortId, json.group, { noAnim:true });
    }catch(e){
      showToast(e.message);
      resetDeleteBtn(btn, t('Удалить'));
    }
  });
}

async function closeGroupCardSubmit(shortId){
  const btn = document.getElementById('groupCloseBtn');
  if(btn) btn.disabled = true;
  try{
    const res = await fetch('/api/group/' + encodeURIComponent(shortId) + '/close', {
      method:'POST',
      headers:{'Content-Type':'application/json','X-Lang':uiLang}
    });
    const json = await res.json();
    if(!res.ok) throw new Error(json.error || t('Не удалось закрыть открытку'));
    showToast(t('Приём подписей закрыт'));
    renderGroupPageBody(shortId, json.group);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }catch(e){
    showToast(e.message);
    if(btn){ btn.disabled = false; resetDeleteBtn(btn, t('Закрыть приём подписей')); }
  }
}

function renderGroupFlowerPicker(shortId){
  document.getElementById('groupFlowerTypeChips').innerHTML = FLOWER_TYPES.map(f =>
    `<div class="vase-chip ${groupJoinPick.flowerType===f.id?'active':''}" tabindex="0" role="button" aria-pressed="${groupJoinPick.flowerType===f.id}" aria-label="${tr(f.label)}" onclick="setGroupJoinFlowerType('${shortId}','${f.id}')" onkeydown="activateOnKey(event)">
      ${flowerThumbSvg(f.id, groupJoinPick.flowerType===f.id ? groupJoinPick.flowerColor : f.colors[0])}<span>${tr(f.label)}</span>
    </div>`
  ).join('');
  const ft = FLOWER_TYPES.find(f=>f.id===groupJoinPick.flowerType);
  document.getElementById('groupFlowerColorSwatches').innerHTML = ft.colors.map((c,i) =>
    `<div class="swatch ${groupJoinPick.flowerColor===c?'sel':''}" style="background:${c}" tabindex="0" role="button" aria-label="${t('Цвет')} №${i+1}" aria-pressed="${groupJoinPick.flowerColor===c}" onclick="setGroupJoinFlowerColor('${shortId}','${c}')" onkeydown="activateOnKey(event)"></div>`
  ).join('');
}
function setGroupJoinFlowerType(shortId, id){
  groupJoinPick.flowerType = id;
  groupJoinPick.flowerColor = FLOWER_TYPES.find(f=>f.id===id).colors[0];
  renderGroupFlowerPicker(shortId);
}
function setGroupJoinFlowerColor(shortId, c){
  groupJoinPick.flowerColor = c;
  renderGroupFlowerPicker(shortId);
}

function copyGroupInviteLink(shortId){
  trackEvent('share', 'group_copy');
  const url = groupInviteUrl(shortId);
  const input = document.getElementById('groupLinkInput');
  if(input) input.select();
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(url).then(()=>showToast(t('Ссылка скопирована'))).catch(()=>showToast(t('Скопируйте ссылку вручную')));
  } else {
    showToast(input ? t('Скопируйте ссылку вручную') : url);
  }
}

async function submitGroupJoin(shortId){
  const name = groupJoinPick.name.trim();
  const message = groupJoinPick.message.trim();
  const errEl = document.getElementById('groupJoinError');
  errEl.textContent = '';
  if(!name || !message){
    errEl.textContent = t('Заполните имя и пожелание');
    return;
  }
  const btn = document.getElementById('groupJoinBtn');
  btn.disabled = true;
  try{
    const res = await fetch('/api/group/' + encodeURIComponent(shortId) + '/join', {
      method:'POST',
      headers:{'Content-Type':'application/json','X-Lang':uiLang},
      body: JSON.stringify({ name, message, flowerType: groupJoinPick.flowerType, flowerColor: groupJoinPick.flowerColor, turnstileToken: getTurnstileToken(groupJoinTurnstileId) })
    });
    const json = await res.json();
    if(!res.ok) throw new Error(json.error || t('Не удалось добавить подпись'));
    groupJoinPick.name = ''; groupJoinPick.message = '';
    markSignedGroup(shortId);
    delete groupFormShown[shortId];
    showToast(t('Спасибо! Ваша подпись добавлена.'));
    renderGroupPageBody(shortId, json.group, { noAnim:true });
  }catch(e){
    errEl.textContent = e.message;
  }finally{
    btn.disabled = false;
  }
}

/* ====================== VIEWER ====================== */

// Небольшая иллюстрация для "не найдено" — тот же нарисованный от руки язык,
// что и у остального сайта, только тут это печальная противоположность
// главного обещания бренда ("букет, который не вянет"): увядший стебель с
// парой опавших лепестков, вместо голого текста об ошибке. Переиспользуется
// в renderCardNotFound и в catch-ветке renderGroupPage — оба места это по
// сути один и тот же "битая/просроченная ссылка" сценарий.
function notFoundIllustrationSvg(){
  return `<svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true" style="display:block;margin:0 auto 14px;">
    <path d="M36 10C34 26 24 32 21 48" fill="none" stroke="#5C7457" stroke-width="2" stroke-linecap="round"/>
    <path d="M21 48C16 50 11 49 8 44" fill="none" stroke="#5C7457" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>
    <ellipse cx="19" cy="46" rx="8" ry="5.4" fill="#C97B86" opacity=".55" transform="rotate(-32 19 46)"/>
    <ellipse cx="13" cy="42" rx="5.4" ry="3.6" fill="#C97B86" opacity=".35" transform="rotate(-55 13 42)"/>
    <circle cx="50" cy="56" r="2.4" fill="#C97B86" opacity=".3"/>
    <circle cx="57" cy="61" r="1.7" fill="#C97B86" opacity=".22"/>
  </svg>`;
}

function renderCardNotFound(){
  setPageTitle(t('Открытка не найдена'));
  document.getElementById('app').innerHTML = `<div class="view-stage"><div style="text-align:center;">
    ${notFoundIllustrationSvg()}
    <div class="eyebrow">${t('не найдено')}</div>
    <h1 style="font-size:24px;margin-top:8px;">${t('Эта открытка недоступна')}</h1>
    <p style="color:var(--ink-soft);margin-top:8px;">${t('Ссылка повреждена или указана неверно.')}</p>
    <button class="btn btn-primary" style="margin-top:20px;" onclick="goCreate();">${t('Создать свою')}</button>
  </div></div>`;
}

// Короткая ссылка (/c/AbC123) — открытка хранится на сервере (сохранялась
// с аккаунта), тут просто вытягиваем её encodedData и рендерим тем же
// renderViewer, что и обычную "?data="-ссылку.
async function renderShortViewer(shortId){
  try{
    const res = await fetch('/api/share/' + encodeURIComponent(shortId));
    if(!res.ok) throw new Error('not found');
    const json = await res.json();
    renderViewer(json.encodedData);
  }catch(e){
    renderCardNotFound();
  }
}

function renderViewer(encodedData){
  let rawData;
  try{
    rawData = decodeCardData(encodedData);
  }catch(e){
    renderCardNotFound();
    return;
  }

  // Ссылку могли обрезать, отредактировать вручную или прислать из другой,
  // более старой/новой версии сайта — sanitizeCardData подставляет безопасные
  // значения по умолчанию для всего, что не проходит проверку, вместо падения.
  const data = sanitizeCardData(rawData);
  // "Сохранить в сад" (см. saveToGarden ниже) шлёт ровно эту строку на сервер —
  // не пересобранные данные, а тот же encodedData, что уже проверен выше и
  // будет так же честно открываться при просмотре сада, как открылся сейчас.
  currentViewerEncodedData = encodedData;

  const occ = occasionById(data.occasion);
  const bandStyle = occasionBadgeStyle(occ.color);
  setPageTitle(data.to ? cardTabTitle(data.to) : t('Открытка'));
  setMeta(shareTitleText(data.from), `${tr(occ.stamp)}. ${t('Нажмите, чтобы открыть букет и пожелание.')}`);

  const now = Date.now();
  const locked = data.reveal && new Date(data.reveal).getTime() > now;
  const dateLocale = uiLang === 'ru' ? 'ru-RU' : 'en-US';

  if(locked){
    const bgLock = BACKGROUNDS.find(b=>b.id===data.background) || BACKGROUNDS[0];
    const d = new Date(data.reveal);
    document.getElementById('app').innerHTML = `<div class="view-stage ${bgLock.dark?'stage-dark':''}" style="background:${bgLock.css}"><div class="lock-screen">
      <div class="eyebrow">${t('эта открытка ждёт своего момента')}</div>
      <h1 style="font-size:24px;margin-top:10px;">${t('Откроется')} ${d.toLocaleDateString(dateLocale,{day:'numeric',month:'long'})} ${t('в')} ${d.toLocaleTimeString(dateLocale,{hour:'2-digit',minute:'2-digit'})}</h1>
      <p class="num" style="margin-top:14px;">${t('Загляните сюда чуть позже — и получите свой букет')}</p>
    </div></div>`;
    return;
  }

  const bg = BACKGROUNDS.find(b=>b.id===data.background) || BACKGROUNDS[0];
  // Новогодние штрихи (снегопад, остролист на конверте, пожелание) — см.
  // nyCardFestive: только в сезон и не на траурных/утешающих открытках.
  const festive = nyCardFestive(data.occasion);
  const snow = data.snow && snowAllowed(data.occasion); // снег — выбор отправителя, см. toggleSnow
  document.getElementById('app').innerHTML = `
    <div class="view-stage ${bg.dark?'stage-dark':''} stage-${bg.id}" style="background:${bg.css}">
      ${bgSceneSvg(bg.id)}
      ${snow ? snowfallHtml(false) : ''}
      <div class="view-card">
        <button class="view-envelope" id="envelope" onclick="openCard(${data.music?'true':'false'}, '${data.occasion}', '${data.melody}')" aria-label="${t('Открыть открытку')}">
          ${festive ? nyDecorateEnvelope(envelopeSvg(occ.color, data.envelope)) : envelopeSvg(occ.color, data.envelope)}
          <div class="view-open-hint">${t('Нажмите, чтобы открыть')}</div>
        </button>
        <div class="view-content" id="viewContent">
          <div class="view-occasion-band" style="background:${bandStyle.bg};color:${bandStyle.color}">${tr(occ.stamp)}</div>
          <div class="view-bouquet-wrap" id="viewBouquet">${buildBouquetSVG(data, 300)}</div>
          <div class="view-msg" id="viewMsg" style="${messageFontStyleAttr(data.messageFont)}">${esc(data.message)}</div>
          <div class="view-from" id="viewFrom">${data.to ? esc(forLabel(data.to)) : ''}${data.to && data.from ? ' · ' : ''}${data.from ? esc(fromLabel(data.from)) : ''}</div>
          <div class="view-footer">
            ${festive ? `<p class="view-ny-greeting">${nySnowflakeIcon(15)}${t('Тёплых праздников!')}</p>` : ''}
            <button class="btn btn-primary" onclick="trackEvent('viewer','cta_create');goCreate()">${t('Создать свою открытку')}</button>
            <button class="btn btn-ghost" style="display:inline-flex;align-items:center;gap:7px;" onclick="saveToGarden()">${badgeIconSvg('sprout','currentColor',15)}${t('Сохранить в свой сад')}</button>
            <p class="view-footer-note">${t('Бесплатно, за пару минут — на')} <a href="#" onclick="goHome();return false;">${BRAND}</a></p>
          </div>
        </div>
      </div>
    </div>
  `;
}

// рельефный "зубчатый" край печати — гладкий круг читался бы как наклейка,
// а такой контур — как настоящий оттиск воска. Заливка — радиальный градиент
// (светлее у "источника света" сверху-слева, темнее к краю) + блик поверх:
// плоский однотонный кружок на глаз читался как кнопка, а не как воск.
// id генерируется каждый вызов — на одной странице печать иногда рисуется
// сразу несколько раз (пикер конвертов: стиль "С печатью" и "Золотой" рядом),
// и с одним общим id второй вызов переопределил бы градиент первого.
function waxSealShape(cx, cy, r, fill, dark){
  const teeth = 14;
  let d = '';
  for(let i=0;i<teeth;i++){
    const a1 = (i/teeth)*Math.PI*2, a2 = ((i+0.5)/teeth)*Math.PI*2, a3 = ((i+1)/teeth)*Math.PI*2;
    const x1=cx+Math.cos(a1)*r, y1=cy+Math.sin(a1)*r;
    const x2=cx+Math.cos(a2)*(r+1.8), y2=cy+Math.sin(a2)*(r+1.8);
    const x3=cx+Math.cos(a3)*r, y3=cy+Math.sin(a3)*r;
    d += `${i===0?'M':'L'}${x1.toFixed(1)},${y1.toFixed(1)} Q${x2.toFixed(1)},${y2.toFixed(1)} ${x3.toFixed(1)},${y3.toFixed(1)} `;
  }
  const gid = 'seal'+Math.random().toString(36).slice(2,8);
  return `<defs>
    <radialGradient id="${gid}" cx="35%" cy="30%" r="75%">
      <stop offset="0%" stop-color="${lighten(fill,25)}"/>
      <stop offset="55%" stop-color="${fill}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </radialGradient>
  </defs>
  <path d="${d}Z" fill="url(#${gid})" stroke="${dark}" stroke-width=".8"/>
  <ellipse cx="${(cx-r*0.32).toFixed(1)}" cy="${(cy-r*0.38).toFixed(1)}" rx="${(r*0.34).toFixed(1)}" ry="${(r*0.22).toFixed(1)}" fill="#ffffff" opacity=".35"/>`;
}
// мягкая тень под конвертом — приподнимает его над сценой вместо плоской наклейки
function envelopeShadow(){
  return `<ellipse cx="90" cy="127" rx="76" ry="4.5" fill="#000000" opacity=".1"/>`;
}
// тонкое бумажное зерно (SVG-шум) + мягкий блик сверху-слева — общие для
// всех стилей конверта, добавляют объём без новых картинок. На маленьких
// превью (44×32 в пикере конвертов) не подключаем — шум там не виден, а
// фильтр всё равно стоит времени на рендер.
function envelopeTexture(uid){
  return `<defs>
    <filter id="grain${uid}" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.05 0" result="g"/>
      <!-- feTurbulence заливает ВСЮ область фильтра (на 10% шире самого прямоугольника),
           а не только фигуру — без обрезки по SourceGraphic вокруг конверта лежал слабый
           серый прямоугольник (на светлых фонах — «Зима», «Румяна» — хорошо заметный). -->
      <feComposite in="g" in2="SourceGraphic" operator="in"/>
    </filter>
    <linearGradient id="sheen${uid}" x1="0%" y1="0%" x2="70%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity=".32"/>
      <stop offset="45%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="4" y="14" width="172" height="112" rx="6" fill="url(#sheen${uid})"/>
  <rect x="4" y="14" width="172" height="112" rx="6" fill="#000000" filter="url(#grain${uid})"/>`;
}

function envelopeSvg(color, style, w, h){
  style = style || 'classic';
  w = w || 180; h = h || 130;
  const light = lighten(color, 60);
  const dark = darken(color, 15);
  // клапан (шов + тень сгиба, у seal/gold ещё и печать) вынесен в свою
  // <g class="env-flap"> во всех стилях — по этому классу CSS в момент
  // открытия (.view-envelope.opening, см. main.css) сворачивает и прячет
  // именно клапан отдельно от остального конверта, см. openCard() ниже.
  const uid = Math.random().toString(36).slice(2,8);
  const texture = w >= 100 ? envelopeTexture(uid) : '';

  if(style==='kraft'){
    // тёплая крафтовая бумага — цвет письма не зависит от повода, только тонкая деталь-марка в цвете повода
    const kraft = '#DCC9A3', kraftDark = '#B39B6D';
    return `<svg width="${w}" height="${h}" viewBox="0 0 180 130" style="margin:0 auto;display:block;" aria-hidden="true">
      ${envelopeShadow()}
      <rect x="4" y="14" width="172" height="112" rx="6" fill="${kraft}" stroke="${kraftDark}" stroke-width="1.5"/>
      ${texture}
      <g class="env-flap">
        <path d="M4 16 L90 82 L176 16" fill="none" stroke="${kraftDark}" stroke-width="1.5"/>
        <path d="M4 14 L90 68 L176 14" fill="${kraftDark}" opacity=".22"/>
      </g>
      <rect x="66" y="70" width="46" height="15" rx="2" fill="${light}" stroke="${color}" stroke-width="1"/>
      <path d="M70 77.5 L108 77.5" stroke="${color}" stroke-width="1" opacity=".5"/>
    </svg>`;
  }
  if(style==='seal'){
    // классический конверт + восковая печать на стыке клапана
    return `<svg width="${w}" height="${h}" viewBox="0 0 180 130" style="margin:0 auto;display:block;" aria-hidden="true">
      ${envelopeShadow()}
      <rect x="4" y="14" width="172" height="112" rx="6" fill="${light}" stroke="${color}" stroke-width="1.5"/>
      ${texture}
      <g class="env-flap">
        <path d="M4 16 L90 82 L176 16" fill="none" stroke="${color}" stroke-width="1.5"/>
        <path d="M4 14 L90 68 L176 14" fill="${color}" opacity=".12"/>
        ${waxSealShape(90, 78, 15, color, dark)}
        <path d="M83 78 Q90 69 97 78 Q90 87 83 78Z" fill="${light}" opacity=".75"/>
      </g>
    </svg>`;
  }
  if(style==='pattern'){
    // тонкий узор из точек в цвете повода поверх классического конверта
    let dots = '';
    for(let x=16; x<176; x+=17){
      for(let y=26; y<116; y+=17){
        dots += `<circle cx="${x}" cy="${y}" r="1.3" fill="${color}" opacity=".2"/>`;
      }
    }
    return `<svg width="${w}" height="${h}" viewBox="0 0 180 130" style="margin:0 auto;display:block;" aria-hidden="true">
      ${envelopeShadow()}
      <rect x="4" y="14" width="172" height="112" rx="6" fill="${light}" stroke="${color}" stroke-width="1.5"/>
      ${texture}
      ${dots}
      <g class="env-flap">
        <path d="M4 16 L90 82 L176 16" fill="none" stroke="${color}" stroke-width="1.5"/>
        <path d="M4 14 L90 68 L176 14" fill="${color}" opacity=".15"/>
      </g>
    </svg>`;
  }
  if(style==='gold'){
    // золотой конверт: тёплое золото + восковая печать со звездой вместо цвета повода
    const goldFill = '#EAD9A0', goldDark = '#B98A4A', goldDeep = '#8A6423';
    return `<svg width="${w}" height="${h}" viewBox="0 0 180 130" style="margin:0 auto;display:block;" aria-hidden="true">
      ${envelopeShadow()}
      <rect x="4" y="14" width="172" height="112" rx="6" fill="${goldFill}" stroke="${goldDark}" stroke-width="1.5"/>
      ${texture}
      <g class="env-flap">
        <path d="M4 16 L90 82 L176 16" fill="none" stroke="${goldDark}" stroke-width="1.5"/>
        <path d="M4 14 L90 68 L176 14" fill="${goldDeep}" opacity=".18"/>
        ${waxSealShape(90, 60, 14, goldDark, goldDeep)}
        <path d="M90 52 L92.5 58 L98.5 58 L93.5 61.5 L95.5 67.5 L90 64 L84.5 67.5 L86.5 61.5 L81.5 58 L87.5 58 Z" fill="${goldFill}" stroke="${goldDeep}" stroke-width=".5"/>
      </g>
    </svg>`;
  }
  // classic
  return `<svg width="${w}" height="${h}" viewBox="0 0 180 130" style="margin:0 auto;display:block;" aria-hidden="true">
    ${envelopeShadow()}
    <rect x="4" y="14" width="172" height="112" rx="6" fill="${light}" stroke="${color}" stroke-width="1.5"/>
    ${texture}
    <g class="env-flap">
      <path d="M4 16 L90 82 L176 16" fill="none" stroke="${color}" stroke-width="1.5"/>
      <path d="M4 14 L90 68 L176 14" fill="${color}" opacity=".15"/>
    </g>
  </svg>`;
}

function openCard(withMusic, occasionId, melodyId){
  trackEvent('viewer', 'opened');
  const envelopeEl = document.getElementById('envelope');
  const reveal = () => {
    envelopeEl.style.display='none';
    document.getElementById('viewContent').classList.add('show');
    const stage = envelopeEl.closest('.view-stage');
    if(stage) stage.classList.add('is-open'); // см. .bg-scene--newyear в main.css
    setTimeout(()=>document.getElementById('viewBouquet').classList.add('bloom'), 60);
    setTimeout(()=>document.getElementById('viewMsg').classList.add('show'), 500);
    setTimeout(()=>document.getElementById('viewFrom').classList.add('show'), 700);
    // Когда сообщение и подпись проявились — мягко подводим их в кадр: на
    // невысоком экране открытая открытка (букет + текст + подпись) не помещается
    // целиком, получатель остаётся на букете, а само пожелание уходит под сгиб.
    // Скроллим только если подпись (последняя строка) реально не видна и
    // прокрутка вообще нужна. Под reduced-motion общий CSS делает
    // scroll-behavior:auto — переход становится мгновенным, это ок.
    setTimeout(()=>{
      const msg = document.getElementById('viewMsg');
      const from = document.getElementById('viewFrom');
      const lastLine = (from && from.textContent.trim()) ? from : msg;
      if(msg && lastLine && window.scrollY < 4 &&
         document.documentElement.scrollHeight > window.innerHeight + 8 &&
         lastLine.getBoundingClientRect().bottom > window.innerHeight - 16){
        msg.scrollIntoView({ behavior:'smooth', block:'center' });
      }
    }, 1800);
    if(withMusic) playChime(melodyId);
    dropParticles(occasionById(occasionId).anim);
  };
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flap = envelopeEl.querySelector('.env-flap');
  const svg = envelopeEl.querySelector('svg');
  if(reduceMotion || !flap || !svg || !flap.animate){
    reveal();
    return;
  }
  // Сперва даём клапану приоткрыться и только потом убираем конверт —
  // иначе "разворот", который обещан в тексте на сайте, ничем не отличался
  // бы от простого исчезновения картинки. Играем через Element.animate()
  // (Web Animations API), а не CSS-класс: .env-flap лежит внутри той же
  // svg, что уже бесконечно "дышит" через CSS-анимацию (envelope-idle) —
  // CSS transition на transform при остановке конкурирующей CSS-анимации
  // применяется скачком, а не интерполируется, WAAPI от этого не зависит.
  const flapAnim = flap.animate(
    [{ transform:'translateY(0) scaleY(1)', opacity:1 },
     { transform:'translateY(-10px) scaleY(.18)', opacity:0 }],
    { duration:420, easing:'cubic-bezier(.5,0,.25,1)', fill:'forwards' }
  );
  const svgAnim = svg.animate(
    [{ opacity:1, offset:0 }, { opacity:1, offset:.35 }, { opacity:0, offset:1 }],
    { duration:450, easing:'ease', fill:'forwards' }
  );
  // reveal должен случиться ровно один раз — .finished штатно резолвится
  // по завершении анимации, а таймер ниже подстраховывает на случай, если
  // вкладку увели в фон прямо во время открытия (браузеры тормозят WAAPI
  // у невидимых вкладок, и .finished может задержаться дольше самой
  // анимации — получатель не должен застрять на середине разворота).
  let revealed = false;
  const revealOnce = () => { if(revealed) return; revealed = true; reveal(); };
  Promise.all([flapAnim.finished, svgAnim.finished]).then(revealOnce, revealOnce);
  setTimeout(revealOnce, 900);
}

// Единая "падающая" анимация с тремя стилями частиц под настроение повода:
// petals (мягкий, по умолчанию), hearts (Любовь), confetti (праздничные поводы).
// Раньше был только один жёстко зашитый вариант (лепестки) — теперь форма/цвет/
// траектория частицы зависят от style, а сама механика (создать → уронить → убрать) общая.
// container необязателен: без него частицы летят на весь экран (position:fixed,
// как при реальном открытии открытки во весь viewport). С container (например,
// превью в конструкторе, где карточка — лишь часть страницы) частицы падают
// внутри его границ (position:absolute, container должен быть position:relative) —
// иначе "открытие" засыпало бы конфетти всю страницу конструктора, а не карточку.
function dropParticles(style, container){
  style = style || 'petals';
  const presets = {
    petals: {
      count: 16, colors:['#C97B86','#E3B7BE','#F2E1C8','#B98A4A'],
      shape: c => `<svg width="14" height="14" viewBox="0 0 14 14"><ellipse cx="7" cy="7" rx="7" ry="5" fill="${c}"/></svg>`,
      spin: () => 300+Math.random()*200, duration: 2.6
    },
    hearts: {
      count: 14, colors:['#C97B86','#B23A4E','#E3B7BE','#4B2E3D'],
      shape: c => `<svg width="14" height="14" viewBox="0 0 16 16"><path d="M8 13.4C3 10 1.5 6.6 3.4 4.4C5 2.5 8 3.3 8 6C8 3.3 11 2.5 12.6 4.4C14.5 6.6 13 10 8 13.4Z" fill="${c}"/></svg>`,
      spin: () => 60+Math.random()*40-20, duration: 3
    },
    confetti: {
      count: 22, colors:['#C97B86','#B98A4A','#8CA087','#4B2E3D','#E3B7BE','#5C7457'],
      shape: c => `<svg width="10" height="14" viewBox="0 0 10 14"><rect width="10" height="14" rx="2" fill="${c}"/></svg>`,
      spin: () => 400+Math.random()*400, duration: 2.3
    }
  };
  const p = presets[style] || presets.petals;
  for(let i=0;i<p.count;i++){
    setTimeout(()=>{
      const el=document.createElement('div');
      el.className='petal';
      const c=p.colors[i%p.colors.length];
      el.setAttribute('aria-hidden','true');
      el.innerHTML=p.shape(c);
      el.style.transition=`transform ${p.duration}s ease-in, opacity ${p.duration}s ease-in`;
      let fallDistance;
      if(container){
        el.style.position = 'absolute';
        el.style.left = Math.random()*100+'%';
        fallDistance = container.clientHeight + 40;
        container.appendChild(el);
      } else {
        el.style.left = Math.random()*100+'vw';
        fallDistance = window.innerHeight + 40;
        document.body.appendChild(el);
      }
      requestAnimationFrame(()=>{
        el.style.transform=`translateY(${fallDistance}px) rotate(${p.spin()}deg)`;
        el.style.opacity='0';
      });
      setTimeout(()=>el.remove(), p.duration*1000+100);
    }, i*85);
  }
}

/* ====================== MY CARDS (сервер для вошедших, localStorage для гостей) ====================== */

async function renderMyCards(){
  setPageTitle(t('Мои открытки'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="mine-wrap">
      <div class="eyebrow">${session.user ? t('в вашем аккаунте') : t('на этом устройстве')}</div>
      <h1 style="font-size:26px;margin-top:8px;">${t('Открытки, которые вы собрали')}</h1>
      <div class="mine-note">${session.user
        ? t('Открытки сохранены за вашим аккаунтом и доступны с любого устройства.')
        : `${t('Этот список хранится только в браузере на этом устройстве и пропадёт при очистке кэша.')} <a href="#login">${t('Войдите')}</a>, ${t('чтобы открытки сохранялись за вами навсегда.')}`}</div>
      <div class="mine-list" id="mineList"><p style="color:var(--ink-soft);">${t('Загрузка…')}</p></div>

      ${session.user ? `
      <h2 class="mine-section-title" style="display:flex;align-items:center;gap:9px;">${badgeIconSvg('sprout','#5C7457',18)}${t('Мой сад')}</h2>
      <p class="mine-section-sub">${t('Открытки, которые прислали вам — сохраняйте прямо со страницы просмотра, и они останутся здесь.')}</p>
      <div class="garden-grid" id="gardenGrid"><p style="color:var(--ink-soft);">${t('Загрузка…')}</p></div>

      <h2 class="mine-section-title">${t('Открытки всей компанией')}</h2>
      <div class="mine-list" id="groupMineList" style="margin-top:16px;"><p style="color:var(--ink-soft);">${t('Загрузка…')}</p></div>` : ''}
    </div>
    <footer class="site-footer">${footerHtml()}</footer>
  `;

  let list = [];
  if(session.user){
    try{
      const res = await fetch('/api/cards');
      const json = await res.json();
      list = (json.cards || []).map(c => ({ id:c.id, shortId:c.shortId, occasion:c.occasion, to:c.to, createdAt:c.createdAt, openedAt:c.openedAt, data:c.encodedData, server:true }));
    }catch(e){ list = []; }
  } else {
    try{ list = JSON.parse(localStorage.getItem('my-cards') || '[]'); }catch(e){ list = []; }
  }

  const wrap = document.getElementById('mineList');
  if(wrap){
    if(!list.length){
      wrap.innerHTML = `<div class="mine-empty"><div class="mine-empty-vase">${emptyVaseSvg()}</div>${t('Пока пусто. Соберите первую открытку — она появится здесь.')}</div>`;
    } else {
      const dateLocale = uiLang === 'ru' ? 'ru-RU' : 'en-US';
      wrap.innerHTML = list.map(item=>{
        const occ = occasionById(item.occasion) || OCCASIONS[0];
        const d = new Date(item.createdAt);
        // Статус "открыта/нет" — только у открыток за аккаунтом (item.server):
        // у гостя (localStorage-список) поля openedAt просто нет и никогда не
        // будет, сервер о таких открытках вообще не знает, так что тут не
        // отдельная проверка "есть ли аккаунт", а естественное следствие того,
        // откуда взялся сам список.
        const statusHtml = item.server
          ? (item.openedAt
              ? `<div class="mi-status opened">${t('Открыта')} ${new Date(item.openedAt).toLocaleDateString(dateLocale,{day:'numeric',month:'long'})}</div>`
              : `<div class="mi-status pending">${t('Ещё не открыта')}</div>`)
          : '';
        return `<div class="mine-row">
          <div class="mine-dot" style="background:${occ.color}"></div>
          <div class="mine-info">
            <div class="mi-to">${item.to ? esc(forLabel(item.to)) : tr(occ.label)}</div>
            <div class="mi-date">${d.toLocaleDateString(dateLocale,{day:'numeric',month:'long',year:'numeric'})}</div>
            ${statusHtml}
          </div>
          <div class="mine-actions">
            <button onclick="openCardLink('${item.data}')">${t('Открыть')}</button>
            <button onclick="copyMineLink('${item.data}', ${item.shortId ? `'${item.shortId}'` : 'null'})">${t('Ссылка')}</button>
            <button onclick="deleteMineCard('${item.id}', ${item.server?'true':'false'}, this)">${t('Удалить')}</button>
          </div>
        </div>`;
      }).join('');
    }
  }

  if(session.user){
    await renderMyGarden();
    await renderMyGroupCards();
  }
}

async function renderMyGroupCards(){
  let groups = [];
  try{
    const res = await fetch('/api/group');
    const json = await res.json();
    groups = json.groups || [];
  }catch(e){ groups = []; }

  const wrap = document.getElementById('groupMineList');
  if(!wrap) return; // ушли со страницы, пока шёл запрос
  if(!groups.length){
    wrap.innerHTML = `<div class="mine-empty" style="padding-bottom:30px;">${t('Пока нет ни одной.')}<br><button class="btn btn-ghost" style="margin-top:14px;" onclick="location.hash='group-new'">${t('Собрать всей компанией')} →</button></div>`;
    return;
  }
  const dateLocale = uiLang === 'ru' ? 'ru-RU' : 'en-US';
  wrap.innerHTML = groups.map(g=>{
    const occ = occasionById(g.occasion) || OCCASIONS[0];
    const d = new Date(g.createdAt);
    const status = g.closed ? t('Закрыта') : t('Открыта для подписей');
    return `<div class="mine-row">
      <div class="mine-dot" style="background:${occ.color}"></div>
      <div class="mine-info">
        <div class="mi-to">${esc(forLabel(g.to))}</div>
        <div class="mi-date">${d.toLocaleDateString(dateLocale,{day:'numeric',month:'long',year:'numeric'})} · ${status} · ${groupCountText(g.contributions.length)}</div>
      </div>
      <div class="mine-actions">
        <button onclick="openGroupLink('${g.shortId}')">${t('Открыть')}</button>
        <button onclick="copyGroupInviteLink('${g.shortId}')">${t('Копировать ссылку')}</button>
        ${!g.closed ? `<button onclick="closeGroupFromListClick(this,'${g.shortId}')">${t('Закрыть приём подписей')}</button>` : ''}
      </div>
    </div>`;
  }).join('');
}
function openGroupLink(shortId){
  history.pushState(null, '', '/group/' + shortId);
  renderRoute();
}
// Закрытие необратимо — в списке подтверждаем на самой кнопке, как и на
// странице открытки (см. groupCloseClick). Подпись кнопки длинная, поэтому
// взведённое состояние — короткое "Точно?".
function closeGroupFromListClick(btn, shortId){
  armedClick(btn, t('Точно?'), () => closeGroupFromList(shortId));
}
async function closeGroupFromList(shortId){
  try{
    const res = await fetch('/api/group/' + encodeURIComponent(shortId) + '/close', {
      method:'POST',
      headers:{'Content-Type':'application/json','X-Lang':uiLang}
    });
    const json = await res.json();
    if(!res.ok) throw new Error(json.error || t('Не удалось закрыть открытку'));
    showToast(t('Приём подписей закрыт'));
    renderMyGroupCards();
  }catch(e){
    showToast(e.message);
  }
}
// Переход к своей же открытке без полной перезагрузки страницы: меняем
// query-строку через history API (та же ссылка, что уходит адресату) и
// перерисовываем маршрут вручную — hashchange здесь не сработает, потому что
// хэш мы не трогаем.
function openCardLink(encodedData){
  history.pushState(null, '', '?data=' + encodedData);
  renderRoute();
}
function copyMineLink(encodedData, shortId){
  const url = shortId
    ? location.origin + '/c/' + shortId
    : location.origin + location.pathname + '?data=' + encodedData;
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(url).then(()=>showToast(t('Ссылка скопирована')));
  } else {
    showToast(url);
  }
}
// Раньше "Удалить" стирало открытку сразу первым же кликом — без подтверждения
// и без отмены, один случайный тап и открытка (возможно, с чьими-то тёплыми
// словами) пропадала навсегда. Отдельное модальное окно ради одной кнопки
// в списке — перебор, поэтому подтверждение сделано на самой кнопке: первый
// клик только "взводит" её (меняет подпись на "Точно?" и красит в тревожный
// цвет на 3 секунды), реальное удаление — только вторым кликом по уже
// взведённой кнопке. Не успел — кнопка сама возвращается в обычный вид.
function resetDeleteBtn(btn, label){
  clearTimeout(btn._deleteArmTimer);
  btn.textContent = label;
  btn.classList.remove('btn-danger-confirm');
  btn.dataset.armed = '0';
}
// То же "взведи, потом подтверди" для остальных необратимых кнопок (закрыть
// приём подписей, убрать подпись): первый клик меняет подпись на armedLabel и
// красит кнопку, действие выполняется только вторым кликом в течение 4 секунд.
function armedClick(btn, armedLabel, action){
  if(btn.dataset.armed !== '1'){
    const label = btn.textContent;
    btn.dataset.armed = '1';
    btn.textContent = armedLabel;
    btn.classList.add('btn-danger-confirm');
    btn._deleteArmTimer = setTimeout(() => resetDeleteBtn(btn, label), 4000);
    return;
  }
  clearTimeout(btn._deleteArmTimer);
  action();
}
async function deleteMineCard(id, isServer, btn){
  if(btn.dataset.armed !== '1'){
    const label = btn.textContent;
    btn.dataset.armed = '1';
    btn.textContent = t('Точно?');
    btn.classList.add('btn-danger-confirm');
    btn._deleteArmTimer = setTimeout(() => resetDeleteBtn(btn, label), 3000);
    return;
  }
  clearTimeout(btn._deleteArmTimer);
  if(isServer){
    try{
      const res = await fetch('/api/cards/'+encodeURIComponent(id), { method:'DELETE' });
      if(!res.ok) throw new Error();
    }catch(e){
      showToast(t('Не удалось удалить открытку'));
      resetDeleteBtn(btn, t('Удалить'));
      return;
    }
  } else {
    let list = JSON.parse(localStorage.getItem('my-cards') || '[]');
    list = list.filter(item => item.id !== id);
    localStorage.setItem('my-cards', JSON.stringify(list));
  }
  renderMyCards(); // перерисовать список без удалённой открытки
  showToast(t('Открытка удалена'));
}

/* ====================== ВАЖНЫЕ ДАТЫ (напоминания на почту) ======================
   Аккаунт заводит список дат близких (день рождения, годовщина и т.п.) — за
   REMINDER_LEAD_DAYS (server/dateReminders.js) до даты на почту уходит письмо
   со ссылкой прямо в конструктор, с уже подставленными именем и поводом (см.
   ?to=&occasion= в bootstrap() выше). Год не хранится — только месяц/день,
   напоминание повторяется каждый год без необходимости пересоздавать запись.
   Требует аккаунта (нужен email, куда слать) — как и "всей компанией",
   гостя при заходе на #dates отправляем на логин с объяснением причины
   (см. LOGIN_REASON_TEXT['dates']). */

const dateFormState = { occasion: 'birthday' };

function setDateOccasion(id){
  dateFormState.occasion = id;
  document.querySelectorAll('#dateOccasionChips .chip').forEach(el=>{
    const active = el.dataset.occasion === id;
    el.classList.toggle('active', active);
    el.setAttribute('aria-pressed', String(active));
    el.querySelector('.chip-ic').innerHTML = occasionIconSvg(el.dataset.occasion, active ? '#FAF3E7' : occasionById(el.dataset.occasion).color);
  });
}

// "12 марта" / "March 12" — год не важен ни разу во всей этой фиче, поэтому
// произвольный (2024, високосный — чтобы 29 февраля тоже форматировалось).
function formatMonthDay(month, day){
  const d = new Date(2024, month - 1, day);
  return d.toLocaleDateString(uiLang==='ru' ? 'ru-RU' : 'en-US', { day:'numeric', month:'long' });
}

function dateUrgencyClass(daysUntil){
  if(daysUntil <= 3) return 'urgent';
  if(daysUntil <= 14) return 'near';
  return '';
}
function dateCountdownText(daysUntil){
  if(daysUntil === 0) return t('Сегодня!');
  if(uiLang === 'ru') return `${t('через')} ${daysUntil} ${pluralizeRu(daysUntil, 'день', 'дня', 'дней')}`;
  return `in ${daysUntil} ${daysUntil===1?'day':'days'}`;
}

// Выбор дня и месяца двумя списками вместо <input type="date">: нативный
// выбор даты требует год, а он тут не нужен (напоминание ежегодное) — человеку
// приходилось выдумывать год, и в подсказке под полем это же и объяснялось.
function dateSelectsHtml(){
  const locale = uiLang === 'ru' ? 'ru-RU' : 'en-US';
  const days = Array.from({ length:31 }, (_, i) => `<option value="${i+1}">${i+1}</option>`).join('');
  // Месяц отдельно от числа — именительный падеж ("март"), как в списке.
  const months = Array.from({ length:12 }, (_, i) => `<option value="${i+1}">${new Date(2024, i, 1).toLocaleDateString(locale, { month:'long' })}</option>`).join('');
  return `<div class="date-pick">
    <select id="dateDay" aria-label="${t('День')}"><option value="">${t('День')}</option>${days}</select>
    <select id="dateMonth" aria-label="${t('Месяц')}"><option value="">${t('Месяц')}</option>${months}</select>
  </div>`;
}
// "Собрать открытку" прямо из строки даты — те же имя и повод, что подставляет
// письмо-напоминание (см. ?to=&occasion= в bootstrap), только без почты.
function cardForDate(btn){
  state.to = String(btn.dataset.name || '').slice(0, 30);
  if(OCCASIONS.some(o => o.id === btn.dataset.occasion)) state.occasion = btn.dataset.occasion;
  goCreate();
}

function dateItemHtml(item){
  const occ = occasionById(item.occasion) || OCCASIONS[0];
  return `<div class="date-row">
    <div class="date-row-icon" style="background:${occ.color}">${occasionIconSvg(occ.id, '#FAF3E7')}</div>
    <div class="date-row-info">
      <div class="date-row-name">${esc(item.name)}</div>
      <div class="date-row-meta">${tr(occ.label)} · ${formatMonthDay(item.month, item.day)}</div>
      ${item.note ? `<div class="date-row-note">${esc(item.note)}</div>` : ''}
    </div>
    <div class="date-countdown ${dateUrgencyClass(item.daysUntil)}">${dateCountdownText(item.daysUntil)}</div>
    <button class="date-row-make" data-name="${esc(item.name)}" data-occasion="${esc(item.occasion)}" onclick="cardForDate(this)">${t('Собрать открытку')}</button>
    <button class="date-row-remove" onclick="deleteDateReminder('${item.id}')" aria-label="${t('Удалить')}">✕</button>
  </div>`;
}

async function loadDateReminders(){
  const wrap = document.getElementById('datesList');
  if(!wrap) return;
  let list = [];
  try{
    const res = await fetch('/api/dates');
    const json = await res.json();
    list = json.dates || [];
  }catch(e){ list = []; }
  if(!wrap) return; // ушли со страницы, пока шёл запрос
  wrap.innerHTML = list.length
    ? list.map(dateItemHtml).join('')
    : `<div class="mine-empty">${t('Пока ни одной даты. Добавьте первую выше — и мы напомним, когда будет пора собирать открытку.')}</div>`;
}

async function submitDateReminder(){
  const nameEl = document.getElementById('dateName');
  const dayEl = document.getElementById('dateDay');
  const monthEl = document.getElementById('dateMonth');
  const noteEl = document.getElementById('dateNote');
  const errEl = document.getElementById('dateAddError');
  const name = nameEl.value.trim();
  errEl.textContent = '';
  if(!name){ errEl.textContent = t('Введите имя'); return; }
  const day = Number(dayEl.value), month = Number(monthEl.value);
  if(!day || !month){ errEl.textContent = t('Выберите дату'); return; }
  // 2024 — високосный: 29 февраля допустимо (напоминание для такой даты
  // считается сервером отдельно, см. комментарий у db.js про 29 февраля).
  if(day > new Date(2024, month, 0).getDate()){ errEl.textContent = t('В этом месяце нет такого числа'); return; }
  const btn = document.getElementById('dateAddBtn');
  btn.disabled = true;
  try{
    const res = await fetch('/api/dates', {
      method:'POST', headers:{'Content-Type':'application/json','X-Lang':uiLang},
      body: JSON.stringify({ name, occasion: dateFormState.occasion, month, day, note: noteEl.value.trim() })
    });
    const json = await res.json();
    if(!res.ok) throw new Error(json.error || t('Не удалось добавить дату'));
    nameEl.value = '';
    dayEl.value = '';
    monthEl.value = '';
    noteEl.value = '';
    showToast(t('Дата добавлена'));
    loadDateReminders();
  }catch(e){
    errEl.textContent = e.message;
  }finally{
    btn.disabled = false;
  }
}

async function deleteDateReminder(id){
  try{
    const res = await fetch('/api/dates/'+encodeURIComponent(id), { method:'DELETE' });
    if(!res.ok) throw new Error();
  }catch(e){
    showToast(t('Не удалось удалить дату'));
    return;
  }
  showToast(t('Дата удалена'));
  loadDateReminders();
}

function renderDates(){
  if(!session.user){ pendingRoute = 'dates'; location.hash = 'login'; return; }
  setPageTitle(t('Важные даты'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="wrap dates-page">
      <div class="eyebrow">${t('никогда не забыть')}</div>
      <h1 style="display:flex;align-items:center;gap:10px;">${badgeIconSvg('bell','currentColor',26)}${t('Важные даты близких')}</h1>
      <p class="dates-intro">${t('Добавьте дни рождения и другие даты — за 3 дня до даты пришлём письмо с прямой ссылкой в конструктор, уже с именем и поводом.')}</p>

      <div class="panel dates-add-panel">
        <span class="field-label">${t('Новая дата')}</span>
        <div class="row2" style="margin-top:10px;">
          <input type="text" id="dateName" maxlength="30" placeholder="${t('Имя')}">
          ${dateSelectsHtml()}
        </div>
        <p class="hint" style="margin-top:6px;">${t('Год указывать не нужно — напоминание будет приходить каждый год, за 3 дня до даты')}</p>
        <span class="field-label" id="dateOccasionLabel" style="margin-top:16px;">${t('Повод')}</span>
        <div class="chip-row" id="dateOccasionChips" role="group" aria-labelledby="dateOccasionLabel"></div>
        <label class="field-label" for="dateNote" style="margin-top:16px;">${t('Заметка')} <span class="hint">${t('необязательно — идея подарка, что нравится и т.п.')}</span></label>
        <input type="text" id="dateNote" maxlength="200" placeholder="${t('Например: любит тюльпаны, хотела книгу...')}" style="margin-top:8px;">
        <button class="btn btn-primary" id="dateAddBtn" style="margin-top:18px;" onclick="submitDateReminder()">${t('Добавить дату')} +</button>
        <div class="auth-error" id="dateAddError"></div>
      </div>

      <div class="dates-list" id="datesList"></div>
    </div>
    <footer class="site-footer">${footerHtml()}</footer>
  `;
  document.getElementById('dateOccasionChips').innerHTML = OCCASIONS.map(o =>
    `<div class="chip ${dateFormState.occasion===o.id?'active':''}" data-occasion="${o.id}" tabindex="0" role="button" aria-pressed="${dateFormState.occasion===o.id}" onclick="setDateOccasion('${o.id}')" onkeydown="activateOnKey(event)">
      <span class="chip-ic">${occasionIconSvg(o.id, dateFormState.occasion===o.id ? '#FAF3E7' : o.color)}</span>${tr(o.label)}
    </div>`
  ).join('');
  loadDateReminders();
}

/* ====================== МОЙ САД (открытки, сохранённые получателем) ======================
   До этого получатель открывал букет и уходил — сохранить открытку можно
   было только сохранив саму ссылку. Теперь на просмотре любой открытки
   (см. кнопку в renderViewer) можно оставить её у себя — растущий "сад" из
   букетов, которые прислали разные люди, живёт здесь же, на "Мои открытки",
   третьей секцией рядом с "Отправленные" и "Всей компанией" (а не отдельной
   страницей в шапке — та и так недавно расчищена от лишних пунктов). */

let currentViewerEncodedData = null; // что показывает renderViewer прямо сейчас — то, что уйдёт в сад по клику
let pendingGardenSave = null; // encodedData, отложенный до входа в аккаунт (см. saveToGarden/completeGardenSave)

function saveToGarden(){
  if(!currentViewerEncodedData) return;
  trackEvent('viewer', 'garden_save');
  if(!session.user){
    pendingGardenSave = currentViewerEncodedData;
    pendingRoute = 'garden-save';
    location.hash = 'login';
    return;
  }
  doSaveToGarden(currentViewerEncodedData);
}

async function doSaveToGarden(encodedData){
  try{
    const res = await fetch('/api/garden', {
      method:'POST', headers:{'Content-Type':'application/json','X-Lang':uiLang},
      body: JSON.stringify({ encodedData })
    });
    const json = await res.json();
    if(!res.ok) throw new Error(json.error || t('Не удалось сохранить'));
    showToast(json.duplicate ? t('Эта открытка уже у вас в саду') : t('Сохранено в ваш сад'));
  }catch(e){
    showToast(e.message);
  }
}

// Хэш-маршрут '#garden-save' (см. renderRoute) — сюда ведёт login/register
// после того, как saveToGarden отправил незалогиненного человека на #login
// с pendingRoute='garden-save' (тот же общий приём, что и у group-new/dates,
// см. LOGIN_REASON_TEXT). Довершает отложенное сохранение и приземляет на
// "Мои открытки", где теперь и живёт сад.
async function completeGardenSave(){
  const encodedData = pendingGardenSave;
  pendingGardenSave = null;
  if(encodedData) await doSaveToGarden(encodedData);
  location.hash = 'mine';
  renderRoute();
}

function gardenItemHtml(entry){
  let data;
  try{
    data = sanitizeCardData(decodeCardData(entry.encodedData));
  }catch(e){
    return ''; // повреждённая/несовместимая запись — тихо пропускаем, не роняем весь сад
  }
  const occ = occasionById(data.occasion);
  const bg = BACKGROUNDS.find(b=>b.id===data.background) || BACKGROUNDS[0];
  const dateLocale = uiLang === 'ru' ? 'ru-RU' : 'en-US';
  const d = new Date(entry.savedAt);
  return `<div class="garden-item">
    <div class="garden-item-stage ${bg.dark?'stage-dark':''}" style="background:${bg.css}">
      <div class="garden-item-bouquet">${buildBouquetSVG(data, 150)}</div>
    </div>
    <div class="garden-item-info">
      <div class="garden-item-from">${data.from ? esc(fromLabel(data.from, true)) : tr(occ.label)}</div>
      <div class="garden-item-date">${d.toLocaleDateString(dateLocale,{day:'numeric',month:'long'})}</div>
    </div>
    <button class="garden-item-open" onclick="openCardLink('${entry.encodedData}')">${t('Открыть')}</button>
    <button class="garden-item-remove" onclick="removeFromGarden('${entry.id}')" aria-label="${t('Убрать из сада')}">✕</button>
  </div>`;
}

async function renderMyGarden(){
  const wrap = document.getElementById('gardenGrid');
  if(!wrap) return;
  let list = [];
  try{
    const res = await fetch('/api/garden');
    const json = await res.json();
    list = json.cards || [];
  }catch(e){ list = []; }
  if(!wrap) return; // ушли со страницы, пока шёл запрос
  const itemsHtml = list.map(gardenItemHtml).filter(Boolean).join('');
  wrap.innerHTML = itemsHtml || `<div class="mine-empty">${t('Здесь появятся открытки, которые вам пришлют — откройте любую и нажмите «Сохранить в свой сад».')}</div>`;
}

async function removeFromGarden(id){
  try{
    const res = await fetch('/api/garden/'+encodeURIComponent(id), { method:'DELETE' });
    if(!res.ok) throw new Error();
  }catch(e){
    showToast(t('Не удалось убрать открытку'));
    return;
  }
  renderMyGarden();
}

/* ====================== АККАУНТ (вход/регистрация/профиль) ====================== */

// Google Identity Services грузится не тегом <script> в index.html, а по
// требованию отсюда — только когда appConfig.googleClientId реально задан
// (см. loadConfig). Так страница не тянет лишний внешний скрипт впустую,
// пока владелец сайта не завёл OAuth-клиент в Google Cloud Console, и не
// плодит кнопку, которая не может ничего сделать.
let googleScriptPromise = null;
function loadGoogleScript(){
  if(window.google && window.google.accounts && window.google.accounts.id) return Promise.resolve();
  if(googleScriptPromise) return googleScriptPromise;
  googleScriptPromise = new Promise((resolve, reject) => {
    // hl в самом URL скрипта, а не только renderButton({locale}) ниже — на
    // практике только так язык кнопки надёжно совпадает с текущим языком
    // сайта на первой отрисовке; renderButton({locale}) один его не всегда
    // переопределяет. Сам скрипт грузится один раз за сеанс SPA (см.
    // googleScriptPromise) — если пользователь переключит язык сайта уже
    // после первого захода на страницу входа/регистрации, кнопка Google
    // останется на языке того первого захода, а не догонит переключение
    // на лету. Не идеально, но кнопка Google рисуется библиотекой Google не
    // под нашим контролем — это её ограничение, а не наше.
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client?hl=' + encodeURIComponent(uiLang);
    s.async = true;
    s.onload = resolve;
    s.onerror = () => { googleScriptPromise = null; reject(new Error('gsi load failed')); };
    document.head.appendChild(s);
  });
  return googleScriptPromise;
}

// Рисует официальную кнопку Google в контейнере containerId — форма/размер
// задаёт сама библиотека (не наша вёрстка), это осознанно: пользователи
// узнают эту кнопку по виду, самодельная копия только вызвала бы недоверие.
// Тихо ничего не делает, если Google ещё не настроен на сервере (см.
// appConfig.googleClientId) или скрипт не загрузился (например, заблокирован
// адблокером) — обычная email/пароль форма рядом работает в любом случае.
let googleInitialized = false;
async function renderGoogleButton(containerId){
  if(!appConfig.googleClientId) return;
  try{
    await loadGoogleScript();
    // initialize() один раз на страницу — вызывается заново при каждом
    // renderLogin()/renderRegister() (пользователь мог зайти на страницу,
    // уйти и вернуться в течение того же сеанса SPA), а сама библиотека на
    // повторный вызов с теми же client_id/callback честно предупреждает в
    // консоль, что учтётся только последний — раз конфиг не меняется, просто
    // не вызываем второй раз.
    if(!googleInitialized){
      google.accounts.id.initialize({ client_id: appConfig.googleClientId, callback: onGoogleCredential });
      googleInitialized = true;
    }
    const el = document.getElementById(containerId);
    if(!el) return;
    google.accounts.id.renderButton(el, {
      type: 'standard', theme: 'outline', size: 'large',
      text: 'continue_with', shape: 'rectangular', logo_alignment: 'left',
      width: 320, locale: uiLang
    });
  }catch(e){ /* тихо — обычная форма остаётся рабочим способом войти */ }
}

async function onGoogleCredential(response){
  try{
    const res = await fetch('/api/auth/google', {
      method:'POST', headers:{'Content-Type':'application/json', 'X-Lang':uiLang},
      body: JSON.stringify({ credential: response.credential })
    });
    const json = await res.json();
    if(!res.ok) throw new Error(json.error || t('Не удалось войти через Google'));
    session.user = json.user;
    showToast(t('Добро пожаловать!'));
    const dest = pendingRoute; pendingRoute = null;
    // Без явного pendingRoute (например, форма логина открыта не через
    // "войдите, чтобы...", а сама по себе) ведём в конструктор — это и есть
    // основной сценарий сайта, а не на витрину, которую человек уже видел.
    location.hash = dest || 'create';
    renderRoute();
  }catch(err){
    showToast(err.message);
  }
}

/* ====================== TURNSTILE (капча) ====================== */
// Тот же принцип, что и у Google-скрипта выше: грузим по требованию, только
// когда appConfig.turnstileSiteKey реально задан (см. loadConfig) — иначе
// страница не тянет внешний скрипт впустую, а форма просто не показывает
// виджет вместо нерабочего.
let turnstileScriptPromise = null;
// Id виджетов на конкретных формах — каждый выставляется соответствующим
// render*() перед вызовом renderTurnstile (renderCreator для гостя,
// renderGroupPageBody для подписи), читается непосредственно перед отправкой.
let createTurnstileId = null;
let groupJoinTurnstileId = null;
function loadTurnstileScript(){
  if(window.turnstile) return Promise.resolve();
  if(turnstileScriptPromise) return turnstileScriptPromise;
  turnstileScriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async = true;
    s.onload = resolve;
    s.onerror = () => { turnstileScriptPromise = null; reject(new Error('turnstile load failed')); };
    document.head.appendChild(s);
  });
  return turnstileScriptPromise;
}

// Рисует виджет в контейнере containerId и возвращает его widgetId — им же
// потом читаем токен через turnstile.getResponse(widgetId) прямо перед
// отправкой формы (см. вызовы в saveAndShare/submitGroupJoin/registerForm).
// Виджет живёт только до следующей перерисовки экрана (main.js каждый раз
// целиком переписывает innerHTML #app) — вызывающий код зовёт это заново
// после каждого рендера формы, как и renderGoogleButton.
// Тихо возвращает null, если капча выключена или скрипт не загрузился
// (блокировщик и т.п.) — форма всё равно должна остаться отправляемой,
// сервер сам решит, что делать с пустым токеном (см. server/turnstile.js:
// пропустит, если капча тоже выключена там, иначе отклонит).
//
// widgetId по контейнеру и порядковый номер последнего вызова — чтобы не
// плодить "осиротевшие" виджеты. Экран целиком перерисовывается (innerHTML)
// на каждый структурный клик конструктора, а то и дважды за один переход
// (hashchange + явный renderRoute), и контейнер каждый раз заменяется новым
// узлом. Старый виджет при этом остаётся жить внутри Turnstile: сам повторяет
// попытки (retry: auto, раз в 8с) уже в никуда и пишет в консоль "Cannot find
// Widget ... use turnstile.remove()", а лишние запуски проверки ещё и
// повышают шанс, что одна из них споткнётся об антибот-эвристику Cloudflare.
const turnstileWidgets = {};   // containerId -> widgetId живого виджета
const turnstileRenderSeq = {}; // containerId -> номер последнего вызова renderTurnstile
function removeTurnstileWidget(containerId){
  const id = turnstileWidgets[containerId];
  if(id == null) return;
  delete turnstileWidgets[containerId];
  try{ if(window.turnstile) window.turnstile.remove(id); }catch(e){ /* уже убран — не страшно */ }
}
async function renderTurnstile(containerId){
  if(!appConfig.turnstileSiteKey) return null;
  const seq = (turnstileRenderSeq[containerId] || 0) + 1;
  turnstileRenderSeq[containerId] = seq;
  removeTurnstileWidget(containerId);
  try{
    await loadTurnstileScript();
    // Пока грузился скрипт, экран мог перерисоваться: контейнер заменён новым
    // узлом, а то и renderTurnstile вызван ещё раз. Рисуем только если мы всё
    // ещё последний вызов — иначе виджет уйдёт в уже отсоединённый узел.
    const el = document.getElementById(containerId);
    if(!el || turnstileRenderSeq[containerId] !== seq) return null;
    const id = window.turnstile.render(el, {
      sitekey: appConfig.turnstileSiteKey,
      theme: document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light',
      language: uiLang,
      // Без error-callback Cloudflare бросает наружу необработанное
      // TurnstileError (так оно и попадало в "Ошибки от пользователей" в
      // админке: "Error: 300010" — это 300xxx, "общий сбой проверки": у
      // конкретного посетителя расширение/приватный режим/VPN либо браузер,
      // похожий на автоматизированный; серверной причины нет). Возврат true —
      // сигнал "обработано, в консоль не пиши". Сама форма остаётся рабочей:
      // у гостя saveAndShare при отказе проверки тихо откатывается на длинную
      // самодостаточную ссылку, у регистрации/подписи показывается ошибка
      // сервера (captchaFailed) с просьбой обновить страницу. Сам виджет
      // уже показывает посетителю своё сообщение об ошибке и (retry: auto)
      // пробует снова.
      'error-callback': () => true
    });
    turnstileWidgets[containerId] = id;
    return id;
  }catch(e){ return null; }
}

function getTurnstileToken(widgetId){
  if(widgetId == null || !window.turnstile) return '';
  try{ return window.turnstile.getResponse(widgetId) || ''; }catch(e){ return ''; }
}

function renderLogin(){
  if(session.user){ goHome(); return; }
  setPageTitle(t('Вход'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="auth-wrap">
      <div class="eyebrow">${t('аккаунт')}</div>
      <h1 style="font-size:26px;margin-top:8px;">${t('Вход')}</h1>
      <p style="color:var(--ink-soft);margin-top:8px;font-size:14px;">${authReasonText(t('Чтобы открытки сохранялись за вами, а не только в этом браузере.'))}</p>
      ${appConfig.googleClientId ? `<div id="googleBtnLogin" class="google-btn-slot"></div><div class="auth-divider"><span>${t('или')}</span></div>` : ''}
      <form id="loginForm" class="auth-form">
        <label class="sr-only" for="loginEmail">${t('Email')}</label>
        <input type="email" id="loginEmail" placeholder="${t('Email')}" required autocomplete="username">
        <label class="sr-only" for="loginPassword">${t('Пароль')}</label>
        ${passwordFieldHtml('loginPassword', t('Пароль'), 'current-password')}
        <div class="auth-error" id="loginError"></div>
        <button class="btn btn-primary" type="submit" style="width:100%;">${t('Войти')}</button>
      </form>
      <p class="auth-switch">${t('Нет аккаунта?')} <a href="#register">${t('Зарегистрироваться')}</a></p>
      <p class="auth-switch">${t('Забыли пароль?')} <a href="#forgot">${t('Восстановить')}</a></p>
    </div>
  `;
  if(appConfig.googleClientId) renderGoogleButton('googleBtnLogin');
  document.getElementById('loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errEl = document.getElementById('loginError');
    errEl.textContent = '';
    try{
      const res = await fetch('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json', 'X-Lang':uiLang}, body: JSON.stringify({ email, password }) });
      const json = await res.json();
      if(!res.ok) throw new Error(json.error || t('Не удалось войти'));
      session.user = json.user;
      showToast(t('Добро пожаловать!'));
      const dest = pendingRoute; pendingRoute = null;
      location.hash = dest || '';
      renderRoute();
    }catch(err){
      errEl.textContent = err.message;
    }
  };
}

function renderRegister(){
  if(session.user){ goHome(); return; }
  setPageTitle(t('Регистрация'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="auth-wrap">
      <div class="eyebrow">${t('аккаунт')}</div>
      <h1 style="font-size:26px;margin-top:8px;">${t('Регистрация')}</h1>
      <p style="color:var(--ink-soft);margin-top:8px;font-size:14px;">${authReasonText(t('Чтобы открытки сохранялись за вами и были доступны с любого устройства — без аккаунта они живут только в этом браузере. Займёт полминуты.'))}</p>
      <p style="color:var(--ink-mute);margin-top:8px;font-size:12.5px;line-height:1.5;">${t('Создавая аккаунт, вы принимаете <a href="#terms">условия использования</a> и <a href="#privacy">политику конфиденциальности</a>.')}</p>
      ${appConfig.googleClientId ? `<div id="googleBtnRegister" class="google-btn-slot"></div><div class="auth-divider"><span>${t('или')}</span></div>` : ''}
      <form id="registerForm" class="auth-form">
        <label class="sr-only" for="regName">${t('Имя')}</label>
        <input type="text" id="regName" placeholder="${t('Имя (необязательно)')}" maxlength="60" autocomplete="name">
        <label class="sr-only" for="regEmail">${t('Email')}</label>
        <input type="email" id="regEmail" placeholder="${t('Email')}" required autocomplete="username">
        <label class="sr-only" for="regPassword">${t('Пароль')}</label>
        ${passwordFieldHtml('regPassword', t('Пароль'), 'new-password')}
        <p style="color:var(--ink-mute);font-size:12px;margin:-4px 0 0;">${t('Не короче 8 символов')}</p>
        <label class="sr-only" for="regPasswordConfirm">${t('Повторите пароль')}</label>
        ${passwordFieldHtml('regPasswordConfirm', t('Повторите пароль'), 'new-password')}
        <input type="text" id="regWebsite" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden;">
        ${appConfig.turnstileSiteKey ? '<div id="regTurnstile" style="margin-top:14px;"></div>' : ''}
        <div class="auth-error" id="registerError"></div>
        <button class="btn btn-primary" type="submit" style="width:100%;">${t('Создать аккаунт')}</button>
      </form>
      <p class="auth-switch">${t('Уже есть аккаунт?')} <a href="#login">${t('Войти')}</a></p>
    </div>
  `;
  if(appConfig.googleClientId) renderGoogleButton('googleBtnRegister');
  let regTurnstileId = null;
  if(appConfig.turnstileSiteKey) renderTurnstile('regTurnstile').then(id => { regTurnstileId = id; });
  document.getElementById('registerForm').onsubmit = async (e) => {
    e.preventDefault();
    const name = document.getElementById('regName').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;
    const passwordConfirm = document.getElementById('regPasswordConfirm').value;
    const website = document.getElementById('regWebsite').value;
    const errEl = document.getElementById('registerError');
    errEl.textContent = '';
    if(password !== passwordConfirm){
      errEl.textContent = t('Пароли не совпадают');
      return;
    }
    try{
      const res = await fetch('/api/auth/register', { method:'POST', headers:{'Content-Type':'application/json', 'X-Lang':uiLang}, body: JSON.stringify({ email, password, name, website, turnstileToken: getTurnstileToken(regTurnstileId) }) });
      const json = await res.json();
      if(!res.ok) throw new Error(json.error || t('Не удалось зарегистрироваться'));
      session.user = json.user;
      showToast(t('Аккаунт создан'));
      const dest = pendingRoute; pendingRoute = null;
      location.hash = dest || '';
      renderRoute();
    }catch(err){
      errEl.textContent = err.message;
    }
  };
}

function renderForgotPassword(){
  if(session.user){ goHome(); return; }
  setPageTitle(t('Восстановление пароля'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="auth-wrap">
      <div class="eyebrow">${t('аккаунт')}</div>
      <h1 style="font-size:26px;margin-top:8px;">${t('Восстановление пароля')}</h1>
      <p style="color:var(--ink-soft);margin-top:8px;font-size:14px;">${t('Укажите email, на который зарегистрирован аккаунт — пришлём ссылку для сброса пароля.')}</p>
      <form id="forgotForm" class="auth-form">
        <label class="sr-only" for="forgotEmail">${t('Email')}</label>
        <input type="email" id="forgotEmail" placeholder="${t('Email')}" required autocomplete="username">
        <div class="auth-error" id="forgotError"></div>
        <div class="auth-note" id="forgotNote" style="display:none;"></div>
        <button class="btn btn-primary" type="submit" style="width:100%;" id="forgotSubmit">${t('Отправить ссылку')}</button>
      </form>
      <p class="auth-switch">${t('Вспомнили пароль?')} <a href="#login">${t('Войти')}</a></p>
    </div>
  `;
  document.getElementById('forgotForm').onsubmit = async (e) => {
    e.preventDefault();
    const email = document.getElementById('forgotEmail').value.trim();
    const errEl = document.getElementById('forgotError');
    const noteEl = document.getElementById('forgotNote');
    const btn = document.getElementById('forgotSubmit');
    errEl.textContent = ''; noteEl.style.display = 'none';
    btn.disabled = true;
    try{
      const res = await fetch('/api/auth/forgot-password', { method:'POST', headers:{'Content-Type':'application/json', 'X-Lang':uiLang}, body: JSON.stringify({ email }) });
      const json = await res.json();
      if(!res.ok) throw new Error(json.error || t('Не удалось отправить ссылку'));
      noteEl.textContent = json.message;
      noteEl.style.display = 'block';
      e.target.reset();
    }catch(err){
      errEl.textContent = err.message;
    }finally{
      btn.disabled = false;
    }
  };
}

function renderResetPassword(token){
  setPageTitle(t('Новый пароль'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="auth-wrap">
      <div class="eyebrow">${t('аккаунт')}</div>
      <h1 style="font-size:26px;margin-top:8px;">${t('Новый пароль')}</h1>
      <p style="color:var(--ink-soft);margin-top:8px;font-size:14px;">${t('Придумайте новый пароль — не короче 8 символов.')}</p>
      <form id="resetForm" class="auth-form">
        <label class="sr-only" for="resetPassword">${t('Новый пароль')}</label>
        ${passwordFieldHtml('resetPassword', t('Новый пароль'), 'new-password')}
        <label class="sr-only" for="resetPasswordConfirm">${t('Повторите пароль')}</label>
        ${passwordFieldHtml('resetPasswordConfirm', t('Повторите пароль'), 'new-password')}
        <div class="auth-error" id="resetError"></div>
        <button class="btn btn-primary" type="submit" style="width:100%;">${t('Сохранить пароль')}</button>
      </form>
    </div>
  `;
  document.getElementById('resetForm').onsubmit = async (e) => {
    e.preventDefault();
    const password = document.getElementById('resetPassword').value;
    const passwordConfirm = document.getElementById('resetPasswordConfirm').value;
    const errEl = document.getElementById('resetError');
    errEl.textContent = '';
    if(password !== passwordConfirm){
      errEl.textContent = t('Пароли не совпадают');
      return;
    }
    try{
      const res = await fetch('/api/auth/reset-password', { method:'POST', headers:{'Content-Type':'application/json', 'X-Lang':uiLang}, body: JSON.stringify({ token, password }) });
      const json = await res.json();
      if(!res.ok) throw new Error(json.error || t('Не удалось сохранить пароль'));
      session.user = json.user;
      showToast(t('Пароль обновлён, вы вошли в аккаунт'));
      location.hash = 'create';
      renderRoute();
    }catch(err){
      errEl.textContent = err.message;
    }
  };
}

function renderAccount(){
  if(!session.user){ pendingRoute = 'account'; location.hash = 'login'; return; }
  setPageTitle(t('Аккаунт'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="auth-wrap" style="max-width:520px;">
      <div class="eyebrow">${t('аккаунт')}</div>
      <h1 style="font-size:26px;margin-top:8px;">${esc(session.user.name || session.user.email)}</h1>
      <p style="color:var(--ink-soft);margin-top:4px;font-size:13.5px;">${esc(session.user.email)}</p>

      <button class="btn btn-ghost" style="margin-top:22px;" onclick="doLogout()">${t('Выйти из аккаунта')}</button>
    </div>
  `;
}

async function doLogout(){
  try{ await fetch('/api/auth/logout', { method:'POST' }); }catch(e){}
  session.user = null;
  showToast(t('Вы вышли из аккаунта'));
  goHome();
}

/* ====================== ЮРИДИЧЕСКИЕ СТРАНИЦЫ ====================== */

function renderPrivacy(){
  setPageTitle(t('Конфиденциальность'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="legal-wrap">
      <div class="eyebrow">${t('документ')}</div>
      <h1 style="font-size:28px;margin-top:8px;">${t('Политика конфиденциальности')}</h1>
      <h2>${t('Какие данные мы собираем')}</h2>
      <p>${t('Email и (опционально) имя — при регистрации аккаунта или входе через Google. Пароль хранится не в открытом виде, а в виде хеша. IP-адрес — при регистрации и при создании открытки (в том числе гостевой, без аккаунта), для защиты от злоупотреблений: спама, флуда и дублирующихся фейковых аккаунтов. Содержимое открыток (текст, выбор цветов и т.д.): если вы вошли в аккаунт, открытки сохраняются за ним, чтобы список «Мои открытки» не терялся между устройствами. Для гостевой открытки создаётся короткая ссылка — она временно хранится на сервере без привязки к аккаунту и автоматически удаляется через 30 дней. Подписи в общих открытках (имя, пожелание и выбранный цветок) хранятся вместе с открыткой. Если вы добавляете «Важные даты», мы храним имя, дату и заметку, чтобы прислать напоминание на ваш email.')}</p>

      <h2>${t('Как используются данные')}</h2>
      <p>${t('Для входа в аккаунт, отображения ваших открыток и отправки напоминаний, о которых вы просили. Мы не продаём и не передаём email третьим лицам, кроме случаев, предусмотренных законом. Чтобы защитить сайт от спама и мошенничества, тексты открыток и подписей автоматически проверяются на ссылки, телефоны, адреса криптокошельков и угрозы; отмеченные таким образом открытки может просмотреть администратор. Для защиты от ботов сайт работает через Cloudflare (в том числе капча Turnstile): Cloudflare видит ваш IP-адрес и технические данные браузера при открытии сайта.')}</p>

      <h2>${t('Cookies, реклама и аналитика')}</h2>
      <p>${t('Один cookie используется для авторизации и не служит для рекламного трекинга. Мы используем Google Analytics (GA4), чтобы понимать, как люди пользуются сайтом — сколько человек заходит, какие страницы смотрят, с какого устройства; эти данные обезличены и не связаны с вашим аккаунтом или email. Google Analytics устанавливает собственные cookies и связан с нашим рекламным аккаунтом Google Ads, поэтому Google может использовать данные о посещениях для оценки рекламных кампаний и показа объявлений в рамках ремаркетинга; отключить персонализированную рекламу можно в настройках рекламы Google. На страницах блога могут показываться баннеры сторонней рекламной сети (Adsterra), которая тоже может устанавливать свои cookies.')}</p>

      <h2>${t('Удаление данных')}</h2>
      <p>${t('Вы можете удалить любую открытку из списка «Мои открытки», а организатор общей открытки — убрать из неё любую подпись. Чтобы удалить аккаунт целиком или свою подпись из чужой общей открытки, напишите на')} <a href="mailto:vivorosesupport@gmail.com">vivorosesupport@gmail.com</a>.</p>
    </div>
    <footer class="site-footer">${footerHtml()}</footer>
  `;
}

function renderTerms(){
  setPageTitle(t('Условия использования'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="legal-wrap">
      <div class="eyebrow">${t('документ')}</div>
      <h1 style="font-size:28px;margin-top:8px;">${t('Условия использования')}</h1>
      <h2>${t('Сервис')}</h2>
      <p>${BRAND} ${t('позволяет собрать виртуальный букет-открытку и отправить её ссылкой. Все цветы, вазы, конверты и фоны бесплатны. Сервис поддерживается показом рекламных баннеров.')}</p>

      <h2>${t('Реклама на сайте')}</h2>
      <p>${t('На страницах сайта могут показываться рекламные объявления от сторонних рекламных сетей (например, Adsterra). Мы не отвечаем за содержание конкретных объявлений — их подбирает рекламная сеть.')}</p>

      <h2>${t('Ответственность')}</h2>
      <p>${t('Вы несёте ответственность за содержание текста, который добавляете в открытку или оставляете подписью в общей открытке. Запрещено использовать сервис для рассылки незаконного, оскорбительного, мошеннического или спам-контента — в том числе рекламных ссылок, навязчивых контактов и угроз. Мы можем удалить открытку или подпись, нарушающую эти правила, без предупреждения.')}</p>

      <h2>${t('Изменения')}</h2>
      <p>${t('Мы можем обновлять эти условия; актуальная версия всегда доступна на этой странице.')}</p>
    </div>
    <footer class="site-footer">${footerHtml()}</footer>
  `;
}

/* ====================== ROUTER ====================== */

function renderRoute(){
  // Хэш-маршруты — это внутренняя навигация по SPA, они всегда в приоритете.
  // ?data= (ссылка на открытку) смотрим только когда хэша нет — иначе клик по
  // "Мои открытки"/"Войти" на странице открытой открытки не сработал бы: сам
  // ?data= в URL никуда не девается при смене одного только хэша.
  const hash = location.hash;
  if(hash === '#mine') return renderMyCards();
  if(hash === '#login') return renderLogin();
  if(hash === '#register') return renderRegister();
  if(hash === '#account') return renderAccount();
  if(hash === '#forgot') return renderForgotPassword();
  if(hash.startsWith('#reset=')) return renderResetPassword(hash.slice(7));
  if(hash === '#privacy') return renderPrivacy();
  if(hash === '#terms') return renderTerms();
  if(hash === '#group-new'){
    // Воронка групповой открытки (админка → Groups & features): форму увидел
    // залогиненный / упёрся во вход. Считаем здесь, а не в renderGroupCreate:
    // та перерисовывается на каждый клик по поводу/вазе.
    trackEvent('group', session.user ? 'create_open' : 'login_wall');
    return renderGroupCreate();
  }
  if(hash === '#dates') return renderDates();
  if(hash === '#garden-save') return completeGardenSave();
  // #create — сам конструктор (раньше жил прямо на "/", см. renderHome).
  if(hash === '#create') return renderCreator();

  const shortMatch = location.pathname.match(/^\/c\/([A-Za-z0-9]+)$/);
  if(shortMatch) return renderShortViewer(shortMatch[1]);

  const groupMatch = location.pathname.match(/^\/group\/([A-Za-z0-9]+)$/);
  if(groupMatch) return renderGroupPage(groupMatch[1]);

  const cardData = new URLSearchParams(location.search).get('data');
  if(cardData) return renderViewer(cardData);
  // SEO-лендинги (/birthday-card и т.п.) ведут сразу в конструктор с нужным
  // поводом, минуя витрину — это страницы под конкретный поисковый запрос
  // с намерением "собрать открытку", лишний клик через главную им не нужен.
  // /group-card — отдельный случай: это лендинг под другую форму (group-new,
  // не renderCreator), поэтому у него свой рендер, а не seoLanding().
  if(location.pathname === '/group-card') return renderGroupLanding();
  if(seoLanding()) return renderCreator();
  // Любой другой путь, кроме корня, — адрес, которого на сайте нет (опечатка,
  // обрезанная ссылка, старая страница): сервер уже отдал такой странице
  // статус 404 (см. server/index.js, app.get('*')), и раньше человек просто
  // видел главную, не понимая, почему его ссылка "не сработала".
  if(location.pathname !== '/' && location.pathname !== '/index.html') return renderPageNotFound();
  // Всё остальное (в первую очередь сама "/") — новая витрина.
  renderHome();
}

function renderPageNotFound(){
  setPageTitle(t('Страница не найдена'));
  document.getElementById('app').innerHTML = `
    ${topbarHtml()}
    <div class="mine-wrap" style="text-align:center;">
      ${notFoundIllustrationSvg()}
      <div class="eyebrow">404</div>
      <h1 style="font-size:26px;margin-top:8px;">${t('Такой страницы нет')}</h1>
      <p style="color:var(--ink-soft);margin-top:10px;line-height:1.6;">${t('Возможно, ссылка обрезалась при пересылке или страницу уже убрали. Можно вернуться на главную или сразу собрать открытку.')}</p>
      <div class="cta-row" style="justify-content:center;margin-top:22px;">
        <button class="btn btn-primary" onclick="goHome()">${t('На главную')}</button>
        <button class="btn btn-ghost" onclick="goCreate()">${t('Собрать открытку')}</button>
      </div>
    </div>
    <footer class="site-footer">${footerHtml()}</footer>
  `;
}

// Полный сброс на витрину (главную): чистит и хэш, и ?data= в query-строке
// разом (одной history.replaceState), иначе после просмотра открытки ссылка
// вида "Создать свою" молча оставалась бы на месте — renderRoute() увидел бы
// прежний ?data= и снова показал бы ту же открытку.
function goHome(){
  history.replaceState(null, '', '/');
  renderRoute();
}

// То же самое, но сразу в конструктор (#create), а не на витрину — для мест,
// где человек уже принял решение "хочу собрать открытку" (кнопки "Создать
// свою" на просмотре чужой открытки, где витрина была бы лишним шагом назад).
function goCreate(){
  history.replaceState(null, '', '/#create');
  renderRoute();
}

async function bootstrap(){
  document.documentElement.lang = uiLang; // статичный <html lang> в index.html — только запасной вариант до этой строки
  applyTheme();
  // Повод подставляем на SEO-лендинге только один раз, до первого рендера —
  // иначе renderCreator() откатывал бы выбор пользователя обратно при каждом
  // клике по чужому поводу (setOccasion сам же и вызывает renderCreator()).
  const landing = seoLanding();
  if(landing) state.occasion = landing.occasion;
  // Ссылка из письма-напоминания о дате (server/dateReminders.js) —
  // "/?to=Имя&occasion=birthday#create" — подставляем оба поля один раз, до
  // первого рендера, тем же приёмом, что и повод SEO-лендинга выше.
  const prefill = new URLSearchParams(location.search);
  const prefillOccasion = prefill.get('occasion');
  if(prefillOccasion && OCCASIONS.some(o => o.id === prefillOccasion)) state.occasion = prefillOccasion;
  const prefillTo = prefill.get('to');
  if(prefillTo) state.to = prefillTo.slice(0, 30);
  // "?msg=" — готовая фраза из статьи блога (кнопка "В открытку →" у каждой
  // фразы, см. public/blog/blog.js): кладём её в поле послания один раз до
  // первого рендера. Лимит — тот же, что у самого поля (maxlength="400").
  // Рендерится через esc() как и любой другой текст пользователя.
  const prefillMsg = prefill.get('msg');
  if(prefillMsg) state.message = prefillMsg.slice(0, 400);
  await Promise.all([loadMe(), loadConfig()]);
  window.addEventListener('hashchange', renderRoute);
  window.addEventListener('popstate', renderRoute); // кнопки назад/вперёд для ?data=-ссылок
  renderRoute();
}
bootstrap();

// PWA: регистрируем service worker, чтобы сайт можно было добавить на
// главный экран. sw.js ничего не кэширует (см. комментарий в файле) —
// он нужен только для критерия "installability", а не для офлайн-режима.
if('serviceWorker' in navigator){
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(()=>{});
  });
}