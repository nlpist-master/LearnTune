'use strict';
// בדיקות ל-LT.assessment (js/engine/assessment.js), 04 §4.3 ו-§9 P2-2 + P2-7.
// הפרופיל מחושב מרשומות תשובה גולמיות. כאן בונים רשומות סינתטיות (עם itemId) ובודקים את הכללים של 01 §3–§4.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const LT = require('../helpers/load')([
  'js/core/util.js', 'js/data/config.js', 'js/data/letters.js', 'js/data/vocab.js', 'js/data/pa.js',
  'js/data/decoding.js', 'js/data/hebrew.js', 'js/data/listening.js', 'js/engine/stats.js', 'js/engine/items.js', 'js/engine/assessment.js'
]);
const A = LT.assessment;
const SPEC = LT.items.SPEC;

// ---------- בניית נתונים ----------

// תשובה אחת. pos מחזורי כדי שלא תהיה "אותו מיקום" בטעות.
function resp(taskId, i, correct, o) {
  return Object.assign({
    taskId, itemId: `${taskId}:t${i}`, choice: correct ? 'a' : 'b', correct: !!correct, rtMs: 2000,
    dontKnow: false, rapid: false, ts: 1, pos: i % 3, set: 'main'
  }, o || {});
}
// תבנית: c = נכון, x = שגוי, d = לא יודע/ת, r = נכון אבל מהיר
function pattern(taskId, p, o) {
  return [...p].map((ch, i) => {
    const base = { c: {}, x: { correct: false, choice: 'b' }, d: { correct: false, dontKnow: true, choice: null }, r: { rtMs: 200, rapid: true } }[ch];
    return resp(taskId, i, ch === 'c' || ch === 'r', Object.assign({}, base, o));
  });
}
// n תשובות, nCorrect נכונות מפוזרות באופן אחיד (בלי רצף של 4 שגיאות), pos מחזורי
function spread(taskId, n, nCorrect, o) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = Math.floor((i + 1) * nCorrect / n) - Math.floor(i * nCorrect / n) === 1;
    out.push(resp(taskId, i, c, Object.assign({ pos: i % 3 }, o)));
  }
  return out;
}
const tasksOf = (code) => Object.keys(SPEC).filter((t) => SPEC[t].domain === code);
// כל משימות התחום, בשיעור frac נכון
function domainResponses(code, frac, o) {
  const out = [];
  for (const t of tasksOf(code)) out.push(...spread(t, SPEC[t].n, Math.round(frac * SPEC[t].n), o));
  return out;
}
function mkChild(o) {
  o = o || {};
  const stations = {};
  for (const id of '0123456') stations[id] = { status: o.status || 'done', flags: [], tasks: {} };
  return {
    profile: { foundations: o.foundations === undefined ? false : o.foundations },
    assessment: { stations: Object.assign(stations, o.stations || {}), responses: o.responses || [], verify: o.verify || null }
  };
}
function withConfig(patch, fn) {      // משנה config לזמן הבדיקה ומחזיר את המצב
  const saved = JSON.parse(JSON.stringify(LT.config));
  for (const k of Object.keys(patch)) LT.config[k] = Object.assign({}, LT.config[k], patch[k]);
  try { fn(); } finally { LT.config = saved; }
}

test('assessment.js is pure: no DOM, storage, clock or Math.random', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'engine', 'assessment.js'), 'utf8');
  for (const bad of [/Math\.random/, /Date\.now/, /\bdocument\b/, /localStorage/]) {
    assert.ok(!bad.test(src), `assessment.js must not contain ${bad}`);
  }
});

// ---------- STATIONS ----------

test('STATIONS follows 01 §3: 7 stations, tasks, item counts, options, domains', () => {
  const view = A.STATIONS.map((s) => ({ id: s.id, domain: s.domain, tasks: s.tasks.map((t) => [t.taskId, t.n, t.nOptions, t.view]) }));
  assert.deepEqual(view, [
    { id: '0', domain: [], tasks: [['AUDIO-CHECK', 2, 3, 'pick']] },
    { id: '1', domain: ['LET'], tasks: [['LET-NAME', 12, 4, 'pick'], ['LET-CASE', 8, 4, 'pick'], ['LET-SOUND', 12, 4, 'pick']] },
    { id: '2', domain: ['PA'], tasks: [['PA-FIRST', 8, 3, 'pick-audio'], ['PA-RHYME', 8, 3, 'pick-audio'], ['PA-DEL', 8, 3, 'pick-audio']] },
    { id: '3', domain: ['HEB'], tasks: [['HEB-READ', 12, 3, 'pick'], ['HEB-FIRST', 8, 3, 'pick']] },
    { id: '4', domain: ['DEC', 'SPL'], tasks: [['DEC-WORD', 16, 3, 'pick-audio'], ['DEC-SIGHT', 6, 3, 'pick-audio'], ['SPL-REC', 12, 3, 'pick']] },
    { id: '5', domain: ['VOC'], tasks: [['VOC-WORD', 16, 4, 'pick'], ['VOC-PHRASE', 8, 4, 'pick']] },
    { id: '6', domain: ['MEM'], tasks: [['MEM-DIGIT', 14, 0, 'digits']] }
  ]);
  const doms = {};
  for (const s of A.STATIONS) for (const t of s.tasks) doms[t.taskId] = t.domain;
  assert.deepEqual(doms, { 'AUDIO-CHECK': null, 'LET-NAME': 'LET', 'LET-CASE': 'LET', 'LET-SOUND': 'LET', 'PA-FIRST': 'PA', 'PA-RHYME': 'PA', 'PA-DEL': 'PA',
    'HEB-READ': 'HEB', 'HEB-FIRST': 'HEB', 'DEC-WORD': 'DEC', 'DEC-SIGHT': 'DEC', 'SPL-REC': 'SPL', 'VOC-WORD': 'VOC', 'VOC-PHRASE': 'VOC', 'MEM-DIGIT': 'MEM' });
});

