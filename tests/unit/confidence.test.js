'use strict';
// בדיקות לאלגוריתם הביטחון (js/engine/confidence.js), 04 §4.5 ו-§9 P1-C2; 01 §6.
// הנתונים כאן סינתטיים ונבנים בעזרי fixture קטנים. כל הספים נקראים מ-LT.config, ולכן הבדיקות
// "בדיוק בסף" משתמשות בערכי ברירת המחדל של config.js (5 סבבים, 20 פריטים, 15 נק', 0.8 ניצחונות...).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const LT = require('../helpers/load')(['js/core/util.js', 'js/data/config.js', 'js/engine/stats.js', 'js/engine/confidence.js']);
const C = LT.confidence;

// ---------- עזרי fixture ----------
// זרוע (שיטה) בסבב אחד. kn = [k, n] של ה"אחרי". כברירת מחדל: מיידי = מושהה = אחרי, בלי "לפני".
function arm(kn, o = {}) {
  const [k, n] = kn;
  return {
    post: { k, n },
    pre: o.pre === undefined ? null : o.pre,
    imm: o.imm === undefined ? { k, n } : o.imm,
    del: o.del === undefined ? { k, n } : o.del
  };
}
// סבב: x ו-y הם [k, n] של השיטות; ctrl ברירת מחדל 0 מתוך 2 (כמו ב-V: 2 מילות ביקורת)
function R(x, y, o = {}) {
  return {
    X: arm(x, o.x), Y: arm(y, o.y),
    ctrl: arm(o.ctrl || [0, 2], o.c),
    flags: o.flags || []
  };
}
// רשימת סבבים מרשימות k: xs[i], ys[i] מתוך n (n אחד לכולם או מערך)
function rounds(xs, ys, n, o) {
  return xs.map((xk, i) => R([xk, Array.isArray(n) ? n[i] : n], [ys[i], Array.isArray(n) ? n[i] : n], o));
}
function input(rs, extra) {
  return Object.assign({ rounds: rs, labels: ['A', 'B'], track: 'full', followup: null, chance: 0.25, seed: 4242 }, extra);
}
function follow(x, y, ctrl) {
  return { X: { k: x[0], n: x[1] }, Y: { k: y[0], n: y[1] }, ctrl: { k: ctrl ? ctrl[0] : 0, n: ctrl ? ctrl[1] : 4 } };
}
function withConfig(patch, fn) {            // שינוי זמני של config (לבדיקת קריאה בזמן הקריאה)
  const conf = LT.config.conf, saved = JSON.parse(JSON.stringify(conf));
  try { patch(conf); return fn(); } finally { Object.keys(saved).forEach(k => { conf[k] = saved[k]; }); }
}

// קבוצות נתונים בסיסיות
// "בינונית בדיוק בסף": 5 סבבים, X=60/100, Y=45/100 -> d=15 בדיוק; Y מנצחת בסבב 5 -> ניצחונות X 4 מתוך 5 = 0.8
const AT_THRESHOLD = () => rounds([14, 14, 14, 14, 4], [10, 10, 10, 10, 5], 20);
// נתונים חזקים וברורים: 6 סבבים, X=70%, Y=40%
const STRONG6 = () => rounds([14, 14, 14, 14, 14, 14], [8, 8, 8, 8, 8, 8], 20);
const AGREE = () => follow([14, 20], [8, 20]);

function onlyReason(res, code) { assert.deepEqual(res.reasons, [code], `reasons were ${JSON.stringify(res.reasons)}`); }

test('confidence.js is pure: no DOM, storage, clock or Math.random', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'engine', 'confidence.js'), 'utf8');
  for (const bad of [/Math\.random/, /Date\.now/, /\bdocument\b/, /localStorage/]) {
    assert.ok(!bad.test(src), `confidence.js must not contain ${bad}`);
  }
});

// ---------- מבנה התוצאה ----------
test('result contains every field of 04 §4.5 plus effect, gain, items, validRounds', () => {
  const res = C.compare(input(AT_THRESHOLD()));
  for (const key of ['level', 'preliminary', 'favored', 'd', 'ci90', 'ci95', 'wins', 'taught', 'indistinguishable',
    'followupAgrees', 'reasons', 'effect', 'gain', 'items', 'validRounds']) {
    assert.ok(key in res, `missing field ${key}`);
  }
  assert.equal(res.ci90.length, 2); assert.equal(res.ci95.length, 2);
  assert.ok(Array.isArray(res.reasons) && new Set(res.reasons).size === res.reasons.length, 'no duplicate reasons');
});

test('d, gains, effects and CIs are in percentage points (0..100) and consistent', () => {
  const res = C.compare(input(AT_THRESHOLD()));
  assert.equal(res.d, 15);
  assert.deepEqual(res.gain, { X: 60, Y: 45, ctrl: 0 });
  assert.deepEqual(res.effect, { X: 60, Y: 45 });
  assert.deepEqual(res.items, { X: 100, Y: 100 });
  assert.equal(res.validRounds, 5);
  assert.ok(res.ci90[0] < res.d && res.d < res.ci90[1]);
  assert.ok(res.ci95[0] <= res.ci90[0] && res.ci95[1] >= res.ci90[1]);
  assert.ok(res.ci90[0] > -100 && res.ci90[1] < 100 && Math.abs(res.ci90[1] - res.ci90[0]) > 1);   // נקודות, לא שברים
});

test('gain = post - pre (pre null counts as 0), effect = gain minus control gain', () => {
  const r = (xPost, xPre, yPost, ctrlPost, ctrlPre) => ({
    X: arm(xPost, { pre: xPre }), Y: arm(yPost), ctrl: arm(ctrlPost, { pre: ctrlPre }), flags: []
  });
  const rs = [0, 1, 2, 3, 4].map(() => r([12, 20], { k: 4, n: 20 }, [10, 20], [6, 10], { k: 2, n: 10 }));
  const res = C.compare(input(rs));
  assert.equal(res.gain.X, 40);       // 60% - 20%
  assert.equal(res.gain.Y, 50);       // 50% - (אין "לפני")
  assert.equal(res.gain.ctrl, 40);    // 60% - 20%
  assert.equal(res.effect.X, 0);
  assert.equal(res.effect.Y, 10);
  assert.equal(res.d, -10);
  assert.equal(res.favored, 'Y');
});

