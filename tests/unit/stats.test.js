'use strict';
// בדיקות ליחידת הסטטיסטיקה (js/engine/stats.js), 04 §4.1 ו-§9 P1-C1.
// כל ערכי הייחוס כאן חושבו בנפרד בסקריפט Python (לא נשמר בפרויקט) באריתמטיקה רציונלית מדויקת:
// fractions.Fraction + math.comb, בלי scipy ובלי שימוש בקוד המנוע. הוכנסו כאן כקבועים.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const LT = require('../helpers/load')(['js/core/util.js', 'js/data/config.js', 'js/engine/stats.js']);
const S = LT.stats;

function near(actual, expected, tol, msg) {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg || ''} expected ${expected} got ${actual} (tol ${tol})`);
}

test('stats.js is pure: no DOM, storage, clock or Math.random', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'engine', 'stats.js'), 'utf8');
  for (const bad of [/Math\.random/, /Date\.now/, /\bdocument\b/, /localStorage/]) {
    assert.ok(!bad.test(src), `stats.js must not contain ${bad}`);
  }
});

// ---------- binomTailGE ----------
test('binomTailGE matches exact rational reference values (tol 1e-9)', () => {
  // [k, n, p, P(X>=k)] מחושב ב-Python: sum(Fraction(comb(n,i)) * p**i * (1-p)**(n-i) for i in k..n)
  const ref = [
    [7, 12, 1 / 4, 0.014252781867980957],
    [6, 8, 1 / 3, 0.019661636945587563],
    [5, 10, 1 / 2, 0.623046875],
    [10, 20, 1 / 2, 0.5880985260009766],
    [1, 5, 1 / 10, 0.40951],
    [15, 30, 2 / 5, 0.1753690535068291],
    [60, 200, 1 / 4, 0.062472231056464045],
    [9, 16, 1 / 3, 0.04996248146287379],
    [13, 24, 1 / 3, 0.028441128095468803],
    [3, 10, 3 / 10, 0.6172172136],
    [45, 100, 1 / 2, 0.8643734879630827]
  ];
  for (const [k, n, p, want] of ref) near(S.binomTailGE(k, n, p), want, 1e-9, `binomTailGE(${k},${n},${p})`);
});

test('binomTailGE edge cases', () => {
  assert.equal(S.binomTailGE(0, 10, 0.3), 1);
  assert.equal(S.binomTailGE(-3, 10, 0.3), 1);
  assert.equal(S.binomTailGE(11, 10, 0.3), 0);
  assert.equal(S.binomTailGE(1, 10, 0), 0);        // סיכוי ניחוש 0 (הקלדה)
  assert.equal(S.binomTailGE(10, 10, 1), 1);
  near(S.binomTailGE(10, 10, 0.5), 1 / 1024, 1e-15);
  // n גדול: יציב מספרית (בלי NaN / גלישה)
  const big = S.binomTailGE(300, 1000, 0.25);
  assert.ok(Number.isFinite(big) && big > 0 && big < 1);
});

// ---------- minAboveChance ----------
test('minAboveChance: known values from 01 §4', () => {
  assert.equal(S.minAboveChance(12, 4), 7);
  assert.equal(S.minAboveChance(8, 3), 6);
});

test('minAboveChance matches exact reference grid (alpha 0.05)', () => {
  // [n, nOptions, k]: ה-k הקטן ביותר עם P(X>=k) <= 1/20, בחישוב Fraction מדויק ב-Python
  const grid = [
    [4, 2, 5], [6, 2, 6], [8, 2, 7], [10, 2, 9], [12, 2, 10], [16, 2, 12], [20, 2, 15], [24, 2, 17], [30, 2, 20], [40, 2, 26],
    [4, 3, 4], [6, 3, 5], [8, 3, 6], [10, 3, 7], [12, 3, 8], [16, 3, 9], [20, 3, 11], [24, 3, 13], [30, 3, 15], [40, 3, 19],
    [4, 4, 4], [6, 4, 4], [8, 4, 5], [10, 4, 6], [12, 4, 7], [16, 4, 8], [20, 4, 9], [24, 4, 11], [30, 4, 13], [40, 4, 16]
  ];
  for (const [n, opts, k] of grid) assert.equal(S.minAboveChance(n, opts), k, `minAboveChance(${n},${opts})`);
});

test('minAboveChance is consistent with binomTailGE (minimality) and honors alpha', () => {
  for (const opts of [2, 3, 4]) {
    for (const n of [5, 9, 14, 22, 37]) {
      const k = S.minAboveChance(n, opts);
      const p = 1 / opts;
      if (k <= n) assert.ok(S.binomTailGE(k, n, p) <= 0.05, `tail at k (n=${n},opts=${opts})`);
      if (k >= 1) assert.ok(S.binomTailGE(k - 1, n, p) > 0.05, `tail at k-1 (n=${n},opts=${opts})`);
    }
  }
  // alpha מפורש: מחמיר יותר -> k גדול או שווה
  assert.ok(S.minAboveChance(12, 4, 0.01) >= S.minAboveChance(12, 4, 0.05));
  assert.equal(S.minAboveChance(12, 4, 0.05), 7);
});

test('minAboveChance: unattainable when n is too small; typed answers (0 options) need 1 correct', () => {
  assert.equal(S.minAboveChance(3, 2), 4);     // 3/3 בניחוש של 50% הוא 12.5% > 5%: לא ניתן להשיג
  assert.equal(S.minAboveChance(10, 0), 1);    // הקלדה: סיכוי ניחוש 0
  assert.equal(S.minAboveChance(0, 4), 1);
});

test('minAboveChance reads the default alpha from LT.config at call time', () => {
  const saved = LT.config.alpha;
  try {
    LT.config.alpha = 0.20;
    assert.ok(S.minAboveChance(12, 4) < 7);
    assert.equal(S.minAboveChance(12, 4, 0.05), 7);   // פרמטר מפורש גובר
  } finally { LT.config.alpha = saved; }
  assert.equal(S.minAboveChance(12, 4), 7);
});

// ---------- poissonBinomTailGE / aboveChance ----------
test('poissonBinomTailGE equals the binomial tail when all p are equal', () => {
  for (const [k, n, p] of [[7, 12, 1 / 4], [6, 8, 1 / 3], [10, 20, 1 / 2], [15, 30, 2 / 5], [0, 5, 0.3], [6, 5, 0.3]]) {
    near(S.poissonBinomTailGE(k, new Array(n).fill(p)), S.binomTailGE(k, n, p), 1e-12, `(${k},${n},${p})`);
  }
});

test('poissonBinomTailGE matches exact enumeration over all 2^n outcomes (heterogeneous p)', () => {
  // ps = [1/3]*3 + [1/4]*4 + [1/2, 0, 1/3]; ייחוס מ-Python: מניית כל 1024 התוצאות עם Fraction
  const ps = [1 / 3, 1 / 3, 1 / 3, 1 / 4, 1 / 4, 1 / 4, 1 / 4, 1 / 2, 0, 1 / 3];
  near(S.poissonBinomTailGE(3, ps), 0.578125, 1e-12);
  near(S.poissonBinomTailGE(5, ps), 0.11455922067901235, 1e-12);
  near(S.poissonBinomTailGE(7, ps), 0.005208333333333333, 1e-12);
  assert.equal(S.poissonBinomTailGE(0, ps), 1);
  assert.equal(S.poissonBinomTailGE(11, ps), 0);
});

test('aboveChance combines items with different numbers of options (I-7)', () => {
  // 4 פריטי LET (4 אפשרויות) + 4 פריטי PA (3 אפשרויות) + 2 פריטי הקלדה (0 אפשרויות)
  const opts = { l1: 4, l2: 4, l3: 4, l4: 4, p1: 3, p2: 3, p3: 3, p4: 3, t1: 0, t2: 0 };
  const ids = Object.keys(opts);
  const mk = (correctIds) => ids.map(id => ({ itemId: id, correct: correctIds.includes(id) }));
  const ps = ids.map(id => (opts[id] > 0 ? 1 / opts[id] : 0));

  const strong = S.aboveChance(mk(['l1', 'l2', 'l3', 'p1', 'p2', 'p3', 't1', 't2']), opts);
  assert.equal(strong.k, 8); assert.equal(strong.n, 10);
  near(strong.p, S.poissonBinomTailGE(8, ps), 1e-12);
  assert.equal(strong.above, true);

  const weak = S.aboveChance(mk(['l1', 'p1']), opts);
  assert.equal(weak.k, 2);
  near(weak.p, S.poissonBinomTailGE(2, ps), 1e-12);
  assert.equal(weak.above, false);

  // רק פריטים עם 0 אפשרויות: תשובה נכונה אחת כבר "מעל ניחוש"
  const typed = S.aboveChance([{ itemId: 't1', correct: true }, { itemId: 't2', correct: false }], opts);
  assert.equal(typed.p, 0); assert.equal(typed.above, true);

  // אין תשובות -> לא מעל ניחוש
  const none = S.aboveChance([], opts);
  assert.deepEqual([none.k, none.n, none.p, none.above], [0, 0, 1, false]);
});

test('aboveChance with uniform options equals the minAboveChance threshold; accepts a Map; rejects unknown items', () => {
  const nOpt = new Map();
  const rs = [];
  for (let i = 0; i < 12; i++) { nOpt.set('i' + i, 4); rs.push({ itemId: 'i' + i, correct: i < 7 }); }
  assert.equal(S.aboveChance(rs, nOpt).above, true);    // 7/12 עם 4 אפשרויות = בדיוק הסף
  rs[6].correct = false;
  assert.equal(S.aboveChance(rs, nOpt).above, false);   // 6/12
  assert.throws(() => S.aboveChance([{ itemId: 'zzz', correct: true }], nOpt), /nOptions/);
});

// ---------- wilson ----------
test('wilson matches known values (tol 1e-4)', () => {
  // ייחוס: נוסחת Wilson ב-Python (floats). 81/263 תואם גם את הדוגמה הידועה של Newcombe (0.2553, 0.3662).
  const ref = [
    [7, 10, 1.96, 0.396773, 0.892211],
    [0, 10, 1.96, 0, 0.27754],
    [10, 10, 1.96, 0.72246, 1],
    [81, 263, 1.96, 0.255288, 0.366211],
    [12, 20, 1.96, 0.386578, 0.781196],
    [50, 100, 1.96, 0.40383, 0.59617],
    [1, 3, 1.96, 0.06149, 0.792345],
    [7, 10, 1.645, 0.441678, 0.873133]
  ];
  for (const [k, n, z, lo, hi] of ref) {
    const [a, b] = S.wilson(k, n, z);
    near(a, lo, 1e-4, `wilson(${k},${n},${z}) lo`); near(b, hi, 1e-4, `wilson(${k},${n},${z}) hi`);
  }
  // ברירת מחדל z=1.96
  const [a, b] = S.wilson(7, 10);
  near(a, 0.396773, 1e-4); near(b, 0.892211, 1e-4);
});

test('wilson edge cases: n=0 and bounds within [0,1]', () => {
  assert.deepEqual(S.wilson(0, 0), [0, 1]);
  for (const [k, n] of [[0, 5], [5, 5], [3, 7]]) {
    const [lo, hi] = S.wilson(k, n);
    assert.ok(lo >= 0 && hi <= 1 && lo <= k / n + 1e-12 && hi >= k / n - 1e-12);
  }
});

// ---------- Fisher ----------
test('fisher one/two-sided match exact reference tables', () => {
  // [a,b,c,d, oneSided, twoSided]; Fraction מדויק ב-Python. הדוגמה (2,10,15,3) = "Convictions" מתיעוד R: דו-צדדי 0.0005367.
  const ref = [
    [3, 1, 1, 3, 0.24285714285714285, 0.4857142857142857],           // 17/70 ו-17/35 (בדיקת התה)
    [10, 2, 3, 15, 0.00046518094336290503, 0.0005367241191434358],
    [2, 10, 15, 3, 0.9999845190186861, 0.0005367241191434358],
    [8, 2, 1, 5, 0.024475524475524476, 0.03496503496503497],         // 7/286 ו-5/143
    [5, 5, 5, 5, 0.6718591006516703, 1],
    [0, 6, 6, 0, 1, 0.0021645021645021645],
    [6, 0, 0, 6, 0.0010822510822510823, 0.0021645021645021645],      // 1/924 ו-1/462
    [12, 3, 4, 11, 0.004610285156699256, 0.009220570313398513],
    [1, 9, 11, 3, 0.9999663480953022, 0.0027594561852200836]
  ];
  for (const [a, b, c, d, one, two] of ref) {
    near(S.fisherOneSided(a, b, c, d), one, 1e-9, `fisherOneSided(${[a, b, c, d]})`);
    near(S.fisherTwoSided(a, b, c, d), two, 1e-9, `fisherTwoSided(${[a, b, c, d]})`);
  }
});

test('fisher: one-sided direction and relation to two-sided', () => {
  // כיוון: a גדול -> p קטן; a קטן -> p גדול
  assert.ok(S.fisherOneSided(9, 1, 2, 8) < 0.05);
  assert.ok(S.fisherOneSided(1, 9, 8, 2) > 0.95);
  // הדו-צדדי אף פעם לא קטן מהחד-צדדי המינימלי, ואף פעם לא מעל 1
  for (const t of [[3, 7, 5, 5], [9, 1, 2, 8], [4, 4, 4, 4]]) {
    const one = Math.min(S.fisherOneSided(...t), S.fisherOneSided(t[1], t[0], t[3], t[2]));
    const two = S.fisherTwoSided(...t);
    assert.ok(two >= one - 1e-12 && two <= 1);
  }
});

// ---------- betaSample ----------
function sampleStats(a, b, n, seed) {
  const r = LT.util.rng(seed);
  let sum = 0, sumSq = 0;
  for (let i = 0; i < n; i++) {
    const x = S.betaSample(a, b, r);
    assert.ok(x > 0 && x < 1, `sample out of (0,1): ${x}`);
    sum += x; sumSq += x * x;
  }
  const mean = sum / n;
  return { mean, variance: sumSq / n - mean * mean };
}

test('betaSample: mean and variance match theory (a,b >= 1)', () => {
  // Beta(a,b): mean = a/(a+b), var = ab/((a+b)^2 (a+b+1))
  for (const [a, b, seed] of [[2, 5, 11], [8, 3, 12], [1, 1, 13], [30, 12, 14]]) {
    const m = a / (a + b), v = (a * b) / ((a + b) * (a + b) * (a + b + 1));
    const s = sampleStats(a, b, 40000, seed);
    near(s.mean, m, 0.01, `mean Beta(${a},${b})`);
    near(s.variance, v, 0.003, `var Beta(${a},${b})`);
  }
});

test('betaSample: shape < 1 (boost trick) matches theory', () => {
  for (const [a, b, seed] of [[0.5, 0.5, 21], [0.3, 2, 22], [2, 0.7, 23]]) {
    const m = a / (a + b), v = (a * b) / ((a + b) * (a + b) * (a + b + 1));
    const s = sampleStats(a, b, 40000, seed);
    near(s.mean, m, 0.015, `mean Beta(${a},${b})`);
    near(s.variance, v, 0.005, `var Beta(${a},${b})`);
  }
});

test('betaSample is deterministic for a given rng seed', () => {
  const seq = (seed) => { const r = LT.util.rng(seed); return Array.from({ length: 20 }, () => S.betaSample(3, 4, r)); };
  assert.deepEqual(seq(99), seq(99));
  assert.notDeepEqual(seq(99), seq(100));
});

// ---------- diffInterval ----------
const G = {
  X: { post: { k: 30, n: 40 }, pre: { k: 8, n: 40 } },
  Y: { post: { k: 20, n: 40 }, pre: { k: 8, n: 40 } }
};

test('diffInterval is deterministic per seed and differs between seeds', () => {
  const a = S.diffInterval(G, { level: 0.9, draws: 3000, seed: 5 });
  const b = S.diffInterval(G, { level: 0.9, draws: 3000, seed: 5 });
  const c = S.diffInterval(G, { level: 0.9, draws: 3000, seed: 6 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('diffInterval: mean matches the analytic posterior mean; units are proportions (0..1)', () => {
  // E[Beta(1+k,1+n-k)] = (k+1)/(n+2). E[diff] = (postX - preX) - (postY - preY)
  const m = (g) => (g.k + 1) / (g.n + 2);
  const want = (m(G.X.post) - m(G.X.pre)) - (m(G.Y.post) - m(G.Y.pre));
  const iv = S.diffInterval(G, { level: 0.9, draws: 20000, seed: 7 });
  near(iv.mean, want, 0.01);
  assert.ok(iv.lo < iv.mean && iv.mean < iv.hi);
  assert.ok(iv.lo > -1 && iv.hi < 1);
  // pre = null: השיפור הוא ה-post עצמו
  const noPre = S.diffInterval({ X: { post: { k: 30, n: 40 }, pre: null }, Y: { post: { k: 10, n: 40 }, pre: null } }, { level: 0.9, draws: 20000, seed: 8 });
  near(noPre.mean, m({ k: 30, n: 40 }) - m({ k: 10, n: 40 }), 0.01);
});

test('diffInterval: higher level gives a wider interval; more data gives a narrower one', () => {
  const i90 = S.diffInterval(G, { level: 0.90, draws: 10000, seed: 9 });
  const i95 = S.diffInterval(G, { level: 0.95, draws: 10000, seed: 9 });
  assert.ok(i95.lo <= i90.lo && i95.hi >= i90.hi);
  const bigger = { X: { post: { k: 300, n: 400 }, pre: { k: 80, n: 400 } }, Y: { post: { k: 200, n: 400 }, pre: { k: 80, n: 400 } } };
  const iBig = S.diffInterval(bigger, { level: 0.9, draws: 10000, seed: 9 });
  assert.ok((iBig.hi - iBig.lo) < (i90.hi - i90.lo));
});

test('diffInterval defaults (draws, seed, level) come from LT.config', () => {
  const sim = LT.config.conf.sim;
  const viaDefault = S.diffInterval(G);
  const explicit = S.diffInterval(G, { level: LT.config.conf.medium.ci, draws: sim.draws, seed: sim.seed });
  assert.deepEqual(viaDefault, explicit);
});

test('diffInterval rejects impossible counts', () => {
  assert.throws(() => S.diffInterval({ X: { post: { k: 5, n: 4 }, pre: null }, Y: { post: { k: 1, n: 4 }, pre: null } }, { draws: 10 }), /counts/);
});

test('diffInterval: a 90% interval covers the true difference in >= 85 of 100 seeded synthetic datasets', () => {
  // אמת: X עולה מ-0.20 ל-0.70, Y מ-0.20 ל-0.45 -> הפרש שיפורים אמיתי = 0.25. 40 פריטים בכל תא.
  const truth = (0.70 - 0.20) - (0.45 - 0.20);
  const binom = (r, n, p) => { let k = 0; for (let i = 0; i < n; i++) if (r() < p) k++; return k; };
  let covered = 0;
  for (let ds = 0; ds < 100; ds++) {
    const r = LT.util.rng(1000 + ds);
    const n = 40;
    const groups = {
      X: { post: { k: binom(r, n, 0.70), n }, pre: { k: binom(r, n, 0.20), n } },
      Y: { post: { k: binom(r, n, 0.45), n }, pre: { k: binom(r, n, 0.20), n } }
    };
    const iv = S.diffInterval(groups, { level: 0.9, draws: 4000, seed: 50000 + ds });
    if (iv.lo <= truth && truth <= iv.hi) covered++;
  }
  assert.ok(covered >= 85, `coverage ${covered}/100 (expected about 90)`);
  assert.ok(covered <= 100);
});
