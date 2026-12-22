// Допустимые значения выборов в конструкторе открытки — ОДИН список для всех
// серверных мест, где их надо проверять:
//  · routes/group.js — организатор и подписавшиеся присылают id повода/вазы/цветка;
//  · routes/stats.js + db.js — анонимная статистика "что выбирают" (в публичный
//    пинг пускаем только id из этих списков, любая другая строка отбрасывается).
//
// Списки зеркалят константы в public/script/main.js (OCCASIONS, VASES,
// FLOWER_TYPES, ENVELOPES, BACKGROUNDS, MELODIES, MESSAGE_FONTS, RIBBONS).
// Раньше групповые открытки держали у себя свою копию и она отстала от сайта:
// 4 из 8 ваз, повод "Соболезнования" и 5 из 12 цветов сервер отклонял с
// "invalid" — организатор не мог создать открытку, а гость — подписать. Чтобы
// такое не повторилось, test/cardOptions.test.js сверяет эти списки с
// main.js и падает, как только они разойдутся.
'use strict';

const OCCASION_IDS = ['foryou', 'birthday', 'love', 'thanks', 'congrats', 'sorry', 'justbecause', 'sympathy'];
const VASE_IDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const FLOWER_COLORS = {
  rose: ['#C97B86', '#E3B7BE', '#B23A4E', '#E6C88A'],
  peony: ['#F0C9D6', '#E6A6BC', '#FBEAD9', '#D98CAE'],
  tulip: ['#D65B4A', '#E8A03A', '#B23A4E', '#E6C88A'],
  daisy: ['#FFFFFF', '#E6C88A', '#E3B7BE'],
  carnation: ['#C97B86', '#D65B4A', '#F0C9D6', '#FFFFFF'],
  orchid: ['#B27BC9', '#E8D5F0', '#7A4B96'],
  sunflower: ['#F2C94C', '#E8A03A'],
  lily: ['#FFFFFF', '#F2C94C', '#E3B7BE', '#D65B4A'],
  hydrangea: ['#B27BC9', '#8FC4D2', '#F0C9D6', '#FFFFFF'],
  lavender: ['#8C7BC9', '#B7A6E3', '#7A5A9E'],
  iris: ['#5A4B96', '#3A5A9E', '#7A4B96'],
  mum: ['#F2C94C', '#F0C9D6', '#FFFFFF', '#D65B4A']
};
const FLOWER_TYPE_IDS = Object.keys(FLOWER_COLORS);
const ENVELOPE_IDS = ['classic', 'kraft', 'seal', 'pattern', 'gold'];
// Первый — запасной вариант для неизвестного/пустого id (как BACKGROUNDS[0] на клиенте).
const BACKGROUND_IDS = ['cream', 'blush', 'sage', 'night', 'snow', 'newyear', 'sakura', 'sunset'];
const MELODY_IDS = ['chime', 'bells', 'harp'];
const MESSAGE_FONT_IDS = ['serif', 'hand', 'sans'];
const RIBBON_COLORS = ['#B98A4A', '#C97B86', '#4B2E3D', '#8CA087', '#F2E1C8', '#7e4ab9'];

/* ---------------- "рецепт" открытки для статистики ---------------- */
// Из данных открытки (того же вида, что кладётся в ссылку, или урезанной копии
// из анонимного пинга) делает набор ЗНАЧЕНИЙ ИЗ БЕЛОГО СПИСКА: никакого текста,
// имён и адресатов — только какие повод/ваза/конверт/цветы и т.п. выбраны.

const RIBBON_PRESETS = RIBBON_COLORS.map(c => c.toLowerCase());

// Группы выборов: имя → все возможные значения (нужны админке, чтобы показать и
// те варианты, которые не выбирает никто — "чего люди не выбирают").
const CHOICE_GROUPS = {
  occasion: OCCASION_IDS,
  vase: VASE_IDS,
  envelope: ENVELOPE_IDS,
  background: BACKGROUND_IDS,
  flower: FLOWER_TYPE_IDS,
  variety: ['1', '2', '3', '4+'],        // сколько РАЗНЫХ видов цветов в букете
  size: ['1-5', '6-10', '11-20', '21+'], // сколько цветков всего
  ribbon: [...RIBBON_PRESETS, 'custom'],
  melody: [...MELODY_IDS, 'none'],
  font: MESSAGE_FONT_IDS,
  feature: ['reveal', 'charm', 'snow']   // необязательные "фишки"
};

function pick(list, value){
  return list.includes(value) ? value : list[0];
}

function recipeFromCardData(d){
  d = d && typeof d === 'object' ? d : {};
  const flowers = d.flowers && typeof d.flowers === 'object' ? d.flowers : {};
  const kinds = [];
  let total = 0;
  for(const type of FLOWER_TYPE_IDS){
    const f = flowers[type];
    const n = f && typeof f === 'object' ? Math.min(Math.floor(Number(f.count)) || 0, 60) : 0;
    if(n > 0){ kinds.push(type); total += n; }
  }
  const ribbon = String(d.ribbon || '').toLowerCase();
  const features = [];
  if(d.reveal) features.push('reveal');
  if(d.charm === true) features.push('charm');
  if(d.snow === true) features.push('snow');
  return {
    occasion: pick(OCCASION_IDS, d.occasion),
    vase: pick(VASE_IDS, d.vase),
    envelope: pick(ENVELOPE_IDS, d.envelope),
    background: pick(BACKGROUND_IDS, d.background),
    font: pick(MESSAGE_FONT_IDS, d.messageFont),
    melody: d.music === true ? pick(MELODY_IDS, d.melody) : 'none',
    ribbon: RIBBON_PRESETS.includes(ribbon) ? ribbon : 'custom',
    flowers: kinds,
    variety: kinds.length ? (kinds.length >= 4 ? '4+' : String(kinds.length)) : null,
    size: total ? (total <= 5 ? '1-5' : total <= 10 ? '6-10' : total <= 20 ? '11-20' : '21+') : null,
    features
  };
}

/* ---------------- события "что делают на сайте" ---------------- */
// Белый список: имя события → допустимые значения. Публичный POST
// /api/stats/event принимает только такие пары, всё остальное игнорируется.
const EVENTS = {
  panel:   ['panelOccasion', 'panelBouquet', 'panelMessage', 'panelExtra'], // какие шаги конструктора открывают
  action:  ['random', 'replay', 'flower_picker', 'preview_open'],           // кнопки конструктора
  example: ['love', 'birthday', 'thanks', 'congrats', 'justbecause', 'sorry'], // готовый пример выбран
  share:   ['copy', 'wa', 'tg', 'vk', 'pin', 'native', 'group_copy', 'group_wa', 'group_tg', 'group_vk'],
  viewer:  ['opened', 'cta_create', 'garden_save'],                         // что делает получатель открытки
  group:   ['create_open', 'login_wall']                                    // начало пути организатора
};

function isAllowedEvent(name, value){
  return Object.prototype.hasOwnProperty.call(EVENTS, name) && EVENTS[name].includes(value);
}

module.exports = {
  OCCASION_IDS, VASE_IDS, FLOWER_COLORS, FLOWER_TYPE_IDS, ENVELOPE_IDS, BACKGROUND_IDS,
  MELODY_IDS, MESSAGE_FONT_IDS, RIBBON_COLORS, CHOICE_GROUPS,
  recipeFromCardData, EVENTS, isAllowedEvent
};