// ---------- שער הנתונים ----------
test('gate: fewer than 4 valid rounds (full track) -> insufficient with gate-rounds', () => {
  const res = C.compare(input(rounds([14, 14, 14], [8, 8, 8], 20)));
  assert.equal(res.level, 'insufficient');
  assert.deepEqual(res.reasons, ['gate-rounds']);
  assert.equal(res.validRounds, 3);
  assert.equal(res.indistinguishable, null);
});

test('gate: exactly 4 rounds (full) passes the gate and gives low (not enough for medium)', () => {
  const res = C.compare(input(rounds([14, 14, 14, 14], [8, 8, 8, 8], 20)));
  assert.equal(res.level, 'low');
  onlyReason(res, 'rounds-for-medium');
});

test('gate: short track needs 3 rounds (04 §0 I-2): 2 -> insufficient, 3 -> passes the gate', () => {
  const two = C.compare(input(rounds([5, 5], [2, 2], 8), { track: 'short' }));
  assert.equal(two.level, 'insufficient');
  assert.deepEqual(two.reasons, ['gate-rounds']);
  const three = C.compare(input(rounds([5, 5, 5], [2, 2, 2], 8), { track: 'short' }));
  assert.notEqual(three.level, 'insufficient');
  assert.equal(three.level, 'low');
});

test('gate: fewer than 16 items per method -> insufficient with gate-items', () => {
  const res = C.compare(input(rounds([3, 3, 3, 3, 3], [1, 1, 1, 1, 1], 3)));   // 15 פריטים לשיטה
  assert.equal(res.level, 'insufficient');
  assert.deepEqual(res.reasons, ['gate-items']);
  assert.deepEqual(res.items, { X: 15, Y: 15 });
  // 16 פריטים לשיטה עוברים את השער
  const ok = C.compare(input(rounds([4, 3, 3, 3, 3], [1, 1, 1, 1, 1], [4, 3, 3, 3, 3])));  // 16
  assert.deepEqual(ok.items, { X: 16, Y: 16 });
  assert.notEqual(ok.level, 'insufficient');
});

test('gate: items are checked for each method separately', () => {
  const rs = [0, 1, 2, 3, 4].map(() => R([4, 4], [1, 2]));    // X: 20 פריטים, Y: 10 פריטים
  const res = C.compare(input(rs));
  assert.equal(res.level, 'insufficient');
  assert.ok(res.reasons.includes('gate-items'));
});

test('gate: both reasons are reported together', () => {
  const res = C.compare(input(rounds([2, 2], [1, 1], 3)));
  assert.equal(res.level, 'insufficient');
  assert.deepEqual(res.reasons, ['gate-rounds', 'gate-items']);
});

test('empty input does not throw and is insufficient', () => {
  const res = C.compare({ rounds: [] });
  assert.equal(res.level, 'insufficient');
  assert.equal(res.favored, null);
  assert.equal(res.validRounds, 0);
  assert.equal(C.compare({}).level, 'insufficient');
});

// ---------- סבבים פגומים ----------
test("rounds flagged 'invalid' are excluded from every computation", () => {
  const good = AT_THRESHOLD();                                 // 5 סבבים תקינים, d=15
  const bad = R([0, 20], [20, 20], { flags: ['invalid'] });     // סבב הפוך לגמרי, אבל פגום
  const withBad = C.compare(input(good.concat([bad])));
  const without = C.compare(input(good));
  assert.equal(withBad.validRounds, 5);
  assert.equal(withBad.d, without.d);
  assert.deepEqual(withBad.items, without.items);
  assert.deepEqual(withBad.wins, without.wins);
  assert.deepEqual(withBad.ci90, without.ci90);
  assert.equal(withBad.level, without.level);
});

test("invalid rounds count against the gate: 4 rounds with one invalid -> insufficient", () => {
  const rs = rounds([14, 14, 14, 14], [8, 8, 8, 8], 20);
  rs[3].flags = ['invalid'];
  const res = C.compare(input(rs));
  assert.equal(res.level, 'insufficient');
  assert.deepEqual(res.reasons, ['gate-rounds']);
});

test("other flags (e.g. 'late') do not exclude a round", () => {
  const rs = AT_THRESHOLD();
  rs[2].flags = ['late'];
  const res = C.compare(input(rs));
  assert.equal(res.validRounds, 5);
  assert.equal(res.level, 'medium');
});

// ---------- לא נמצאה עדות שהשיטה עזרה ----------
test('not taught: both methods within 15 points of the control -> not-taught-X and not-taught-Y', () => {
  // ביקורת משתפרת כמו השיטות (60%): אפקט X = 10, אפקט Y = -10
  const rs = rounds([14, 14, 14, 14, 14], [10, 10, 10, 10, 10], 20, { ctrl: [12, 20] });
  const res = C.compare(input(rs));
  assert.deepEqual(res.taught, { X: false, Y: false });
  assert.equal(res.level, 'low');
  assert.ok(res.reasons.includes('not-taught-X') && res.reasons.includes('not-taught-Y'));
});

test('not taught: only X below the control margin -> exactly not-taught-X', () => {
  // Y 70%, X 30%, ביקורת 20%: אפקט Y = 50, אפקט X = 10 (<15); Y מנצחת בכל סבב
  const rs = rounds([6, 6, 6, 6, 6], [14, 14, 14, 14, 14], 20, { ctrl: [4, 20] });
  const res = C.compare(input(rs));
  assert.deepEqual(res.taught, { X: false, Y: true });
  assert.equal(res.favored, 'Y');
  assert.equal(res.d, -40);
  assert.equal(res.level, 'low');
  onlyReason(res, 'not-taught-X');
});

test('not taught: only Y below the control margin -> exactly not-taught-Y', () => {
  const rs = rounds([14, 14, 14, 14, 14], [6, 6, 6, 6, 6], 20, { ctrl: [4, 20] });
  const res = C.compare(input(rs));
  assert.deepEqual(res.taught, { X: true, Y: false });
  assert.equal(res.favored, 'X');
  assert.equal(res.level, 'low');
  onlyReason(res, 'not-taught-Y');
});