test('STATIONS are consistent with what LT.items.build produces', () => {
  for (const s of A.STATIONS) for (const t of s.tasks) {
    const items = LT.items.build(t.taskId, { seed: 5, n: t.n });
    assert.equal(items.length, t.n, t.taskId);
    assert.ok(items.every((it) => it.nOptions === t.nOptions && it.view === t.view), t.taskId);
  }
});

// ---------- P2-7: מסלול יסודות ----------

test('P2-7: stationPlan — foundations shortens station 4 to 8 DEC-WORD items, no DEC-SIGHT and no spelling', () => {
  const full = A.stationPlan('4', { foundations: false }).map((t) => [t.taskId, t.n]);
  assert.deepEqual(full, [['DEC-WORD', 16], ['DEC-SIGHT', 6], ['SPL-REC', 12]]);
  assert.deepEqual(A.stationPlan('4').map((t) => t.taskId), ['DEC-WORD', 'DEC-SIGHT', 'SPL-REC']);
  const short = A.stationPlan('4', { foundations: true });
  assert.equal(short.length, 1);
  assert.equal(short[0].taskId, 'DEC-WORD');
  assert.equal(short[0].n, 8);
  assert.equal(short[0].nOptions, 3);
  assert.ok(!short.some((t) => t.taskId === 'SPL-REC' || t.taskId === 'DEC-SIGHT'));
  // התוכנית ניתנת לבנייה בפועל: 8 פריטי פענוח
  const items = LT.items.build(short[0].taskId, { seed: 3, n: short[0].n });
  assert.equal(items.length, 8);
  assert.ok(items.every((x) => x.taskId === 'DEC-WORD'));
  // שאר התחנות לא משתנות
  for (const id of ['0', '1', '2', '3', '5', '6']) {
    assert.deepEqual(A.stationPlan(id, { foundations: true }), A.stationPlan(id, { foundations: false }), 'station ' + id);
  }
  // ה-8 נקרא מ-config
  withConfig({ foundations: { decWordItems: 6 } }, () => assert.equal(A.stationPlan('4', { foundations: true })[0].n, 6));
  assert.throws(() => A.stationPlan('9'), /unknown station/);
});

test('P2-7: letter gate triggers the foundations plan; profile uses the shortened plan (SPL not planned, DEC 8/8 is complete)', () => {
  // שער: LET-NAME + LET-SOUND מתחת ל-50%
  const low = mkChild({ foundations: null, responses: [...spread('LET-NAME', 12, 4), ...spread('LET-SOUND', 12, 4), ...spread('LET-CASE', 8, 8)] });
  const g = A.letterGate(low);
  assert.equal(g.foundations, true);
  assert.equal(A.stationPlan('4', { foundations: g.foundations }).length, 1);
  // profile.foundations === null + תחנה 1 הושלמה: המנוע מסיק מהשער
  const decOnly = [...spread('DEC-WORD', 8, 6)];
  const p = A.profile(mkChild({ foundations: null, responses: [...low.assessment.responses, ...decOnly] }));
  assert.equal(p.domains.DEC.n, 8);
  assert.equal(p.domains.DEC.tasks['DEC-WORD'].planned, 8);
  assert.ok(!('DEC-SIGHT' in p.domains.DEC.tasks));
  assert.equal(p.domains.DEC.confidence, 'medium', 'DEC 8/8 planned items answered must not be "incomplete"');
  assert.deepEqual(p.domains.SPL.flags, ['not-planned']);
  assert.equal(p.domains.SPL.band, null);
  // אותה תשובה מלאה במסלול רגיל (foundations:false) היתה "לא הושלם" (8 מתוך 22)
  const q = A.profile(mkChild({ foundations: false, responses: decOnly }));
  assert.ok(q.domains.DEC.flags.includes('incomplete'));
  assert.equal(q.domains.DEC.confidence, 'low');
});

// ---------- nextStation ----------

test('nextStation: first station that is not done; null when all done', () => {
  const st = (m) => { const c = mkChild({ status: 'locked' }); Object.keys(m).forEach((k) => { c.assessment.stations[k].status = m[k]; }); return c; };
  assert.equal(A.nextStation(st({ 0: 'available' })), '0');
  assert.equal(A.nextStation(st({ 0: 'done', 1: 'available' })), '1');
  assert.equal(A.nextStation(st({ 0: 'done', 1: 'done', 2: 'in-progress' })), '2');
  assert.equal(A.nextStation(st({ 0: 'done', 1: 'done', 2: 'done', 3: 'done', 4: 'done', 5: 'done', 6: 'in-progress' })), '6');
  assert.equal(A.nextStation(mkChild()), null);
  assert.equal(A.nextStation({}), '0');
  assert.equal(A.nextStation({ assessment: { stations: {} } }), '0');
});

// ---------- כלל עצירה ----------

