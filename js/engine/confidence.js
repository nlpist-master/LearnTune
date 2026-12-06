// LearnTune – confidence: אלגוריתם רמת הביטחון להשוואת שתי שיטות הוראה (01 §6; 04 §4.5, §0 I-1..I-5).
// שכבת engine טהורה: בלי DOM, בלי אחסון, בלי שעון. כל הספים נקראים מ-LT.config.conf בזמן הקריאה.
// זה כלי מיפוי ראשוני, לא כלי אבחון: התוצאה היא "רמת ביטחון" בהפרש בין השיטות אצל הילד הזה בלבד.
// כל ההפרשים בנקודות אחוז (0..100). X ו-Y הן שתי השיטות (labels רק לתצוגה, לא משפיעות על החישוב).
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};

  // סבילות מספרית בלבד (לא סף חינוכי): מונעת שהשוואה "בדיוק בסף" תיפול בגלל שגיאת עיגול
  var EPS = 1e-9;
  var PERCENT = 100;
  // תקרת שפיות לספירה בודדת (לא סף חינוכי): נתון פגום עם n ענק היה תוקע את חישוב הבינומי
  var MAX_COUNT = 10000;

  // ---- עזרים ----

  function hasData(c) { return !!c && c.n > 0; }
  function pct(c) { return hasData(c) ? PERCENT * c.k / c.n : 0; }
  function sign(x) { return x > EPS ? 1 : (x < -EPS ? -1 : 0); }
  function sideName(s) { return s > 0 ? 'X' : (s < 0 ? 'Y' : null); }

  // ---- ולידציה של קלט (ביקורת P1, M3): compare לא זורק על נתונים פגומים ----

  // יחידת הקרדיט החלקי: T-RECALL נותן 0.5 על "כמעט נכון" (config.V.recallPartialCredit), ולכן k=7.5 תקין
  function partialUnit() {
    var v = LT.config.V && LT.config.V.recallPartialCredit;
    return (typeof v === 'number' && v > 0 && v <= 1) ? v : 1;
  }
  // ספירה תקינה: n שלם 0..MAX_COUNT; k סופי, 0 <= k <= n, וכפולה של יחידת הקרדיט החלקי
  function validCount(c) {
    if (!c || typeof c !== 'object') return false;
    var k = c.k, n = c.n;
    if (typeof k !== 'number' || typeof n !== 'number') return false;
    if (!Number.isInteger(n) || n < 0 || n > MAX_COUNT || !isFinite(k) || k < 0 || k > n) return false;
    var q = k / partialUnit();
    return Math.abs(q - Math.round(q)) < EPS;
  }
  function validOptionalCount(c) { return c == null || validCount(c); }
  function isObject(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }

  // זרוע תקינה: אובייקט; post חובה בשיטות X/Y; pre/imm/del/post אופציונליים (null/חסר) אבל אם קיימים - ספירה תקינה
  function validArm(a, requirePost) {
    if (!isObject(a)) return false;
    if (requirePost && !validCount(a.post)) return false;
    return ['post', 'pre', 'imm', 'del'].every(function (f) { return validOptionalCount(a[f]); });
  }
  // סבב תקין מבנית: אובייקט, X ו-Y תקינים, ctrl חסר/null או תקין, flags חסר/null או מערך
  function wellFormedRound(r) {
    return isObject(r) && validArm(r.X, true) && validArm(r.Y, true) &&
      (r.ctrl == null || validArm(r.ctrl, false)) && (r.flags == null || Array.isArray(r.flags));
  }
  function flaggedInvalid(r) { return Array.isArray(r.flags) && r.flags.indexOf('invalid') >= 0; }

  // סכום {k,n} של שדה אחד (post/pre/imm/del) של זרוע אחת (X/Y/ctrl) על פני סבבים. null מדלגים.
  function sumField(rounds, arm, field) {
    var k = 0, n = 0;
    rounds.forEach(function (r) {
      var c = r[arm] && r[arm][field];
      if (hasData(c)) { k += c.k; n += c.n; }
    });
    return { k: k, n: n };
  }

  // איחוד סבבים לזרוע אחת: post/pre/imm/del מסוכמים
  function poolArm(rounds, arm) {
    return {
      post: sumField(rounds, arm, 'post'), pre: sumField(rounds, arm, 'pre'),
      imm: sumField(rounds, arm, 'imm'), del: sumField(rounds, arm, 'del')
    };
  }

  // שיפור = אחרי פחות לפני. אין "לפני" (null) -> לפני = 0
  function gainOf(poolArmData, field) { return pct(poolArmData[field || 'post']) - pct(poolArmData.pre); }

  // שיפור של סבב בודד, לספירת ניצחונות
  function roundGain(r, arm) {
    var a = r[arm] || {};
    return pct(a.post) - pct(a.pre);
  }

  function pooledGroups(px, py) {
    return {
      X: { post: px.post, pre: px.pre.n > 0 ? px.pre : null },
      Y: { post: py.post, pre: py.pre.n > 0 ? py.pre : null }
    };
  }

  // האם הרווח לא כולל 0 (שניהם באותו צד)
  function excludesZero(ci) { return ci[0] > 0 || ci[1] < 0; }

  // ---- האלגוריתם ----

  function compare(input) {
    if (!isObject(input)) input = {};
    var conf = LT.config.conf, alpha = LT.config.alpha;
    var allRounds = Array.isArray(input.rounds) ? input.rounds : [];
    var short = input.track === 'short';

    // 1. סבבים שאינם נכנסים לחישוב בכלל: מסומנים 'invalid' (flags), או פגומים מבנית/בספירות (M3).
    //    סבב פגום מבנית מוסיף את הקוד 'invalid-data'; לא זורקים ולא מנחשים.
    var invalidData = false;
    var valid = allRounds.filter(function (r) {
      if (isObject(r) && flaggedInvalid(r)) return false;
      if (!wellFormedRound(r)) { invalidData = true; return false; }
      return true;
    });
    var nValid = valid.length;

    // 2. איחוד כל הסבבים התקינים: ציון אחרי, לפני ושיפור לכל שיטה ולביקורת
    var pX = poolArm(valid, 'X'), pY = poolArm(valid, 'Y'), pC = poolArm(valid, 'ctrl');
    var items = { X: pX.post.n, Y: pY.post.n };
    var gain = { X: gainOf(pX), Y: gainOf(pY), ctrl: gainOf(pC) };   // אין ביקורת בנתונים -> שיפור 0
    var effect = { X: gain.X - gain.ctrl, Y: gain.Y - gain.ctrl };    // אפקט שיטה = שיפור פחות ביקורת
    var taught = {
      X: effect.X + EPS >= conf.taughtMinDiff,
      Y: effect.Y + EPS >= conf.taughtMinDiff
    };

    // 3. ההפרש בין השיטות ורווחי האמינות (סימולציית Beta דטרמיניסטית לפי seed)
    var d = gain.X - gain.Y;
    var seed = typeof input.seed === 'number' ? input.seed : conf.sim.seed;
    var groups = pooledGroups(pX, pY);
    function interval(level) {
      var iv = LT.stats.diffInterval(groups, { level: level, draws: conf.sim.draws, seed: seed });
      return [PERCENT * iv.lo, PERCENT * iv.hi];
    }
    var ci90 = interval(conf.medium.ci), ci95 = interval(conf.high.ci);

    // 4. עקביות: בכמה סבבים כל שיטה ניצחה (שיפור גדול יותר באותו סבב). שוויון = תיקו.
    var wins = { X: 0, Y: 0, ties: 0 };
    valid.forEach(function (r) {
      var s = sign(roundGain(r, 'X') - roundGain(r, 'Y'));
      if (s > 0) wins.X++; else if (s < 0) wins.Y++; else wins.ties++;
    });

    // 5. איזו שיטה מועדפת ובכמה מהסבבים (תיקו נכנס למכנה ולא נספר כניצחון, I-5)
    var favoredSign = sign(d), favored = sideName(favoredSign);
    var winFrac = (favored && nValid > 0) ? wins[favored] / nValid : 0;

    // 6. אותו כיוון במבחן המיידי ובמושהה (שיפור כל אחד ביחס ל"לפני")
    var haveDirection = nValid > 0 && valid.every(function (r) {
      return ['X', 'Y'].every(function (arm) {
        return r[arm] && hasData(r[arm].imm) && hasData(r[arm].del);
      });
    });
    // "אותו כיוון" = גם המיידי וגם המושהה מעדיפים את השיטה המועדפת (M1); הפרש 0 אינו כיוון
    var sameDirection = false;
    if (haveDirection && favoredSign !== 0) {
      var immD = gainOf(pX, 'imm') - gainOf(pY, 'imm');
      var delD = gainOf(pX, 'del') - gainOf(pY, 'del');
      sameDirection = sign(immD) === favoredSign && sign(delD) === favoredSign;
    }

    // מעקב 7 ימים: אותו כיוון (שיפור מול ה"לפני" המאוחד). בלי מעקב -> null.
    // נחשב "הושלם" רק עם לפחות conf.followupMinItemsPerMethod פריטים לכל שיטה (M2); קטן מזה = כמו חסר.
    var fu = input.followup;
    var followupPresent = false, followupTooSmall = false;
    if (fu != null) {
      if (!isObject(fu) || !validOptionalCount(fu.X) || !validOptionalCount(fu.Y) || !validOptionalCount(fu.ctrl)) {
        invalidData = true;               // מעקב פגום: מתייחסים אליו כאילו לא קיים
      } else if (hasData(fu.X) || hasData(fu.Y)) {
        var fuMin = conf.followupMinItemsPerMethod;
        followupPresent = hasData(fu.X) && hasData(fu.Y) && fu.X.n >= fuMin && fu.Y.n >= fuMin;
        followupTooSmall = !followupPresent;
      }
    }
    var followupAgrees = null;
    if (followupPresent) {
      var fuD = (pct(fu.X) - pct(pX.pre)) - (pct(fu.Y) - pct(pY.pre));
      followupAgrees = favoredSign !== 0 && sign(fuD) === favoredSign;
    }

    // חצי שני של הסבבים התקינים (מ-floor(n/2) עד הסוף): אותו כיוון כמו ההפרש הכולל
    var half = valid.slice(Math.floor(nValid / 2));
    var hX = poolArm(half, 'X'), hY = poolArm(half, 'Y');
    var secondHalfSame = favoredSign !== 0 && sign(gainOf(hX) - gainOf(hY)) === favoredSign;

    // 11. תקרה / רצפה (01 §6.7): "לא ניתן להבחין", לא "שוות"
    var indistinguishable = null;
    if (pct(pX.post) > conf.ceilingPct && pct(pY.post) > conf.ceilingPct) {
      indistinguishable = 'ceiling';
    } else if (typeof input.chance === 'number' &&
      LT.stats.binomTailGE(pX.post.k, pX.post.n, input.chance) > alpha &&
      LT.stats.binomTailGE(pY.post.k, pY.post.n, input.chance) > alpha) {
      indistinguishable = 'floor';
    }

    // 1. שער נתונים
    var gateReasons = [];
    if (nValid < (short ? conf.gate.minRoundsShort : conf.gate.minRounds)) gateReasons.push('gate-rounds');
    if (items.X < conf.gate.minItemsPerMethod || items.Y < conf.gate.minItemsPerMethod) gateReasons.push('gate-items');

    // 7. תנאי "בינונית"; כל תנאי שנכשל מוסיף קוד סיבה
    var mediumFails = [];
    if (nValid < conf.medium.minRounds) mediumFails.push('rounds-for-medium');
    if (items.X < conf.medium.minItems || items.Y < conf.medium.minItems) mediumFails.push('items-for-medium');
    if (!taught.X) mediumFails.push('not-taught-X');
    if (!taught.Y) mediumFails.push('not-taught-Y');
    if (Math.abs(d) + EPS < conf.medium.minAbsD) mediumFails.push('small-d');
    if (!excludesZero(ci90)) mediumFails.push('ci-includes-zero');
    if (winFrac + EPS < conf.medium.minWinFrac) mediumFails.push('few-wins');
    if (!haveDirection) mediumFails.push('no-direction-data');
    else if (!sameDirection) mediumFails.push('direction-mismatch');

    // 8. תנאים נוספים ל"גבוהה יחסית" (מעבר לתנאי הבינונית)
    var highFails = [];
    if (nValid < conf.high.minRounds) highFails.push('rounds-for-high');
    if (items.X < conf.high.minItems || items.Y < conf.high.minItems) highFails.push('items-for-high');
    if (!excludesZero(ci95)) highFails.push('ci-includes-zero');
    if (winFrac + EPS < conf.high.minWinFrac) highFails.push('few-wins');
    if (!secondHalfSame) highFails.push('second-half-mismatch');
    if (!followupPresent) highFails.push('no-followup');
    else if (!followupAgrees) highFails.push('followup-disagrees');

    // 9-10. הרמה: שער -> גבוהה/בינונית/נמוכה; במסלול מקוצר או בתקרה/רצפה לא עולים על נמוכה
    // בלי ביקורת באחד הסבבים אי אפשר להפריד "אפקט שיטה" מחשיפה חוזרת למבחן (M2): תקרה "נמוכה"
    var ctrlMissing = valid.some(function (r) { return !(r.ctrl && hasData(r.ctrl.post)); });
    var capReasons = [];
    if (short) capReasons.push('short-track-cap');
    if (ctrlMissing) capReasons.push('no-ctrl-data');
    if (indistinguishable) capReasons.push(indistinguishable);

    // הערות איכות נתונים: מצורפות לכל רמה (חוץ מ"אין מספיק מידע", שבה רק קודי השער + invalid-data)
    var notes = [];
    if (followupTooSmall) notes.push('followup-too-small');
    if (invalidData) notes.push('invalid-data');

    var level, reasons;
    if (gateReasons.length) {
      level = 'insufficient';
      reasons = invalidData ? gateReasons.concat('invalid-data') : gateReasons;
      indistinguishable = null;   // בלי מספיק נתונים לא מצהירים על תקרה/רצפה
    } else if (capReasons.length) {
      level = 'low';
      reasons = mediumFails.concat(capReasons, notes);
    } else if (mediumFails.length) {
      level = 'low';
      reasons = mediumFails.concat(notes);
    } else if (highFails.length) {
      level = 'medium';
      reasons = highFails.concat(notes);
    } else {
      level = 'high';
      reasons = notes;
    }

    return {
      level: level,
      preliminary: short || !followupPresent,   // "ראשונית": אין מעקב 7 ימים שהושלם (תמיד במסלול מקוצר)
      favored: favored,
      d: d,
      ci90: ci90,
      ci95: ci95,
      wins: wins,
      taught: taught,
      indistinguishable: indistinguishable,
      followupAgrees: followupAgrees,
      reasons: reasons,
      effect: effect,
      gain: gain,
      items: items,
      validRounds: nValid
    };
  }

  LT.confidence = { compare: compare };
})(typeof window !== 'undefined' ? window : globalThis);