test('taughtMinDiff is read from LT.config at call time; effect exactly at the threshold counts as taught', () => {
  const base = C.compare(input(AT_THRESHOLD()));
  assert.deepEqual(base.taught, { X: true, Y: true });
  // אפקט Y הוא בדיוק 45: סף 45 -> taught; סף 46 -> לא
  withConfig(conf => { conf.taughtMinDiff = 45; }, () => {
    assert.deepEqual(C.compare(input(AT_THRESHOLD())).taught, { X: true, Y: true });
  });
  withConfig(conf => { conf.taughtMinDiff = 46; }, () => {
    const res = C.compare(input(AT_THRESHOLD()));
    assert.deepEqual(res.taught, { X: true, Y: false });
    assert.equal(res.level, 'low');
    onlyReason(res, 'not-taught-Y');
  });
});

// ---------- בינונית: בדיוק בסף, ונפילה על כל תנאי בנפרד ----------
test('medium exactly at all thresholds: 5 rounds, d = 15, wins 4 of 5 (0.8), both taught', () => {
  const res = C.compare(input(AT_THRESHOLD()));
  assert.equal(res.level, 'medium');
  assert.equal(res.validRounds, 5);
  assert.equal(res.d, 15);
  assert.equal(res.favored, 'X');
  assert.deepEqual(res.wins, { X: 4, Y: 1, ties: 0 });
  assert.ok(res.ci90[0] > 0, `ci90 should exclude 0: ${res.ci90}`);
  assert.equal(res.preliminary, true);
  assert.equal(res.followupAgrees, null);
  assert.equal(res.indistinguishable, null);
  // מה חסר ל"גבוהה יחסית": סבבים, פריטים לא חסרים (100), רווח 95% לא כולל 0, ניצחונות 0.8<5/6, מעקב
  assert.ok(res.reasons.includes('rounds-for-high') && res.reasons.includes('no-followup'));
});

test('medium exactly at the items threshold: 20 items per method', () => {
  // X 20/20, Y 5/20 (5 סבבים של 4 פריטים); מעט פריטים אבל הפרש גדול מאוד
  const res = C.compare(input(rounds([4, 4, 4, 4, 4], [1, 1, 1, 1, 1], 4)));
  assert.deepEqual(res.items, { X: 20, Y: 20 });
  assert.equal(res.level, 'medium');
});

test('medium fails on rounds only (4 rounds)', () => {
  const res = C.compare(input(rounds([14, 14, 14, 14], [8, 8, 8, 8], 20)));
  assert.equal(res.level, 'low'); onlyReason(res, 'rounds-for-medium');
});

test('medium fails on items only (19 items per method, 5 rounds)', () => {
  const res = C.compare(input(rounds([4, 4, 4, 4, 3], [1, 1, 1, 1, 1], [4, 4, 4, 4, 3])));
  assert.deepEqual(res.items, { X: 19, Y: 19 });
  assert.equal(res.level, 'low'); onlyReason(res, 'items-for-medium');
});

test('medium fails on |d| only (d = 10 < 15, but CI excludes 0)', () => {
  const res = C.compare(input(rounds([28, 28, 28, 28, 28], [24, 24, 24, 24, 24], 40)));
  assert.equal(res.d, 10);
  assert.ok(res.ci90[0] > 0);
  assert.equal(res.level, 'low'); onlyReason(res, 'small-d');
});

test('medium fails on the 90% CI only (d = 15 with 20 items per method)', () => {
  const res = C.compare(input(rounds([3, 3, 3, 3, 0], [2, 2, 2, 2, 1], 4)));
  assert.equal(res.d, 15);
  assert.deepEqual(res.wins, { X: 4, Y: 1, ties: 0 });
  assert.ok(res.ci90[0] < 0 && res.ci90[1] > 0);
  assert.equal(res.level, 'low'); onlyReason(res, 'ci-includes-zero');
});

test('medium fails on consistency only (wins 3 of 5 = 0.6 < 0.8)', () => {
  const res = C.compare(input(rounds([18, 18, 18, 10, 10], [6, 6, 6, 12, 12], 20)));
  assert.equal(res.d, 32);
  assert.deepEqual(res.wins, { X: 3, Y: 2, ties: 0 });
  assert.equal(res.level, 'low'); onlyReason(res, 'few-wins');
});

test('ties are counted as rounds but not as wins (I-5)', () => {
  // 3 ניצחונות + 2 תיקו מתוך 5 = 0.6
  const res = C.compare(input(rounds([14, 14, 14, 10, 10], [8, 8, 8, 10, 10], 20)));
  assert.deepEqual(res.wins, { X: 3, Y: 0, ties: 2 });
  assert.ok(res.reasons.includes('few-wins'));
  assert.equal(res.level, 'low');
  // 4 ניצחונות + תיקו אחד = 0.8: עובר
  const ok = C.compare(input(rounds([14, 14, 14, 14, 10], [8, 8, 8, 8, 10], 20)));
  assert.deepEqual(ok.wins, { X: 4, Y: 0, ties: 1 });
  assert.equal(ok.level, 'medium');
});

test('medium fails on direction only: immediate and delayed point opposite ways', () => {
  // המושהה (= post) מעדיף X, המיידי מעדיף Y
  const rs = [0, 1, 2, 3, 4].map(() => R([14, 20], [8, 20], { x: { imm: { k: 6, n: 20 } }, y: { imm: { k: 14, n: 20 } } }));
  const res = C.compare(input(rs));
  assert.equal(res.d, 30);
  assert.equal(res.level, 'low'); onlyReason(res, 'direction-mismatch');
});

test('direction check: an immediate-test difference of exactly 0 is not "the same direction"', () => {
  const rs = [0, 1, 2, 3, 4].map(() => R([14, 20], [8, 20], { x: { imm: { k: 10, n: 20 } }, y: { imm: { k: 10, n: 20 } } }));
  const res = C.compare(input(rs));
  assert.equal(res.level, 'low'); onlyReason(res, 'direction-mismatch');
});

test('medium fails on missing immediate/delayed data in any valid round -> no-direction-data', () => {
  const rs = STRONG6();
  rs[2].X.imm = null;
  const res = C.compare(input(rs));
  assert.equal(res.level, 'low'); onlyReason(res, 'no-direction-data');
  const rs2 = STRONG6();
  rs2[0].Y.del = null;
  assert.deepEqual(C.compare(input(rs2)).reasons, ['no-direction-data']);
  // סבב פגום עם נתונים חסרים לא משפיע
  const rs3 = STRONG6(); rs3[1].X.imm = null; rs3[1].flags = ['invalid'];
  assert.equal(C.compare(input(rs3)).level, 'medium');
});