test('P2-2: stop rule — 4 consecutive errors after at least 4 items (dontKnow counts as an error)', () => {
  const stop = (p) => A.shouldStop(pattern('PA-FIRST', p));
  assert.equal(A.shouldStop([]), false);
  assert.equal(stop('x'), false);
  assert.equal(stop('xxx'), false, '3 errors: too few items');
  assert.equal(stop('xxxx'), true, '4 errors in the first 4 items');
  assert.equal(stop('cxxx'), false);
  assert.equal(stop('cxxxx'), true);
  assert.equal(stop('xxxxc'), false, 'a correct answer ends the run');
  assert.equal(stop('ccxxxc'), false);
  assert.equal(stop('ccccxxx'), false);
  assert.equal(stop('ccccxxxx'), true);
  assert.equal(stop('xxxd'), true, 'dontKnow is an error');
  assert.equal(stop('dddd'), true);
  assert.equal(stop('ccxdx'), false, '3 consecutive errors');
  assert.equal(stop('ccxdxd'), true, 'x d x d are 4 consecutive errors');
  assert.equal(stop('xdcxdx'), false);
  assert.equal(stop('xcxxxx'), true);
  assert.equal(stop('rrrr'), false, 'rapid-but-correct is not an error');
  // הספים נקראים מ-config
  withConfig({ stopRule: { consecutiveErrors: 2, minItems: 3 } }, () => {
    assert.equal(stop('xx'), false);
    assert.equal(stop('cxx'), true);
    assert.equal(stop('xxx'), true);
  });
  withConfig({ stopRule: { consecutiveErrors: 4, minItems: 6 } }, () => {
    assert.equal(stop('xxxx'), false);
    assert.equal(stop('ccxxxx'), true);
  });
});

test('stop rule for MEM-DIGIT: the two trials of one length both fail', () => {
  const mem = (ids, corr) => ids.map((id, i) => resp('MEM-DIGIT', i, corr[i], { itemId: 'MEM-DIGIT:he-' + id }));
  assert.equal(A.shouldStop(mem(['3-1'], [false])), false);
  assert.equal(A.shouldStop(mem(['3-1', '3-2'], [false, false])), true);
  assert.equal(A.shouldStop(mem(['3-1', '3-2'], [false, true])), false);
  assert.equal(A.shouldStop(mem(['3-1', '3-2'], [true, false])), false);
  assert.equal(A.shouldStop(mem(['3-1', '3-2', '4-1'], [true, true, false])), false);
  assert.equal(A.shouldStop(mem(['3-1', '3-2', '4-1', '4-2'], [true, true, false, false])), true);
  assert.equal(A.shouldStop(mem(['3-1', '3-2', '4-1', '4-2', '5-1'], [false, true, false, false, true])), false);
  const dk = mem(['3-1', '3-2'], [false, false]); dk[1].dontKnow = true;
  assert.equal(A.shouldStop(dk), true, 'dontKnow on the second trial is still a failure');
});

// ---------- taskScore ----------

test('P2-2: taskScore — k, n, pct, dontKnow and the stopped flag', () => {
  const s = A.taskScore(pattern('LET-NAME', 'ccxdcxcccxcc'), 4);
  assert.equal(s.n, 12);
  assert.equal(s.k, 8);
  assert.ok(Math.abs(s.pct - 100 * 8 / 12) < 1e-9);
  assert.equal(s.dontKnow, 1);
  assert.equal(s.rapid, 0);
  assert.equal(s.samePos, false);
  assert.equal(s.stopped, false);
  assert.deepEqual(Object.keys(s).sort(), ['above', 'dontKnow', 'k', 'n', 'pct', 'rapid', 'samePos', 'stopped']);
  const st = A.taskScore(pattern('LET-NAME', 'xxxx'), 4);
  assert.equal(st.stopped, true);
  assert.equal(st.k, 0);
  assert.equal(st.above, false);
  const e = A.taskScore([], 4);
  assert.deepEqual([e.k, e.n, e.pct, e.above, e.stopped, e.samePos], [0, 0, 0, false, false, false]);
});

test('P2-2: taskScore — above chance uses the exact binomial: (12 items, 4 options) needs 7; (8, 3) needs 6', () => {
  const k = (n, c, no) => A.taskScore(spread('X-TASK', n, c), no);
  assert.equal(k(12, 7, 4).above, true);
  assert.equal(k(12, 6, 4).above, false);
  assert.equal(k(12, 12, 4).above, true);
  assert.equal(k(8, 6, 3).above, true);
  assert.equal(k(8, 5, 3).above, false);
  assert.equal(k(16, 9, 3).above, true);    // 9/16 מעל ניחוש בשלוש אפשרויות
  assert.equal(k(16, 8, 3).above, false);
  // תשובה מוקלדת (0 אפשרויות): סיכוי ניחוש 0, אחת נכונה מספיקה
  assert.equal(k(6, 1, 0).above, true);
  assert.equal(k(6, 0, 0).above, false);
  // nOptions כמפה / כפונקציה לפי itemId
  const rs = spread('X-TASK', 12, 7);
  assert.equal(A.taskScore(rs, () => 4).above, true);
  const map = {}; rs.forEach((r) => { map[r.itemId] = 4; });
  assert.equal(A.taskScore(rs, map).above, true);
  withConfig({}, () => { LT.config.alpha = 0.001; assert.equal(k(12, 7, 4).above, false, 'alpha is read from config'); });
});

test('P2-2: taskScore — fast guesses are computed from rtMs against config.rapid.rtMs; dontKnow is never a fast guess', () => {
  const rs = [
    resp('T', 0, true, { rtMs: 499 }), resp('T', 1, true, { rtMs: 500 }), resp('T', 2, false, { rtMs: 0 }),
    resp('T', 3, false, { rtMs: 100, dontKnow: true, choice: null }), resp('T', 4, true, { rtMs: 2500, rapid: true })
  ];
  assert.equal(A.taskScore(rs, 3).rapid, 2, '499 and 0 ms are fast; 500 is not; the stored flag is ignored when rtMs is known');
  assert.equal(A.taskScore([resp('T', 0, true, { rtMs: undefined, rapid: true }), resp('T', 1, true, { rtMs: undefined })], 3).rapid, 1, 'falls back to the stored flag when there is no rtMs');
  withConfig({ rapid: { rtMs: 3000 } }, () => assert.equal(A.taskScore(rs, 3).rapid, 4));
});

