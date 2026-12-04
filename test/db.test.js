// Тесты хранилища server/db.js. Работают на одноразовом файле во временной
// папке (VIVOROSE_DB_FILE), реальную server/data/db.json не трогают.
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const TMP_DB = path.join(os.tmpdir(), `vivorose-db-test-${process.pid}-${Date.now()}.json`);
process.env.VIVOROSE_DB_FILE = TMP_DB;

let db;
before(() => { db = require('../server/db'); });
after(async () => {
  await db.flush(); // дождаться незавершённых записей, иначе rename упадёт на удалённый файл
  for (const f of [TMP_DB, TMP_DB + '.tmp']) {
    try { fs.rmSync(f, { force: true }); } catch { /* ignore */ }
  }
});

const DAY = 24 * 60 * 60 * 1000;

/* ---------------- users ---------------- */

test('createUser / findUserByEmail is case- and whitespace-insensitive', () => {
  const u = db.createUser({ email: '  Alice@Example.COM ', passwordHash: 'h', name: 'Alice' });
  assert.equal(u.email, 'alice@example.com');
  assert.equal(db.findUserByEmail('ALICE@example.com').id, u.id);
  assert.equal(db.findUserById(u.id).id, u.id);
  assert.equal(db.findUserByEmail('nobody@example.com'), null);
});

test('createUser stores provider and defaults it to password', () => {
  const g = db.createUser({ email: 'g@example.com', passwordHash: 'h', provider: 'google' });
  const p = db.createUser({ email: 'p@example.com', passwordHash: 'h', provider: 'whatever' });
  assert.equal(g.provider, 'google');
  assert.equal(p.provider, 'password');
});

test('reset-token lookup respects the hash and the expiry', () => {
  const u = db.createUser({ email: 'reset@example.com', passwordHash: 'old' });
  db.setResetToken(u.id, 'tokenhash', Date.now() + 1000);
  assert.equal(db.findUserByResetTokenHash('tokenhash').id, u.id);

  db.setResetToken(u.id, 'tokenhash', Date.now() - 1000); // expired
  assert.equal(db.findUserByResetTokenHash('tokenhash'), null);

  db.setResetToken(u.id, 'tokenhash', Date.now() + 1000);
  db.updateUserPassword(u.id, 'new');
  assert.equal(db.findUserById(u.id).passwordHash, 'new');
  assert.equal(db.findUserByResetTokenHash('tokenhash'), null, 'token cleared after password change');
});

/* ---------------- cards ---------------- */

test('createCard: guest cards expire in ~30 days, account cards never', () => {
  const guest = db.createCard({ userId: null, encodedData: 'x', occasion: 'love', to: 'A', from: 'B' });
  const owned = db.createCard({ userId: 'user-1', encodedData: 'y', occasion: 'love' });

  assert.equal(owned.expiresAt, null);
  assert.ok(guest.expiresAt > Date.now() + 29 * DAY && guest.expiresAt < Date.now() + 31 * DAY);
  assert.match(guest.shortId, /^[A-Za-z0-9]{7}$/);
  assert.notEqual(guest.shortId, owned.shortId);
});

test('createCard truncates to/from to 30 chars', () => {
  const c = db.createCard({ userId: 'u', encodedData: 'z', to: 'x'.repeat(50), from: 'y'.repeat(50) });
  assert.equal(c.to.length, 30);
  assert.equal(c.from.length, 30);
});

test('findCardByShortId hides expired guest cards', () => {
  const c = db.createCard({ userId: null, encodedData: 'q' });
  assert.equal(db.findCardByShortId(c.shortId).id, c.id);
  // подделываем срок в прошлое
  c.expiresAt = Date.now() - 1000;
  assert.equal(db.findCardByShortId(c.shortId), null);
});

test('markCardOpened sets openedAt once and ignores bots', () => {
  const c = db.createCard({ userId: 'u', encodedData: 'e' });
  db.markCardOpened(c.shortId, 'TelegramBot (like TwitterBot)');
  assert.equal(db.findCardByShortId(c.shortId).openedAt, null, 'bot open not recorded');

  db.markCardOpened(c.shortId, 'Mozilla/5.0 (real browser)');
  const opened = db.findCardByShortId(c.shortId).openedAt;
  assert.ok(opened > 0);

  db.markCardOpened(c.shortId, 'Mozilla/5.0 (real browser)');
  assert.equal(db.findCardByShortId(c.shortId).openedAt, opened, 'second open does not move the date');
});