test('all medium conditions at once fail independently and are all reported', () => {
  // 4 סבבים, ביקורת גבוהה, הפרש קטן, מעט ניצחונות
  const rs = rounds([12, 8, 12, 8], [10, 10, 10, 10], 20, { ctrl: [10, 20] });
  const res = C.compare(input(rs));
  assert.equal(res.level, 'low');
  for (const code of ['rounds-for-medium', 'not-taught-X', 'not-taught-Y', 'small-d', 'ci-includes-zero', 'few-wins']) {
    assert.ok(res.reasons.includes(code), `missing ${code} in ${res.reasons}`);
  }
});

test('thresholds come from LT.config.conf at call time (medium.minAbsD)', () => {
  withConfig(conf => { conf.medium.minAbsD = 16; }, () => {
    const res = C.compare(input(AT_THRESHOLD()));
    assert.equal(res.level, 'low'); onlyReason(res, 'small-d');
  });
  assert.equal(C.compare(input(AT_THRESHOLD())).level, 'medium');
});

// ---------- גבוהה יחסית ----------
test('high without a follow-up -> not high: medium, preliminary, reason no-followup', () => {
  const res = C.compare(input(STRONG6()));
  assert.equal(res.level, 'medium');
  assert.equal(res.preliminary, true);
  assert.equal(res.followupAgrees, null);
  onlyReason(res, 'no-followup');
});

test('high with an agreeing 7-day follow-up -> high, not preliminary', () => {
  const res = C.compare(input(STRONG6(), { followup: AGREE() }));
  assert.equal(res.level, 'high');
  assert.equal(res.followupAgrees, true);
  assert.equal(res.preliminary, false);
  assert.deepEqual(res.reasons, []);
  assert.equal(res.favored, 'X');
  assert.ok(res.ci95[0] > 0);
});

test('follow-up in the opposite direction -> medium, followupAgrees false, reason followup-disagrees', () => {
  const res = C.compare(input(STRONG6(), { followup: follow([8, 20], [14, 20]) }));
  assert.equal(res.level, 'medium');
  assert.equal(res.followupAgrees, false);
  assert.equal(res.preliminary, false);      // המעקב הושלם, אבל לא מאשר
  onlyReason(res, 'followup-disagrees');
});

test('follow-up with equal results (difference 0) does not count as agreeing', () => {
  const res = C.compare(input(STRONG6(), { followup: follow([10, 20], [10, 20]) }));
  assert.equal(res.followupAgrees, false);
  assert.equal(res.level, 'medium');
});

test('follow-up gain uses the pooled pre-test (pre subtracted from each method)', () => {
  // לפני: X 10/20 (50%), Y 2/20 (10%). אחרי (מושהה): X 16/20 (80%) -> שיפור 30; Y 12/20 (60%) -> שיפור 50. d = -20 (Y מועדפת).
  // במעקב X=16/20, Y=12/20: בציונים הגולמיים X מוביל, אבל בשיפור (אחרי פחות לפני) Y מובילה, כמו d.
  const rs = [0, 1, 2, 3, 4, 5].map(() => R([16, 20], [12, 20], { x: { pre: { k: 10, n: 20 } }, y: { pre: { k: 2, n: 20 } } }));
  const res = C.compare(input(rs, { followup: follow([16, 20], [12, 20]) }));
  assert.equal(res.favored, 'Y');
  assert.equal(res.d, -20);
  assert.equal(res.followupAgrees, true);
  assert.equal(res.level, 'high');
  // אותו מעקב אבל כש-X משתפרת יותר מ-Y במעקב (X 18/20 -> שיפור 40, Y 8/20 -> שיפור 30): לא מסכים
  const dis = C.compare(input(rs, { followup: follow([18, 20], [8, 20]) }));
  assert.equal(dis.followupAgrees, false);
  assert.equal(dis.level, 'medium');
});

test('high fails on rounds only (5 rounds, follow-up agrees)', () => {
  const res = C.compare(input(rounds([14, 14, 14, 14, 14], [8, 8, 8, 8, 8], 20), { followup: AGREE() }));
  assert.equal(res.level, 'medium'); onlyReason(res, 'rounds-for-high');
});

test('high fails on items only (22 items per method < 24)', () => {
  const n = [4, 4, 4, 4, 3, 3];
  const res = C.compare(input(rounds([4, 4, 4, 4, 3, 3], [1, 1, 1, 1, 1, 1], n), { followup: follow([14, 20], [5, 20]) }));
  assert.deepEqual(res.items, { X: 22, Y: 22 });
  assert.equal(res.level, 'medium'); onlyReason(res, 'items-for-high');
});

test('high fails on the 95% CI only (90% CI excludes 0, 95% includes it)', () => {
  // X 37/60, Y 27/60 (6 סבבים, X מנצח בכולם): הרווח 90% מעל 0, הרווח 95% כולל 0
  const rs = rounds([6, 6, 6, 6, 6, 7], [4, 4, 5, 5, 4, 5], 10);
  const res = C.compare(input(rs, { followup: follow([14, 20], [8, 20]) }));
  assert.ok(res.ci90[0] > 0 && res.ci95[0] < 0, `ci90=${res.ci90} ci95=${res.ci95}`);
  assert.equal(res.level, 'medium'); onlyReason(res, 'ci-includes-zero');
});

test('high fails on consistency only (8 of 10 = 0.8 passes medium but < 5/6)', () => {
  // 10 סבבים: X מנצח ב-8, Y ב-2; ההפרש הכולל גדול
  const xs = [9, 9, 9, 9, 9, 9, 9, 9, 5, 5], ys = [4, 4, 4, 4, 4, 4, 4, 4, 6, 6];
  const res = C.compare(input(rounds(xs, ys, 12), { followup: follow([14, 20], [8, 20]) }));
  assert.deepEqual(res.wins, { X: 8, Y: 2, ties: 0 });
  assert.equal(res.level, 'medium'); onlyReason(res, 'few-wins');
});

test('high fails on the second half only (direction reverses in the last 3 of 6 rounds)', () => {
  // סבבים 1-3 X מנצח בגדול; סבבים 4-5 X מנצח בקושי; סבב 6 Y מנצחת בגדול. ניצחונות X 5 מתוך 6.
  const rs = rounds([20, 20, 20, 11, 11, 0], [5, 5, 5, 10, 10, 20], 20);
  const res = C.compare(input(rs, { followup: AGREE() }));
  assert.deepEqual(res.wins, { X: 5, Y: 1, ties: 0 });
  assert.ok(res.d > 15 && res.ci95[0] > 0);
  assert.equal(res.level, 'medium'); onlyReason(res, 'second-half-mismatch');
});

