// server/cardOptions.js зеркалит списки выборов из public/script/main.js.
// Здесь они сверяются НАСТОЯЩИМ клиентским кодом: стоит добавить на сайт новую
// вазу/цветок/фон и забыть про сервер — тест падает. Именно такая рассинхронизация
// (сайт предлагал 8 ваз и 12 цветов, групповые открытки принимали 4 и 7) не давала
// людям создавать и подписывать общие открытки.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const opts = require('../server/cardOptions');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'script', 'main.js'), 'utf8');

function block(name){
  const m = SRC.match(new RegExp('const ' + name + ' = \\[[\\s\\S]*?\\n\\];'));
  assert.ok(m, 'main.js: не нашёл const ' + name);
  return m[0];
}
function ids(name){
  return [...block(name).matchAll(/\{\s*id:\s*'([^']+)'/g)].map(m => m[1]);
}

test('occasions, vases, envelopes, backgrounds, melodies and fonts match main.js exactly', () => {
  assert.deepEqual(opts.OCCASION_IDS, ids('OCCASIONS'));
  assert.deepEqual(opts.VASE_IDS, ids('VASES'));
  assert.deepEqual(opts.ENVELOPE_IDS, ids('ENVELOPES'));
  assert.deepEqual(opts.BACKGROUND_IDS, ids('BACKGROUNDS'));
  assert.deepEqual(opts.MELODY_IDS, ids('MELODIES'));
  assert.deepEqual(opts.MESSAGE_FONT_IDS, ids('MESSAGE_FONTS'));
});

test('flower types and their colours match main.js exactly (group signatures use these)', () => {
  const client = {};
  for(const m of block('FLOWER_TYPES').matchAll(/\{\s*id:\s*'([^']+)'[^\n]*?colors:\s*\[([^\]]*)\]/g)){
    client[m[1]] = [...m[2].matchAll(/'(#[0-9A-Fa-f]{6})'/g)].map(x => x[1].toUpperCase());
  }
  const server = {};
  for(const [type, cols] of Object.entries(opts.FLOWER_COLORS)) server[type] = cols.map(c => c.toUpperCase());
  assert.deepEqual(server, client);
});

test('ribbon presets match main.js', () => {
  const m = SRC.match(/const RIBBONS = \[([^\]]*)\]/);
  assert.ok(m);
  const client = [...m[1].matchAll(/'(#[0-9A-Fa-f]{6})'/g)].map(x => x[1].toLowerCase());
  assert.deepEqual(opts.RIBBON_COLORS.map(c => c.toLowerCase()), client);
});

test('analytics events cover the real panels and examples of the builder', () => {
  const panels = [...new Set([...SRC.matchAll(/id="(panel[A-Za-z]+)"/g)].map(m => m[1]))].sort();
  assert.deepEqual([...opts.EVENTS.panel].sort(), panels);
  const exampleIds = [...SRC.matchAll(/^\s*\{ id:'([a-z]+)', occasion:/gm)].map(m => m[1]).sort();
  assert.deepEqual([...opts.EVENTS.example].sort(), exampleIds);
});

test('recipeFromCardData keeps only whitelisted values and no free text', () => {
  const r = opts.recipeFromCardData({
    occasion: 'love', vase: 'F', envelope: 'gold', background: 'sunset', messageFont: 'hand',
    music: true, melody: 'harp', ribbon: '#C97B86',
    flowers: { rose: { color: '#C97B86', count: 4 }, lily: { color: '#FFFFFF', count: 3 }, bogus: { count: 9 } },
    charm: true, snow: true, reveal: '2027-01-01T10:00',
    message: 'private wish', to: 'Ann', from: 'Bo'
  });
  assert.deepEqual(r, {
    occasion: 'love', vase: 'F', envelope: 'gold', background: 'sunset', font: 'hand',
    melody: 'harp', ribbon: '#c97b86', flowers: ['rose', 'lily'], variety: '2', size: '6-10',
    features: ['reveal', 'charm', 'snow']
  });
  assert.equal(JSON.stringify(r).includes('private'), false);
});

test('recipeFromCardData survives garbage and falls back to the first option like the client', () => {
  for(const bad of [null, undefined, 42, 'x', [], {}]){
    const r = opts.recipeFromCardData(bad);
    assert.equal(r.occasion, opts.OCCASION_IDS[0]);
    assert.equal(r.vase, 'A');
    assert.equal(r.background, 'cream');
    assert.equal(r.melody, 'none');
    assert.equal(r.ribbon, 'custom');
    assert.deepEqual(r.flowers, []);
    assert.equal(r.size, null);
  }
  const r = opts.recipeFromCardData({ occasion: '<script>', vase: '__proto__', flowers: { rose: { count: 'lots' }, daisy: { count: 99999 } } });
  assert.equal(r.occasion, opts.OCCASION_IDS[0]);
  assert.equal(r.vase, 'A');
  assert.deepEqual(r.flowers, ['daisy']);
  assert.equal(r.size, '21+');
});

test('isAllowedEvent only accepts known name/value pairs', () => {
  assert.equal(opts.isAllowedEvent('share', 'copy'), true);
  assert.equal(opts.isAllowedEvent('share', 'evil'), false);
  assert.equal(opts.isAllowedEvent('__proto__', 'copy'), false);
  assert.equal(opts.isAllowedEvent('constructor', 'name'), false);
  assert.equal(opts.isAllowedEvent(undefined, undefined), false);
});
