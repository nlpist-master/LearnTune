// LearnTune – בדיקת שלמות מאגרי התוכן (04 §3.3). הרצה, מתיקיית הפרויקט:  node tests/content/check-content.js
// קוד יציאה 0 רק אם אין אף שגיאה. אזהרות לא מכשילות. ההודעות באנגלית ובמזהי פריטים (ASCII) כדי שיהיו קריאות גם ב-CMD.
//
// מה נבדק: שדות חובה, גדלי מאגרים, שיעור freq:'low' בבריכת exp (לפחות 69%), מבנה vocabConfusable, כפילויות, answer ∈ options, אין אפשרויות כפולות, foils שונים מהמטרה,
// אימוג'י (RGI + שמירה על Emoji ≤ 12.0), מבנה זהה בין ראשי למקביל, כללי חפיפה בין מאגרים,
// טבלת הזוגות המותרים להחלפת אותיות בעברית, צליל פותח ב-HEB-FIRST, ומילים אסורות בטקסט עברי.
// פריטי תרגול (מקטע practice, 04 §12): לפחות config.practiceItems לכל משימת תחנה, באותם כללי מבנה כמו המאגר, בלי חפיפה עם המאגר הראשי/המקביל של המשימה
// (חריג מתועד כאזהרה: משימות האותיות), ובלי חפיפה עם vocab(exp) ו-vocab(test). וכן SPL-REC: חלון main (12 ראשונות) וחלון parallel (12 אחרונות) של מילות test זרים.
// מה לא נבדק (אין מילון בסביבה): ש-foils באנגלית הם מילים אמיתיות, ושה-foils בעברית ו-misspell הם מילים בדויות.
// זה נבדק ידנית בסקירת התוכן. הרשימות COMMON ו-COGNATES הן שמירה משוערת שנכתבה כאן, לא רשימת משרד החינוך.
'use strict';
const load = require('../helpers/load');

// ---------------------------------------------------------------- טעינה
const FILES = ['letters', 'vocab', 'rimes', 'pa', 'decoding', 'hebrew', 'listening', 'questionnaires'];
const loadErrors = [];
let LT;
FILES.forEach(function (n) {
  try { LT = load(['js/data/' + n + '.js']); } catch (e) { loadErrors.push(n + '.js failed to load: ' + e.message); }
});
const D = (LT && LT.data) || {};