test('high exactly at thresholds: 6 rounds, 24 items per method, wins 5 of 6, agreeing follow-up', () => {
  const res = C.compare(input(rounds([4, 4, 4, 4, 4, 2], [1, 1, 1, 1, 1, 3], 4), { followup: follow([14, 20], [8, 20]) }));
  assert.deepEqual(res.items, { X: 24, Y: 24 });
  assert.deepEqual(res.wins, { X: 5, Y: 1, ties: 0 });
  assert.equal(res.validRounds, 6);
  assert.equal(res.level, 'high');
  assert.deepEqual(res.reasons, []);
});

test('Y can be the favored method (sign handling)', () => {
  const res = C.compare(input(rounds([8, 8, 8, 8, 8, 8], [14, 14, 14, 14, 14, 14], 20), { followup: follow([8, 20], [14, 20]) }));
  assert.equal(res.favored, 'Y');
  assert.ok(res.d < 0);
  assert.deepEqual(res.wins, { X: 0, Y: 6, ties: 0 });
  assert.equal(res.level, 'high');
  assert.equal(res.followupAgrees, true);
  assert.ok(res.ci95[1] < 0);
});

// ---------- מסלול מקוצר ----------
test('short track is capped at low even with strong data, and is always preliminary', () => {
  const res = C.compare(input(STRONG6(), { track: 'short', followup: AGREE() }));
  assert.equal(res.level, 'low');
  assert.equal(res.preliminary, true);
  assert.deepEqual(res.reasons, ['short-track-cap']);
  // בלי מעקב, נתונים חזקים ב-5 סבבים (ל"בינונית" במסלול מלא): עדיין נמוכה
  const five = C.compare(input(rounds([14, 14, 14, 14, 14], [8, 8, 8, 8, 8], 20), { track: 'short' }));
  assert.equal(five.level, 'low');
  assert.ok(five.reasons.includes('short-track-cap'));
  assert.equal(C.compare(input(rounds([14, 14, 14, 14, 14], [8, 8, 8, 8, 8], 20))).level, 'medium');
});

test('short track at its own gate: 3 rounds, weak or strong, is low with short-track-cap', () => {
  const res = C.compare(input(rounds([5, 5, 5], [2, 2, 2], 8), { track: 'short' }));
  assert.equal(res.level, 'low');
  assert.ok(res.reasons.includes('short-track-cap') && res.reasons.includes('rounds-for-medium'));
  assert.equal(res.preliminary, true);
});

// ---------- תקרה ורצפה ----------
test('ceiling: both methods above 90% -> indistinguishable, capped at low', () => {
  const res = C.compare(input(rounds([19, 19, 19, 19, 19], [19, 19, 19, 19, 18], 20)));   // 95% מול 94%
  assert.equal(res.indistinguishable, 'ceiling');
  assert.equal(res.level, 'low');
  assert.ok(res.reasons.includes('ceiling'));
});

test('ceiling needs BOTH methods strictly above ceilingPct', () => {
  const one = C.compare(input(rounds([19, 19, 19, 19, 19], [16, 16, 16, 16, 16], 20)));    // 95% מול 80%
  assert.equal(one.indistinguishable, null);
  const edge = C.compare(input(rounds([19, 19, 19, 19, 19], [18, 18, 18, 18, 18], 20)));   // 95% מול 90% בדיוק: לא "מעל"
  assert.equal(edge.indistinguishable, null);
});

test('the ceiling cap really lowers an otherwise-medium result (ceilingPct from config)', () => {
  assert.equal(C.compare(input(AT_THRESHOLD())).level, 'medium');
  withConfig(conf => { conf.ceilingPct = 40; }, () => {       // שתי השיטות (60%, 45%) מעל 40%
    const res = C.compare(input(AT_THRESHOLD()));
    assert.equal(res.indistinguishable, 'ceiling');
    assert.equal(res.level, 'low');
    onlyReason(res, 'ceiling');
  });
});

test('floor: neither method above chance -> indistinguishable, capped at low', () => {
  const res = C.compare(input(rounds([5, 5, 5, 5, 6], [5, 5, 5, 5, 4], 20), { chance: 0.25 }));   // 26% ו-24% מול ניחוש 25%
  assert.equal(res.indistinguishable, 'floor');
  assert.equal(res.level, 'low');
  assert.ok(res.reasons.includes('floor'));
});

test('floor needs both methods at chance; one above chance is not floor', () => {
  const res = C.compare(input(rounds([9, 9, 9, 9, 9], [5, 5, 5, 5, 5], 20), { chance: 0.25 }));    // 45% מעל ניחוש
  assert.equal(res.indistinguishable, null);
  // chance לא נמסר: אי אפשר לזהות רצפה
  const noChance = C.compare(input(rounds([5, 5, 5, 5, 6], [5, 5, 5, 5, 4], 20), { chance: undefined }));
  assert.equal(noChance.indistinguishable, null);
});

test('floor uses alpha from config via the exact binomial test (chance 1/3, 3 options)', () => {
  // 33/100 (X) ו-30/100 (Y) מול ניחוש 1/3: שניהם לא מעל
  const res = C.compare(input(rounds([7, 7, 6, 7, 6], [6, 6, 6, 6, 6], 20), { chance: 1 / 3 }));
  assert.equal(res.indistinguishable, 'floor');
});

// ---------- preliminary ----------
test('preliminary: true without a completed follow-up, false with one (any level), always true on short track', () => {
  assert.equal(C.compare(input(STRONG6())).preliminary, true);
  assert.equal(C.compare(input(AT_THRESHOLD())).preliminary, true);
  assert.equal(C.compare(input(rounds([14, 14, 14], [8, 8, 8], 20))).preliminary, true);        // insufficient
  assert.equal(C.compare(input(STRONG6(), { followup: AGREE() })).preliminary, false);
  assert.equal(C.compare(input(AT_THRESHOLD(), { followup: AGREE() })).preliminary, false);     // רמה בינונית עם מעקב
  assert.equal(C.compare(input(STRONG6(), { track: 'short', followup: AGREE() })).preliminary, true);
});