test('listCardsByUser filters by owner and sorts newest first', () => {
  const uid = 'list-owner';
  const a = db.createCard({ userId: uid, encodedData: '1' });
  const b = db.createCard({ userId: uid, encodedData: '2' });
  db.createCard({ userId: 'someone-else', encodedData: '3' });
  const list = db.listCardsByUser(uid);
  assert.deepEqual(list.map(c => c.id), [b.id, a.id]);
});

test('deleteCard only removes the caller’s own card', () => {
  const c = db.createCard({ userId: 'owner-x', encodedData: 'd' });
  assert.equal(db.deleteCard(c.id, 'intruder'), false);
  assert.ok(db.findCardByShortId(c.shortId));
  assert.equal(db.deleteCard(c.id, 'owner-x'), true);
  assert.equal(db.findCardByShortId(c.shortId), null);
});

/* ---------------- group cards ---------------- */

test('addGroupContribution enforces the cap and the closed state', () => {
  const g = db.createGroupCard({ to: 'Team', occasion: 'birthday', userId: 'org-1' });
  for (let i = 0; i < db.MAX_CONTRIBUTIONS; i++) {
    const r = db.addGroupContribution(g.shortId, { name: `p${i}`, message: 'hi', flowerType: 'rose', flowerColor: '#f00' });
    assert.equal(r.ok, true);
  }
  const full = db.addGroupContribution(g.shortId, { name: 'late', message: 'hi' });
  assert.deepEqual(full, { ok: false, reason: 'full' });
});

test('closeGroupCard is organizer-only and blocks further signing', () => {
  const g = db.createGroupCard({ to: 'X', userId: 'org-2' });
  assert.deepEqual(db.closeGroupCard(g.shortId, 'not-org'), { ok: false, reason: 'forbidden' });

  const ok = db.closeGroupCard(g.shortId, 'org-2');
  assert.equal(ok.ok, true);
  assert.equal(db.isGroupCardClosed(db.findGroupCardByShortId(g.shortId)), true);
  assert.deepEqual(db.addGroupContribution(g.shortId, { name: 'a' }), { ok: false, reason: 'closed' });
  assert.deepEqual(db.closeGroupCard(g.shortId, 'org-2'), { ok: false, reason: 'already_closed' });
});

test('removeGroupContribution is organizer-only, works after closing, and only removes the named signature', () => {
  const g = db.createGroupCard({ to: 'R', userId: 'org-rm' });
  const a = db.addGroupContribution(g.shortId, { name: 'A', message: 'one', flowerType: 'rose', flowerColor: '#f00' }).group.contributions[0];
  db.addGroupContribution(g.shortId, { name: 'B', message: 'two', flowerType: 'rose', flowerColor: '#f00' });

  assert.deepEqual(db.removeGroupContribution(g.shortId, a.id, 'someone-else'), { ok: false, reason: 'forbidden' });
  assert.deepEqual(db.removeGroupContribution(g.shortId, a.id, null), { ok: false, reason: 'forbidden' });
  assert.deepEqual(db.removeGroupContribution('nope', a.id, 'org-rm'), { ok: false, reason: 'not_found' });
  assert.deepEqual(db.removeGroupContribution(g.shortId, 'no-such-id', 'org-rm'), { ok: false, reason: 'not_found' });
  assert.equal(db.findGroupCardByShortId(g.shortId).contributions.length, 2);

  db.closeGroupCard(g.shortId, 'org-rm');
  const r = db.removeGroupContribution(g.shortId, a.id, 'org-rm');
  assert.equal(r.ok, true);
  assert.deepEqual(r.group.contributions.map(c => c.name), ['B']);
});

test('listGroupCardsByUser scopes to the organizer', () => {
  const mine = db.createGroupCard({ to: 'M', userId: 'org-3' });
  db.createGroupCard({ to: 'N', userId: 'org-4' });
  const list = db.listGroupCardsByUser('org-3');
  assert.equal(list.length, 1);
  assert.equal(list[0].id, mine.id);
});

/* ---------------- important dates ---------------- */

test('createDateReminder returns a sane daysUntil and enforces the per-user scope on delete', () => {
  const soon = new Date(Date.now() + 5 * DAY);
  const entry = db.createDateReminder({
    userId: 'date-user', name: 'Ann', occasion: 'birthday',
    month: soon.getMonth() + 1, day: soon.getDate(), lang: 'ru'
  });
  assert.ok(entry.daysUntil >= 4 && entry.daysUntil <= 6, `daysUntil ~5, got ${entry.daysUntil}`);
  assert.equal(db.countDatesByUser('date-user'), 1);

  assert.equal(db.deleteDateReminder(entry.id, 'other-user'), false);
  assert.equal(db.deleteDateReminder(entry.id, 'date-user'), true);
  assert.equal(db.countDatesByUser('date-user'), 0);
});