test('P2-2: same-position detection — one position in >= 80% of the answers (at least samePositionMinItems)', () => {
  const pos = (arr, extra) => A.taskScore(arr.map((p, i) => resp('T', i, i % 2 === 0, Object.assign({ pos: p }, extra && extra(i)))), 3).samePos;
  assert.equal(pos([1, 1, 1, 1, 0]), true, '4 of 5 = 80%');
  assert.equal(pos([1, 1, 1, 1, 1]), true);
  assert.equal(pos([1, 1, 1, 0, 0]), false, '60%');
  assert.equal(pos([0, 1, 2, 0, 1, 2, 0, 1]), false);
  assert.equal(pos([2, 2, 2, 2, 2, 2, 2, 0, 1, 2]), true, '8 of 10');
  assert.equal(pos([2, 2, 2, 2, 2, 2, 0, 1, 0, 1]), false, '6 of 10');
  assert.equal(pos([1, 1, 1]), false, 'fewer than samePositionMinItems answers');
  assert.equal(pos([]), false);
  // "לא יודע/ת" לא נספר כמיקום
  assert.equal(pos([1, 1, 1, 1, 0, 0], (i) => (i >= 4 ? { dontKnow: true, correct: false, choice: null, pos: undefined } : {})), true);
  // בלי pos (למשל MEM-DIGIT) אין זיהוי
  assert.equal(A.taskScore([0, 1, 2, 3, 4].map((i) => resp('T', i, true, { pos: undefined })), 0).samePos, false);
  withConfig({ rapid: { samePositionFrac: 0.5 } }, () => assert.equal(pos([1, 1, 1, 0, 2]), true));
  withConfig({ rapid: { samePositionMinItems: 2 } }, () => assert.equal(pos([1, 1, 1]), true));
});

// ---------- band ----------

test('P2-2: band boundaries — 59% beginning, 60% onTheWay, 84% onTheWay, 85% mastered (when above chance)', () => {
  const b = (k, n, above) => A.band({ k, n, above: above !== false });
  assert.equal(b(59, 100), 'beginning');
  assert.equal(b(60, 100), 'onTheWay');
  assert.equal(b(84, 100), 'onTheWay');
  assert.equal(b(85, 100), 'mastered');
  assert.equal(b(100, 100), 'mastered');
  assert.equal(b(1, 100), 'beginning');
  // שברים "עגולים" שמסתכנים בשגיאת נקודה צפה
  assert.equal(b(6, 10), 'onTheWay');
  assert.equal(b(17, 20), 'mastered');
  assert.equal(b(12, 20), 'onTheWay');
  assert.equal(b(11, 20), 'beginning');
  assert.equal(b(51, 60), 'mastered');   // 0.85 בדיוק
  assert.equal(b(50, 60), 'onTheWay');
  assert.equal(b(21, 25), 'onTheWay');    // 84%
  assert.equal(b(15, 25), 'onTheWay');    // 60%
  assert.equal(b(14, 25), 'beginning');   // 56%
  // לא מעל ניחוש -> notYet, גם באחוז גבוה
  assert.equal(b(90, 100, false), 'notYet');
  assert.equal(b(0, 12, false), 'notYet');
  assert.equal(A.band({ k: 5, n: 8, above: false }), 'notYet');
  // קלט עם pct בלבד (0..100)
  assert.equal(A.band({ pct: 59, above: true }), 'beginning');
  assert.equal(A.band({ pct: 60, above: true }), 'onTheWay');
  assert.equal(A.band({ pct: 85, above: true }), 'mastered');
  // בלי נתונים: אין רמה
  assert.equal(A.band({ k: 0, n: 0, above: false }), null);
  assert.equal(A.band(null), null);
  // תוצאה מ-taskScore
  assert.equal(A.band(A.taskScore(spread('X', 12, 11), 4)), 'mastered');     // 91.7%
  assert.equal(A.band(A.taskScore(spread('X', 12, 10), 4)), 'onTheWay');     // 83.3%
  assert.equal(A.band(A.taskScore(spread('X', 12, 8), 4)), 'onTheWay');
  assert.equal(A.band(A.taskScore(spread('X', 12, 7), 4)), 'beginning');     // 58.3%, מעל ניחוש (7/12)
  assert.equal(A.band(A.taskScore(spread('X', 12, 6), 4)), 'notYet');        // 50%, לא מעל ניחוש
  // הספים מ-config
  withConfig({ bands: { beginningMax: 0.5, masteredMin: 0.9 } }, () => {
    assert.equal(b(55, 100), 'onTheWay');
    assert.equal(b(89, 100), 'onTheWay');
    assert.equal(b(90, 100), 'mastered');
    assert.equal(b(49, 100), 'beginning');
  });
});

// ---------- שער אותיות ----------