test('followupAgrees is null when there is no follow-up (also when follow-up has no data)', () => {
  assert.equal(C.compare(input(STRONG6())).followupAgrees, null);
  const empty = C.compare(input(STRONG6(), { followup: follow([0, 0], [0, 0]) }));
  assert.equal(empty.followupAgrees, null);
  assert.equal(empty.preliminary, true);
});

// ---------- דטרמיניזם ----------
test('compare is deterministic for the same input and seed; the seed only changes the simulated CI slightly', () => {
  const a = C.compare(input(AT_THRESHOLD()));
  const b = C.compare(input(AT_THRESHOLD()));
  assert.deepEqual(a, b);
  const c = C.compare(input(AT_THRESHOLD(), { seed: 777 }));
  assert.equal(c.d, a.d);
  assert.notDeepEqual(c.ci90, a.ci90);
  assert.ok(Math.abs(c.ci90[0] - a.ci90[0]) < 1);
  // בלי seed בקלט: seed ברירת המחדל של config
  const noSeed = C.compare(input(AT_THRESHOLD(), { seed: undefined }));
  const sim = LT.config.conf.sim;
  const explicit = C.compare(input(AT_THRESHOLD(), { seed: sim.seed }));
  assert.deepEqual(noSeed, explicit);
});

test('compare does not mutate its input', () => {
  const inp = input(STRONG6(), { followup: AGREE() });
  const snapshot = JSON.stringify(inp);
  C.compare(inp);
  assert.equal(JSON.stringify(inp), snapshot);
});

test('pooling: counts are summed across rounds, not averaged per round', () => {
  // סבב 1: X 1/1; סבב 2: X 0/19 -> מאוחד 1/20 = 5%; ממוצע שיעורים לכל סבב היה 50%
  const rs = [R([1, 1], [0, 1]), R([0, 19], [0, 19]), R([0, 20], [0, 20]), R([0, 20], [0, 20]), R([0, 20], [0, 20])];
  const res = C.compare(input(rs));
  assert.deepEqual(res.items, { X: 80, Y: 80 });
  assert.equal(res.gain.X, 100 * 1 / 80);
});

// ============================================================================
// תיקוני ביקורת P1 (docs/review-P1.md): M1 כיוון מול השיטה המועדפת, M2 ביקורת חסרה ומעקב קטן,
// M3 קלט פגום לא זורק. הנתונים של M1/M2/M3 הם השחזורים המדויקים מ-tests/feasibility/out/review/conf-final.js.
// ============================================================================
const cnt = (k, n) => ({ k, n });
const rarm = (post, imm, del, pre) => ({ post: cnt(...post), pre: pre ? cnt(...pre) : null, imm: cnt(...imm), del: cnt(...del) });
const rep = (n, f) => Array.from({ length: n }, f);
const cleanRound = () => ({ X: rarm([7, 8], [7, 8], [7, 8]), Y: rarm([4, 8], [4, 8], [4, 8]), ctrl: rarm([1, 8], [1, 8], [1, 8]), flags: [] });
const noCtrlRound = () => ({ X: rarm([7, 8], [7, 8], [7, 8]), Y: rarm([4, 8], [4, 8], [4, 8]), flags: [] });

// ---------- M1: "אותו כיוון" מול השיטה המועדפת ----------
test('M1: post favors X but immediate AND delayed both favor Y -> direction-mismatch (was medium)', () => {
  const rs = rep(5, () => ({ X: rarm([7, 8], [2, 8], [2, 8]), Y: rarm([4, 8], [6, 8], [6, 8]), ctrl: rarm([1, 8], [1, 8], [1, 8]), flags: [] }));
  const res = C.compare({ rounds: rs, track: 'full' });
  assert.equal(res.favored, 'X');
  assert.equal(res.level, 'low');
  onlyReason(res, 'direction-mismatch');
});

test('M1: immediate and delayed agree with each other but against the favored method (post favors Y)', () => {
  const rs = rep(5, () => R([8, 20], [14, 20], { x: { imm: { k: 14, n: 20 }, del: { k: 14, n: 20 } }, y: { imm: { k: 8, n: 20 }, del: { k: 8, n: 20 } } }));
  const res = C.compare(input(rs));
  assert.equal(res.favored, 'Y');
  assert.equal(res.level, 'low');
  onlyReason(res, 'direction-mismatch');
});

test('M1: delayed agrees with the favored method but immediate difference is 0 (or the reverse) -> direction-mismatch', () => {
  const immZero = rep(5, () => R([14, 20], [8, 20], { x: { imm: { k: 10, n: 20 } }, y: { imm: { k: 10, n: 20 } } }));
  onlyReason(C.compare(input(immZero)), 'direction-mismatch');
  const delZero = rep(5, () => R([14, 20], [8, 20], { x: { del: { k: 10, n: 20 } }, y: { del: { k: 10, n: 20 } } }));
  onlyReason(C.compare(input(delZero)), 'direction-mismatch');
});

test('M1: both tests agree with the favored method -> medium (control for the fix)', () => {
  const res = C.compare(input(AT_THRESHOLD()));
  assert.equal(res.level, 'medium');
  assert.ok(!res.reasons.includes('direction-mismatch'));
});

// ---------- M2a: ביקורת חסרה ----------
test('M2a: 5 rounds without a control arm -> no-ctrl-data, level low (was medium with no reason)', () => {
  const res = C.compare({ rounds: rep(5, noCtrlRound), track: 'full' });
  assert.equal(res.favored, 'X');
  assert.equal(res.level, 'low');
  onlyReason(res, 'no-ctrl-data');
});

test('M2a: ctrl null, or ctrl.post with n = 0, counts as missing', () => {
  const nullCtrl = rep(5, () => Object.assign(cleanRound(), { ctrl: null }));
  assert.equal(C.compare({ rounds: nullCtrl, track: 'full' }).level, 'low');
  onlyReason(C.compare({ rounds: nullCtrl, track: 'full' }), 'no-ctrl-data');
  const emptyCtrl = rep(5, () => Object.assign(cleanRound(), { ctrl: { post: cnt(0, 0), pre: null, imm: cnt(0, 0), del: cnt(0, 0) } }));
  const res = C.compare({ rounds: emptyCtrl, track: 'full' });
  assert.equal(res.level, 'low');
  onlyReason(res, 'no-ctrl-data');
});

