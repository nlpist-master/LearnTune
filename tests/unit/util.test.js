// בדיקות ל-js/core/util.js (החלק הטהור) + סריקת מילים אסורות ב-texts.js. הרצה: node --test tests/unit/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const LT = require('../helpers/load')(['js/core/util.js', 'js/data/config.js', 'js/data/texts.js']);
const U = LT.util;

// מימוש ייחוס עצמאי של mulberry32, כדי לוודא שהקוד לא השתנה בלי כוונה
function refMulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('rng: אותו seed → אותה סדרה, תמיד', () => {
  const a = U.rng(12345), b = U.rng(12345);
  for (let i = 0; i < 200; i++) assert.equal(a(), b());
});

test('rng: תואם למימוש הייחוס של mulberry32', () => {
  for (const seed of [0, 1, 42, 20261206, 4294967295]) {
    const r = U.rng(seed), ref = refMulberry32(seed);
    for (let i = 0; i < 50; i++) assert.equal(r(), ref());
  }
});

test('rng: ערכים ב-[0,1) ו-seed שונה נותן סדרה שונה', () => {
  const r = U.rng(7);
  const first = [];
  for (let i = 0; i < 1000; i++) { const v = r(); assert.ok(v >= 0 && v < 1); if (i < 5) first.push(v); }
  const other = U.rng(8), second = [];
  for (let i = 0; i < 5; i++) second.push(other());
  assert.notDeepEqual(first, second);
});

test('shuffle: לא משנה את המקור ומחזיר תמורה של אותם איברים', () => {
  const src = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const copy = src.slice();
  const out = U.shuffle(src, U.rng(99));
  assert.deepEqual(src, copy);
  assert.notStrictEqual(out, src);
  assert.equal(out.length, src.length);
  assert.deepEqual(out.slice().sort((x, y) => x - y), copy);
});

test('shuffle: דטרמיניסטי לפי seed, וסדרים שונים לפי seed שונה', () => {
  const src = Array.from({ length: 20 }, (_, i) => i);
  assert.deepEqual(U.shuffle(src, U.rng(5)), U.shuffle(src, U.rng(5)));
  assert.notDeepEqual(U.shuffle(src, U.rng(5)), U.shuffle(src, U.rng(6)));
});

test('pick: k איברים שונים מתוך המערך; k גדול מדי זורק', () => {
  const src = ['a', 'b', 'c', 'd', 'e', 'f'];
  const out = U.pick(src, 4, U.rng(3));
  assert.equal(out.length, 4);
  assert.equal(new Set(out).size, 4);
  out.forEach((x) => assert.ok(src.includes(x)));
  assert.deepEqual(U.pick(src, 0, U.rng(3)), []);
  assert.equal(U.pick(src, 6, U.rng(3)).length, 6);
  assert.throws(() => U.pick(src, 7, U.rng(3)));
  assert.deepEqual(src, ['a', 'b', 'c', 'd', 'e', 'f']);   // המקור לא השתנה
});

test('editDistance: מקרי בסיס', () => {
  assert.equal(U.editDistance('kitten', 'sitting'), 3);
  assert.equal(U.editDistance('', 'abc'), 3);
  assert.equal(U.editDistance('abc', ''), 3);
  assert.equal(U.editDistance('', ''), 0);
  assert.equal(U.editDistance('owl', 'owl'), 0);
  assert.equal(U.editDistance('cap', 'cape'), 1);
  assert.equal(U.editDistance('ship', 'sheep'), 2);
  assert.equal(U.editDistance('owl', 'oul'), 1);
});

test('editDistance: לא תלוי ברישיות, וסימטרי', () => {
  assert.equal(U.editDistance('Cat', 'cAT'), 0);
  assert.equal(U.editDistance('flaw', 'lawn'), U.editDistance('lawn', 'flaw'));
});

test('dateStamp: פורמט YYYY-MM-DD לפי שעון מקומי, עם ריפוד אפסים', () => {
  assert.equal(U.dateStamp(new Date(2026, 11, 6, 12, 0, 0).getTime()), '2026-12-06');
  assert.equal(U.dateStamp(new Date(2026, 0, 5, 0, 30, 0).getTime()), '2026-01-05');
  assert.match(U.dateStamp(Date.now()), /^\d{4}-\d{2}-\d{2}$/);
});

test('hash: וקטורי FNV-1a 32-bit מוכרים', () => {
  assert.equal(U.hash(''), 0x811c9dc5);
  assert.equal(U.hash('a'), 0xe40c292c);
  assert.equal(U.hash('foobar'), 0xbf9cf968);
});

test('subSeed: יציב, תלוי בתווית ובסיד, ושווה ל-hash של seed:label', () => {
  assert.equal(U.subSeed(123, 'pre'), U.subSeed(123, 'pre'));
  assert.notEqual(U.subSeed(123, 'pre'), U.subSeed(123, 'post'));
  assert.notEqual(U.subSeed(123, 'pre'), U.subSeed(124, 'pre'));
  assert.equal(U.subSeed(123, 'pre'), U.hash('123:pre'));
  const v = U.subSeed(123, 'pre');
  assert.ok(Number.isInteger(v) && v >= 0 && v <= 4294967295);
});

test('newId / newSeed: פורמט תקין', () => {
  assert.match(U.newId(), /^c[0-9a-z]+$/);
  assert.notEqual(U.newId(), U.newId());
  const s = U.newSeed();
  assert.ok(Number.isInteger(s) && s >= 0 && s <= 4294967295);
});

test('now: ב-Node (בלי localStorage) מחזיר זמן אמיתי', () => {
  const d = Math.abs(U.now() - Date.now());
  assert.ok(d < 1000);
});

// ---------- כללי ניסוח: אין מילים אסורות בטקסטי הממשק (01, CLAUDE.md) ----------
function flatten(v, out) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => flatten(x, out));
  else if (v && typeof v === 'object') Object.keys(v).forEach((k) => flatten(v[k], out));
  return out;
}

test('texts.js: יש את כל הסעיפים ואין מילים אסורות', () => {
  const T = LT.data.texts;
  for (const k of ['home', 'kid', 'parents', 'errors', 'tasks']) assert.ok(T[k] && typeof T[k] === 'object', 'חסר סעיף ' + k);
  const banned = ['דיסלקציה', 'לקות', 'בעיה', 'הוכח', 'סגנון למידה', 'לומד חזותי', 'לומד שמיעתי'];
  const all = flatten(T, []);
  assert.ok(all.length > 50);
  for (const s of all) for (const w of banned) assert.ok(!s.includes(w), `המילה "${w}" מופיעה ב: ${s}`);
});

test('texts.js: ההסבר בבית מצהיר שזה לא אבחון', () => {
  assert.ok(LT.data.texts.home.notDiagnosis.includes('לא אבחון'));
  assert.ok(LT.data.texts.home.notDiagnosis.includes('כלי מיפוי לימודי ראשוני'));
});