test('P2-2: letterGate — LET-NAME + LET-SOUND below 50% -> foundations; 50% and above -> no', () => {
  const gate = (name, sound, extra) => A.letterGate(mkChild({ responses: [...spread('LET-NAME', 12, name), ...spread('LET-SOUND', 12, sound), ...(extra || [])] }));
  let g = gate(6, 5);                      // 11/24 = 45.8%
  assert.equal(g.foundations, true);
  assert.ok(Math.abs(g.pct - 100 * 11 / 24) < 1e-9);
  g = gate(6, 6);                          // 12/24 = 50% בדיוק: לא "מתחת"
  assert.equal(g.foundations, false);
  assert.equal(g.pct, 50);
  assert.equal(gate(7, 6).foundations, false);
  assert.equal(gate(12, 12).foundations, false);
  assert.equal(gate(0, 0).foundations, true);
  assert.equal(gate(12, 0).foundations, false, '12/24 pooled = 50%');
  assert.equal(gate(12, 0).pct, 50);
  assert.equal(gate(11, 0).foundations, true);
  // LET-CASE לא נספר; תשובות מסבב מקביל לא נספרות
  assert.equal(gate(5, 5, spread('LET-CASE', 8, 8)).foundations, true);
  assert.equal(gate(5, 5, spread('LET-NAME', 12, 12, { set: 'parallel', itemId: undefined }).map((r, i) => Object.assign(r, { itemId: 'LET-NAME:q' + i }))).foundations, true);
  // משימה שנעצרה מוקדם: מחושב על מה שנענה (0/4 + 0/4)
  const stopped = A.letterGate(mkChild({ responses: [...pattern('LET-NAME', 'xxxx'), ...pattern('LET-SOUND', 'xxxx')] }));
  assert.equal(stopped.foundations, true);
  assert.equal(stopped.pct, 0);
  // אין תשובות: השער לא ניתן להערכה
  assert.deepEqual(A.letterGate(mkChild()), { foundations: false, pct: null });
  withConfig({ letterGate: { maxFrac: 0.6 } }, () => assert.equal(gate(7, 6).foundations, true));
});

// ---------- פרופיל ----------

test('profile: shape, domain scores and bands from raw responses', () => {
  const responses = [...domainResponses('LET', 0.9), ...domainResponses('PA', 0.7), ...domainResponses('HEB', 1), ...domainResponses('DEC', 0.55),
    ...domainResponses('SPL', 0.5), ...domainResponses('VOC', 0.8)];
  const p = A.profile(mkChild({ responses }));
  assert.deepEqual(Object.keys(p).sort(), ['challenges', 'complete', 'domains', 'mem', 'strengths']);
  assert.deepEqual(Object.keys(p.domains), ['LET', 'PA', 'HEB', 'DEC', 'SPL', 'VOC']);
  for (const d of Object.values(p.domains)) {
    for (const f of ['band', 'k', 'n', 'pct', 'above', 'confidence', 'flags', 'tasks']) assert.ok(f in d, f);
    assert.ok(['low', 'medium', 'high'].includes(d.confidence));
    assert.ok(Array.isArray(d.flags));
  }
  assert.equal(p.domains.LET.n, 32);
  assert.equal(p.domains.LET.k, 11 + 7 + 11);               // round(0.9*12)=11, round(0.9*8)=7, 11
  assert.equal(p.domains.LET.band, 'mastered');
  assert.equal(p.domains.PA.band, 'onTheWay');
  assert.equal(p.domains.HEB.band, 'mastered');
  assert.equal(p.domains.VOC.band, 'onTheWay');
  assert.ok(Math.abs(p.domains.PA.pct - 100 * p.domains.PA.k / p.domains.PA.n) < 1e-9);
  assert.deepEqual(Object.keys(p.domains.LET.tasks), ['LET-NAME', 'LET-CASE', 'LET-SOUND']);
  assert.equal(p.domains.LET.tasks['LET-NAME'].n, 12);
  assert.equal(p.domains.LET.confidence, 'medium', 'default after one valid session');
  assert.deepEqual(p.domains.LET.flags, []);
  assert.equal(p.complete, true);
  // ציון נמדד מול ניחוש: 12/32 בארבע אפשרויות אינו מעל ניחוש (נדרשים 13)
  const g = A.profile(mkChild({ responses: [...spread('LET-NAME', 12, 4), ...spread('LET-CASE', 8, 3), ...spread('LET-SOUND', 12, 5)] }));
  assert.equal(g.domains.LET.above, false);
  assert.equal(g.domains.LET.band, 'notYet');
  // PA: 24 פריטים בשלוש אפשרויות: 12/24 לא מעל ניחוש (נדרשים 13), 18/24 כן
  assert.equal(A.profile(mkChild({ responses: domainResponses('PA', 0.5) })).domains.PA.above, false);
  assert.equal(A.profile(mkChild({ responses: domainResponses('PA', 0.75) })).domains.PA.above, true);
  // תחום עם משימות של מספר אפשרויות שונה (I-7): LET = 32 פריטים בארבע אפשרויות; 13 נכונות מספיקות
  const mix = A.profile(mkChild({ responses: [...spread('LET-NAME', 12, 5), ...spread('LET-CASE', 8, 3), ...spread('LET-SOUND', 12, 5)] }));
  assert.equal(mix.domains.LET.above, true);
  assert.equal(mix.domains.LET.band, 'beginning');
});

test('profile: domain with no responses -> no band, low confidence, not-administered', () => {
  const p = A.profile(mkChild({ responses: domainResponses('LET', 0.8) }));
  for (const c of ['PA', 'HEB', 'DEC', 'SPL', 'VOC']) {
    assert.equal(p.domains[c].n, 0, c);
    assert.equal(p.domains[c].band, null, c);
    assert.equal(p.domains[c].pct, null, c);
    assert.equal(p.domains[c].confidence, 'low', c);
    assert.deepEqual(p.domains[c].flags, ['not-administered'], c);
  }
  assert.equal(p.domains.LET.band, 'onTheWay');
  assert.deepEqual(p.strengths, []);
  assert.deepEqual(p.challenges, []);
});