test('M2a: a single valid round without control caps the level at low, even with 6 clean rounds and a full follow-up', () => {
  const rs = rep(6, cleanRound);
  assert.equal(C.compare({ rounds: rs, track: 'full', followup: AGREE() }).level, 'high');   // בקרה: עם ביקורת בכל הסבבים
  rs[3] = noCtrlRound();
  const res = C.compare({ rounds: rs, track: 'full', followup: AGREE() });
  assert.equal(res.level, 'low');
  assert.ok(res.reasons.includes('no-ctrl-data'));
  assert.equal(res.preliminary, false);            // המעקב הושלם; ה"ראשונית" לא קשורה לביקורת
});

test('M2a: a round without control that is flagged invalid is excluded and does not cap the level', () => {
  const rs = rep(5, cleanRound).concat([Object.assign(noCtrlRound(), { flags: ['invalid'] })]);
  const res = C.compare({ rounds: rs, track: 'full' });
  assert.equal(res.validRounds, 5);
  assert.equal(res.level, 'medium');
  assert.ok(!res.reasons.includes('no-ctrl-data'));
});

test('M2a: missing control does not turn insufficient into low (the gate comes first)', () => {
  const res = C.compare({ rounds: rep(3, noCtrlRound), track: 'full' });
  assert.equal(res.level, 'insufficient');
  assert.ok(!res.reasons.includes('no-ctrl-data'));
});

// ---------- M2b: מעקב קטן ----------
test('M2b: follow-up of 1 item per method does not count as completed (was high, preliminary=false)', () => {
  const res = C.compare({ rounds: rep(6, cleanRound), track: 'full', followup: { X: cnt(1, 1), Y: cnt(0, 1) } });
  assert.equal(res.level, 'medium');
  assert.equal(res.preliminary, true);
  assert.equal(res.followupAgrees, null);
  assert.ok(res.reasons.includes('followup-too-small'));
  assert.ok(res.reasons.includes('no-followup'));
});

test('M2b: boundary is conf.followupMinItemsPerMethod per method (11 -> too small, 12 -> completed)', () => {
  assert.equal(LT.config.conf.followupMinItemsPerMethod, 12);
  const at = (x, y) => C.compare({ rounds: rep(6, cleanRound), track: 'full', followup: { X: cnt(x[0], x[1]), Y: cnt(y[0], y[1]) } });
  const small = at([11, 11], [6, 11]);
  assert.equal(small.level, 'medium'); assert.equal(small.preliminary, true);
  assert.ok(small.reasons.includes('followup-too-small'));
  const ok = at([12, 12], [6, 12]);
  assert.equal(ok.level, 'high'); assert.equal(ok.preliminary, false); assert.equal(ok.followupAgrees, true);
  assert.ok(!ok.reasons.includes('followup-too-small'));
  assert.deepEqual(ok.reasons, []);
});

test('M2b: each method is checked separately; follow-up with data in only one method is too small', () => {
  const a = C.compare({ rounds: rep(6, cleanRound), track: 'full', followup: { X: cnt(20, 20), Y: cnt(5, 5) } });
  assert.equal(a.level, 'medium'); assert.ok(a.reasons.includes('followup-too-small'));
  const b = C.compare({ rounds: rep(6, cleanRound), track: 'full', followup: { X: cnt(20, 20), Y: cnt(0, 0) } });
  assert.equal(b.level, 'medium'); assert.ok(b.reasons.includes('followup-too-small')); assert.equal(b.preliminary, true);
});

test('M2b: the minimum is read from LT.config at call time', () => {
  const fu = { X: cnt(14, 20), Y: cnt(8, 20) };
  withConfig(conf => { conf.followupMinItemsPerMethod = 20; }, () => {
    assert.equal(C.compare({ rounds: rep(6, cleanRound), track: 'full', followup: fu }).level, 'high');
  });
  withConfig(conf => { conf.followupMinItemsPerMethod = 21; }, () => {
    const res = C.compare({ rounds: rep(6, cleanRound), track: 'full', followup: fu });
    assert.equal(res.level, 'medium');
    assert.ok(res.reasons.includes('followup-too-small'));
  });
});

test('M2b: no follow-up at all (or one with no data) gives no followup-too-small reason', () => {
  assert.ok(!C.compare(input(STRONG6())).reasons.includes('followup-too-small'));
  assert.ok(!C.compare(input(STRONG6(), { followup: follow([0, 0], [0, 0]) })).reasons.includes('followup-too-small'));
});

// ---------- M3: קלט פגום לא זורק ----------
test('M3: empty, null, undefined and non-object input -> insufficient, never throws', () => {
  for (const bad of [undefined, null, 5, 'x', [], {}, { rounds: null }, { rounds: undefined }, { rounds: 'abc' }, { rounds: {} }, { rounds: 7 }, { rounds: [] }]) {
    const res = C.compare(bad);
    assert.equal(res.level, 'insufficient', JSON.stringify(bad));
    assert.equal(res.validRounds, 0);
    assert.equal(res.favored, null);
    assert.equal(res.preliminary, true);
  }
});

test('M3: a null round (was TypeError) is excluded with invalid-data', () => {
  const res = C.compare({ rounds: [null].concat(rep(6, cleanRound)), track: 'full' });
  assert.equal(res.validRounds, 6);
  assert.ok(res.reasons.includes('invalid-data'));
  assert.equal(res.level, 'medium');
  const same = C.compare({ rounds: rep(6, cleanRound), track: 'full' });
  assert.equal(res.d, same.d); assert.deepEqual(res.ci90, same.ci90);
});

test('M3: non-object rounds (undefined, number, string, array) are all excluded', () => {
  const res = C.compare({ rounds: [undefined, 5, 'x', [], true].concat(rep(5, cleanRound)), track: 'full' });
  assert.equal(res.validRounds, 5);
  assert.ok(res.reasons.includes('invalid-data'));
});

test('M3: k > n (was Error: diffInterval: bad counts) -> round excluded, invalid-data', () => {
  const bad = () => ({ X: rarm([9, 8], [7, 8], [7, 8]), Y: rarm([4, 8], [4, 8], [4, 8]), ctrl: rarm([1, 8], [1, 8], [1, 8]), flags: [] });
  const only = C.compare({ rounds: rep(5, bad), track: 'full' });
  assert.equal(only.level, 'insufficient');
  assert.deepEqual(only.reasons, ['gate-rounds', 'gate-items', 'invalid-data']);
  const mixed = C.compare({ rounds: rep(5, cleanRound).concat([bad()]), track: 'full' });
  assert.equal(mixed.validRounds, 5);
  assert.equal(mixed.level, 'medium');
  assert.ok(mixed.reasons.includes('invalid-data'));
});

