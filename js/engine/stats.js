// LearnTune – stats: סטטיסטיקה טהורה (04 §4.1).
// שכבת engine: בלי DOM, בלי אחסון, בלי שעון ובלי אקראיות גלויה.
// אקראיות רק דרך LT.util.rng עם seed, ולכן כל חישוב חוזר מחזיר בדיוק אותה תוצאה.
// הספים (alpha, מספר הגרלות, seed ברירת מחדל) נקראים מ-LT.config בזמן הקריאה.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};

  // סבילות מספרית (לא סף חינוכי): הגנה מטעות עיגול כשמשווים הסתברות ל-alpha
  var TAIL_EPS = 1e-12;
  // סבילות יחסית להשוואת הסתברויות בפישר דו-צדדי (כמו ב-R)
  var FISHER_REL_TOL = 1e-7;

  // ---------- בינומי ----------

  // log(n!) בטבלה מצטברת. עבודה במרחב לוגריתמי מונעת גלישה ב-n גדול.
  var logFactTable = [0, 0];
  function logFact(n) {
    for (var i = logFactTable.length; i <= n; i++) logFactTable[i] = logFactTable[i - 1] + Math.log(i);
    return logFactTable[n];
  }
  function logChoose(n, k) { return logFact(n) - logFact(k) - logFact(n - k); }

  // P(X = i) כש-X ~ Binomial(n, p)
  function binomPmf(i, n, p) {
    if (i < 0 || i > n) return 0;
    if (p <= 0) return i === 0 ? 1 : 0;
    if (p >= 1) return i === n ? 1 : 0;
    return Math.exp(logChoose(n, i) + i * Math.log(p) + (n - i) * Math.log1p(-p));
  }

  // P(X >= k): ההסתברות לקבל k תשובות נכונות או יותר מתוך n בניחוש טהור עם סיכוי p לכל פריט
  function binomTailGE(k, n, p) {
    if (k <= 0) return 1;
    if (k > n) return 0;
    var sum = 0;
    for (var i = k; i <= n; i++) sum += binomPmf(i, n, p);
    return Math.min(1, sum);
  }

  // ה-k הקטן ביותר שבו P(X >= k) <= alpha: "מעל רמת ניחוש". סורקים מלמעלה ומצטברים.
  // nOptions = 0 (תשובה מוקלדת): סיכוי ניחוש 0, ולכן k = 1 מספיק.
  // אם אפילו n/n לא מספיק (n קטן מדי) מוחזר n + 1: ערך שאי אפשר להשיג.
  function minAboveChance(n, nOptions, alpha) {
    if (alpha === undefined) alpha = LT.config.alpha;
    var p = nOptions > 0 ? 1 / nOptions : 0;
    var best = n + 1, tail = 0;
    for (var k = n; k >= 0; k--) {
      tail += binomPmf(k, n, p);
      if (tail <= alpha + TAIL_EPS) best = k; else break;
    }
    return best;
  }

  // ---------- Poisson-Binomial (04 §0 I-7) ----------

  // התפלגות סכום של בדיקות בלתי תלויות, לכל אחת הסתברות משלה. תכנות דינמי מדויק.
  // dist[j] = P(בדיוק j הצלחות)
  function poissonBinomDist(ps) {
    var dist = [1];
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i], next = new Array(dist.length + 1);
      for (var j = 0; j <= dist.length; j++) next[j] = 0;
      for (j = 0; j < dist.length; j++) {
        next[j] += dist[j] * (1 - p);
        next[j + 1] += dist[j] * p;
      }
      dist = next;
    }
    return dist;
  }

  function poissonBinomTailGE(k, ps) {
    var n = ps.length;
    if (k <= 0) return 1;
    if (k > n) return 0;
    var dist = poissonBinomDist(ps), s = 0;
    for (var j = n; j >= k; j--) s += dist[j];
    return Math.min(1, s);
  }

  function lookupOptions(map, id) {
    var v = (map && typeof map.get === 'function') ? map.get(id) : (map ? map[id] : undefined);
    if (typeof v !== 'number' || !(v >= 0)) throw new Error('aboveChance: missing nOptions for item ' + id);
    return v;
  }

  // האם סך התשובות הנכונות בתחום/משימה מעל רמת ניחוש? כל פריט עם סיכוי ניחוש משלו.
  // responses: [{ itemId, correct }]. nOptionsByItem: itemId -> מספר אפשרויות (0 = הקלדה).
  // מחזיר { k, n, p (P(X>=k) בניחוש), above }
  function aboveChance(responses, nOptionsByItem) {
    var ps = [], k = 0;
    for (var i = 0; i < responses.length; i++) {
      var no = lookupOptions(nOptionsByItem, responses[i].itemId);
      ps.push(no > 0 ? 1 / no : 0);
      if (responses[i].correct) k++;
    }
    var p = poissonBinomTailGE(k, ps);
    return { k: k, n: responses.length, p: p, above: p <= LT.config.alpha + TAIL_EPS };
  }

  // ---------- Wilson ----------

  // רווח בר-סמך לשיעור (z=1.96 -> 95%). אמין גם ב-n קטן ובשיעור קרוב ל-0 או ל-1.
  function wilson(k, n, z) {
    if (z === undefined) z = 1.96;
    if (n <= 0) return [0, 1];
    var ph = k / n, z2 = z * z, denom = 1 + z2 / n;
    var center = (ph + z2 / (2 * n)) / denom;
    var half = z * Math.sqrt(ph * (1 - ph) / n + z2 / (4 * n * n)) / denom;
    return [Math.max(0, center - half), Math.min(1, center + half)];
  }

  // ---------- Fisher לטבלת 2x2 [[a, b], [c, d]] ----------

  // כשהשוליים קבועים, a מתפלג היפרגאומטרית. x עובר על כל הערכים האפשריים של a.
  function fisherSetup(a, b, c, d) {
    var r1 = a + b, c1 = a + c, N = a + b + c + d;
    var lo = Math.max(0, r1 + c1 - N), hi = Math.min(r1, c1);
    var logDen = logChoose(N, r1);
    function logP(x) { return logChoose(c1, x) + logChoose(N - c1, r1 - x) - logDen; }
    return { lo: lo, hi: hi, logP: logP };
  }

  // P(A >= a): טבלאות לפחות קיצוניות כמו הנצפית, בכיוון ש-a גדול
  function fisherOneSided(a, b, c, d) {
    var s = fisherSetup(a, b, c, d), sum = 0;
    for (var x = a; x <= s.hi; x++) sum += Math.exp(s.logP(x));
    return Math.min(1, sum);
  }

  // סכום ההסתברויות של כל הטבלאות שהסתברותן <= הסתברות הטבלה הנצפית
  function fisherTwoSided(a, b, c, d) {
    var s = fisherSetup(a, b, c, d), obs = s.logP(a), sum = 0;
    var tol = Math.log1p(FISHER_REL_TOL);
    for (var x = s.lo; x <= s.hi; x++) {
      var lp = s.logP(x);
      if (lp <= obs + tol) sum += Math.exp(lp);
    }
    return Math.min(1, sum);
  }

  // ---------- דגימת Beta ----------

  // נורמלי סטנדרטי מ-Box-Muller (שתי דגימות אחידות -> דגימה נורמלית אחת)
  function normalSample(r) {
    var u1 = r();
    while (u1 === 0) u1 = r();
    var u2 = r();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  // Gamma(shape, 1) לפי Marsaglia-Tsang. shape < 1: דוגמים shape+1 ומכפילים ב-u^(1/shape).
  function gammaSample(shape, r) {
    if (shape < 1) {
      var u0 = r();
      while (u0 === 0) u0 = r();
      return gammaSample(shape + 1, r) * Math.pow(u0, 1 / shape);
    }
    var d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      var x = normalSample(r), t = 1 + c * x;
      if (t <= 0) continue;
      var v = t * t * t, u = r();
      if (u < 1 - 0.0331 * x * x * x * x) return d * v;
      if (Math.log(u) <0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }

  // Beta(a, b) = G1 / (G1 + G2) כש-G1~Gamma(a), G2~Gamma(b)
  function betaSample(a, b, r) {
    var x = gammaSample(a, r), y = gammaSample(b, r), s = x + y;
    return s > 0 ? x / s : a / (a + b);
  }

  // ---------- רווח להפרש בין שיטות ----------

  function checkCounts(g, name) {
    if (!g || !(g.n >= 0) || !(g.k >= 0) || g.k > g.n) throw new Error('diffInterval: bad counts in ' + name);
  }

  // שיעור אפשרי לפי התפלגות posterior Beta(1 + k, 1 + n - k) (prior אחיד)
  function drawRate(g, r) { return betaSample(1 + g.k, 1 + g.n - g.k, r); }

  function drawGain(group, r) {
    var post = drawRate(group.post, r);
    return post - (group.pre ? drawRate(group.pre, r) : 0);
  }

  function quantileSorted(sorted, q) {
    var pos = q * (sorted.length - 1), lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }

  // groups = { X: { post:{k,n}, pre:{k,n}|null }, Y: {...} }
  // בכל הגרלה דוגמים כל שיעור מה-posterior שלו, ומחשבים (שיפור X) - (שיפור Y), כש-שיפור = אחרי - לפני.
  // תוצאה ביחידות שיעור (0..1): { mean, lo, hi }, הרווח לפי quantiles סימטריים סביב level.
  function diffInterval(groups, opts) {
    opts = opts || {};
    var sim = LT.config.conf.sim;
    var level = opts.level != null ? opts.level : LT.config.conf.medium.ci;
    var draws = opts.draws > 0 ? Math.floor(opts.draws) : sim.draws;
    var seed = opts.seed != null ? opts.seed : sim.seed;
    checkCounts(groups.X.post, 'X.post'); checkCounts(groups.Y.post, 'Y.post');
    if (groups.X.pre) checkCounts(groups.X.pre, 'X.pre');
    if (groups.Y.pre) checkCounts(groups.Y.pre, 'Y.pre');

    var r = LT.util.rng(seed), diffs = new Float64Array(draws), total = 0;
    for (var i = 0; i < draws; i++) {
      var dd = drawGain(groups.X, r) - drawGain(groups.Y, r);
      diffs[i] = dd;
      total += dd;
    }
    diffs.sort();
    var tailQ = (1 - level) / 2;
    return { mean: total / draws, lo: quantileSorted(diffs, tailQ), hi: quantileSorted(diffs, 1 - tailQ) };
  }

  LT.stats = {
    binomTailGE: binomTailGE,
    minAboveChance: minAboveChance,
    poissonBinomTailGE: poissonBinomTailGE,
    aboveChance: aboveChance,
    wilson: wilson,
    fisherOneSided: fisherOneSided,
    fisherTwoSided: fisherTwoSided,
    betaSample: betaSample,
    diffInterval: diffInterval
  };
})(typeof window !== 'undefined' ? window : globalThis);