test('listDueDateReminders surfaces dates within the lead window, then markDateReminderNotified clears them', () => {
  const inTwoDays = new Date(Date.now() + 2 * DAY);
  const e = db.createDateReminder({
    userId: 'due-user', name: 'Bo', occasion: 'love',
    month: inTwoDays.getMonth() + 1, day: inTwoDays.getDate(), lang: 'en'
  });
  const due = db.listDueDateReminders(3).filter(d => d.id === e.id);
  assert.equal(due.length, 1);
  assert.equal(typeof due[0].occurrenceYear, 'number');

  db.markDateReminderNotified(e.id, due[0].occurrenceYear);
  assert.equal(db.listDueDateReminders(3).filter(d => d.id === e.id).length, 0);
});

/* ---------------- garden (saved cards) ---------------- */

test('garden: duplicate detection is per user + encodedData', () => {
  assert.equal(db.findGardenDuplicate('garden-u', 'PAYLOAD'), null);
  const g = db.createGardenEntry({ userId: 'garden-u', encodedData: 'PAYLOAD' });
  assert.equal(db.findGardenDuplicate('garden-u', 'PAYLOAD').id, g.id);
  assert.equal(db.findGardenDuplicate('other-u', 'PAYLOAD'), null);
  assert.equal(db.countGardenByUser('garden-u'), 1);

  assert.equal(db.deleteGardenEntry(g.id, 'other-u'), false);
  assert.equal(db.deleteGardenEntry(g.id, 'garden-u'), true);
});

/* ---------------- admin: site switch, counters, traffic, errors ---------------- */

test('site switch defaults to enabled', () => {
  assert.equal(db.getSiteEnabled(), true);
  db.setSiteEnabled(false);
  assert.equal(db.getSiteEnabled(), false);
  db.setSiteEnabled(true);
});

test('public "cards created" counter only goes up', () => {
  const before = db.getCardsCreatedTotal();
  assert.equal(db.incrementCardsCreated(), before + 1);
  assert.equal(db.getCardsCreatedTotal(), before + 1);
});