test('M3: NaN, negative, Infinity, string and non-integer counts (was Error) -> round excluded', () => withConfig(conf => { conf.sim = { draws: 300, seed: conf.sim.seed }; }, () => {
  const badCounts = [cnt(NaN, 8), cnt(3, NaN), cnt(-1, 8), cnt(3, -8), cnt(Infinity, Infinity), cnt('3', 8), cnt(3, '8'),
    cnt(3.3, 8), cnt(3, 8.5), cnt(undefined, 8), cnt(3, undefined), cnt(3, 1e9), 7, 'x', true];
  for (const field of ['post', 'pre', 'imm', 'del']) {
    for (const arm of ['X', 'Y', 'ctrl']) {
      for (const badCount of badCounts) {
        const rs = rep(5, cleanRound);
        rs[2][arm][field] = badCount;
        let res;
        assert.doesNotThrow(() => { res = C.compare({ rounds: rs, track: 'full' }); }, `${arm}.${field} = ${JSON.stringify(badCount)}`);
        assert.equal(res.validRounds, 4, `${arm}.${field} = ${JSON.stringify(badCount)}`);
        assert.ok(res.reasons.includes('invalid-data'));
        assert.equal(res.level, 'low');                       // 4 סבבים תקינים: עובר שער, לא בינונית
      }
    }
  }
}));

test('M3: a missing X/Y arm, a non-object arm, or non-array flags make the round invalid', () => {
  const variants = [
    r => { delete r.X; }, r => { r.Y = null; }, r => { r.X = 5; }, r => { r.ctrl = 'x'; },
    r => { delete r.X.post; }, r => { r.flags = 5; }, r => { r.flags = 'invalid-ish'; }
  ];
  for (const mutate of variants) {
    const rs = rep(5, cleanRound);
    mutate(rs[0]);
    const res = C.compare({ rounds: rs, track: 'full' });
    assert.equal(res.validRounds, 4);
    assert.ok(res.reasons.includes('invalid-data'));
  }
});

test('M3: half-point partial credit (T-RECALL) is valid; other fractions are not', () => {
  const rs = rep(5, cleanRound);
  rs[1].X.post = cnt(6.5, 8); rs[1].X.imm = cnt(6.5, 8); rs[1].X.del = cnt(6.5, 8);
  const ok = C.compare({ rounds: rs, track: 'full' });
  assert.equal(ok.validRounds, 5);
  assert.ok(!ok.reasons.includes('invalid-data'));
  rs[1].X.post = cnt(6.3, 8);
  assert.equal(C.compare({ rounds: rs, track: 'full' }).validRounds, 4);
});

test('M3: malformed follow-up is treated as absent (preliminary stays true) with invalid-data, no throw', () => {
  for (const fu of [{ X: cnt(NaN, 20), Y: cnt(8, 20) }, { X: cnt(30, 20), Y: cnt(8, 20) }, { X: cnt(14, 20), Y: cnt(-1, 20) },
    { X: cnt(14, 20), Y: cnt(8, 20), ctrl: cnt(9, 4) }, 5, 'x', []]) {
    const res = C.compare({ rounds: rep(6, cleanRound), track: 'full', followup: fu });
    assert.equal(res.level, 'medium', JSON.stringify(fu));
    assert.equal(res.preliminary, true);
    assert.equal(res.followupAgrees, null);
    assert.ok(res.reasons.includes('invalid-data'));
  }
});

test('M3: invalid-data does not appear when every round is well-formed; flagged rounds stay silent', () => {
  assert.ok(!C.compare(input(AT_THRESHOLD())).reasons.includes('invalid-data'));
  const rs = AT_THRESHOLD().concat([R([0, 20], [20, 20], { flags: ['invalid'] })]);
  assert.ok(!C.compare(input(rs)).reasons.includes('invalid-data'));
});

test('M3: other malformed top-level fields (chance, seed, track, labels, followup) never throw', () => {
  for (const extra of [{ chance: NaN }, { chance: 'x' }, { chance: 5 }, { chance: -1 }, { seed: NaN }, { seed: 'x' }, { track: null },
    { labels: 5 }, { followup: null }, { followup: undefined }]) {
    assert.doesNotThrow(() => C.compare(input(STRONG6(), extra)), JSON.stringify(extra));
  }
});

test('M3: fuzz - compare never throws on random garbage rounds and always returns a well-formed result', () => withConfig(conf => { conf.sim = { draws: 300, seed: conf.sim.seed }; }, () => {
  let s = 20261206;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const junk = [null, undefined, NaN, -1, 0, 1, 2.5, 8, 9, 1e9, Infinity, '3', {}, [], true, { k: 1 }, { n: 8 }];
  const count = () => rnd() < 0.5 ? cnt(pick(junk), pick(junk)) : (rnd() < 0.5 ? pick(junk) : cnt(Math.floor(rnd() * 9), 8));
  const armF = () => rnd() < 0.15 ? pick(junk) : { post: count(), pre: count(), imm: count(), del: count() };
  const roundF = () => rnd() < 0.1 ? pick(junk) : { X: armF(), Y: armF(), ctrl: armF(), flags: rnd() < 0.2 ? pick([[], ['invalid'], 5, 'x', ['late']]) : [] };
  for (let i = 0; i < 300; i++) {
    const inp = { rounds: rep(Math.floor(rnd() * 8), roundF), track: pick(['full', 'short', null]),
      followup: rnd() < 0.5 ? null : { X: count(), Y: count(), ctrl: count() }, chance: pick([0.25, NaN, undefined, 'x']), seed: pick([1, NaN, undefined]) };
    let res;
    assert.doesNotThrow(() => { res = C.compare(inp); }, `fuzz #${i}`);
    assert.ok(['insufficient', 'low', 'medium', 'high'].includes(res.level));
    assert.ok(Number.isFinite(res.d) && res.ci90.every(Number.isFinite) && res.ci95.every(Number.isFinite), `fuzz #${i} finite numbers`);
    assert.ok(Array.isArray(res.reasons) && new Set(res.reasons).size === res.reasons.length);
  }
}));
