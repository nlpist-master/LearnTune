// LearnTune – letters: 26 אותיות באנגלית (04 §3.1, 01 §3 תחנה 1, 01 §9).
// משמש את LET-NAME (שם אות → 4 אותיות), LET-CASE (גדולה → קטנה) ו-LET-SOUND (מילה + תמונה → אות פותחת).
//
// name: מה שנשלח להקראה (TTS) כדי להשמיע את שם האות. נבדק מול קולות SAPI מקומיים (David, Zira) לפי הפונמות שהם מפיקים:
//   a='eigh' (הקול מפיק ey; 'ay' מופק כ-ay כמו "aye", ולכן נפסל), e='E' ('ee' מוקרא כשתי הברות), f='ef' ('eff' מוקרא כאיות),
//   g='gee' ('jee' מוקרא d-z-iy), w='double you'. שאר השמות הם האיות הרגיל (bee, see, dee...).
//   הבדיקה היא בפונמות בלבד; האזנה אנושית (F5) עדיין מומלצת.
//
// confusers: 3 אותיות קטנות דומות חזותית. משמשות כמסיחים ב-LET-NAME וב-LET-CASE (b/d/p/q, m/n/h/u, i/l/j...).
//
// keyword: מילה פשוטה ותמונה לצליל הפותח. ל-c ול-g נבחרו מילים עם צליל קשה (cow, girl).
//   חריג מתועד: ל-x אין מילה נפוצה שפותחת ב-x עם אימוג'י, ולכן מילת המפתח היא 'fox' (x בסוף המילה).
//   LET-SOUND צריך לדלג על x (או להשתמש בו רק כאות מסיח).
//
// nameSoundDiffers: true רק כשהשם של האות אינו נותן רמז לצליל הפותח הנפוץ שלה, או נותן רמז שגוי.
//   זו הרשימה שב-01 §3: c (שם /s/, צליל /k/), g (שם /dʒ/, צליל /g/), h (שם aitch, צליל /h/),
//   w (שם double-you, צליל /w/), y (שם why, צליל /j/).
//   החלטה: f, l, m, n, r, s, x הן false, כי השם שלהן מכיל את הצליל (בסוף: ef, el, em...), וזה רמז חלקי.
//   החלטה: אותיות התנועה a, e, i, o, u הן false, כי הפער בין שם (תנועה ארוכה) לצליל (קצרה) קיים בכולן
//   ולכן אינו מבדיל בין פריטים. מי שרוצה לדגום "אותיות תנועה" יכול לבדוק 'aeiou'.indexOf(l) >= 0.
//   q היא false: השם cue מתחיל ב-/k/ שהוא תחילת הצליל /kw/.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.data = LT.data || {};

  // [l, name, confusers, keyword.w, keyword.emoji, nameSoundDiffers]
  var rows = [
    ['a', 'eigh',        'eod', 'apple',     '🍎', false],
    ['b', 'bee',         'dpq', 'bus',       '🚌', false],
    ['c', 'see',         'eos', 'cow',       '🐮', true],
    ['d', 'dee',         'bpq', 'door',      '🚪', false],
    ['e', 'E',           'coa', 'egg',       '🥚', false],
    ['f', 'ef',          'tli', 'fish',      '🐟', false],
    ['g', 'gee',         'qyp', 'girl',      '👧', true],
    ['h', 'aitch',       'nbk', 'house',     '🏠', true],
    ['i', 'eye',         'ljt', 'ice cream', '🍦', false],
    ['j', 'jay',         'ily', 'juice',     '🧃', false],
    ['k', 'kay',         'hxb', 'key',       '🔑', false],
    ['l', 'ell',         'ijt', 'lion',      '🦁', false],
    ['m', 'em',          'nhu', 'moon',      '🌙', false],
    ['n', 'en',          'mhu', 'nose',      '👃', false],
    ['o', 'oh',          'cea', 'orange',    '🍊', false],
    ['p', 'pee',         'qbd', 'pizza',     '🍕', false],
    ['q', 'cue',         'pgd', 'queen',     '👸', false],
    ['r', 'are',         'nvt', 'rabbit',    '🐇', false],
    ['s', 'ess',         'zce', 'sun',       '☀️', false],
    ['t', 'tee',         'fli', 'tiger',     '🐯', false],
    ['u', 'you',         'nvy', 'umbrella',  '☔', false],
    ['v', 'vee',         'uwy', 'violin',    '🎻', false],
    ['w', 'double you',  'vmu', 'watch',     '⌚', true],
    ['x', 'ex',          'kvz', 'fox',       '🦊', false],
    ['y', 'why',         'vug', 'yellow',    '🟡', true],
    ['z', 'zee',         'sxn', 'zebra',     '🦓', false]
  ];

  LT.data.letters = rows.map(function (r) {
    return {
      l: r[0],
      upper: r[0].toUpperCase(),
      name: r[1],
      confusers: r[2].split(''),
      keyword: { w: r[3], emoji: r[4] },
      nameSoundDiffers: r[5]
    };
  });

  // ---- פריטי תרגול (P2; 04 §12 "פריטי תרגול") ----
  // LT.data.practice[taskId] = [ערכי אותיות במבנה LT.data.letters]. 26 האותיות כולן משמשות את חצאי main/parallel של מנוע הפריטים
  // (חלוקה קבועה לפי hash של 'learntune:letter-halves'; בבדיקה ב-2026-12-06: main = a d f g h i k o r t x y z, parallel = b c e j l m n p q s u v w).
  // לכן אין אות פנויה: החפיפה מתועדת כמגבלה. שלוש אותיות התרגול (o, t, z) נבחרו מהחצי main (לא מהמקביל, כדי שסבב האימות לא ייחשף מראש),
  // והן אותן שלוש בשלוש המשימות כדי לצמצם את מספר האותיות שנחשפות עם משוב. במפגש main הן עשויות לחזור גם בפריטי המדידה
  // (LET-CASE: 8 מתוך 13, אפשר להחריג אותן; LET-NAME ו-LET-SOUND: 12 מתוך 12-13, אי אפשר). ב-LET-SOUND אין x כי הוא מדולג.
  LT.data.practice = LT.data.practice || {};
  ['LET-NAME', 'LET-CASE', 'LET-SOUND'].forEach(function (task) {
    LT.data.practice[task] = ['o', 't', 'z'].map(function (l) {
      return LT.data.letters.filter(function (x) { return x.l === l; })[0];
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
