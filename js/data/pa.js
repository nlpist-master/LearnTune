// LearnTune – pa: פריטי מודעות פונולוגית (01 §3 תחנה 2): PA-FIRST, PA-RHYME, PA-DEL. שמע בלבד, 3 אפשרויות.
// 24 פריטים ראשיים (8 מכל סוג) + 24 מקבילים באותו מבנה (לסבב אימות, ביום אחר). כל המילים אמיתיות, הברה אחת.
// הצלילים מושמעים כמילים שלמות (הקראה ממוחשבת לא מפיקה צליל בודד בצורה אמינה).
//
//  first : "איזו מילה מתחילה כמו <target>?"  התשובה פותחת באותו צליל; המסיחים פותחים בצלילים שונים (ולא באותה אות).
//  rhyme : "איזו מילה מתחרזת עם <target>?"    המסיחים אינם מתחרזים; חלקם פותחים באותו צליל (מסיח "דומה").
//  del   : "מה נשאר מ-<target> בלי הצליל <removeHe>?"  removeHe = האות העברית של הצליל שמוסרים (הילד רואה אותה).
//          מסיחים: מילה שנוצרת מהסרת צליל אחר, או היפוך של התשובה, או מילה דומה בצליל.
// options בסדר קבוע בקובץ; מיקום התשובה משתנה בין הפריטים. מנוע הפריטים מערבב לפי seed.
// נאכף ב-check-content.js: אין אף מילה משותפת למאגר vocab, ואין מילה משותפת לראשי ולמקביל.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.data = LT.data || {};

  function place(answer, foils, pos) {
    var o = foils.slice();
    o.splice(pos % 3, 0, answer);
    return o;
  }

  // [target, answer, foil1, foil2]
  var FIRST = {
    main: [
      ['sun',  'sock',  'map',  'fig'],
      ['mud',  'mask',  'lamp', 'ten'],
      ['dish', 'desk',  'farm', 'jump'],
      ['fan',  'five',  'nut',  'goal'],
      ['pie',  'park',  'web',  'kiss'],
      ['toy',  'tail',  'lid',  'hop'],
      ['lake', 'lunch', 'rug',  'bus'],
      ['hill', 'home',  'jet',  'nine']
    ],
    parallel: [
      ['sit', 'six',  'pond', 'van'],
      ['mop', 'milk', 'gate', 'zip'],
      ['dig', 'doll', 'coin', 'rice'],
      ['fox', 'fork', 'pin',  'bat'],
      ['pen', 'pink', 'jar',  'nest'],
      ['tub', 'twin', 'gum',  'sail'],
      ['leg', 'leaf', 'cab',  'wing'],
      ['hen', 'hand', 'soup', 'kid']
    ]
  };

  // [target, answer, foil1, foil2]
  var RHYME = {
    main: [
      ['cat',   'hat',   'cup', 'dog'],
      ['bed',   'red',   'cow', 'jam'],
      ['ring',  'king',  'bag', 'pan'],
      ['light', 'night', 'car', 'lamb'],
      ['fish',  'wish',  'rat', 'nap'],
      ['bee',   'knee',  'box', 'hug'],
      ['moon',  'soon',  'hut', 'fin'],
      ['tall',  'wall',  'pot', 'mug']
    ],
    parallel: [
      ['book', 'look', 'bun',  'vase'],
      ['rope', 'hope', 'sand', 'belt'],
      ['name', 'game', 'zoo',  'yak'],
      ['nose', 'rose', 'dad',  'vest'],
      ['duck', 'luck', 'ice',  'plum'],
      ['tea',  'sea',  'mat',  'jug'],
      ['fly',  'sky',  'dust', 'yes'],
      ['shoe', 'blue', 'wheel','fog']
    ]
  };

  // [target, removeHe, answer, foil1, foil2]
  var DEL = {
    main: [
      ['stop',  'ס', 'top',  'sop',  'pot'],
      ['plane', 'פ', 'lane', 'pane', 'nail'],
      ['trip',  'ת', 'rip',  'tip',  'pit'],
      ['glow',  'ג', 'low',  'go',   'law'],
      ['black', 'ב', 'lack', 'back', 'lick'],
      ['clap',  'ק', 'lap',  'cap',  'pal'],
      ['meat',  'מ', 'eat',  'me',   'team'],
      ['sink',  'ס', 'ink',  'sick', 'sing']
    ],
    parallel: [
      ['spin',  'ס', 'pin',  'sin',  'nip'],
      ['play',  'פ', 'lay',  'pay',  'lie'],
      ['trap',  'ת', 'rap',  'tap',  'par'],
      ['crib',  'ק', 'rib',  'rob',  'bib'],
      ['bride', 'ב', 'ride', 'hide', 'tide'],
      ['clip',  'ק', 'lip',  'pill', 'limp'],
      ['hear',  'ה', 'ear',  'he',   'hay'],
      ['bear',  'ב', 'air',  'bay',  'pair']
    ]
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  var items = [];
  ['main', 'parallel'].forEach(function (set) {
    var tag = set === 'main' ? 'M' : 'P';
    FIRST[set].forEach(function (r, i) {
      items.push({ id: 'PAF-' + tag + pad(i + 1), type: 'first', target: r[0],
        options: place(r[1], [r[2], r[3]], i), answer: r[1], set: set });
    });
    RHYME[set].forEach(function (r, i) {
      items.push({ id: 'PAR-' + tag + pad(i + 1), type: 'rhyme', target: r[0],
        options: place(r[1], [r[2], r[3]], i + 1), answer: r[1], set: set });
    });
    DEL[set].forEach(function (r, i) {
      items.push({ id: 'PAD-' + tag + pad(i + 1), type: 'del', target: r[0], removeHe: r[1],
        options: place(r[2], [r[3], r[4]], i + 2), answer: r[2], set: set });
    });
  });

  LT.data.pa = items;

  // ---- פריטי תרגול (P2; 04 §12 "פריטי תרגול"): 3 לכל משימה, באותו מבנה כמו הפריטים הראשיים, set:'practice' ----
  // לא מופיעים במאגר הראשי או המקביל (אף מילה: מטרה, תשובה או מסיח); נאכף ב-check-content.js. מזהים PAx-Tnn.
  //   first : [target, answer, foil1, foil2]   rhyme : [target, answer, foil1, foil2]   del : [target, removeHe, answer, foil1, foil2]
  var PRACTICE = {
    first: [['bell', 'bean', 'lemon', 'jelly'], ['coat', 'camp', 'fern', 'grass'], ['roof', 'road', 'hair', 'wolf']],
    rhyme: [['pool', 'tool', 'dream', 'lime'], ['bank', 'tank', 'gas', 'soap'], ['seal', 'meal', 'sofa', 'hose']],
    del:   [['start', 'ס', 'tart', 'part', 'art'], ['scare', 'ס', 'care', 'scar', 'core'], ['plate', 'פ', 'late', 'pale', 'lace']]
  };
  LT.data.practice = LT.data.practice || {};
  LT.data.practice['PA-FIRST'] = PRACTICE.first.map(function (r, i) {
    return { id: 'PAF-T' + pad(i + 1), type: 'first', target: r[0], options: place(r[1], [r[2], r[3]], i), answer: r[1], set: 'practice' };
  });
  LT.data.practice['PA-RHYME'] = PRACTICE.rhyme.map(function (r, i) {
    return { id: 'PAR-T' + pad(i + 1), type: 'rhyme', target: r[0], options: place(r[1], [r[2], r[3]], i + 1), answer: r[1], set: 'practice' };
  });
  LT.data.practice['PA-DEL'] = PRACTICE.del.map(function (r, i) {
    return { id: 'PAD-T' + pad(i + 1), type: 'del', target: r[0], removeHe: r[1], options: place(r[2], [r[3], r[4]], i + 2), answer: r[2], set: 'practice' };
  });
})(typeof window !== 'undefined' ? window : globalThis);