test('P2-2: profile confidence is low when under 75% of planned items were completed', () => {
  const rest = () => [...spread('LET-NAME', 12, 10), ...spread('LET-CASE', 8, 6)];
  const lowDom = (n) => A.profile(mkChild({ responses: [...rest(), ...spread('LET-SOUND', n, Math.round(n * 0.8))] })).domains.LET;
  // מתוכנן 32. 12+8+4 = 24 = 75% בדיוק: לא מתחת
  assert.equal(lowDom(4).confidence, 'medium');
  assert.deepEqual(lowDom(4).flags, []);
  // 23/32 = 71.9%: מתחת
  const d = lowDom(3);
  assert.equal(d.confidence, 'low');
  assert.deepEqual(d.flags, ['incomplete']);
  assert.equal(lowDom(0).confidence, 'low');
  assert.equal(lowDom(12).confidence, 'medium');
  // משימה שלא התחילה כלל
  const only = A.profile(mkChild({ responses: spread('LET-NAME', 12, 10) })).domains.LET;
  assert.equal(only.confidence, 'low');
  assert.ok(only.flags.includes('incomplete'));
  // סף מ-config
  withConfig({ domainConf: { minCompletedFrac: 0.8 } }, () => assert.equal(lowDom(4).confidence, 'low'));
});

test('profile: stopping by the rule counts as completed (I-6), a real exit does not', () => {
  // LET-NAME נעצרה אחרי 4 שגיאות; שאר המשימות מלאות
  // (4 + 8 + 6 = 18 מתוך 32 היה "לא הושלם"; עם קרדיט לעצירה: 12 + 8 + 6 = 26 = 81%)
  const stoppedRs = [...pattern('LET-NAME', 'xxxx'), ...spread('LET-CASE', 8, 6), ...spread('LET-SOUND', 6, 5)];
  const d = A.profile(mkChild({ responses: stoppedRs })).domains.LET;
  assert.equal(d.tasks['LET-NAME'].stopped, true);
  assert.ok(!d.flags.includes('incomplete'), 'rule-stop is a normal end');
  assert.equal(d.n, 18);
  assert.equal(d.confidence, 'medium');
  // אותן 4 תשובות בלי שגיאות רצופות: המשימה נעזבה באמצע, ולכן אין קרדיט (4 + 8 + 6 = 18 מ-32)
  const abandoned = [...pattern('LET-NAME', 'cxcx'), ...spread('LET-CASE', 8, 6), ...spread('LET-SOUND', 6, 5)];
  const a = A.profile(mkChild({ responses: abandoned })).domains.LET;
  assert.equal(a.tasks['LET-NAME'].stopped, false);
  assert.ok(a.flags.includes('incomplete'));
  assert.equal(a.confidence, 'low');
});

test('P2-2: profile confidence is low when more than 20% of answers are fast guesses', () => {
  // HEB: 12 + 8 = 20 תשובות. 4 מהירות = 20% בדיוק (לא "יותר מ-20%"); 5 = 25%
  const heb = (nFast) => {
    const rs = domainResponses('HEB', 0.85);
    let left = nFast;
    return rs.map((r) => { if (left > 0 && r.correct) { left--; return Object.assign({}, r, { rtMs: 300 }); } return r; });
  };
  const d4 = A.profile(mkChild({ responses: heb(4) })).domains.HEB;
  assert.equal(d4.n, 20);
  assert.equal(d4.confidence, 'medium');
  assert.deepEqual(d4.flags, []);
  const d5 = A.profile(mkChild({ responses: heb(5) })).domains.HEB;
  assert.equal(d5.confidence, 'low');
  assert.deepEqual(d5.flags, ['rapid-many']);
  assert.equal(A.profile(mkChild({ responses: heb(0) })).domains.HEB.confidence, 'medium');
  // הסף מ-config
  withConfig({ rapid: { domainLowFrac: 0.1 } }, () => assert.equal(A.profile(mkChild({ responses: heb(4) })).domains.HEB.confidence, 'low'));
});

test('P2-2: same-position pattern marks the whole task as fast guessing and lowers domain confidence', () => {
  // HEB-READ (12) תמיד באותו מיקום = 12 מתוך 20 תשובות בתחום (60% > 20%)
  const rs = [...spread('HEB-READ', 12, 5, { pos: 1 }), ...spread('HEB-FIRST', 8, 6)];
  const d = A.profile(mkChild({ responses: rs })).domains.HEB;
  assert.equal(d.tasks['HEB-READ'].samePos, true);
  assert.equal(d.tasks['HEB-FIRST'].samePos, false);
  assert.ok(d.flags.includes('same-position'));
  assert.ok(d.flags.includes('rapid-many'));
  assert.equal(d.confidence, 'low');
  // משימה קטנה עם אותו מיקום (מתחת ל-20% מהתחום) מסומנת אבל לא מורידה לבד את הביטחון: DEC-SIGHT 6 מתוך 22
  const dec = [...spread('DEC-WORD', 16, 12), ...spread('DEC-SIGHT', 6, 4, { pos: 0 })];
  const dd = A.profile(mkChild({ responses: dec })).domains.DEC;
  assert.equal(dd.tasks['DEC-SIGHT'].samePos, true);
  assert.ok(dd.flags.includes('same-position'));
  assert.ok(dd.flags.includes('rapid-many'), '6/22 = 27% > 20%');
  const small = [...spread('DEC-WORD', 16, 12), ...spread('DEC-SIGHT', 4, 3, { pos: 0 }), ...spread('SPL-REC', 12, 9)];
  const ds = A.profile(mkChild({ responses: small })).domains.DEC;
  assert.equal(ds.tasks['DEC-SIGHT'].samePos, true);
  assert.equal(ds.flags.includes('rapid-many'), false, '4/20 = 20%: not above 20%');
});

test('profile: technical-issue station flag lowers confidence of that station domains only', () => {
  const rs = [...domainResponses('LET', 0.8), ...domainResponses('PA', 0.8)];
  const c = mkChild({ responses: rs });
  c.assessment.stations['2'].flags = ['tech-issue'];
  const p = A.profile(c);
  assert.equal(p.domains.PA.confidence, 'low');
  assert.deepEqual(p.domains.PA.flags, ['tech-issue']);
  assert.equal(p.domains.LET.confidence, 'medium');
});