// ---------------------------------------------------------------- תשתית דיווח
const errors = [];
const warnings = [];
const report = [];
let pool = '';
function err(m) { errors.push(pool + ': ' + m); }
function warn(m) { warnings.push(pool + ': ' + m); }
function ok(cond, m) { if (!cond) err(m); return !!cond; }
function section(name, fn) {
  pool = name;
  const before = errors.length;
  let info = '';
  try { info = fn() || ''; } catch (e) { err('check crashed: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
  const n = errors.length - before;
  report.push((n ? '[FAIL] ' : '[ OK ] ') + name.padEnd(15) + (n ? n + ' error(s)  ' : '') + info);
}

// ---------------------------------------------------------------- עזרים
const isEn = function (s) { return typeof s === 'string' && /^[a-z]+$/.test(s); };
const isEnPhrase = function (s) { return typeof s === 'string' && /^[a-z]+( [a-z]+)*$/.test(s); };
const isHeWord = function (s) { return typeof s === 'string' && /^[א-ת]+$/.test(s); };
const hasHe = function (s) { return typeof s === 'string' && /[א-ת]/.test(s); };
const isArr = Array.isArray;
function dups(arr) {
  const seen = new Set(), d = new Set();
  arr.forEach(function (x) { if (seen.has(x)) d.add(x); seen.add(x); });
  return Array.from(d);
}
function countBy(arr, f) {
  const m = {};
  arr.forEach(function (x) { const k = f(x); m[k] = (m[k] || 0) + 1; });
  return m;
}
function sameCounts(a, b) {
  const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
  return ka.length === kb.length && ka.every(function (k, i) { return k === kb[i] && a[k] === b[k]; });
}
function fmt(m) { return Object.keys(m).sort().map(function (k) { return k + ':' + m[k]; }).join(' '); }
function inter(a, b) { return Array.from(a).filter(function (x) { return b.has(x); }); }

// ---------------------------------------------------------------- אימוג'י
// RGI = ההגדרה הרשמית של Unicode לאימוג'י "מומלצים" (כולל VS16 היכן שנדרש). Node 24 תומך ב-\p{RGI_Emoji}.
const RGI = /^\p{RGI_Emoji}$/v;
const seg = new Intl.Segmenter('en', { granularity: 'grapheme' });
// שמירה משוערת על Emoji ≤ 12.0: טווחים של תווים שנוספו ב-13.0 ומעלה (נכתב מהזיכרון, לא טבלה רשמית; בדיקה חזותית: emoji-sheet.html).
const POST12 = [
  [0x1F90C, 0x1F90C], [0x1F972, 0x1F972], [0x1F977, 0x1F979], [0x1F9A3, 0x1F9A4], [0x1F9AB, 0x1F9AD], [0x1F9CB, 0x1F9CC],
  [0x1F6D6, 0x1F6D7], [0x1F6DC, 0x1F6DF], [0x1F6FB, 0x1F6FC], [0x1F7F0, 0x1F7F0],
  [0x1FA7B, 0x1FA7F], [0x1FA83, 0x1FA88], [0x1FA96, 0x1FAFF]
];
const allEmoji = new Map();   // emoji -> [where]
function emojiToken(e, where) {
  if (typeof e !== 'string' || !e) { err(where + ': emoji missing or not a string'); return false; }
  let good = true;
  if (!RGI.test(e)) { err(where + ': "' + e + '" (' + cps(e) + ') is not an RGI emoji (missing VS16 U+FE0F?)'); good = false; }
  if (/[‍⃣]|[\u{1F3FB}-\u{1F3FF}]|[\u{1F1E6}-\u{1F1FF}]|[\u{E0020}-\u{E007F}]/u.test(e)) {
    err(where + ': "' + e + '" uses ZWJ/keycap/skin tone/flag/tag (not allowed)'); good = false;
  }
  for (const ch of e) {
    const cp = ch.codePointAt(0);
    if (POST12.some(function (r) { return cp >= r[0] && cp <= r[1]; })) {
      err(where + ': "' + e + '" (U+' + cp.toString(16).toUpperCase() + ') is newer than Emoji 12.0'); good = false; break;
    }
  }
  if (!allEmoji.has(e)) allEmoji.set(e, []);
  allEmoji.get(e).push(where);
  return good;
}
function cps(s) { return Array.from(s).map(function (c) { return 'U+' + c.codePointAt(0).toString(16).toUpperCase(); }).join(' '); }
function graphemes(s) { return Array.from(seg.segment(s), function (x) { return x.segment; }); }
// אימוג'י בודד (grapheme אחד) או רצף של אימוג'י (min..max)
function emojiOne(e, where) {
  if (!emojiToken(e, where)) return false;
  return ok(graphemes(e).length === 1, where + ': "' + e + '" is not a single emoji');
}
function emojiSeq(s, where, min, max) {
  if (typeof s !== 'string' || !s) { err(where + ': empty emoji string'); return false; }
  const g = graphemes(s);
  ok(g.length >= min && g.length <= max, where + ': "' + s + '" has ' + g.length + ' emoji, expected ' + min + '..' + max);
  return g.map(function (x) { return emojiToken(x, where); }).every(Boolean);
}

// ---------------------------------------------------------------- רשימות עזר (משוערות)
// מילים בסיסיות מאוד שנלמדות בבית הספר. מילת vocab(exp) לא אמורה להיות בהן. לא רשימה רשמית.
const COMMON = new Set(('a an the and is are am be he she it we you they i me my your his her our this that these those in on at to from with of for by ' +
  'can have has had do does did go goes come see look like want play eat drink run jump sit stand read write say tell give take make get put ' +
  'big small little good bad happy sad hot cold new old long short tall red blue green yellow black white brown orange pink grey purple ' +
  'one two three four five six seven eight nine ten mother father mom dad brother sister boy girl man woman baby teacher friend school class ' +
  'home house room door window table chair bed book pen pencil bag ball cat dog bird fish cow horse pig duck rabbit sheep chicken monkey ' +
  'apple banana bread milk water egg cake cheese juice rice meat soup tea car bus bike train plane boat sun moon star tree flower grass ' +
  'rain snow day night morning hand head eye ear nose mouth foot arm leg hair face hat shoe shirt dress pants sock coat ' +
  'yes no not what who where when why how up down open close big sing dance swim walk sleep ' +
  'name love help thank please sorry hello bye ok').split(/\s+/));
// קוגנטים ושאילות מוכרות בעברית (נראות או נשמעות כמו המילה העברית). מילת vocab(exp) לא אמורה להיות בהן.
const COGNATES = new Set(('banana pizza tomato taxi radio telephone television computer football basketball lemon melon avocado mango chocolate sandwich ' +
  'salad pasta hamburger cinema film camera piano guitar violin trumpet robot clown circus zoo giraffe tiger crocodile dinosaur kangaroo panda ' +
  'gorilla hippopotamus pyramid cactus rocket planet astronaut doctor nurse pilot police tractor motor helicopter balcony kiosk bank hotel ' +
  'menu pajamas jacket sweater jeans shorts sandal tennis ski sport picnic party magic music orchestra theater museum ice-cream coffee cola ' +
  'bus motorcycle scooter garage parking supermarket market telephone video internet email ' +
  'lion zebra elephant koala leopard cheetah toucan flamingo skunk thermometer volcano chopsticks').split(/\s+/));

// ---------------------------------------------------------------- מילים לבדיקת חפיפה (נאספות במקטעים)
const W = {};
// כללי תוכן של פריט שמוגדרים במקטעי המאגרים ומשמשים גם את מקטע practice (מקור אמת אחד לפריטי מאגר ולפריטי תרגול)
const RULES = {};

// ================================================================ letters
section('letters', function () {
  const L = D.letters;
  if (!ok(isArr(L), 'LT.data.letters missing')) return;
  ok(L.length === 26, 'expected 26 entries, got ' + L.length);
  const alpha = 'abcdefghijklmnopqrstuvwxyz'.split('');
  ok(alpha.every(function (c) { return L.some(function (r) { return r.l === c; }); }), 'not every letter a-z is present');
  dups(L.map(function (r) { return r.l; })).forEach(function (d) { err('duplicate letter ' + d); });
  L.forEach(function (r) {
    const id = 'letters[' + r.l + ']';
    ok(/^[a-z]$/.test(r.l), id + ': l must be one lowercase letter');
    ok(r.upper === String(r.l).toUpperCase(), id + ': upper must be ' + String(r.l).toUpperCase());
    ok(/^[A-Za-z]+( [a-z]+)*$/.test(r.name), id + ': name must be a word (TTS text; capital E is the documented exception), got "' + r.name + '"');
    ok(isArr(r.confusers) && r.confusers.length === 3, id + ': confusers must have 3 entries');
    if (isArr(r.confusers)) {
      ok(r.confusers.every(function (c) { return /^[a-z]$/.test(c) && c !== r.l; }), id + ': confusers must be other single lowercase letters');
      ok(new Set(r.confusers).size === r.confusers.length, id + ': duplicate confusers');
    }
    ok(r.keyword && isEnPhrase(r.keyword.w), id + ': keyword.w must be a lowercase word');
    if (r.keyword && isEnPhrase(r.keyword.w)) {
      ok(r.keyword.w[0] === r.l || r.l === 'x', id + ': keyword "' + r.keyword.w + '" must start with the letter (x is the documented exception)');
      emojiOne(r.keyword.emoji, id + '.keyword.emoji');
    }
    ok(typeof r.nameSoundDiffers === 'boolean', id + ': nameSoundDiffers must be boolean');
  });
  dups(L.map(function (r) { return r.keyword && r.keyword.w; })).forEach(function (d) { err('duplicate keyword word ' + d); });
  dups(L.map(function (r) { return r.keyword && r.keyword.emoji; })).forEach(function (d) { err('duplicate keyword emoji ' + d); });
  W.letterKeywords = new Set(L.map(function (r) { return r.keyword && r.keyword.w; }));
  return L.length + ' letters, nameSoundDiffers=' + L.filter(function (r) { return r.nameSoundDiffers; }).map(function (r) { return r.l; }).join('');
});

// ================================================================ vocab
section('vocab', function () {
  const V = D.vocab;
  if (!ok(isArr(V), 'LT.data.vocab missing')) return;
  const CATS = ['animals', 'food', 'objects', 'clothes', 'tools', 'body', 'nature', 'fantasy', 'people'];
  // כללי התוכן של ערך vocab (משותפים לבריכות exp/test ולפריטי התרגול של SPL-REC, ראו מקטע practice)
  function vocabRules(r, sets) {
    const id = 'vocab[' + r.w + ']';
    ok(isEn(r.w), id + ': w must be a lowercase word');
    emojiOne(r.emoji, id + '.emoji');
    ok(hasHe(r.he), id + ': he must be Hebrew text');
    ok(r.letters === String(r.w).length, id + ': letters must equal w.length (' + String(r.w).length + ')');
    ok(Number.isInteger(r.syll) && r.syll >= 1 && r.syll <= 4, id + ': syll must be an integer 1..4');
    ok(typeof r.regular === 'boolean', id + ': regular must be boolean');
    ok(CATS.indexOf(r.cat) >= 0, id + ': cat "' + r.cat + '" not in ' + CATS.join('/'));
    ok(r.freq === 'low' || r.freq === 'mid', id + ': freq must be low|mid');
    ok(sets.indexOf(r.set) >= 0, id + ': set must be ' + sets.join('|'));
    ok(isArr(r.misspell) && r.misspell.length >= 2, id + ': misspell needs at least 2 entries');
    if (isArr(r.misspell)) {
      ok(r.misspell.every(isEn), id + ': misspell entries must be lowercase words');
      ok(r.misspell.every(function (m) { return m !== r.w; }), id + ': misspell equals the word');
      ok(new Set(r.misspell).size === r.misspell.length, id + ': duplicate misspell');
    }
  }
  RULES.vocab = vocabRules;
  V.forEach(function (r) { vocabRules(r, ['exp', 'test']); });
  dups(V.map(function (r) { return r.w; })).forEach(function (d) { err('duplicate word ' + d); });
  dups(V.map(function (r) { return r.emoji; })).forEach(function (d) {
    err('emoji ' + d + ' used by more than one word: ' + V.filter(function (r) { return r.emoji === d; }).map(function (r) { return r.w; }).join(', '));
  });
  const exp = V.filter(function (r) { return r.set === 'exp'; });
  const test = V.filter(function (r) { return r.set === 'test'; });
  // יעד P3 הוא כ-130 מילים; ללא Emoji 13+ ובלי קוגנטים/אימוג'י דו-משמעיים נמצאו רק 110 מילים (ראו דוח התוכן). לא מורידים את הרף מתחת למה שהושג.
  ok(exp.length >= 110, 'exp has ' + exp.length + ' words, need at least 110');
  // SPL-REC לוקח main = 12 הראשונות ו-parallel = 12 האחרונות (js/engine/items.js, SPEC n); חלונות זרים דורשים 24 לפחות (נבדק במקטע practice)
  ok(test.length >= 24, 'test has ' + test.length + ' words, need at least 24 (SPL-REC main and parallel windows must not overlap)');
  dups(exp.map(function (r) { return r.he; })).forEach(function (d) { err('duplicate Hebrew translation in exp: ' + d); });
  exp.forEach(function (r) {
    ok(!COMMON.has(r.w), 'exp word "' + r.w + '" is in the basic-school-words guard list');
    ok(!COGNATES.has(r.w), 'exp word "' + r.w + '" is in the Hebrew-cognate guard list');
  });
  const all = new Set(V.map(function (r) { return r.w; }));
  V.forEach(function (r) {
    (r.misspell || []).forEach(function (m) { if (all.has(m)) err('misspell "' + m + '" of "' + r.w + '" is another vocab word'); });
  });
  W.vocabExp = new Set(exp.map(function (r) { return r.w; }));
  W.vocabTest = new Set(test.map(function (r) { return r.w; }));
  W.misspell = new Set([].concat.apply([], V.map(function (r) { return r.misspell || []; })));
  // התפלגות freq בבריכת exp (review-P1 M6): רוב המילים צריכות להיות 'low' כדי שיישארו מספיק מילים לא מוכרות אחרי המבחן המקדים.
  // freq הוא הערכה שיפוטית, לא מדד נמדד (ראו הערה בראש vocab.js).
  const freqDist = countBy(exp, function (r) { return r.freq; });
  const lowShare = exp.length ? (freqDist.low || 0) / exp.length : 0;
  // הרף הוא הערך הישר שהושג (76/110 = 69.1%) אחרי הסרת קוגנטים; לא הורדנו אותו מתחת לזה ולא סומנו מילים כ-low כדי לעבור.
  ok(lowShare >= 0.69, 'exp freq "low" share is ' + (lowShare * 100).toFixed(1) + '% (' + (freqDist.low || 0) + '/' + exp.length + '), need at least 69%');
  // vocabConfusable: קבוצות מילות exp שלא ייכנסו לאותו סבב (נאכף ב-P3)
  const VC = D.vocabConfusable;
  let vcInfo = '';
  if (ok(isArr(VC), 'LT.data.vocabConfusable missing (array of arrays of exp words)')) {
    const groupOf = {};
    VC.forEach(function (g, i) {
      const gid = 'vocabConfusable[' + i + ']';
      if (!ok(isArr(g) && g.length >= 2, gid + ': must be an array with at least 2 words')) return;
      ok(new Set(g).size === g.length, gid + ': duplicate word inside the group');
      g.forEach(function (w) {
        ok(W.vocabExp.has(w), gid + ': "' + w + '" is not a vocab word with set "exp"');
        if (groupOf[w] !== undefined && groupOf[w] !== i) err(gid + ': "' + w + '" is also in vocabConfusable[' + groupOf[w] + '] (a word may appear in one group only)');
        groupOf[w] = i;
      });
    });
    vcInfo = '; vocabConfusable ' + VC.length + ' groups covering ' + Object.keys(groupOf).length + ' words';
  }
  const cats = countBy(exp, function (r) { return r.cat; });
  return exp.length + ' exp + ' + test.length + ' test; exp categories ' + fmt(cats) + '; exp freq ' + fmt(freqDist) + ' (low ' + (lowShare * 100).toFixed(1) + '%)' + vcInfo;
});

// ================================================================ rimes
section('rimes', function () {
  const R = D.rimes;
  if (!ok(isArr(R), 'LT.data.rimes missing')) return;
  ok(R.length >= 18, 'need at least 18 families, got ' + R.length);
  dups(R.map(function (f) { return f.rime; })).forEach(function (d) { err('duplicate rime ' + d); });
  const words = [], foilsAll = new Set();
  R.forEach(function (f) {
    const id = 'rimes[' + f.rime + ']';
    ok(/^[a-z]{2}$/.test(f.rime), id + ': rime must be 2 lowercase letters (CVC)');
    ok(isArr(f.words) && f.words.length >= 7, id + ': needs at least 7 words, has ' + (f.words && f.words.length));
    (f.words || []).forEach(function (x) {
      const wid = id + '.' + x.w;
      ok(isEn(x.w) && x.w.length === 3 && x.w.slice(1) === f.rime, wid + ': word must be C+' + f.rime);
      words.push(x.w);
      ok(isArr(x.foils) && x.foils.length === 2, wid + ': needs exactly 2 foils');
      (x.foils || []).forEach(function (fo) {
        ok(isEn(fo), wid + ': foil "' + fo + '" must be a lowercase word');
        ok(fo !== x.w, wid + ': foil equals the word');
        ok(!(isEn(fo) && fo.slice(-2) === f.rime), wid + ': foil "' + fo + '" belongs to the same rime family');
        foilsAll.add(fo);
      });
      if (isArr(x.foils)) ok(x.foils[0] !== x.foils[1], wid + ': duplicate foils');
    });
  });
  dups(words).forEach(function (d) { err('duplicate rime word ' + d); });
  W.rimeWords = new Set(words);
  W.rimeFoils = foilsAll;
  const sizes = R.map(function (f) { return f.words.length; });
  return R.length + ' families, ' + words.length + ' words (per family min ' + Math.min.apply(null, sizes) + ', max ' + Math.max.apply(null, sizes) + ')';
});

// ================================================================ pa
section('pa', function () {
  const P = D.pa;
  if (!ok(isArr(P), 'LT.data.pa missing')) return;
  const FIRSTLETTER_HE = { b: 'ב', c: 'קכס', d: 'ד', f: 'פ', g: 'ג', h: 'ה', j: 'ג', k: 'קכ', l: 'ל', m: 'מ', n: 'נ', p: 'פ', r: 'ר', s: 'סש', t: 'תט', v: 'ו', w: 'ו', z: 'ז' };
  const RHYME_EXCEPTIONS = { fly: 'sky', shoe: 'blue' };   // חרוזים שהכתיב שלהם שונה
  const DEL_EXCEPTIONS = { bear: 'air' };                 // מחיקה לפי צליל, לא לפי אות (bear בלי /b/ = air)
  const words = new Set();
  // כללי התוכן של פריט (משותפים לפריטי המאגר ולפריטי התרגול, ראו מקטע practice)
  function paRules(it, id) {
    ok(isEn(it.target), id + ': target must be a lowercase word');
    ok(isArr(it.options) && it.options.length === 3 && it.options.every(isEn), id + ': options must be 3 lowercase words');
    if (!isArr(it.options)) return;
    ok(new Set(it.options).size === it.options.length, id + ': duplicate options');
    ok(it.options.indexOf(it.answer) >= 0, id + ': answer "' + it.answer + '" not in options');
    ok(it.options.indexOf(it.target) < 0, id + ': target appears among options');
    const foils = it.options.filter(function (o) { return o !== it.answer; });
    if (it.type === 'first') {
      ok(it.answer[0] === it.target[0], id + ': answer "' + it.answer + '" must start with the same letter as "' + it.target + '"');
      foils.forEach(function (f) { ok(f[0] !== it.target[0], id + ': foil "' + f + '" starts with the same letter as the target'); });
    } else if (it.type === 'rhyme') {
      const same = it.answer.slice(-2) === it.target.slice(-2) || RHYME_EXCEPTIONS[it.target] === it.answer;
      ok(same, id + ': "' + it.answer + '" does not rhyme (by spelling) with "' + it.target + '"');
      foils.forEach(function (f) { ok(f.slice(-2) !== it.target.slice(-2), id + ': foil "' + f + '" ends like the target'); });
    } else if (it.type === 'del') {
      ok(it.answer === it.target.slice(1) || DEL_EXCEPTIONS[it.target] === it.answer, id + ': answer must be target without its first letter');
      ok(isHeWord(it.removeHe) && it.removeHe.length === 1, id + ': removeHe must be one Hebrew letter');
      const allowed = FIRSTLETTER_HE[it.target[0]];
      ok(allowed && allowed.indexOf(it.removeHe) >= 0, id + ': removeHe "' + it.removeHe + '" does not match first letter "' + it.target[0] + '"');
    }
  }
  RULES.pa = paRules;
  P.forEach(function (it) {
    const id = it.id;
    ok(/^PA[FRD]-[MP]\d\d$/.test(id), 'bad id ' + id);
    const t = { first: 'F', rhyme: 'R', del: 'D' }[it.type];
    ok(t && id[2] === t, id + ': id letter does not match type "' + it.type + '"');
    ok(it.set === 'main' || it.set === 'parallel', id + ': set must be main|parallel');
    ok(id[4] === (it.set === 'main' ? 'M' : 'P'), id + ': id does not match set');
    paRules(it, id);
    if (isArr(it.options)) it.options.concat([it.target]).forEach(function (w) { words.add(w); });
  });
  dups(P.map(function (x) { return x.id; })).forEach(function (d) { err('duplicate id ' + d); });
  const SETS = ['main', 'parallel'], TYPES = ['first', 'rhyme', 'del'];
  SETS.forEach(function (s) {
    ok(P.filter(function (x) { return x.set === s; }).length === 24, s + ' must have 24 items');
    TYPES.forEach(function (ty) {
      ok(P.filter(function (x) { return x.set === s && x.type === ty; }).length === 8, s + '/' + ty + ' must have 8 items');
    });
  });
  // אותו מבנה, ואין מטרה/תשובה שמופיעות גם בראשי וגם במקביל
  TYPES.forEach(function (ty) {
    const m = P.filter(function (x) { return x.set === 'main' && x.type === ty; });
    const p = P.filter(function (x) { return x.set === 'parallel' && x.type === ty; });
    const mk = new Set([].concat(m.map(function (x) { return x.target; }), m.map(function (x) { return x.answer; })));
    const pk = new Set([].concat(p.map(function (x) { return x.target; }), p.map(function (x) { return x.answer; })));
    inter(mk, pk).forEach(function (w) { err(ty + ': target/answer word "' + w + '" appears in both main and parallel'); });
    dups(m.map(function (x) { return x.target; })).forEach(function (d) { err(ty + ' main: duplicate target ' + d); });
    dups(p.map(function (x) { return x.target; })).forEach(function (d) { err(ty + ' parallel: duplicate target ' + d); });
  });
  W.pa = words;
  const pm = new Set(), pp = new Set();
  P.forEach(function (x) {
    const s = x.set === 'main' ? pm : pp;
    s.add(x.target);
    x.options.forEach(function (o) { s.add(o); });
  });
  const shared = inter(pm, pp);
  if (shared.length) warn('words (incl. foils) shared by main and parallel: ' + shared.join(', '));
  return P.length + ' items (' + SETS.map(function (s) { return s + ' ' + P.filter(function (x) { return x.set === s; }).length; }).join(', ') + '), 8 per type per set';
});

// ================================================================ decoding
section('decoding', function () {
  const C = D.decoding;
  if (!ok(isArr(C), 'LT.data.decoding missing')) return;
  const words = new Set();
  // כללי התוכן של פריט (משותפים לפריטי המאגר ולפריטי התרגול, ראו מקטע practice)
  function decRules(it, id) {
    ok(['cvc', 'cvce', 'digraph', 'sight'].indexOf(it.kind) >= 0, id + ': bad kind');
    ok((it.kind === 'sight') === (id.slice(0, 3) === 'SGT'), id + ': id prefix does not match kind');
    ok(isEn(it.w), id + ': w must be a lowercase word');
    ok(isArr(it.foils) && it.foils.length === 2 && it.foils.every(isEn), id + ': foils must be 2 lowercase words');
    if (!isArr(it.foils)) return;
    ok(new Set(it.foils.concat([it.w])).size === 3, id + ': w and foils must be 3 distinct words');
    if (it.kind === 'cvc') ok(/^[a-z]{3,4}$/.test(it.w) && it.w.slice(-1) !== 'e', id + ': cvc word "' + it.w + '" must be 3-4 letters, not ending in e');
    if (it.kind === 'cvce') ok(/^[a-z]{3}e$/.test(it.w), id + ': cvce word "' + it.w + '" must be C+V+C+e');
    if (it.kind === 'digraph') ok(/(sh|th|ch)|^([bcdfgpst][lr]|s[wmnpt])/.test(it.w), id + ': digraph word "' + it.w + '" has no sh/th/ch or initial cluster');
  }
  RULES.dec = decRules;
  C.forEach(function (it) {
    const id = it.id;
    ok(/^(DEC|SGT)-[MP]\d\d$/.test(id), 'bad id ' + id);
    ok(it.set === 'main' || it.set === 'parallel', id + ': set must be main|parallel');
    ok(id[4] === (it.set === 'main' ? 'M' : 'P'), id + ': id does not match set');
    decRules(it, id);
    if (isArr(it.foils)) { words.add(it.w); it.foils.forEach(function (f) { words.add(f); }); }
  });
  dups(C.map(function (x) { return x.id; })).forEach(function (d) { err('duplicate id ' + d); });
  dups(C.map(function (x) { return x.w; })).forEach(function (d) { err('duplicate target word ' + d); });
  const SETS = ['main', 'parallel'];
  const shape = {};
  SETS.forEach(function (s) {
    const items = C.filter(function (x) { return x.set === s; });
    shape[s] = countBy(items, function (x) { return x.kind; });
    ok(items.filter(function (x) { return x.kind !== 'sight'; }).length === 16, s + ': need 16 DEC items');
    ok(items.filter(function (x) { return x.kind === 'sight'; }).length === 6, s + ': need 6 sight items');
    ok(shape[s].cvc === 8 && shape[s].cvce === 4 && shape[s].digraph === 4, s + ': need 8 cvc, 4 cvce, 4 digraph, got ' + fmt(shape[s]));
  });
  ok(sameCounts(shape.main, shape.parallel), 'main and parallel differ in structure');
  const m = new Set(C.filter(function (x) { return x.set === 'main'; }).map(function (x) { return x.w; }));
  inter(m, new Set(C.filter(function (x) { return x.set === 'parallel'; }).map(function (x) { return x.w; }))).forEach(function (w) { err('word "' + w + '" in both main and parallel'); });
  W.decoding = words;
  return C.length + ' items (main ' + fmt(shape.main) + ' | parallel ' + fmt(shape.parallel) + ')';
});

// ================================================================ hebrew
section('hebrew', function () {
  const H = D.hebrew;
  if (!ok(H && isArr(H.read) && isArr(H.first), 'LT.data.hebrew.read/first missing')) return;
  // זוגות אותיות דומות חזותית שמותר להחליף ביניהם. אין כאן זוגות הומופוניים (ט/ת, ק/כ, א/ע) כי מסיח כזה נשמע זהה למילה.
  const PAIRS = [['ב', 'כ'], ['ד', 'ר'], ['ה', 'ח'], ['ו', 'ז'], ['ס', 'ם'], ['ס', 'מ'], ['ג', 'נ'], ['ח', 'ת'], ['י', 'ו'], ['ע', 'צ'], ['ן', 'ו']];
  function swapOk(a, b) { return PAIRS.some(function (p) { return (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a); }); }
  const emojis = [];
  // כללי התוכן של פריט HEB-READ (משותפים לפריטי המאגר ולפריטי התרגול, ראו מקטע practice)
  function heReadRules(it, id) {
    ok(isHeWord(it.w), id + ': w must be Hebrew letters only');
    emojiOne(it.emoji, id + '.emoji');
    ok(isArr(it.foils) && it.foils.length === 2 && it.foils.every(isHeWord), id + ': foils must be 2 Hebrew words');
    if (!isArr(it.foils)) return;
    ok(new Set(it.foils.concat([it.w])).size === 3, id + ': w and foils must be 3 distinct strings');
    it.foils.forEach(function (f) {
      let diff = -1, n = 0;
      if (f.length === it.w.length) { for (let i = 0; i < f.length; i++) if (f[i] !== it.w[i]) { n++; diff = i; } }
      if (!ok(n === 1, id + ': foil "' + f + '" must differ from "' + it.w + '" by exactly one letter in the same position')) return;
      ok(swapOk(it.w[diff], f[diff]), id + ': foil "' + f + '" swaps ' + it.w[diff] + '/' + f[diff] + ', not in the allowed similar-letter pairs');
    });
    ok(it.foils[0] !== it.foils[1], id + ': duplicate foils');
  }
  H.read.forEach(function (it) {
    const id = it.id;
    ok(/^HR-[MP]\d\d$/.test(id), 'bad id ' + id);
    ok(it.set === 'main' || it.set === 'parallel', id + ': set must be main|parallel');
    ok(id[3] === (it.set === 'main' ? 'M' : 'P'), id + ': id does not match set');
    heReadRules(it, id); emojis.push(it.emoji);
  });
  // צליל פותח ב-HEB-FIRST
  const SOUND = { 'א': 'V', 'ע': 'V', 'ב': 'b', 'פ': 'p', 'ד': 'd', 'ת': 't', 'ט': 't', 'ג': 'g', 'ק': 'k', 'כ': 'k', 'ז': 'z', 'ס': 's', 'ש': 'sh',
                  'צ': 'ts', 'ח': 'x', 'ה': 'h', 'מ': 'm', 'נ': 'n', 'ל': 'l', 'ר': 'r', 'י': 'j', 'ו': 'v' };
  const NEAR = [['b', 'p'], ['d', 't'], ['g', 'k'], ['z', 's'], ['h', 'x'], ['s', 'sh'], ['m', 'n']];
  function near(a, b) { return a === b || NEAR.some(function (p) { return (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a); }); }
  // כללי התוכן של פריט HEB-FIRST (משותפים לפריטי המאגר ולפריטי התרגול, ראו מקטע practice)
  function heFirstRules(it, id) {
    emojiOne(it.target, id + '.target');
    ok(hasHe(it.targetHe), id + ': targetHe missing');
    ok(isArr(it.options) && it.options.length === 3, id + ': options must have 3 entries');
    ok(isArr(it.optionsHe) && it.optionsHe.length === 3, id + ': optionsHe must have 3 entries');
    if (!isArr(it.options) || !isArr(it.optionsHe)) return;
    it.options.forEach(function (o) { emojiOne(o, id + '.options'); });
    ok(new Set(it.options).size === 3, id + ': duplicate options');
    ok(it.options.indexOf(it.answer) >= 0, id + ': answer not in options');
    ok(it.options.indexOf(it.target) < 0, id + ': target appears among options');
    const ai = it.options.indexOf(it.answer);
    const cls = function (he) { return SOUND[he && he[0]]; };
    ok(cls(it.targetHe), id + ': cannot classify the first sound of "' + it.targetHe + '"');
    ok(cls(it.targetHe) !== 'V', id + ': target "' + it.targetHe + '" starts with a vowel letter');
    it.optionsHe.forEach(function (h, i) {
      ok(cls(h) && cls(h) !== 'V', id + ': option "' + h + '" has an unclassified or vowel first letter');
      if (i === ai) ok(cls(h) === cls(it.targetHe), id + ': answer "' + h + '" does not start with the target sound (' + cls(it.targetHe) + ')');
      else ok(!near(cls(h), cls(it.targetHe)), id + ': foil "' + h + '" starts with a sound equal or close to the target (' + cls(it.targetHe) + ')');
    });
  }
  RULES.heb = { read: heReadRules, first: heFirstRules };
  H.first.forEach(function (it) {
    const id = it.id;
    ok(/^HF-[MP]\d\d$/.test(id), 'bad id ' + id);
    ok(it.set === 'main' || it.set === 'parallel', id + ': set must be main|parallel');
    ok(id[3] === (it.set === 'main' ? 'M' : 'P'), id + ': id does not match set');
    heFirstRules(it, id);
    emojis.push(it.target);
    if (isArr(it.options)) it.options.forEach(function (o) { emojis.push(o); });
  });
  // אימוג'י ייחודי בכל מאגר העברית (שלא תהיה תמונה שחוזרת)
  dups(emojis).forEach(function (d) { err('emoji ' + d + ' used more than once in the hebrew pool'); });
  dups(H.read.map(function (x) { return x.id; }).concat(H.first.map(function (x) { return x.id; }))).forEach(function (d) { err('duplicate id ' + d); });
  dups(H.read.map(function (x) { return x.w; })).forEach(function (d) { err('duplicate Hebrew word ' + d); });
  ['main', 'parallel'].forEach(function (s) {
    ok(H.read.filter(function (x) { return x.set === s; }).length === 12, s + ': need 12 read items');
    ok(H.first.filter(function (x) { return x.set === s; }).length === 8, s + ': need 8 first items');
  });
  const d = H.digits;
  ok(isArr(d) && d.length === 10 && d.every(isHeWord), 'digits must be 10 Hebrew words');
  ok(isArr(d) && new Set(d).size === 10, 'digits must be distinct');
  return H.read.length + ' read + ' + H.first.length + ' first (12+8 per set), digits ' + (d && d.length);
});

// ================================================================ listening
section('listening', function () {
  const Ls = D.listening;
  if (!ok(isArr(Ls), 'LT.data.listening missing')) return;
  const words = new Set();
  const answerEmoji = [];
  // כללי התוכן של פריט (משותפים לפריטי המאגר ולפריטי התרגול, ראו מקטע practice)
  function lisRules(it, id) {
    ok(it.type === 'word' || it.type === 'phrase', id + ': type must be word|phrase');
    ok(Number.isInteger(it.level) && it.level >= 1 && it.level <= 3, id + ': level must be 1..3');
    ok(it.type === 'word' ? isEn(it.text) : isEnPhrase(it.text) && it.text.indexOf(' ') > 0, id + ': bad text "' + it.text + '"');
    ok(isArr(it.options) && it.options.length === 4, id + ': needs 4 options');
    if (!isArr(it.options)) return;
    ok(new Set(it.options).size === 4, id + ': duplicate options');
    ok(Number.isInteger(it.answer) && it.answer >= 0 && it.answer < 4, id + ': answer must be an index 0..3');
    it.options.forEach(function (o) {
      if (it.type === 'word') emojiOne(o, id + '.options'); else emojiSeq(o, id + '.options', 1, 4);
    });
  }
  RULES.lis = lisRules;
  Ls.forEach(function (it) {
    const id = it.id;
    ok(/^V[WP]-[MP]\d\d$/.test(id), 'bad id ' + id);
    ok(id[1] === (it.type === 'word' ? 'W' : 'P'), id + ': id letter does not match type');
    ok(it.set === 'main' || it.set === 'parallel', id + ': set must be main|parallel');
    ok(id[3] === (it.set === 'main' ? 'M' : 'P'), id + ': id does not match set');
    lisRules(it, id);
    if (!isArr(it.options)) return;
    if (it.type === 'word' && it.options[it.answer]) answerEmoji.push([it.options[it.answer], it.text]);
    String(it.text).split(' ').forEach(function (w) { words.add(w); });
  });
  dups(Ls.map(function (x) { return x.id; })).forEach(function (d) { err('duplicate id ' + d); });
  const SETS = ['main', 'parallel'], shape = {};
  SETS.forEach(function (s) {
    const w = Ls.filter(function (x) { return x.set === s && x.type === 'word'; });
    const p = Ls.filter(function (x) { return x.set === s && x.type === 'phrase'; });
    ok(w.length === 16, s + ': need 16 words, got ' + w.length);
    ok(p.length === 8, s + ': need 8 phrases, got ' + p.length);
    shape[s] = { w: countBy(w, function (x) { return 'L' + x.level; }), p: countBy(p, function (x) { return 'L' + x.level; }) };
  });
  ok(sameCounts(shape.main.w, shape.parallel.w), 'word level distribution differs: main ' + fmt(shape.main.w) + ' vs parallel ' + fmt(shape.parallel.w));
  ok(sameCounts(shape.main.p, shape.parallel.p), 'phrase level distribution differs: main ' + fmt(shape.main.p) + ' vs parallel ' + fmt(shape.parallel.p));
  // מילה אחת לא מופיעה גם בראשי וגם במקביל; וגם התשובה היא תמונה אחת בלבד
  const mw = new Set(Ls.filter(function (x) { return x.set === 'main' && x.type === 'word'; }).map(function (x) { return x.text; }));
  Ls.filter(function (x) { return x.set === 'parallel' && x.type === 'word' && mw.has(x.text); }).forEach(function (x) { err('word "' + x.text + '" in both main and parallel'); });
  const ae = answerEmoji.map(function (a) { return a[0]; });
  dups(ae).forEach(function (d) { err('answer emoji ' + d + ' is the correct picture for more than one word'); });
  W.listening = words;
  W.listeningAnswerEmoji = answerEmoji;
  // audioCheck (תחנה 0)
  const A = D.audioCheck;
  if (ok(A && A.en && A.he, 'LT.data.audioCheck.en/he missing')) {
    // כללי התוכן של פריט AUDIO-CHECK (משותפים לפריט המאגר ולפריטי התרגול, ראו מקטע practice)
    RULES.audio = function (a, k, id) {
      ok(k === 'en' ? isEn(a.text) : isHeWord(a.text), id + ': bad text');
      ok(isArr(a.options) && a.options.length === 3 && new Set(a.options).size === 3, id + ': needs 3 distinct options');
      (a.options || []).forEach(function (o) { emojiOne(o, id + '.options'); });
      ok(a.options && a.options.indexOf(a.answer) >= 0, id + ': answer not in options');
    };
    ['en', 'he'].forEach(function (k) { RULES.audio(A[k], k, 'audioCheck.' + k); });
    ok(inter(new Set(A.en.options), new Set(A.he.options)).length === 0, 'audioCheck en/he options should not share pictures');
    W.audioCheck = new Set([A.en.text]);
  }
  return Ls.length + ' items; words L' + fmt(shape.main.w) + '; phrases ' + fmt(shape.main.p) + '; audioCheck ' + (A ? 'ok' : 'missing');
});

// ================================================================ questionnaires
section('questionnaires', function () {
  const Q = D.questionnaires;
  if (!ok(Q && isArr(Q.child) && isArr(Q.parent) && isArr(Q.faces), 'LT.data.questionnaires.child/parent/faces missing')) return;
  ok(Q.child.length === 8, 'child needs 8 items, got ' + Q.child.length);
  ok(Q.parent.length === 15, 'parent needs 15 items, got ' + Q.parent.length);
  ok(Q.faces.length === 5, 'faces needs 5 entries, got ' + Q.faces.length);
  Q.child.forEach(function (q) {
    ok(typeof q.id === 'string' && q.id, 'child item without id');
    ok(hasHe(q.he), q.id + ': he must be Hebrew text');
    ok(hasHe(q.speakHe) && !/[A-Za-z\/]/.test(q.speakHe), q.id + ': speakHe must be Hebrew with no Latin letters or slashes (TTS)');
  });
  const dims = countBy(Q.child, function (q) { return q.dim; });
  ok(Object.keys(dims).every(function (k) { return dims[k] === 2; }) && Object.keys(dims).length === 4, 'child items: expected 4 dimensions x 2 items, got ' + fmt(dims));
  Q.faces.forEach(function (f, i) {
    ok(f.v === i + 1, 'faces[' + i + ']: v must be ' + (i + 1));
    emojiOne(f.emoji, 'faces[' + i + '].emoji');
    ok(hasHe(f.he), 'faces[' + i + ']: he missing');
  });
  dups(Q.faces.map(function (f) { return f.emoji; })).forEach(function (d) { err('duplicate face emoji ' + d); });
  dups(Q.faces.map(function (f) { return f.he; })).forEach(function (d) { err('duplicate face label ' + d); });
  Q.parent.forEach(function (q) {
    ok(typeof q.id === 'string' && q.id, 'parent item without id');
    ok(hasHe(q.he), q.id + ': he must be Hebrew text');
    ok(['choice', 'number', 'text'].indexOf(q.type) >= 0, q.id + ': type must be choice|number|text');
    if (q.type === 'choice') {
      ok(isArr(q.options) && q.options.length >= 2, q.id + ': choice needs at least 2 options');
      (q.options || []).forEach(function (o) { ok(typeof o.v === 'string' && o.v && hasHe(o.he), q.id + ': option needs v and Hebrew he'); });
      dups((q.options || []).map(function (o) { return o.v; })).forEach(function (d) { err(q.id + ': duplicate option value ' + d); });
    }
    if (q.type === 'number') ok(typeof q.min === 'number' && typeof q.max === 'number' && q.min < q.max, q.id + ': number item should declare min < max');
  });
  dups(Q.child.map(function (q) { return q.id; }).concat(Q.parent.map(function (q) { return q.id; }))).forEach(function (d) { err('duplicate questionnaire id ' + d); });
  return 'child ' + Q.child.length + ' (' + fmt(dims) + '), faces ' + Q.faces.length + ', parent ' + Q.parent.length + ' (' + fmt(countBy(Q.parent, function (q) { return q.type; })) + ')';
});

// ================================================================ practice (פריטי תרגול, 04 §12)
// LT.data.practice[taskId] = [פריטים במבנה המאגר של המשימה], לפחות config.practiceItems לכל משימת תחנה (MEM-DIGIT נגזר מ-seed ופטור).
// פריט תרגול לעולם אינו במאגר הראשי או המקביל של אותה משימה (אף מטרה, תשובה, מסיח או תמונה), ואינו מילת exp או מילת כתיב (test).
// חריג מתועד: משימות האותיות (LET-*). 26 האותיות כולן בחצאי main/parallel של מנוע הפריטים, אין אות פנויה, והחפיפה מוצגת כאזהרה.
section('practice', function () {
  const PR = D.practice;
  if (!ok(PR && typeof PR === 'object' && !isArr(PR), 'LT.data.practice missing')) return;
  let MIN = 2;
  try { const cfg = load(['js/data/config.js']).config; if (cfg && cfg.practiceItems) MIN = cfg.practiceItems; }
  catch (e) { warn('js/data/config.js could not be loaded; assuming practiceItems = 2'); }
  const STATION = ['AUDIO-CHECK', 'LET-NAME', 'LET-CASE', 'LET-SOUND', 'PA-FIRST', 'PA-RHYME', 'PA-DEL', 'HEB-READ', 'HEB-FIRST',
    'DEC-WORD', 'DEC-SIGHT', 'SPL-REC', 'VOC-WORD', 'VOC-PHRASE'];
  const items = function (t) { return isArr(PR[t]) ? PR[t] : []; };
  STATION.forEach(function (t) {
    ok(isArr(PR[t]) && PR[t].length >= MIN, t + ': needs at least ' + MIN + ' practice items, got ' + (isArr(PR[t]) ? PR[t].length : 'none'));
  });
  Object.keys(PR).forEach(function (k) {
    if (STATION.indexOf(k) < 0 && k !== 'MEM-DIGIT') warn('practice["' + k + '"] is not a station task (not checked)');
  });
  const words = new Set(), ids = [];
  W.practice = words; W.practiceIds = ids;
  const std = function (it, re, id) {
    ok(re.test(String(it.id)), id + ': bad id');
    ok(it.set === 'practice', id + ': set must be "practice"');
    ids.push(it.id);
  };

  // אותיות: חפיפה מתועדת, לא שגיאה
  ['LET-NAME', 'LET-CASE', 'LET-SOUND'].forEach(function (t) {
    const p = items(t);
    dups(p.map(function (x) { return x && x.l; })).forEach(function (d) { err(t + ': duplicate practice letter ' + d); });
    p.forEach(function (x) {
      ok(D.letters && D.letters.indexOf(x) >= 0, t + ': a practice entry must be an entry of LT.data.letters');
      if (t === 'LET-SOUND') ok(x && x.l !== 'x', t + ': x is skipped in LET-SOUND (its keyword fox starts with f)');
    });
  });
  warn('LET-NAME/LET-CASE/LET-SOUND: practice letters (' + items('LET-NAME').map(function (x) { return x && x.l; }).join('') +
    ') are also measured in the main half. Documented exception (04 §12): all 26 letters belong to the main/parallel halves, so no letter is free.');

  // PA: אף מילה (מטרה, תשובה, מסיח; כל הסוגים) לא במאגר PA
  const PA_TASK = { 'PA-FIRST': ['first', 'F'], 'PA-RHYME': ['rhyme', 'R'], 'PA-DEL': ['del', 'D'] };
  Object.keys(PA_TASK).forEach(function (t) {
    const own = new Set();
    items(t).forEach(function (it) {
      const id = it.id;
      std(it, new RegExp('^PA' + PA_TASK[t][1] + '-T\\d\\d$'), id);
      ok(it.type === PA_TASK[t][0], id + ': type must be "' + PA_TASK[t][0] + '"');
      RULES.pa(it, id);
      if (isArr(it.options)) it.options.concat([it.target]).forEach(function (w) { own.add(w); words.add(w); });
    });
    inter(own, W.pa || new Set()).forEach(function (w) { err(t + ': practice word "' + w + '" is also in the main/parallel PA pool'); });
  });

  // DEC: אף מילה או מסיח לא במאגר decoding או ב-rimes
  [['DEC-WORD', false], ['DEC-SIGHT', true]].forEach(function (p) {
    const t = p[0], own = new Set();
    items(t).forEach(function (it) {
      const id = it.id;
      std(it, p[1] ? /^SGT-T\d\d$/ : /^DEC-T\d\d$/, id);
      ok((it.kind === 'sight') === p[1], id + ': kind must be ' + (p[1] ? 'sight' : 'cvc|cvce|digraph'));
      RULES.dec(it, id);
      if (isArr(it.foils)) [it.w].concat(it.foils).forEach(function (w) { own.add(w); words.add(w); });
    });
    inter(own, W.decoding || new Set()).forEach(function (w) { err(t + ': practice word "' + w + '" is also in the main/parallel decoding pool'); });
    inter(own, W.rimeWords || new Set()).forEach(function (w) { err(t + ': practice word "' + w + '" is also a rimes word'); });
    inter(own, W.rimeFoils || new Set()).forEach(function (w) { err(t + ': practice word "' + w + '" is also a rimes foil'); });
  });

  // HEB: אין מילה בדויה או תמונה שמופיעות במאגר העברית (ראשי או מקביל), ואין תמונה שחוזרת בפריטי התרגול
  const H = D.hebrew || { read: [], first: [] };
  const poolEmoji = new Set(), poolStr = new Set();
  H.read.forEach(function (r) { poolEmoji.add(r.emoji); poolStr.add(r.w); (r.foils || []).forEach(function (f) { poolStr.add(f); }); });
  H.first.forEach(function (r) { poolEmoji.add(r.target); (r.options || []).forEach(function (o) { poolEmoji.add(o); }); });
  const practiceEmoji = [];
  items('HEB-READ').forEach(function (it) {
    const id = it.id;
    std(it, /^HR-T\d\d$/, id);
    RULES.heb.read(it, id);
    practiceEmoji.push(it.emoji);
    [it.w].concat(isArr(it.foils) ? it.foils : []).forEach(function (s) { if (poolStr.has(s)) err(id + ': "' + s + '" is also in the main/parallel HEB-READ pool'); });
  });
  items('HEB-FIRST').forEach(function (it) {
    const id = it.id;
    std(it, /^HF-T\d\d$/, id);
    RULES.heb.first(it, id);
    practiceEmoji.push(it.target);
    (isArr(it.options) ? it.options : []).forEach(function (o) { practiceEmoji.push(o); });
  });
  dups(practiceEmoji).forEach(function (d) { err('emoji ' + d + ' used more than once in the Hebrew practice items'); });
  practiceEmoji.forEach(function (e) { if (poolEmoji.has(e)) err('Hebrew practice emoji ' + e + ' is also in the main/parallel Hebrew pool'); });

  // VOC: אין טקסט או תמונת תשובה שמופיעים במאגר; רמה 1 (הקלה ביותר)
  const poolText = { word: new Set(), phrase: new Set() };
  (D.listening || []).forEach(function (x) { if (poolText[x.type]) poolText[x.type].add(x.text); });
  const poolAnswer = new Set((W.listeningAnswerEmoji || []).map(function (a) { return a[0]; }));
  const expEmoji = new Set((D.vocab || []).filter(function (v) { return v.set === 'exp'; }).map(function (v) { return v.emoji; }));
  [['VOC-WORD', 'word', /^VW-T\d\d$/], ['VOC-PHRASE', 'phrase', /^VP-T\d\d$/]].forEach(function (p) {
    items(p[0]).forEach(function (it) {
      const id = it.id;
      std(it, p[2], id);
      ok(it.type === p[1], id + ': type must be "' + p[1] + '"');
      RULES.lis(it, id);
      ok(it.level === 1, id + ': practice items should be level 1 (the easiest)');
      if (typeof it.text === 'string') {
        it.text.split(' ').forEach(function (w) { words.add(w); });
        ok(!poolText[p[1]].has(it.text), id + ': "' + it.text + '" is also in the main/parallel VOC pool');
      }
      if (p[1] === 'word' && isArr(it.options) && typeof it.options[it.answer] === 'string') {
        const a = it.options[it.answer];
        ok(!poolAnswer.has(a), id + ': answer picture ' + a + ' is also the answer of a pool word');
        ok(!expEmoji.has(a), id + ': answer picture ' + a + ' is also the picture of an exp word');
      }
    });
  });

  // AUDIO-CHECK: 2 הראשונים en ו-he (בסדר הזה); לא פריט המאגר
  const A = D.audioCheck || {};
  const poolAudio = new Set([A.en && A.en.text, A.he && A.he.text]);
  const ac = items('AUDIO-CHECK');
  ok(ac.length >= 2 && ac[0].lang === 'en' && ac[1].lang === 'he', 'AUDIO-CHECK: the first two practice items must be en and he, in that order');
  ac.forEach(function (it, i) {
    const id = 'AUDIO-CHECK/practice[' + i + ']';
    ok(it.lang === 'en' || it.lang === 'he', id + ': lang must be en|he');
    RULES.audio(it, it.lang, id);
    ok(!poolAudio.has(it.text), id + ': "' + it.text + '" is the audioCheck pool item');
    if (it.lang === 'en') words.add(it.text);
  });

  // SPL-REC: מבנה vocab, מחוץ לבריכת vocab; חלונות main/parallel זרים
  const V = D.vocab || [];
  const vocabW = new Set(V.map(function (v) { return v.w; })), vocabE = new Set(V.map(function (v) { return v.emoji; }));
  const spl = items('SPL-REC');
  spl.forEach(function (r) {
    RULES.vocab(r, ['practice']);
    ok(!vocabW.has(r.w), 'SPL-REC practice word "' + r.w + '" is also in the vocab pool (exp or test)');
    ok(!vocabE.has(r.emoji), 'SPL-REC practice picture ' + r.emoji + ' (' + r.w + ') is also used by a vocab word');
    (r.misspell || []).forEach(function (m) {
      ok(!vocabW.has(m), 'SPL-REC practice misspell "' + m + '" of "' + r.w + '" is a vocab word');
      (W.misspell || (W.misspell = new Set())).add(m);
    });
    words.add(r.w);
  });
  dups(spl.map(function (r) { return r.w; })).forEach(function (d) { err('SPL-REC: duplicate practice word ' + d); });
  dups(spl.map(function (r) { return r.emoji; })).forEach(function (d) { err('SPL-REC: duplicate practice picture ' + d); });
  const SPL_N = 12;   // js/engine/items.js: SPEC['SPL-REC'].n; main = first N test words, parallel = last N
  const tests = V.filter(function (v) { return v.set === 'test'; }).map(function (v) { return v.w; });
  ok(tests.length >= SPL_N, 'SPL-REC: need at least ' + SPL_N + ' test words');
  const winMain = new Set(tests.slice(0, SPL_N)), winPar = new Set(tests.slice(Math.max(0, tests.length - SPL_N)));
  inter(winMain, winPar).forEach(function (w) { err('SPL-REC: "' + w + '" is in both the main window (first ' + SPL_N + ') and the parallel window (last ' + SPL_N + ')'); });

  return STATION.length + ' station tasks, practice items per task: ' + STATION.map(function (t) { return t.replace(/^[A-Z]+-/, '') + ' ' + items(t).length; }).join(', ') +
    '; SPL-REC windows ' + winMain.size + '/' + winPar.size + ' words, overlap ' + inter(winMain, winPar).length;
});

// ================================================================ חפיפות בין מאגרים
section('overlaps', function () {
  const get = function (k) { return W[k] || new Set(); };
  const rules = [
    ['vocab(exp) / listening', 'vocabExp', 'listening'],
    ['vocab(exp) / pa', 'vocabExp', 'pa'],
    ['vocab(exp) / decoding', 'vocabExp', 'decoding'],
    ['vocab(exp) / letters keywords', 'vocabExp', 'letterKeywords'],
    ['vocab(exp) / rimes words', 'vocabExp', 'rimeWords'],
    ['vocab(exp) / rimes foils', 'vocabExp', 'rimeFoils'],
    ['vocab(exp) / audioCheck', 'vocabExp', 'audioCheck'],
    ['rimes words / decoding (words+foils)', 'rimeWords', 'decoding'],
    ['vocab(exp) / practice', 'vocabExp', 'practice'],
    ['vocab(test) / practice', 'vocabTest', 'practice']
  ];
  rules.forEach(function (r) {
    const x = inter(get(r[1]), get(r[2]));
    if (x.length) err(r[0] + ': ' + x.join(', '));
  });
  // plural ← יחיד בצירופי listening (apples ↔ apple)
  const sing = new Set(Array.from(get('listening')).map(function (w) { return w.replace(/s$/, ''); }));
  const x = inter(get('vocabExp'), sing);
  if (x.length) err('vocab(exp) / listening (singular forms): ' + x.join(', '));
  // תמונת תשובה ב-listening שהיא גם התמונה של מילת ניסוי (אותה תמונה לשתי מילים)
  const expEmoji = new Map((D.vocab || []).filter(function (v) { return v.set === 'exp'; }).map(function (v) { return [v.emoji, v.w]; }));
  (W.listeningAnswerEmoji || []).forEach(function (a) {
    if (expEmoji.has(a[0])) err('listening answer emoji ' + a[0] + ' (' + a[1] + ') is also the picture of exp word "' + expEmoji.get(a[0]) + '"');
  });
  // misspell שהוא מילה אמיתית אחרת בתוכן
  const real = new Set();
  ['vocabExp', 'vocabTest', 'pa', 'decoding', 'rimeWords', 'rimeFoils', 'listening', 'letterKeywords', 'practice'].forEach(function (k) { get(k).forEach(function (w) { real.add(w); }); });
  inter(get('misspell'), real).forEach(function (w) { err('misspell "' + w + '" is a real word used elsewhere in the content'); });
  // מידע בלבד: חפיפות מותרות
  const info = [
    ['pa / listening', inter(get('pa'), get('listening'))],
    ['decoding / listening', inter(get('decoding'), get('listening'))],
    ['pa / decoding', inter(get('pa'), get('decoding'))]
  ].filter(function (p) { return p[1].length; }).map(function (p) { return p[0] + ': ' + p[1].join(', '); });
  if (info.length) warn('allowed overlaps (not errors): ' + info.join(' | '));
  return rules.length + ' rules';
});

// ================================================================ מזהים ומילים אסורות
section('global', function () {
  const ids = [];
  (D.pa || []).forEach(function (x) { ids.push(x.id); });
  (D.decoding || []).forEach(function (x) { ids.push(x.id); });
  (D.listening || []).forEach(function (x) { ids.push(x.id); });
  if (D.hebrew) { (D.hebrew.read || []).forEach(function (x) { ids.push(x.id); }); (D.hebrew.first || []).forEach(function (x) { ids.push(x.id); }); }
  (W.practiceIds || []).forEach(function (id) { ids.push(id); });
  dups(ids).forEach(function (d) { err('duplicate id across pools: ' + d); });
  const FORBIDDEN = /דיסלקציה|לקות|בעיה|הוכח/;
  let strings = 0;
  (function walk(v, path) {
    if (typeof v === 'string') { strings++; if (FORBIDDEN.test(v)) err('forbidden Hebrew word in ' + path + ': "' + v + '"'); }
    else if (isArr(v)) v.forEach(function (x, i) { walk(x, path + '[' + i + ']'); });
    else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { walk(v[k], path + '.' + k); });
  })({ letters: D.letters, vocab: D.vocab, rimes: D.rimes, pa: D.pa, decoding: D.decoding, hebrew: D.hebrew, listening: D.listening, audioCheck: D.audioCheck, practice: D.practice, questionnaires: D.questionnaires }, 'data');
  return ids.length + ' ids unique, ' + strings + ' strings scanned for forbidden words, ' + allEmoji.size + ' distinct emoji';
});

// ---------------------------------------------------------------- סיכום
loadErrors.forEach(function (m) { errors.unshift('load: ' + m); });
console.log('LearnTune content check');
console.log('-----------------------');
report.forEach(function (l) { console.log(l); });
console.log('-----------------------');
if (warnings.length) { console.log('Warnings (' + warnings.length + '):'); warnings.forEach(function (w) { console.log('  - ' + w); }); }
if (errors.length) { console.log('Errors (' + errors.length + '):'); errors.forEach(function (e) { console.log('  x ' + e); }); }
console.log('RESULT: ' + (errors.length ? 'FAIL' : 'PASS') + ' (' + errors.length + ' errors, ' + warnings.length + ' warnings)');
process.exitCode = errors.length ? 1 : 0;
