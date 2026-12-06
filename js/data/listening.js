// LearnTune – listening: תחנה 5 "מילים ומשפטים" (01 §3) + בדיקת השמע של תחנה 0.
//
// VOC-WORD  (type:'word')  : שומעים מילה, בוחרים תמונה (אימוג'י) מ-4. 16 ראשיים + 16 מקבילים.
//   level 1 = מילה נפוצה מאוד, המסיחים מקטגוריות שונות. level 2 = מילה נפוצה, מסיח אחד מאותה קטגוריה.
//   level 3 = מילה פחות נפוצה, כל המסיחים מאותה קטגוריה. התפלגות זהה בראשי ובמקביל: 5 / 6 / 5.
// VOC-PHRASE (type:'phrase'): שומעים צירוף קצר, בוחרים מ-4 מחרוזות אימוג'י שמבדילות במשמעות (מספר, צבע, פעולה).
//   8 ראשיים + 8 מקבילים. התפלגות רמות: 3 / 4 / 1 בשניהם.
// answer = אינדקס התשובה הנכונה ב-options. מנוע הפריטים רשאי לערבב לפי seed.
// המילים (והמילים בצירופים) אינן ב-vocab (set:'exp'), נאכף ב-check-content.js.
// הערה למדידה: מילים כמו elephant ו-mosquito עלולות להיות קלות יותר למי שחשוף לאנגלית, ולכן הרמה נקבעה
// לפי הערכה שיפוטית של שכיחות ואי-בהירות המסיחים, לא לפי נתונים.
//
// audioCheck (תחנה 0, AUDIO-CHECK): שומעים מילה באנגלית ומילה בעברית ובוחרים תמונה מ-3.
//   answer = האימוג'י הנכון (אחד מ-options). כישלון → מסך עזרה.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.data = LT.data || {};

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // [text, level, options[4], answerIndex]
  var WORDS = {
    main: [
      ['cat',      1, ['🐈', '🚗', '🍎', '⚽'], 0],
      ['bird',     1, ['🌳', '🐦', '🏠', '🍞'], 1],
      ['car',      1, ['🐕', '🍎', '🚗', '📖'], 2],
      ['book',     1, ['⚽', '🐟', '🏠', '📖'], 3],
      ['hand',     1, ['✋', '🐦', '🚗', '🍎'], 0],
      ['horse',    2, ['🐄', '🐴', '🍎', '🐟'], 1],
      ['milk',     2, ['🍞', '🚗', '🥛', '🍵'], 2],
      ['bed',      2, ['🚗', '🏠', '🪑', '🛏️'], 3],
      ['shoe',     2, ['🧦', '👞', '🎩', '🍎'], 1],
      ['ball',     2, ['🎁', '🍎', '⚽', '🪁'], 2],
      ['bear',     2, ['🐻', '🍎', '🐕', '🚗'], 0],
      ['elephant', 3, ['🦏', '🦒', '🐘', '🐫'], 2],
      ['squirrel', 3, ['🐇', '🐿️', '🐁', '🦔'], 1],
      ['lizard',   3, ['🐍', '🐊', '🦎', '🐢'], 2],
      ['rice',     3, ['🍚', '🍞', '🍜', '🥔'], 0],
      ['mosquito', 3, ['🐝', '🦟', '🐜', '🦋'], 1]
    ],
    parallel: [
      ['dog',      1, ['🐕', '🏠', '🍞', '⚽'], 0],
      ['tree',     1, ['🚗', '📖', '🌳', '🐟'], 2],
      ['train',    1, ['🍎', '🚆', '🐦', '✋'], 1],
      ['eye',      1, ['🚗', '🍎', '⚽', '👁️'], 3],
      ['hat',      1, ['🐈', '🏠', '🎩', '🍞'], 2],
      ['duck',     2, ['🐟', '🍞', '🦆', '🐑'], 2],
      ['tea',      2, ['🥛', '🍵', '🚗', '🏠'], 1],
      ['sock',     2, ['🍎', '🚗', '🧦', '👞'], 2],
      ['bag',      2, ['🍎', '🚗', '👜', '🏠'], 2],
      ['monkey',   2, ['🍌', '🐘', '🦍', '🐒'], 3],
      ['mouth',    2, ['👄', '🚗', '🍎', '👁️'], 0],
      ['turkey',   3, ['🐔', '🦆', '🦃', '🦅'], 2],
      ['scorpion', 3, ['🦀', '🦂', '🕷️', '🦞'], 1],
      ['cricket',  3, ['🐜', '🦟', '🐝', '🦗'], 3],
      ['spider',   3, ['🕷️', '🦂', '🐛', '🐞'], 0],
      ['bat',      3, ['🐦', '🦇', '🦉', '🦅'], 1]
    ]
  };

  var PHRASES = {
    main: [
      ['two cats',                           1, ['🐈🐈', '🐈', '🐕🐕', '🐈🐕'], 0],
      ['a green heart',                      1, ['💙', '❤️', '💚', '💛'], 2],
      ['three birds',                        1, ['🐦🐦', '🦆🦆🦆', '🐦', '🐦🐦🐦'], 3],
      ['the baby is sleeping',               2, ['👶😭', '👶💤', '👶🍼', '👶😀'], 1],
      ['it is raining',                      2, ['☀️', '❄️', '☔', '🌈'], 2],
      ['a boy and a dog',                    2, ['👧🐕', '👦🐈', '🐕🐕', '👦🐕'], 3],
      ['one green apple and two red apples', 3, ['🍎🍎🍎', '🍏🍏🍎', '🍏🍏🍏', '🍏🍎🍎'], 3],
      ['the boy is playing football',        2, ['👦📖', '👦⚽', '👦🍎', '👦💤'], 1]
    ],
    parallel: [
      ['two cows',                           1, ['🐄', '🐄🐄', '🐑🐑', '🐄🐑'], 1],
      ['a blue heart',                       1, ['💚', '💙', '❤️', '💛'], 1],
      ['four fish',                          1, ['🐟🐟🐟', '🐟🐟', '🐟', '🐟🐟🐟🐟'], 3],
      ['the dog is sleeping',                2, ['🐕🍖', '🐈💤', '🐕💤', '🐕😀'], 2],
      ['it is snowing',                      2, ['☀️', '❄️', '☔', '🌈'], 1],
      ['a girl and a cat',                   2, ['👦🐈', '👧🐕', '👧🐈', '🐈🐈'], 2],
      ['two green apples and one red apple', 3, ['🍎🍎🍏', '🍏🍏🍎', '🍏🍏🍏', '🍎🍎🍎'], 1],
      ['the girl is playing football',       2, ['👧📖', '👧🍎', '👧⚽', '👧💤'], 2]
    ]
  };

  var items = [];
  ['main', 'parallel'].forEach(function (set) {
    var tag = set === 'main' ? 'M' : 'P';
    WORDS[set].forEach(function (r, i) {
      items.push({ id: 'VW-' + tag + pad(i + 1), type: 'word', text: r[0], options: r[2], answer: r[3], level: r[1], set: set });
    });
    PHRASES[set].forEach(function (r, i) {
      items.push({ id: 'VP-' + tag + pad(i + 1), type: 'phrase', text: r[0], options: r[2], answer: r[3], level: r[1], set: set });
    });
  });

  LT.data.listening = items;

  LT.data.audioCheck = {
    en: { text: 'apple', options: ['🍎', '🚗', '🐟'], answer: '🍎' },
    he: { text: 'חתול', options: ['🐈', '🏠', '🍌'], answer: '🐈' }
  };

  // ---- פריטי תרגול (P2; 04 §12 "פריטי תרגול"): 3 לכל משימה, set:'practice', level 1 (הקל ביותר). ----
  // לא מופיעים (מילה, צירוף או תמונת תשובה) במאגר הראשי/המקביל ולא ב-vocab(exp); נאכף ב-check-content.js.
  // VOC-WORD / VOC-PHRASE: אותו מבנה כמו הפריטים (type, text, options, answer=אינדקס, level). מזהים VW-Tnn / VP-Tnn.
  // AUDIO-CHECK: אין מבנה {en,he} אחד לפריט, ולכן כל פריט תרגול מכיל lang ('en'|'he') + text/options/answer כמו audioCheck.en/he.
  //   שני הראשונים הם en ו-he (בסדר הזה). מנוע הפריטים של P2 מגדיר AUDIO-CHECK כמשימה ללא תרגול (noPractice) ולכן התוכן כאן לא בשימוש כרגע.
  LT.data.practice = LT.data.practice || {};
  LT.data.practice['VOC-WORD'] = [
    ['banana',  ['🏠', '🍌', '🐟', '⚽'], 1],
    ['chicken', ['🐔', '🍎', '🚗', '📖'], 0],
    ['foot',    ['🍞', '🐟', '🏠', '🦶'], 3]
  ].map(function (r, i) {
    return { id: 'VW-T' + pad(i + 1), type: 'word', text: r[0], options: r[1], answer: r[2], level: 1, set: 'practice' };
  });
  LT.data.practice['VOC-PHRASE'] = [
    ['two eggs',    ['🥚🥚', '🥚', '🐔🐔', '🥚🐔'], 0],
    ['two bees',    ['🐝', '🐝🐝', '🐞🐞', '🐝🐞'], 1],
    ['three hens',  ['🐔🐔', '🐔🐔🐔', '🦆🦆🦆', '🐔'], 1]
  ].map(function (r, i) {
    return { id: 'VP-T' + pad(i + 1), type: 'phrase', text: r[0], options: r[1], answer: r[2], level: 1, set: 'practice' };
  });
  LT.data.practice['AUDIO-CHECK'] = [
    { lang: 'en', text: 'banana', options: ['🍌', '🚗', '🐟'], answer: '🍌' },
    { lang: 'he', text: 'כלב',    options: ['🐕', '🏠', '🍎'], answer: '🐕' },
    { lang: 'en', text: 'fish',   options: ['🐟', '🏠', '🍎'], answer: '🐟' }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