test('M3: failed audio check (or tech-issue on station 0) lowers confidence of audio-dependent domains only', () => {
  const rs = ['LET', 'PA', 'HEB', 'DEC', 'SPL', 'VOC'].flatMap((c) => domainResponses(c, 0.8));
  const prof = (audioCheck, st0flags, responses) => {
    const c = mkChild({ responses: responses || rs });
    if (audioCheck !== undefined) c.profile.audioCheck = audioCheck;
    if (st0flags) c.assessment.stations['0'].flags = st0flags;
    return A.profile(c);
  };
  const AUDIO = ['LET', 'PA', 'DEC', 'SPL', 'VOC'];     // יש בהם הקראה בהוראה או אפשרויות שמע; HEB (קריאה/תמונות) לא
  const check = (p, tech) => {
    for (const c of AUDIO) {
      assert.equal(p.domains[c].confidence, tech ? 'low' : 'medium', c);
      assert.deepEqual(p.domains[c].flags, tech ? ['tech-issue'] : [], c);
    }
    assert.equal(p.domains.HEB.confidence, 'medium', 'HEB does not depend on audio');
    assert.deepEqual(p.domains.HEB.flags, []);
  };
  check(prof('fail'), true);
  check(prof('ok', ['tech-issue']), true);
  check(prof(null, ['tech-issue']), true);
  check(prof('fail', ['tech-issue']), true);
  check(prof('ok'), false);
  check(prof(null), false);
  check(prof(undefined), false);
  // תחום בלי נתונים לא מקבל את הדגל (נשאר not-administered)
  const only = prof('fail', null, domainResponses('LET', 0.8));
  assert.deepEqual(only.domains.PA.flags, ['not-administered']);
  assert.deepEqual(only.domains.LET.flags, ['tech-issue']);
  // דגל tech-issue בתחנה אחרת (למשל 2) לא פוגע בתחומי שמע אחרים, ובדיקת שמע שהצליחה לא מנקה אותו
  const c2 = mkChild({ responses: rs });
  c2.profile.audioCheck = 'ok';
  c2.assessment.stations['2'].flags = ['tech-issue'];
  const p2 = A.profile(c2);
  assert.equal(p2.domains.PA.confidence, 'low');
  assert.equal(p2.domains.VOC.confidence, 'medium');
});

test('profile: verify round with parallel items raises confidence to high only when it ends at the same level (±1)', () => {
  const vResp = (code, frac, o) => domainResponses(code, frac, Object.assign({ set: 'parallel' }, o)).map((r) => Object.assign(r, { itemId: r.itemId + ':v' }));
  const vCounts = (counts) => tasksOf('PA').flatMap((t, i) => spread(t, SPEC[t].n, counts[i], { set: 'parallel' }).map((r) => Object.assign(r, { itemId: r.itemId + ':v' })));
  const verify = (rs, extra) => Object.assign({ reason: ['S1'], tasks: tasksOf('PA'), seed: 1, availableAt: 0, startedAt: 1, doneAt: 2, responses: rs }, extra);
  const base = domainResponses('PA', 0.9);            // mastered
  // אותה רמה
  let p = A.profile(mkChild({ responses: base, verify: verify(vResp('PA', 0.9)) }));
  assert.equal(p.domains.PA.confidence, 'high');
  assert.deepEqual(p.domains.PA.verify && p.domains.PA.verify.band, 'mastered');
  // רמה אחת פחות (±1)
  p = A.profile(mkChild({ responses: base, verify: verify(vResp('PA', 0.7)) }));
  assert.equal(p.domains.PA.verify.band, 'onTheWay');
  assert.equal(p.domains.PA.confidence, 'high');
  // שתי רמות פער: נשאר בינוני
  p = A.profile(mkChild({ responses: base, verify: verify(vCounts([4, 4, 5])) }));      // 13/24 = 54%
  assert.equal(p.domains.PA.verify.band, 'beginning');
  assert.equal(p.domains.PA.confidence, 'medium');
  assert.ok(p.domains.PA.flags.includes('verify-mismatch'));
  // הסבב לא הסתיים / לא תקין: לא מעלה
  p = A.profile(mkChild({ responses: base, verify: verify(vResp('PA', 0.9), { doneAt: null }) }));
  assert.equal(p.domains.PA.confidence, 'medium');
  assert.equal(p.domains.PA.verify, null);
  p = A.profile(mkChild({ responses: base, verify: verify(vResp('PA', 0.9).slice(0, 10)) }));
  assert.equal(p.domains.PA.confidence, 'medium', 'verify under 75% complete');
  p = A.profile(mkChild({ responses: base, verify: verify(vResp('PA', 0.9, { rtMs: 200 })) }));
  assert.equal(p.domains.PA.confidence, 'medium', 'verify round of fast guesses');
  // ביטחון נמוך בסבב הראשי לא מתעלה בגלל אימות
  const lowMain = base.slice(0, 10);
  p = A.profile(mkChild({ responses: lowMain, verify: verify(vResp('PA', 0.9)) }));
  assert.equal(p.domains.PA.confidence, 'low');
  // תחום שלא נבדק מחדש נשאר בינוני
  p = A.profile(mkChild({ responses: [...base, ...domainResponses('LET', 0.9)], verify: verify(vResp('PA', 0.9)) }));
  assert.equal(p.domains.LET.confidence, 'medium');
  assert.equal(p.domains.LET.verify, null);
  // סבב מקביל לא נספר בציון הראשי
  assert.equal(p.domains.PA.n, 24);
  // הסובלנות מ-config
  withConfig({ domainConf: { verifyBandTolerance: 0 } }, () => {
    const q = A.profile(mkChild({ responses: base, verify: verify(vResp('PA', 0.7)) }));
    assert.equal(q.domains.PA.confidence, 'medium');
  });
});

