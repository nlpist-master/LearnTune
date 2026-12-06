// LearnTune – items: בניית פריטי תחנות 0–6 (04 §2.1, §4.2; 01 §3). שכבת engine טהורה:
// בלי DOM, בלי אחסון, בלי שעון ובלי אקראיות גלויה. אקראיות רק דרך LT.util.rng עם seed.
//
// עיקרון: אותו (taskId, seed, set, n, mode, exclude) -> בדיוק אותם פריטים, באותו סדר ובאותו מיקום תשובה.
// זה מה שמאפשר לילד לצאת באמצע משימה ולחזור לאותו פריט (04 §2.4 כלל ההמשכיות).
//
// מבנה: SPEC = טבלת המשימות (מספר פריטים, אפשרויות, תצוגה, תחום). BUILDERS = בונה לכל taskId.
// משימות מעבדה (T-*, D-DEC, PR-*) יתווספו ב-P3/P4 כרשומות נוספות ב-SPEC ו-BUILDERS (ב-pooled או בבונה מותאם).
// taskId לא מוכר -> שגיאה (אין כאן "שלדים" ריקים).
//
// מאגרים: "ראשי" ו"מקביל" הם נתוני התוכן (LT.data.*). במשימות האותיות והכתיב אין מאגר מקביל בקובצי התוכן,
// ולכן המנוע מגדיר אותו (חצאי אלפבית קבועים לאותיות; חלון אחר של מילות test לכתיב). ראו הערות בכל בונה.
//
// פריטי תרגול (04 §12): מאגרים ייעודיים LT.data.practice[taskId] (3 פריטים לכל משימה, set:'practice'), באותו מבנה כמו
// מאגר המשימה. לעולם לא נלקחים מהמאגר הראשי או המקביל. חריג מתועד: משימות האותיות (26 אותיות בלבד) מתרגלות על
// o/t/z מהחצי "main", ולכן ב-main הן עשויות לחזור גם בפריטי המדידה (בחצי "parallel" הן אינן מופיעות).
// MEM-DIGIT: אין מאגר תרגול; רצפים קצרים (config.mem.practiceLen) שנגזרים מה-seed.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};

  // ---------- מפרט המשימות (01 §3) ----------
  // n = מספר פריטי מדידה; nOptions = מספר אפשרויות (0 = הקלדה/ספרות); domain = תחום פרופיל (01 §2)
  var SPEC = {
    'AUDIO-CHECK': { n: 2,  nOptions: 3, view: 'pick',       domain: null },
    'LET-NAME':    { n: 12, nOptions: 4, view: 'pick',       domain: 'LET' },
    'LET-CASE':    { n: 8,  nOptions: 4, view: 'pick',       domain: 'LET' },
    'LET-SOUND':   { n: 12, nOptions: 4, view: 'pick',       domain: 'LET' },
    'PA-FIRST':    { n: 8,  nOptions: 3, view: 'pick-audio', domain: 'PA' },
    'PA-RHYME':    { n: 8,  nOptions: 3, view: 'pick-audio', domain: 'PA' },
    'PA-DEL':      { n: 8,  nOptions: 3, view: 'pick-audio', domain: 'PA' },
    'HEB-READ':    { n: 12, nOptions: 3, view: 'pick',       domain: 'HEB' },
    'HEB-FIRST':   { n: 8,  nOptions: 3, view: 'pick',       domain: 'HEB' },
    'DEC-WORD':    { n: 16, nOptions: 3, view: 'pick-audio', domain: 'DEC' },
    'DEC-SIGHT':   { n: 6,  nOptions: 3, view: 'pick-audio', domain: 'DEC' },
    'SPL-REC':     { n: 12, nOptions: 3, view: 'pick',       domain: 'SPL' },
    'VOC-WORD':    { n: 16, nOptions: 4, view: 'pick',       domain: 'VOC' },
    'VOC-PHRASE':  { n: 8,  nOptions: 4, view: 'pick',       domain: 'VOC' },
    'MEM-DIGIT':   { nOptions: 0, view: 'digits', domain: 'MEM' }     // n נגזר מ-config.mem (getter למטה)
  };

  var MEM_MODES = ['he', 'en', 'visual'];
  var EN_DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

  function memLens() {
    var m = LT.config.mem;
    var hi = Math.min(m.maxLen, m.digits.length), out = [];
    for (var L = m.startLen; L <= hi; L++) out.push(L);
    return out;
  }
  Object.defineProperty(SPEC['MEM-DIGIT'], 'n', {
    enumerable: true,
    get: function () { return memLens().length * LT.config.mem.trialsPerLen; }
  });

  // ---------- הוראות בעברית (prompt.he) ----------
  // מוצגות תמיד ומוקראות בכפתור 🔊 (04 §2.1). בלי מילים באנגלית בתוך המשפט: המילה/האות מושמעת דרך prompt.speak
  // ומוצגת (כשצריך) דרך prompt.show, כדי שה-UI יעטוף אותה ב-lang="en".
  // {x} בהוראת PA-DEL מוחלף באות העברית של הצליל שמוסרים.
  var HE = {
    'AUDIO-CHECK': 'שמעו את המילה ובחרו את התמונה המתאימה',
    'LET-NAME': 'איזו אות שמעתם?',
    'LET-CASE': 'מצאו את האות הקטנה שמתאימה לאות הגדולה',
    'LET-SOUND': 'באיזו אות מתחילה המילה ששמעתם?',
    'PA-FIRST': 'איזו מילה מתחילה באותו צליל כמו המילה ששמעתם?',
    'PA-RHYME': 'איזו מילה מתחרזת עם המילה ששמעתם?',
    'PA-DEL': 'מה נשאר מהמילה ששמעתם, אחרי שמוציאים את הצליל {x}?',
    'HEB-READ': 'איזו מילה כתובה מתאימה לתמונה?',
    'HEB-FIRST': 'אמרו לעצמכם את שמות התמונות. איזו תמונה מתחילה באותו צליל?',
    'DEC-WORD': 'איך נקראת המילה הכתובה? האזינו ובחרו',
    'DEC-SIGHT': 'איך נקראת המילה הכתובה? האזינו ובחרו',
    'SPL-REC': 'איזה כתיב נכון למילה ששמעתם?',
    'VOC-WORD': 'איזו תמונה מתאימה למילה ששמעתם?',
    'VOC-PHRASE': 'איזו תמונה מתאימה למה ששמעתם?',
    'MEM-DIGIT': 'שמעו את המספרים והקלידו אותם לפי הסדר',
    'MEM-DIGIT:visual': 'הסתכלו על המספרים ואז הקלידו אותם לפי הסדר'
  };

  var NO_SHOW = { kind: 'none', value: '' };

  // ---------- עזרים ----------

  function checkSeed(seed) {
    if (typeof seed !== 'number' || !isFinite(seed)) throw new TypeError('LT.items: seed must be a finite number');
    return seed >>> 0;
  }
  function toSet(list) {
    var o = {};
    (Array.isArray(list) ? list : []).forEach(function (id) { o[id] = true; });
    return o;
  }

  function option(id, kind, value, lang, speakText) {
    var o = { id: id, kind: kind, value: value, lang: lang };
    if (speakText) o.speak = { text: speakText, lang: lang };
    return o;
  }

  // כשהמבקש ביקש פחות אפשרויות (opts.nOptions): משמיטים מסיחים אקראיים (לפי ה-rng), התשובה הנכונה נשארת
  function finalizeOptions(c, options, answerId) {
    var list = options, no = c.nOptions;
    if (typeof no === 'number' && no >= 2 && no < list.length) {
      var foils = LT.util.shuffle(list.filter(function (o) { return o.id !== answerId; }), c.rng).slice(0, no - 1);
      list = list.filter(function (o) { return o.id === answerId || foils.indexOf(o) >= 0; });
    }
    return LT.util.shuffle(list, c.rng);
  }

  // מרכיב פריט לפי 04 §2.1. מיקום התשובה הנכונה נקבע ע"י ערבוב האפשרויות עם ה-rng.
  function makeItem(c, key, f) {
    var opts = f.options && f.options.length ? finalizeOptions(c, f.options, f.answer) : [];
    return {
      id: c.taskId + ':' + (c.practice ? 'p-' : '') + key,
      taskId: c.taskId,
      view: f.view,
      prompt: { he: f.he, speak: f.speak || [], show: f.show || NO_SHOW },
      options: opts,
      answer: f.answer,
      nOptions: opts.length,
      mustHearAll: f.view === 'pick-audio',
      allowDontKnow: true,
      practice: c.practice,
      set: c.set,
      meta: f.meta || {}
    };
  }

  // בחירה מרובדת: מחלקים n פריטים בין קבוצות לפי גודלן היחסי (שיטת השארית הגדולה), כך שהרכב הפריטים נשמר גם כש-n קטן
  // מהמאגר (למשל DEC-WORD במסלול יסודות: 4 CVC + 2 CVCe + 2 digraph). הסדר הסופי מעורבב.
  function stratified(entries, n, groupOf, rng) {
    if (n >= entries.length) return LT.util.shuffle(entries, rng);
    var groups = [], idx = {};
    entries.forEach(function (e) {
      var g = String(groupOf(e));
      if (!(g in idx)) { idx[g] = groups.length; groups.push([]); }
      groups[idx[g]].push(e);
    });
    var total = entries.length;
    var quota = groups.map(function (g) { return Math.floor(n * g.length / total); });
    var given = quota.reduce(function (a, b) { return a + b; }, 0);
    var order = groups.map(function (g, i) { return { i: i, rem: n * g.length / total - quota[i] }; });
    order.sort(function (a, b) { return b.rem - a.rem || a.i - b.i; });
    for (var j = 0; given < n; j++, given++) quota[order[j % order.length].i]++;
    var picked = [];
    groups.forEach(function (g, i) { picked = picked.concat(LT.util.shuffle(g, rng).slice(0, quota[i])); });
    return LT.util.shuffle(picked, rng);
  }

  function byLevelAsc(list, levelOf) {     // מיון יציב: קל -> קשה (VOC: "בקושי עולה")
    return list.map(function (e, i) { return { e: e, i: i }; })
      .sort(function (a, b) { return levelOf(a.e) - levelOf(b.e) || a.i - b.i; })
      .map(function (x) { return x.e; });
  }

  function plainSelect(entries, c) { return LT.util.shuffle(entries, c.rng).slice(0, c.n); }

  // רשומות מאגר לפי set. set === 'practice': מאגר התרגול הייעודי של המשימה (באותו מבנה כמו המאגר)
  function recs(pool, taskId, set) {
    if (set === 'practice') return (LT.data.practice && LT.data.practice[taskId]) || [];
    return pool.filter(function (r) { return r.set === set; });
  }

  // בונה מבוסס מאגר. def: entries(set) -> [{key,...}] (set יכול להיות 'practice'); make(entry, c) -> שדות פריט;
  // select (אופציונלי; משמש גם לתרגול); keys(entry) -> מזהי exclude אפשריים (ברירת מחדל [key]).
  function pooled(def) {
    return function (c) {
      var entries, i;
      if (c.practice) entries = def.entries('practice');
      else {
        entries = def.entries(c.set).filter(function (e) {
          var ks = def.keys ? def.keys(e) : [e.key];
          for (i = 0; i < ks.length; i++) if (c.exclude[c.taskId + ':' + ks[i]]) return false;
          return true;
        });
      }
      return (def.select || plainSelect)(entries, c).map(function (e) { return makeItem(c, e.key, def.make(e, c)); });
    };
  }

  function speakEn(text) { return [{ text: text, lang: 'en' }]; }

  // ---------- אותיות (תחנה 1) ----------
  // אין מאגר מקביל בקובצי התוכן, ולכן מחלקים את 26 האותיות לשני חצאים קבועים וזרים (מקביל = החצי השני).
  // החלוקה קבועה (לא תלויה ב-seed) כדי שמפגש אימות בכל seed יקבל אותיות שונות מהמפגש הראשי.
  // האותיות ששמן שונה מהצליל (nameSoundDiffers) מחולקות שווה-בשווה, כך ששני החצאים כוללים כאלה.
  var halvesCache = null;
  function letterHalves() {
    var letters = LT.data.letters;
    if (halvesCache && halvesCache.src === letters) return halvesCache.h;
    var r = LT.util.rng(LT.util.hash('learntune:letter-halves'));
    var diff = LT.util.shuffle(letters.filter(function (l) { return l.nameSoundDiffers; }), r);
    var rest = LT.util.shuffle(letters.filter(function (l) { return !l.nameSoundDiffers; }), r);
    var dm = Math.ceil(diff.length / 2), rm = Math.floor(rest.length / 2);
    var main = diff.slice(0, dm).concat(rest.slice(0, rm));
    var par = diff.slice(dm).concat(rest.slice(rm));
    function canon(list) { return list.sort(function (a, b) { return letters.indexOf(a) - letters.indexOf(b); }); }
    halvesCache = { src: letters, h: { main: canon(main), parallel: canon(par) } };
    return halvesCache.h;
  }
  function letterEntries(taskId, set, skipX) {
    var list = set === 'practice' ? recs(null, taskId, set) : letterHalves()[set];
    return list.filter(function (L) { return !(skipX && L.l === 'x'); }).map(function (L) { return { key: L.l, L: L }; });
  }

  // LET-NAME: 2/3 קטנות, 1/3 גדולות (01: 8 קטנות + 4 גדולות מתוך 12)
  function letNameSelect(entries, c) {
    var chosen = LT.util.shuffle(entries, c.rng).slice(0, c.n);
    var up = Math.round(chosen.length / 3);
    return chosen.map(function (e, i) { return { key: i < up ? e.L.upper : e.L.l, L: e.L, upper: i < up }; });
  }

  // אותיות שאפשר להתבלבל בינן בשאלת "באיזו אות מתחילה המילה": לא משמשות כמסיח זו לזו ב-LET-SOUND
  // (למשל cow /k/: לא מציעים k או q. sun: לא מציעים c). מסיח שהוא תשובה סבירה אחרת יהפוך פריט לבלתי הוגן.
  var SOUND_ALIKE = { c: 'ksq', s: 'c', k: 'cq', q: 'ck', j: 'g' };

  var BUILDERS = {};

  BUILDERS['LET-NAME'] = pooled({
    entries: function (set) { return letterEntries('LET-NAME', set, false); },
    keys: function (e) { return [e.L.l, e.L.upper]; },
    select: letNameSelect,
    make: function (e) {
      var L = e.L, up = !!e.upper;
      function f(ch) { return up ? ch.toUpperCase() : ch; }
      var ch = f(L.l);
      return {
        view: 'pick', he: HE['LET-NAME'],
        speak: speakEn(L.name),
        options: [ch].concat(L.confusers.map(f)).map(function (v) { return option(v, 'letter', v, 'en'); }),
        answer: ch, meta: { letter: L.l, upper: up }
      };
    }
  });

  BUILDERS['LET-CASE'] = pooled({
    entries: function (set) { return letterEntries('LET-CASE', set, false); },
    make: function (e) {
      var L = e.L;
      return {
        view: 'pick', he: HE['LET-CASE'],
        show: { kind: 'letter', value: L.upper, lang: 'en' },
        options: [L.l].concat(L.confusers).map(function (v) { return option(v, 'letter', v, 'en'); }),
        answer: L.l, meta: { letter: L.l }
      };
    }
  });

  // LET-SOUND: מילה + תמונה -> האות הפותחת. x לא משתתפת (מילת המפתח fox מתחילה ב-f; letters.js)
  BUILDERS['LET-SOUND'] = pooled({
    entries: function (set) { return letterEntries('LET-SOUND', set, true); },
    make: function (e, c) {
      var L = e.L, alike = SOUND_ALIKE[L.l] || '';
      var all = LT.data.letters.filter(function (x) { return x.l !== 'x' && x.l !== L.l && alike.indexOf(x.l) < 0; });
      var decoys = LT.util.pick(all, 3, c.rng);
      return {
        view: 'pick', he: HE['LET-SOUND'],
        speak: speakEn(L.keyword.w),
        show: { kind: 'emoji', value: L.keyword.emoji },
        options: [L.l].concat(decoys.map(function (x) { return x.l; })).map(function (v) { return option(v, 'letter', v, 'en'); }),
        answer: L.l, meta: { letter: L.l, word: L.keyword.w, nameSoundDiffers: L.nameSoundDiffers }
      };
    }
  });

  // ---------- מודעות פונולוגית (תחנה 2): שמע בלבד, 3 אפשרויות שמע ----------
  function paBuilder(taskId, type) {
    return pooled({
      entries: function (set) {
        return recs(LT.data.pa, taskId, set).filter(function (r) { return r.type === type; })
          .map(function (r) { return { key: r.id, r: r }; });
      },
      make: function (e, c) {
        var r = e.r;
        var f = {
          view: 'pick-audio', he: HE[c.taskId], speak: speakEn(r.target),
          options: r.options.map(function (w) { return option(w, 'audio', w, 'en', w); }),
          answer: r.answer, meta: { target: r.target, source: r.id }
        };
        if (type === 'del') {
          f.he = HE['PA-DEL'].replace('{x}', r.removeHe);
          f.show = { kind: 'hebrew', value: r.removeHe, lang: 'he' };
          f.meta.removeHe = r.removeHe;
        }
        return f;
      }
    });
  }
  BUILDERS['PA-FIRST'] = paBuilder('PA-FIRST', 'first');
  BUILDERS['PA-RHYME'] = paBuilder('PA-RHYME', 'rhyme');
  BUILDERS['PA-DEL'] = paBuilder('PA-DEL', 'del');

  // ---------- עברית (תחנה 3): מסיחי קריאה מוצגים בכתב בלבד ----------
  BUILDERS['HEB-READ'] = pooled({
    entries: function (set) {
      return recs(LT.data.hebrew.read, 'HEB-READ', set).map(function (r) { return { key: r.id, r: r }; });
    },
    make: function (e) {
      var r = e.r;
      return {
        view: 'pick', he: HE['HEB-READ'],
        show: { kind: 'emoji', value: r.emoji },
        options: [r.w].concat(r.foils).map(function (w) { return option(w, 'hebrew', w, 'he'); }),
        answer: r.w, meta: { word: r.w, source: r.id }
      };
    }
  });

  // HEB-FIRST: השמות העבריים של התמונות נשמרים ב-meta בלבד (הילד אומר אותם לעצמו; אין להציגם: זה היה הופך את המשימה לקריאה)
  BUILDERS['HEB-FIRST'] = pooled({
    entries: function (set) {
      return recs(LT.data.hebrew.first, 'HEB-FIRST', set).map(function (r) { return { key: r.id, r: r }; });
    },
    make: function (e) {
      var r = e.r;
      return {
        view: 'pick', he: HE['HEB-FIRST'],
        show: { kind: 'emoji', value: r.target },
        options: r.options.map(function (em) { return option(em, 'emoji', em, 'he'); }),
        answer: r.answer, meta: { targetHe: r.targetHe, optionsHe: r.optionsHe, source: r.id }
      };
    }
  });

  // ---------- פענוח וכתיב (תחנה 4) ----------
  function decBuilder(taskId, sight) {
    return pooled({
      entries: function (set) {
        return recs(LT.data.decoding, taskId, set).filter(function (r) { return (r.kind === 'sight') === sight; })
          .map(function (r) { return { key: r.id, r: r }; });
      },
      // DEC-WORD במסלול יסודות (n=8 מתוך 16): בחירה מרובדת לפי kind כדי לשמור על ההרכב (cvc/cvce/digraph)
      select: function (entries, c) { return stratified(entries, c.n, function (e) { return e.r.kind; }, c.rng); },
      make: function (e, c) {
        var r = e.r;
        return {
          view: 'pick-audio', he: HE[c.taskId],
          show: { kind: 'word', value: r.w, lang: 'en' },
          options: [r.w].concat(r.foils).map(function (w) { return option(w, 'audio', w, 'en', w); }),
          answer: r.w, meta: { word: r.w, kind: r.kind, source: r.id }
        };
      }
    });
  }
  BUILDERS['DEC-WORD'] = decBuilder('DEC-WORD', false);
  BUILDERS['DEC-SIGHT'] = decBuilder('DEC-SIGHT', true);

  // SPL-REC: שומעים מילה + תמונה, בוחרים כתיב מ-3 (המילה + 2 כתיבים שגויים מ-vocab.misspell).
  // אין מאגר מקביל ייעודי: ראשי = 12 המילים הראשונות ב-test, מקביל = 12 האחרונות. עם 24 מילים החלונות זרים
  // (אם יהיו פחות מ-2×n מילים הם יחפפו). תרגול: LT.data.practice['SPL-REC'].
  function splWindow(set) {
    if (set === 'practice') return recs(null, 'SPL-REC', set);
    var tests = LT.data.vocab.filter(function (v) { return v.set === 'test'; });
    var size = SPEC['SPL-REC'].n;
    return set === 'main' ? tests.slice(0, size) : tests.slice(Math.max(0, tests.length - size));
  }
  BUILDERS['SPL-REC'] = pooled({
    entries: function (set) { return splWindow(set).map(function (v) { return { key: v.w, v: v }; }); },
    make: function (e) {
      var v = e.v;
      return {
        view: 'pick', he: HE['SPL-REC'],
        speak: speakEn(v.w), show: { kind: 'emoji', value: v.emoji },
        options: [v.w].concat(v.misspell.slice(0, 2)).map(function (w) { return option(w, 'word', w, 'en'); }),
        answer: v.w, meta: { word: v.w }
      };
    }
  });

  // ---------- אוצר מילים והבנת הנשמע (תחנה 5) ----------
  // הסדר: קל -> קשה לפי level (01: "בקושי עולה"), ואקראי בתוך כל רמה. כך כלל העצירה חותך את הפריטים הקשים ביותר.
  function vocBuilder(taskId, type) {
    return pooled({
      entries: function (set) {
        return recs(LT.data.listening, taskId, set).filter(function (r) { return r.type === type; })
          .map(function (r) { return { key: r.id, r: r }; });
      },
      select: function (entries, c) {
        return byLevelAsc(stratified(entries, c.n, function (e) { return e.r.level; }, c.rng), function (e) { return e.r.level; });
      },
      make: function (e, c) {
        var r = e.r;
        return {
          view: 'pick', he: HE[c.taskId], speak: speakEn(r.text),
          options: r.options.map(function (em) { return option(em, 'emoji', em, 'en'); }),
          answer: r.options[r.answer], meta: { text: r.text, level: r.level, source: r.id }
        };
      }
    });
  }
  BUILDERS['VOC-WORD'] = vocBuilder('VOC-WORD', 'word');
  BUILDERS['VOC-PHRASE'] = vocBuilder('VOC-PHRASE', 'phrase');

  // ---------- בדיקת שמע (תחנה 0): מילה באנגלית ומילה בעברית ----------
  // יש מאגר יחיד (אין מקביל): set:'parallel' מחזיר את אותם פריטים (המשימה אינה נכללת בסבב אימות).
  // תרגול: LT.data.practice['AUDIO-CHECK'] (לפי הסדר, en ואז he); כל רשומה מכילה lang + text/options/answer.
  BUILDERS['AUDIO-CHECK'] = pooled({
    entries: function (set) {
      if (set === 'practice') {
        return recs(null, 'AUDIO-CHECK', set).map(function (a, i) { return { key: a.lang + '-' + (i + 1), lang: a.lang, a: a }; });
      }
      var ac = LT.data.audioCheck;
      return [{ key: 'en', lang: 'en', a: ac.en }, { key: 'he', lang: 'he', a: ac.he }];
    },
    select: function (entries, c) { return entries.slice(0, c.n); },
    make: function (e) {
      return {
        view: 'pick', he: HE['AUDIO-CHECK'],
        speak: [{ text: e.a.text, lang: e.lang }],
        options: e.a.options.map(function (em) { return option(em, 'emoji', em, 'en'); }),
        answer: e.a.answer, meta: { lang: e.lang, word: e.a.text }
      };
    }
  });

  // ---------- זיכרון ספרות (תחנה 6) ----------
  // כל אורך (startLen..maxLen) מקבל trialsPerLen ניסיונות (01: 2). הרצף של כל פריט נגזר מ-seed + set + אורך + ניסיון,
  // ולכן אינו תלוי ב-n או ב-mode. mode: 'he' (ברירת מחדל) / 'en' (אין קול עברי) / 'visual' (אין קול בכלל; מדד אחר).
  // מזהה הפריט כולל את ה-mode ("MEM-DIGIT:he-3-1") כדי שאפשר יהיה לשחזר מהתשובות באיזה מצב נמדד הילד.
  function memSequence(c, len, trial, prev) {
    var r = LT.util.rng(LT.util.subSeed(c.seed, 'MEM-DIGIT:' + (c.practice ? 'p:' : '') + c.set + ':' + len + ':' + trial));
    var mem = LT.config.mem, seq;
    for (var t = 0; t < mem.seqTries; t++) {
      seq = LT.util.pick(mem.digits, len, r);
      if (prev.indexOf(seq.join('')) >= 0) continue;
      if (!hasRun(seq, mem.runLen)) break;
    }
    return seq;
  }
  function hasRun(seq, runLen) {     // runLen ספרות רצופות עולות או יורדות (123 / 321)
    var up = 1, down = 1;
    for (var i = 1; i < seq.length; i++) {
      up = seq[i] === seq[i - 1] + 1 ? up + 1 : 1;
      down = seq[i] === seq[i - 1] - 1 ? down + 1 : 1;
      if (up >= runLen || down >= runLen) return true;
    }
    return false;
  }
  function memItem(c, mode, len, trial, seq) {
    var speak = [], show = NO_SHOW;
    if (mode === 'visual') show = { kind: 'digits', value: seq.join('') };
    else speak = seq.map(function (d) { return mode === 'en' ? { text: EN_DIGITS[d], lang: 'en' } : { text: LT.data.hebrew.digits[d], lang: 'he' }; });
    return makeItem(c, mode + '-' + len + '-' + trial, {
      view: 'digits', he: mode === 'visual' ? HE['MEM-DIGIT:visual'] : HE['MEM-DIGIT'],
      speak: speak, show: show, options: [], answer: seq.join(''),
      meta: { len: len, trial: trial, mode: mode }
    });
  }
  BUILDERS['MEM-DIGIT'] = function (c) {
    var mode = MEM_MODES.indexOf(c.mode) >= 0 ? c.mode : 'he';
    var cfg = LT.config.mem, out = [];
    var lens = c.practice ? [cfg.practiceLen] : memLens();
    lens.forEach(function (len) {
      var seen = [];
      for (var t = 1; t <= (c.practice ? c.n : cfg.trialsPerLen); t++) {
        var seq = memSequence(c, len, t, seen);
        seen.push(seq.join(''));
        out.push(memItem(c, mode, len, t, seq));
      }
    });
    if (c.exclude) out = out.filter(function (it) { return !c.exclude[it.id]; });
    return out.slice(0, c.n);
  };

  // ---------- API ----------

  function context(taskId, opts, practice) {
    opts = opts || {};
    var spec = SPEC[taskId];
    var seed = checkSeed(opts.seed);
    var set = opts.set === 'parallel' ? 'parallel' : 'main';
    var n = practice ? LT.config.practiceItems : (opts.n > 0 ? Math.floor(opts.n) : spec.n);
    return {
      taskId: taskId, seed: seed, set: set, n: n, practice: practice,
      nOptions: typeof opts.nOptions === 'number' ? opts.nOptions : undefined,
      exclude: toSet(opts.exclude), mode: opts.mode,
      rng: LT.util.rng(LT.util.subSeed(seed, taskId + ':' + (practice ? 'practice' : set)))
    };
  }

  // LT.items.build(taskId, { seed, set:'main'|'parallel', n, nOptions, exclude:[ids], mode })
  function build(taskId, opts) {
    if (!BUILDERS[taskId]) throw new Error('LT.items.build: unknown taskId ' + taskId);
    return BUILDERS[taskId](context(taskId, opts, false));
  }

  // LT.items.practice(taskId, { seed, set, mode }) -> config.practiceItems פריטים (practice:true) מ-LT.data.practice[taskId].
  // set משמש רק לתיוג Item.set (מפגש המדידה שהתרגול קודם לו); התוכן נבחר לפי seed בלבד.
  function practice(taskId, opts) {
    if (!BUILDERS[taskId]) throw new Error('LT.items.practice: unknown taskId ' + taskId);
    return BUILDERS[taskId](context(taskId, opts, true));
  }

  // T-RECALL (04 §4.2): מרחק עריכה 0 -> 1; 1 -> config.V.recallPartialCredit; אחרת 0. בלי הבדל רישיות ורווחים בקצוות.
  function scoreTyped(answer, typed) {
    var a = String(answer == null ? '' : answer).trim().toLowerCase();
    var t = String(typed == null ? '' : typed).trim().toLowerCase();
    if (!t) return 0;
    var d = LT.util.editDistance(a, t);
    if (d === 0) return 1;
    return d === 1 ? LT.config.V.recallPartialCredit : 0;
  }

  LT.items = { build: build, practice: practice, scoreTyped: scoreTyped, SPEC: SPEC };
})(typeof window !== 'undefined' ? window : globalThis);