test('recordVisit splits humans and bots into separate buckets', () => {
  const start = db.getTrafficSummary();
  db.recordVisit('/', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
  db.recordVisit('/', 'facebookexternalhit/1.1');
  const end = db.getTrafficSummary();
  assert.equal(end.today, start.today + 1);
  assert.equal(end.todayBot, start.todayBot + 1);
});

test('recordClientError caps the log and clearClientErrors empties it', () => {
  for (let i = 0; i < 205; i++) db.recordClientError({ message: `boom ${i}`, url: '/', userAgent: 'x' });
  const errs = db.listClientErrors();
  assert.equal(errs.length, 200, 'capped at 200');
  assert.equal(errs[0].message, 'boom 204', 'newest first');
  db.clearClientErrors();
  assert.equal(db.listClientErrors().length, 0);
});

test('adminDeleteUser cascades to that user’s cards and group cards', () => {
  const u = db.createUser({ email: 'cascade@example.com', passwordHash: 'h' });
  const c = db.createCard({ userId: u.id, encodedData: 'c' });
  const g = db.createGroupCard({ to: 'T', userId: u.id });

  assert.equal(db.adminDeleteUser(u.id), true);
  assert.equal(db.findUserById(u.id), null);
  assert.equal(db.findCardByShortId(c.shortId), null);
  assert.equal(db.findGroupCardByShortId(g.shortId), null);
});

test('listRecentUsers supports a case-insensitive email/name query', () => {
  db.createUser({ email: 'searchme@example.com', passwordHash: 'h', name: 'Zoltan' });
  assert.ok(db.listRecentUsers(15, 'ZOLTAN').some(u => u.email === 'searchme@example.com'));
  assert.ok(db.listRecentUsers(15, 'searchme').some(u => u.email === 'searchme@example.com'));
  assert.equal(db.listRecentUsers(15, 'no-such-person').length, 0);
});

test('listRecentCards never leaks encodedData (admin sees metadata only)', () => {
  const c = db.createCard({ userId: 'admin-view-user', encodedData: 'SECRET-WISH-TEXT', occasion: 'love', to: 'Ann', from: 'Bo' });
  const row = db.listRecentCards(50, c.shortId).find(x => x.id === c.id);
  assert.ok(row, 'card shows up in the admin list');
  assert.equal('encodedData' in row, false, 'raw card content must not be exposed to admin listings');
  assert.equal(row.to, 'Ann');
  assert.equal(row.from, 'Bo');
});

test('createUser/createCard store ip, and listRecentUsers/listRecentCards surface it and can search by it', () => {
  const u = db.createUser({ email: 'ip-user@example.com', passwordHash: 'h', ip: '203.0.113.7' });
  assert.equal(u.ip, '203.0.113.7');
  const userRow = db.listRecentUsers(50, 'ip-user@example.com').find(x => x.id === u.id);
  assert.equal(userRow.ip, '203.0.113.7');
  assert.ok(db.listRecentUsers(50, '203.0.113.7').some(x => x.id === u.id), 'searchable by ip');

  const c = db.createCard({ userId: null, encodedData: 'x', to: 'Ann', ip: '198.51.100.9' });
  assert.equal(c.ip, '198.51.100.9');
  const cardRow = db.listRecentCards(50, c.shortId).find(x => x.id === c.id);
  assert.equal(cardRow.ip, '198.51.100.9');
  assert.ok(db.listRecentCards(50, '198.51.100.9').some(x => x.id === c.id), 'searchable by ip');

  // Ни один вызывающий код (auth.js/cards.js/guestCards.js) сегодня не
  // передаёт ip всегда — не должно падать, если его нет.
  const noIp = db.createUser({ email: 'no-ip@example.com', passwordHash: 'h' });
  assert.equal(noIp.ip, null);
});

test('listRecentGroupCards exposes a signature count, never the contributions themselves', () => {
  const g = db.createGroupCard({ to: 'Office', userId: 'group-admin-view' });
  db.addGroupContribution(g.shortId, { name: 'Kate', message: 'private congratulation text', flowerType: 'rose', flowerColor: '#f00' });
  const row = db.listRecentGroupCards(50, g.shortId).find(x => x.id === g.id);
  assert.ok(row);
  assert.equal(row.contributionsCount, 1);
  assert.equal('contributions' in row, false, 'contribution text must not leak into the admin listing');
});

test('createCard stores flagged/flagReasons and listRecentCards surfaces them', () => {
  const clean = db.createCard({ userId: 'flag-test-user', encodedData: 'x', to: 'Ann' });
  assert.equal(clean.flagged, false);
  assert.deepEqual(clean.flagReasons, []);

  const flagged = db.createCard({ userId: 'flag-test-user', encodedData: 'y', to: 'Bo', flagged: true, flagReasons: ['link', 'phone'] });
  const row = db.listRecentCards(50, flagged.shortId).find(x => x.id === flagged.id);
  assert.equal(row.flagged, true);
  assert.deepEqual(row.flagReasons, ['link', 'phone']);

  const cleanRow = db.listRecentCards(50, clean.shortId).find(x => x.id === clean.id);
  assert.equal(cleanRow.flagged, false);
});

test('listRecentGroupCards bubbles up a flag from a single contribution, without exposing which one via the listing', () => {
  const g = db.createGroupCard({ to: 'Office', userId: 'group-flag-user' });
  db.addGroupContribution(g.shortId, { name: 'Kate', message: 'happy birthday!', flowerType: 'rose', flowerColor: '#f00' });
  db.addGroupContribution(g.shortId, { name: 'Max', message: 'call me at +1 415 555 0187', flowerType: 'rose', flowerColor: '#f00', flagged: true, flagReasons: ['phone'] });
  const row = db.listRecentGroupCards(50, g.shortId).find(x => x.id === g.id);
  assert.equal(row.flagged, true);
  assert.deepEqual(row.flagReasons, ['phone']);
  assert.equal('contributions' in row, false);
});

/* ---------------- admin: пагинация списков и статистика фонов ---------------- */

function encodeBg(background){
  return Buffer.from(JSON.stringify({ background, occasion: 'love' }), 'utf8').toString('base64url');
}

test('pageRecentCards pages with offset, reports the total, and never overlaps pages', () => {
  const tag = 'pager-' + Date.now();
  for(let i = 0; i < 7; i++) db.createCard({ userId: null, encodedData: encodeBg('cream'), to: tag + '-' + i });
  const first = db.pageRecentCards(3, tag, 0);
  const second = db.pageRecentCards(3, tag, 3);
  const third = db.pageRecentCards(3, tag, 6);
  assert.equal(first.total, 7);
  assert.equal(first.items.length, 3);
  assert.equal(second.items.length, 3);
  assert.equal(third.items.length, 1, 'last page holds the remainder');
  const ids = [...first.items, ...second.items, ...third.items].map(c => c.id);
  assert.equal(new Set(ids).size, 7, 'older cards are reachable and nothing repeats');
  assert.equal(db.pageRecentCards(3, tag, 70).items.length, 0, 'offset past the end is just empty');
  assert.equal(db.listRecentCards(3, tag).length, 3, 'listRecentCards keeps its old shape');
});

test('pageRecentUsers / pageRecentGroupCards also page with offset and total', () => {
  const tag = 'pageusers' + Date.now();
  for(let i = 0; i < 5; i++) db.createUser({ email: tag + i + '@example.com', passwordHash: 'h' });
  const users = db.pageRecentUsers(2, tag, 2);
  assert.equal(users.total, 5);
  assert.equal(users.items.length, 2);

  const gTag = 'pagegroup' + Date.now();
  for(let i = 0; i < 4; i++) db.createGroupCard({ to: gTag, userId: 'group-pager-user' });
  const groups = db.pageRecentGroupCards(3, gTag, 3);
  assert.equal(groups.total, 4);
  assert.equal(groups.items.length, 1);
});

test('listRecentCards reports the background of each card; unknown/broken data falls back to the first one', () => {
  const night = db.createCard({ userId: null, encodedData: encodeBg('night'), to: 'bg-night' });
  const bogus = db.createCard({ userId: null, encodedData: encodeBg('does-not-exist'), to: 'bg-bogus' });
  const broken = db.createCard({ userId: null, encodedData: 'not-base64-json!!', to: 'bg-broken' });
  const bgOf = (c) => db.listRecentCards(50, c.shortId).find(x => x.id === c.id).background;
  assert.equal(bgOf(night), 'night');
  assert.equal(bgOf(bogus), 'cream');
  assert.equal(bgOf(broken), 'cream');
});

test('incrementCardsCreated counts the chosen background, ignores unknown ids, still counts the card', () => {
  const before = db.getBackgroundStats();
  const totalBefore = db.getCardsCreatedTotal();
  db.incrementCardsCreated('sunset');
  db.incrementCardsCreated('sunset');
  db.incrementCardsCreated('sakura');
  db.incrementCardsCreated('<script>');          // не из белого списка
  db.incrementCardsCreated('__proto__');         // и не прототип
  db.incrementCardsCreated();                    // старый клиент без фона
  const after = db.getBackgroundStats();
  assert.equal(after.tracked.sunset, before.tracked.sunset + 2);
  assert.equal(after.tracked.sakura, before.tracked.sakura + 1);
  assert.deepEqual(Object.keys(after.tracked).sort(), [...after.ids].sort(), 'no foreign keys leak into the counters');
  assert.equal(db.getCardsCreatedTotal(), totalBefore + 6, 'every ping still counts as a card');
  assert.ok(after.since > 0, 'tracking start time is recorded');
});

test('getBackgroundStats counts backgrounds of cards stored on the server', () => {
  const before = db.getBackgroundStats().stored;
  db.createCard({ userId: null, encodedData: encodeBg('snow'), to: 'stats-1' });
  db.createCard({ userId: null, encodedData: encodeBg('snow'), to: 'stats-2' });
  db.createCard({ userId: null, encodedData: encodeBg('newyear'), to: 'stats-3' });
  const after = db.getBackgroundStats().stored;
  assert.equal(after.snow, before.snow + 2);
  assert.equal(after.newyear, before.newyear + 1);
});

test('admin TOTP: pending -> confirmed -> disabled state machine', () => {
  assert.deepEqual(db.getAdminTotp(), { secret: null, pending: false, enabled: false });

  db.setAdminTotpPending('SECRETBASE32');
  assert.deepEqual(db.getAdminTotp(), { secret: 'SECRETBASE32', pending: true, enabled: false });

  assert.equal(db.confirmAdminTotp(), true);
  assert.deepEqual(db.getAdminTotp(), { secret: 'SECRETBASE32', pending: false, enabled: true });

  db.disableAdminTotp();
  assert.deepEqual(db.getAdminTotp(), { secret: null, pending: false, enabled: false });
});