test('profile: strengths and challenges are relative to the child (mean ± margin), skipping low-confidence domains', () => {
  const build = (fr) => Object.entries(fr).flatMap(([c, f]) => domainResponses(c, f));
  // ממוצע = (95+80+75+60+55+90)/6 = 75.8 -> חוזקה >= 85.8, אתגר <= 65.8
  const p = A.profile(mkChild({ responses: build({ LET: 1, PA: 0.8, HEB: 0.75, DEC: 0.6, SPL: 0.55, VOC: 0.9 }) }));
  const pct = (c) => Math.round(p.domains[c].pct);
  assert.ok(pct('LET') > 90 && pct('VOC') >= 85);
  assert.deepEqual(p.strengths, ['LET', 'VOC']);          // ממוין מהגבוה לנמוך
  assert.deepEqual(p.challenges, ['SPL', 'DEC']);         // ממוין מהנמוך לגבוה
  // שולט אף פעם לא אתגר, גם אם הוא הנמוך ביותר: הכול גבוה
  const hi = A.profile(mkChild({ responses: build({ LET: 1, PA: 1, HEB: 1, DEC: 0.88, SPL: 1, VOC: 1 }) }));
  assert.ok(!hi.challenges.includes('DEC'), 'a mastered domain is never a challenge');
  // כולם דומים: אין חוזקות ואתגרים
  const flat = A.profile(mkChild({ responses: build({ LET: 0.8, PA: 0.8, HEB: 0.8, DEC: 0.8, SPL: 0.8, VOC: 0.8 }) }));
  assert.deepEqual([flat.strengths, flat.challenges], [[], []]);
  // תחום בביטחון נמוך לא נכלל
  const rs = build({ LET: 1, PA: 0.8, HEB: 0.75, DEC: 0.6, SPL: 0.55, VOC: 0.9 }).filter((r) => !(r.taskId === 'VOC-WORD' || r.taskId === 'VOC-PHRASE') || r.itemId.endsWith('t0'));
  const q = A.profile(mkChild({ responses: rs }));
  assert.equal(q.domains.VOC.confidence, 'low');
  assert.ok(!q.strengths.includes('VOC'));
  // פחות מ-minDomains תחומים עם נתונים: אין השוואה
  const two = A.profile(mkChild({ responses: build({ LET: 1, PA: 0.6 }) }));
  assert.deepEqual([two.strengths, two.challenges], [[], []]);
  withConfig({ relative: { marginPct: 5, minDomains: 2 } }, () => {
    const t = A.profile(mkChild({ responses: build({ LET: 1, PA: 0.6 }) }));
    assert.deepEqual(t.strengths, ['LET']);
    assert.deepEqual(t.challenges, ['PA']);
  });
});

test('profile.mem: longest digit span with a correct trial, and the mode used', () => {
  const m = (mode, spec) => spec.map(([id, ok], i) => resp('MEM-DIGIT', i, ok, { itemId: `MEM-DIGIT:${mode}-${id}`, pos: undefined }));
  let p = A.profile(mkChild({ responses: m('he', [['3-1', true], ['3-2', false], ['4-1', true], ['4-2', true], ['5-1', false], ['5-2', false]]) }));
  assert.deepEqual(p.mem, { span: 4, mode: 'he' });
  p = A.profile(mkChild({ responses: m('en', [['3-1', true], ['3-2', true], ['4-1', false], ['4-2', false]]) }));
  assert.deepEqual(p.mem, { span: 3, mode: 'en' });
  p = A.profile(mkChild({ responses: m('visual', [['3-1', false], ['3-2', false]]) }));
  assert.deepEqual(p.mem, { span: 0, mode: 'visual' });
  assert.deepEqual(A.profile(mkChild()).mem, { span: null, mode: null });
  // MEM אינו תחום עם ציון
  assert.ok(!('MEM' in p.domains));
});

test('profile.mem works with real items from LT.items (ids are parsed back consistently)', () => {
  const items = LT.items.build('MEM-DIGIT', { seed: 77, mode: 'en' });
  const rs = [];
  for (const it of items) {
    const okTrial = it.meta.len <= 5;                 // הילד מצליח עד אורך 5
    rs.push(resp('MEM-DIGIT', rs.length, okTrial, { itemId: it.id, pos: undefined }));
    if (A.shouldStop(rs)) break;
  }
  assert.equal(rs.length, 8, 'stops after both trials of length 6 fail (3,3,4,4,5,5,6,6)');
  const p = A.profile(mkChild({ responses: rs }));
  assert.deepEqual(p.mem, { span: 5, mode: 'en' });
});

test('profile.complete: all 7 stations done; and the profile does not mutate the child or double-count duplicate itemIds', () => {
  const c = mkChild({ responses: domainResponses('LET', 0.8) });
  assert.equal(A.profile(c).complete, true);
  c.assessment.stations['6'].status = 'in-progress';
  assert.equal(A.profile(c).complete, false);
  c.assessment.stations['6'].status = 'done';
  c.assessment.responses.push(Object.assign({}, c.assessment.responses[0]));     // שמירה כפולה של אותו פריט
  const before = JSON.stringify(c);
  const p = A.profile(c);
  assert.equal(JSON.stringify(c), before, 'profile must not mutate its input');
  assert.equal(p.domains.LET.n, 32, 'duplicate itemId counted once');
  assert.equal(A.profile({ assessment: { stations: {}, responses: [] } }).complete, false);
  assert.equal(A.profile({}).complete, false);
});
