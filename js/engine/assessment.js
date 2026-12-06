// LearnTune – assessment: תחנות המסע, כלל עצירה, ניקוד משימה, רמות תחום, שער אותיות ופרופיל (04 §4.3; 01 §3–§4).
// שכבת engine טהורה: בלי DOM, בלי אחסון, בלי שעון. כל הספים נקראים מ-LT.config בזמן הקריאה.
// זה כלי מיפוי לימודי ראשוני, לא כלי אבחון: אין כאן נורמות אוכלוסייה. הציון נמדד מול רמת ניחוש, והחוזקות/אתגרים
// מחושבים יחסית לילד עצמו. כל הציונים מחושבים מרשומות התשובה הגולמיות (04 §2.2) ולא נשמרים.
//
// פרשנויות (01 לא מגדיר עד הסוף; מרוכזות כאן ובדוח P2):
//  א. pct הוא 0..100 (כמו ב-confidence.js). band מחשב לפי k/n מול config.bands (שברים), כך שגבולות 59/60/84/85% מדויקים.
//  ב. ניחוש מהיר מחושב מחדש מ-rtMs מול config.rapid.rtMs (לא מהדגל השמור), ורק בתשובות שאינן "לא יודע/ת".
//  ג. "אותו מיקום": המיקום השכיח ב-pos מתוך התשובות שיש להן pos (בלי "לא יודע/ת") >= samePositionFrac, ולפחות
//     samePositionMinItems תשובות. משימה כזו נחשבת כולה כ"ניחוש מהיר" לצורך ביטחון התחום (כל תשובותיה).
//  ד. כלל העצירה: לפחות minItems פריטים והשגיאות האחרונות ברצף >= consecutiveErrors. "לא יודע/ת" הוא שגיאה.
//     MEM-DIGIT: שני הניסיונות של אותו אורך נכשלו.
//  ה. "הושלם" (ביטחון תחום): משימה שנעצרה לפי הכלל נחשבת שהושלמה במלואה (04 §0 I-6). אחרת הושלם = מספר התשובות
//     מתוך המתוכנן (stationPlan, כולל מסלול יסודות). תחום: סכום המושלם / סכום המתוכנן.
//  ו. מסלול יסודות: תחנה 4 = DEC-WORD בלבד, config.foundations.decWordItems פריטים. DEC-SIGHT ו-SPL-REC לא מתוכננים
//     ולכן תחום SPL מסומן not-planned (ולא נחשב "לא הושלם").
//  ז. חוזקות/אתגרים: בין תחומים עם נתונים ובטחון שאינו נמוך, לפחות relative.minDomains; חוזקה = pct >= ממוצע +
//     relative.marginPct ורמה "בדרך" או "שולט"; אתגר = pct <= ממוצע - marginPct ורמה שאינה "שולט".
//  ח. complete = כל 7 התחנות במצב done.
//  ט. בעיית שמע (ביקורת P2, M3): child.profile.audioCheck === 'fail', או דגל tech-issue בתחנה 0, מסמנים tech-issue ו-ביטחון נמוך
//     בכל תחום שיש בו משימה שתלויה בשמע (נגזר מהפריטים: prompt.speak או אפשרויות kind:'audio'). תחום בלי נתונים לא מקבל את הדגל.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};

  var BANDS = ['notYet', 'beginning', 'onTheWay', 'mastered'];
  var DOMAINS = ['LET', 'PA', 'HEB', 'DEC', 'SPL', 'VOC'];      // תחומים עם ציון (MEM תומך, בנפרד)
  var PERCENT = 100;
  var MEM_ID = /^MEM-DIGIT:(he|en|visual)-(\d+)-(\d+)$/;

  // ---------- תחנות (01 §3) ----------
  var STATION_DEFS = [
    { id: '0', domain: [], tasks: ['AUDIO-CHECK'] },
    { id: '1', domain: ['LET'], tasks: ['LET-NAME', 'LET-CASE', 'LET-SOUND'] },
    { id: '2', domain: ['PA'], tasks: ['PA-FIRST', 'PA-RHYME', 'PA-DEL'] },
    { id: '3', domain: ['HEB'], tasks: ['HEB-READ', 'HEB-FIRST'] },
    { id: '4', domain: ['DEC', 'SPL'], tasks: ['DEC-WORD', 'DEC-SIGHT', 'SPL-REC'] },
    { id: '5', domain: ['VOC'], tasks: ['VOC-WORD', 'VOC-PHRASE'] },
    { id: '6', domain: ['MEM'], tasks: ['MEM-DIGIT'] }
  ];

  function taskEntry(taskId) {
    var s = LT.items.SPEC[taskId];
    return { taskId: taskId, n: s.n, nOptions: s.nOptions, view: s.view, domain: s.domain };
  }
  function stationDef(stationId) {
    for (var i = 0; i < STATION_DEFS.length; i++) if (STATION_DEFS[i].id === String(stationId)) return STATION_DEFS[i];
    throw new Error('LT.assessment: unknown station ' + stationId);
  }

  var STATIONS = STATION_DEFS.map(function (d) {
    return { id: d.id, domain: d.domain.slice(), tasks: d.tasks.map(taskEntry) };
  });

  // תוכנית התחנה לילד. foundations:true מקצר את תחנה 4 (01 §3 שער אותיות; P2-7).
  function stationPlan(stationId, opts) {
    var d = stationDef(stationId);
    var foundations = !!(opts && opts.foundations);
    if (foundations && d.id === '4') {
      var e = taskEntry('DEC-WORD');
      e.n = Math.min(e.n, LT.config.foundations.decWordItems);
      return [e];
    }
    return d.tasks.map(taskEntry);
  }

  // התחנה הבאה לביצוע: הראשונה (0..6) שאינה done. null כשהכול הושלם.
  function nextStation(child) {
    var st = child && child.assessment && child.assessment.stations || {};
    for (var i = 0; i < STATION_DEFS.length; i++) {
      var s = st[STATION_DEFS[i].id];
      if (!s || s.status !== 'done') return STATION_DEFS[i].id;
    }
    return null;
  }

  // ---------- כלל עצירה ----------

  function parseMem(itemId) {
    var m = MEM_ID.exec(String(itemId));
    return m ? { mode: m[1], len: +m[2], trial: +m[3] } : null;
  }

  // MEM-DIGIT: נעצרים כשכל ניסיונות האורך האחרון (config.mem.trialsPerLen) נכשלו
  function memStop(rs) {
    var last = parseMem(rs[rs.length - 1].itemId);
    if (!last) return false;
    var atLen = rs.filter(function (r) { var p = parseMem(r.itemId); return p && p.len === last.len; });
    return atLen.length >= LT.config.mem.trialsPerLen && atLen.every(function (r) { return !r.correct; });
  }

  // taskResponses = תשובות המשימה בסדר שבו נענו. 4 טעויות רצופות אחרי 4 פריטים לפחות (config.stopRule).
  function shouldStop(taskResponses) {
    var rs = Array.isArray(taskResponses) ? taskResponses : [];
    if (!rs.length) return false;
    if (rs[rs.length - 1].taskId === 'MEM-DIGIT') return memStop(rs);
    var rule = LT.config.stopRule;
    if (rs.length < rule.minItems) return false;
    var run = 0;
    for (var i = rs.length - 1; i >= 0 && !rs[i].correct; i--) run++;
    return run >= rule.consecutiveErrors;
  }

  // ---------- ניקוד משימה ----------

  function isRapid(r) {
    if (r.dontKnow) return false;
    if (typeof r.rtMs === 'number' && isFinite(r.rtMs)) return r.rtMs < LT.config.rapid.rtMs;
    return r.rapid === true;
  }

  // nOptions: מספר (אותו ערך לכל הפריטים), פונקציה (itemId) -> מספר, או אובייקט itemId -> מספר
  function optionsLookup(nOptions) {
    if (typeof nOptions === 'function') return nOptions;
    if (nOptions && typeof nOptions === 'object') return function (id) { return nOptions[id]; };
    return function () { return nOptions; };
  }

  // מחזיר { k, n, pct (0..100), dontKnow, rapid, samePos, above, stopped }.
  // dontKnow ו-rapid הם ספירות; samePos בוליאני; above = מעל רמת ניחוש (בינומי חד-צדדי, config.alpha).
  function taskScore(responses, nOptions) {
    var rs = Array.isArray(responses) ? responses : [];
    var rc = LT.config.rapid;
    var k = 0, dk = 0, rapid = 0, posN = 0, posCount = {}, maxPos = 0;
    var lookup = optionsLookup(nOptions), byItem = {};
    rs.forEach(function (r) {
      if (r.correct) k++;
      if (r.dontKnow) dk++;
      else {
        if (isRapid(r)) rapid++;
        if (typeof r.pos === 'number') {
          posN++;
          posCount[r.pos] = (posCount[r.pos] || 0) + 1;
          if (posCount[r.pos] > maxPos) maxPos = posCount[r.pos];
        }
      }
      byItem[r.itemId] = lookup(r.itemId);
    });
    var n = rs.length;
    var samePos = posN >= rc.samePositionMinItems && maxPos / posN >= rc.samePositionFrac;
    var above = n > 0 && LT.stats.aboveChance(rs, byItem).above;
    return {
      k: k, n: n, pct: n ? PERCENT * k / n : 0,
      dontKnow: dk, rapid: rapid, samePos: samePos, above: above, stopped: shouldStop(rs)
    };
  }

  // score = { k, n, above } (או { pct, above }). לא מעל ניחוש -> notYet; אחרת לפי config.bands: מתחיל < 60% <= בדרך < 85% <= שולט.
  // בלי נתונים (n=0 ובלי pct) מוחזר null: אין רמה להצהיר עליה.
  function band(score) {
    if (!score) return null;
    var frac;
    if (score.n > 0) frac = score.k / score.n;
    else if (typeof score.pct === 'number') frac = score.pct / PERCENT;
    else return null;
    if (!score.above) return 'notYet';
    var b = LT.config.bands;
    if (frac < b.beginningMax) return 'beginning';
    if (frac < b.masteredMin) return 'onTheWay';
    return 'mastered';
  }

  // ---------- עזרי ילד ----------

  // מסיר כפילויות itemId (נשארת האחרונה). הגנה מפני שמירה כפולה; לא משנה את סדר המענה.
  function dedupe(rs) {
    var seen = {}, out = [];
    for (var i = rs.length - 1; i >= 0; i--) {
      var id = rs[i].itemId;
      if (typeof id === 'string') { if (seen[id]) continue; seen[id] = true; }
      out.push(rs[i]);
    }
    return out.reverse();
  }
  function mainResponses(child) {
    var a = child && child.assessment;
    var rs = a && Array.isArray(a.responses) ? a.responses : [];
    return dedupe(rs.filter(function (r) { return r && r.set !== 'parallel'; }));
  }
  function groupByTask(rs) {
    var g = {};
    rs.forEach(function (r) { (g[r.taskId] = g[r.taskId] || []).push(r); });
    return g;
  }

  // שער אותיות (01 §3): LET-NAME + LET-SOUND יחד מתחת ל-config.letterGate.maxFrac -> מסלול יסודות.
  // pct = 0..100 מצטבר על שתי המשימות; null כשאין תשובות (השער לא ניתן להערכה, foundations:false).
  function letterGate(child) {
    var g = groupByTask(mainResponses(child)), k = 0, n = 0;
    ['LET-NAME', 'LET-SOUND'].forEach(function (t) {
      (g[t] || []).forEach(function (r) { n++; if (r.correct) k++; });
    });
    if (!n) return { foundations: false, pct: null };
    return { foundations: k / n < LT.config.letterGate.maxFrac, pct: PERCENT * k / n };
  }

  // האם הילד במסלול יסודות: ערך שמור (profile.foundations) גובר; אם null ותחנה 1 הושלמה - לפי השער
  function isFoundations(child) {
    var f = child && child.profile ? child.profile.foundations : null;
    if (f === true || f === false) return f;
    var s1 = child && child.assessment && child.assessment.stations && child.assessment.stations['1'];
    return s1 && s1.status === 'done' ? letterGate(child).foundations : false;
  }

  // ---------- פרופיל ----------

  // ציון מקובץ של קבוצת משימות (תחום, או החלק שלו שנבדק מחדש בסבב אימות)
  function scoreTasks(taskIds, byTask, planByTask) {
    var tasks = {}, K = 0, N = 0, planned = 0, completed = 0, rapidEff = 0, samePos = false, allRs = [], nOpt = {};
    taskIds.forEach(function (tid) {
      var plan = planByTask[tid], rs = byTask[tid] || [];
      var ts = taskScore(rs, plan.nOptions);
      ts.planned = plan.n;
      tasks[tid] = ts;
      K += ts.k; N += ts.n; planned += plan.n;
      completed += ts.stopped ? plan.n : Math.min(ts.n, plan.n);       // עצירה לפי הכלל = סיום תקין (I-6)
      rapidEff += ts.samePos ? ts.n - ts.dontKnow : ts.rapid;           // משימת "אותו מיקום": כל תשובותיה נחשבות ניחוש
      if (ts.samePos) samePos = true;
      rs.forEach(function (r) { nOpt[r.itemId] = plan.nOptions; allRs.push(r); });
    });
    var above = N > 0 && LT.stats.aboveChance(allRs, nOpt).above;     // Poisson-Binomial: אפשרויות שונות בין משימות (I-7)
    var sc = { tasks: tasks, k: K, n: N, planned: planned, completed: completed, rapidEff: rapidEff, samePos: samePos, above: above };
    sc.band = N > 0 ? band({ k: K, n: N, above: above }) : null;
    sc.pct = N > 0 ? PERCENT * K / N : null;
    return sc;
  }

  // דגלי ביטחון נמוך (01 §4): לא הושלם >= 75%, יותר מ-20% ניחושים מהירים, בעיה טכנית. דגלים: incomplete, rapid-many, tech-issue
  function lowFlags(sc, tech) {
    var f = [], dc = LT.config.domainConf, rc = LT.config.rapid;
    if (sc.planned > 0 && sc.completed / sc.planned < dc.minCompletedFrac) f.push('incomplete');
    if (sc.n > 0 && sc.rapidEff / sc.n > rc.domainLowFrac) f.push('rapid-many');
    if (tech) f.push('tech-issue');
    return f;
  }

  function bandIdx(b) { return BANDS.indexOf(b); }

  function hasTechFlag(st, id) { return !!(st[id] && Array.isArray(st[id].flags) && st[id].flags.indexOf('tech-issue') >= 0); }

  // תחומים שיש בהם משימה תלויה-שמע, לפי הפריטים עצמם (לא רשימה קשיחה): הקראה בהוראה או אפשרויות שמע. MEM אינו תחום עם ציון
  function audioDomains() {
    var out = {};
    Object.keys(LT.items.SPEC).forEach(function (t) {
      var d = LT.items.SPEC[t].domain;
      if (!d || d === 'MEM') return;
      var it = LT.items.build(t, { seed: 1, n: 1 })[0];
      if (it && (it.prompt.speak.length > 0 || it.options.some(function (o) { return o.kind === 'audio'; }))) out[d] = true;
    });
    return out;
  }

  // בעיה טכנית: דגל tech-issue בתחנה של התחום, או (לתחומי שמע) כישלון בדיקת השמע / דגל tech-issue בתחנה 0
  function techFlagged(child, code, audio) {
    var st = child.assessment && child.assessment.stations || {};
    var own = STATION_DEFS.some(function (d) { return d.domain.indexOf(code) >= 0 && hasTechFlag(st, d.id); });
    var audioFail = (child.profile && child.profile.audioCheck === 'fail') || hasTechFlag(st, '0');
    return own || (!!audio[code] && !!audioFail);
  }

  function memSummary(rs) {
    var mem = rs.filter(function (r) { return r.taskId === 'MEM-DIGIT'; });
    if (!mem.length) return { span: null, mode: null };
    var span = 0, mode = null;
    mem.forEach(function (r) {
      var p = parseMem(r.itemId);
      if (!p) return;
      if (mode === null) mode = p.mode;
      if (r.correct && p.len > span) { span = p.len; mode = p.mode; }
    });
    return { span: span, mode: mode };
  }

  // planByTask לפי מסלול הילד: { taskId: { n, nOptions, domain } } לכל המשימות המתוכננות
  function planByTask(foundations) {
    var out = {};
    STATION_DEFS.forEach(function (d) {
      stationPlan(d.id, { foundations: foundations }).forEach(function (e) { out[e.taskId] = e; });
    });
    return out;
  }

  function profile(child) {
    var foundations = isFoundations(child);
    var plan = planByTask(foundations);
    var rs = mainResponses(child);
    var byTask = groupByTask(rs);
    var verify = child && child.assessment && child.assessment.verify;
    var vByTask = verify && verify.doneAt != null && Array.isArray(verify.responses)
      ? groupByTask(dedupe(verify.responses)) : null;
    var domains = {}, rel = LT.config.relative, dc = LT.config.domainConf, audio = audioDomains();

    DOMAINS.forEach(function (code) {
      var taskIds = Object.keys(plan).filter(function (t) { return plan[t].domain === code; });
      var sc = scoreTasks(taskIds, byTask, plan);
      var flags = [];
      var d = { band: sc.band, k: sc.k, n: sc.n, pct: sc.pct, above: sc.above, confidence: 'low', flags: flags, tasks: sc.tasks, verify: null };

      if (!taskIds.length) { flags.push('not-planned'); domains[code] = d; return; }
      if (sc.n === 0) { flags.push('not-administered'); domains[code] = d; return; }

      var low = lowFlags(sc, techFlagged(child, code, audio));
      if (sc.samePos) flags.push('same-position');
      low.forEach(function (f) { flags.push(f); });
      d.confidence = low.length ? 'low' : 'medium';

      // סבב אימות (01 §4): אותה רמה (±verifyBandTolerance) בפריטים מקבילים, ושהסבב עצמו תקין -> "גבוהה יחסית"
      if (vByTask) {
        var vTasks = taskIds.filter(function (t) { return vByTask[t] && vByTask[t].length; });
        if (vTasks.length) {
          var vs = scoreTasks(vTasks, vByTask, plan);
          var ms = scoreTasks(vTasks, byTask, plan);       // אותן משימות בסבב הראשי: משווים תפוח לתפוח
          d.verify = { band: vs.band, k: vs.k, n: vs.n, pct: vs.pct };
          var vLow = lowFlags(vs, false);
          if (!vLow.length && d.confidence === 'medium' && vs.band && ms.band) {
            if (Math.abs(bandIdx(vs.band) - bandIdx(ms.band)) <= dc.verifyBandTolerance) d.confidence = 'high';
            else flags.push('verify-mismatch');
          }
        }
      }
      domains[code] = d;
    });

    // חוזקות ואתגרים: יחסית לילד עצמו
    var cand = DOMAINS.filter(function (c) { return domains[c].n > 0 && domains[c].band && domains[c].confidence !== 'low'; });
    var strengths = [], challenges = [];
    if (cand.length >= rel.minDomains) {
      var mean = cand.reduce(function (a, c) { return a + domains[c].pct; }, 0) / cand.length;
      strengths = cand.filter(function (c) {
        return domains[c].pct >= mean + rel.marginPct && (domains[c].band === 'onTheWay' || domains[c].band === 'mastered');
      }).sort(function (a, b) { return domains[b].pct - domains[a].pct; });
      challenges = cand.filter(function (c) {
        return domains[c].pct <= mean - rel.marginPct && domains[c].band !== 'mastered';
      }).sort(function (a, b) { return domains[a].pct - domains[b].pct; });
    }

    var st = child && child.assessment && child.assessment.stations || {};
    var complete = STATION_DEFS.every(function (d) { return st[d.id] && st[d.id].status === 'done'; });
    return { domains: domains, mem: memSummary(rs), strengths: strengths, challenges: challenges, complete: complete };
  }

  LT.assessment = {
    STATIONS: STATIONS,
    stationPlan: stationPlan,
    nextStation: nextStation,
    shouldStop: shouldStop,
    taskScore: taskScore,
    band: band,
    letterGate: letterGate,
    profile: profile
  };
})(typeof window !== 'undefined' ? window : globalThis);
