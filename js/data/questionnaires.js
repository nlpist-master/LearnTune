// LearnTune – questionnaires: שאלון ילד (תחנה 0, ושוב בסוף מעבדת הלמידה) ושאלון הורה (01 §3, 04 §3.1).
// כל התשובות נשמרות מקומית ומשמשות להקשר בלבד: לא לציון, לא לאבחנה, בלי ספי חיתוך (00 סינתזה, FEEL ו-EXP).
//
// child: 8 פריטים, 2 לכל ממד: enjoy (הנאה), confidence (ביטחון), calm (רוגע = היעדר חרדה), motivation (מוטיבציה).
//   כל הפריטים מנוסחים בכיוון חיובי, ולכן 5 = הכי חיובי תמיד, ו"חרדה" נמדדת דרך פריטי רוגע (ציון גבוה = רגוע).
//   זה תיאורי בלבד: אין כלי חרדה מאומת בעברית לגיל הזה. הנוסח ניטרלי למין (בלי רכיבי זכר/נקבה) כדי שההקראה תהיה תקינה.
//   speakHe = הטקסט להקראה (הקול העברי), זהה לטקסט המוצג כאן כי אין בו סימני "/".
// faces: 5 פרצופים עם תווית מילולית; v = הערך שנשמר (1 = הכי שלילי, 5 = הכי חיובי).
// parent: 15 פריטים. type: 'choice' (options = [{v, he}]) | 'number' (min/max/unit אופציונליים) | 'text'.
//   כל הפריטים רשאיים להישאר ריקים (דילוג), והערך הנשמר אז הוא null.
//   התאמה לרשימה ב-01 §3 (17 רכיבים): "כיתה" לא נשאלת כי היא כבר בפרופיל הילד; שמיעה וראייה מאוחדות בפריט אחד;
//   "מאז מתי" של קושי בעברית מוכלל באפשרויות הפריט.
//   מזהים שמיועדים לשימוש מנועי ההתאמה וההפניה: hebrewDifficulty (S3, הוראות מוקראות), familyHistory (S4),
//   hearingVision, speechDelay, attention (S6).
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.data = LT.data || {};

  function opts(pairs) {
    return pairs.map(function (p) { return { v: p[0], he: p[1] }; });
  }

  var child = [
    { id: 'enjoy1',  dim: 'enjoy',      he: 'כיף לי ללמוד אנגלית.' },
    { id: 'enjoy2',  dim: 'enjoy',      he: 'מעניין אותי לשמוע שירים וסרטונים באנגלית.' },
    { id: 'conf1',   dim: 'confidence', he: 'קל לי באנגלית.' },
    { id: 'conf2',   dim: 'confidence', he: 'יש לי ביטחון לענות כששואלים אותי באנגלית.' },
    { id: 'calm1',   dim: 'calm',       he: 'כשצריך לקרוא באנגלית בקול, רגוע לי.' },
    { id: 'calm2',   dim: 'calm',       he: 'זה בסדר מבחינתי לטעות באנגלית.' },
    { id: 'motiv1',  dim: 'motivation', he: 'בא לי ללמוד עוד אנגלית.' },
    { id: 'motiv2',  dim: 'motivation', he: 'חשוב לי לדעת אנגלית.' }
  ].map(function (q) {
    q.speakHe = q.he;
    return q;
  });

  var faces = [
    { v: 1, emoji: '🙁', he: 'ממש לא' },
    { v: 2, emoji: '😕', he: 'קצת לא' },
    { v: 3, emoji: '😐', he: 'ככה-ככה' },
    { v: 4, emoji: '🙂', he: 'די כן' },
    { v: 5, emoji: '😀', he: 'ממש כן' }
  ];

  var parent = [
    { id: 'startGrade', type: 'choice',
      he: 'באיזו כיתה ילדך התחיל ללמוד אנגלית בבית הספר?',
      options: opts([['g1', "כיתה א' או לפני"], ['g2', "כיתה ב'"], ['g3', "כיתה ג'"], ['g4', "כיתה ד'"], ['g5', "כיתה ה'"], ['unknown', 'לא יודע/ת']]) },
    { id: 'weeklyHours', type: 'number', min: 0, max: 10, unit: 'שעות שבועיות',
      he: 'כמה שעות שבועיות של אנגלית יש לילדך בבית הספר?' },
    { id: 'privateLessons', type: 'choice',
      he: 'האם ילדך לומד אנגלית בשיעורים פרטיים או בחוג?',
      options: opts([['no', 'לא'], ['now', 'כן, כיום'], ['past', 'כן, בעבר']]) },
    { id: 'homeLanguages', type: 'text',
      he: 'אילו שפות מדברים בבית?' },
    { id: 'otherScript', type: 'choice',
      he: 'האם ילדך קורא או כותב גם בכתב נוסף?',
      options: opts([['no', 'לא'], ['cyrillic', 'כן, קירילי (למשל רוסית)'], ['arabic', 'כן, ערבית'], ['other', 'כן, כתב אחר']]) },
    { id: 'englishAtHome', type: 'choice',
      he: 'באיזו מידה מדברים או קוראים אנגלית בבית?',
      options: opts([['rare', 'כמעט לא'], ['some', 'לפעמים'], ['often', 'לעיתים קרובות'], ['main', 'אנגלית היא אחת משפות הבית']]) },
    { id: 'mediaHours', type: 'number', min: 0, max: 40, unit: 'שעות בשבוע',
      he: 'כמה שעות בשבוע ילדך צופה, משחק או שומע תוכן באנגלית?',
      hint: 'סרטונים, משחקים ושירים. אם הוא צופה עם כתוביות, אפשר לציין זאת בשדה האחרון.' },
    { id: 'hebrewDifficulty', type: 'choice',
      he: 'האם יש לילדך קושי בקריאה או בכתיבה בעברית, ומאז מתי?',
      options: opts([['none', 'אין קושי'], ['some-recent', 'קושי קל, התחיל לאחרונה'], ['some-long', 'קושי קל, כבר כמה שנים'],
                     ['major-recent', 'קושי משמעותי, התחיל לאחרונה'], ['major-long', 'קושי משמעותי, כבר כמה שנים']]) },
    { id: 'priorSupport', type: 'choice',
      he: 'האם ילדך קיבל בעבר תמיכה לימודית או הערכה מקצועית, כמו אבחון דידקטי או פסיכולוגי?',
      options: opts([['no', 'לא'], ['support', 'תמיכה לימודית בלבד'], ['assessment', 'הערכה מקצועית בלבד'], ['both', 'גם תמיכה וגם הערכה'], ['unknown', 'לא יודע/ת']]) },
    { id: 'familyHistory', type: 'choice',
      he: 'האם במשפחה הקרובה (הורים או אחים) יש קושי מתמשך בקריאה?',
      options: opts([['yes', 'כן'], ['no', 'לא'], ['unknown', 'לא יודע/ת']]) },
    { id: 'hearingVision', type: 'choice',
      he: 'האם יש חשש לגבי השמיעה או הראייה של ילדך?',
      options: opts([['none', 'לא, נבדקו ואין חשש'], ['hearing', 'יש חשש לגבי שמיעה'], ['vision', 'יש חשש לגבי ראייה'], ['both', 'יש חשש לגבי שניהם'], ['unchecked', 'לא נבדקו לאחרונה']]) },
    { id: 'speechDelay', type: 'choice',
      he: 'האם היה בעבר עיכוב בדיבור או בשפה אצל ילדך?',
      options: opts([['no', 'לא'], ['past', 'כן, והוא הסתדר'], ['ongoing', 'כן, והוא עדיין קיים'], ['unknown', 'לא יודע/ת']]) },
    { id: 'attention', type: 'choice',
      he: 'האם יש לך חששות לגבי הקשב והריכוז של ילדך?',
      options: opts([['no', 'לא'], ['some', 'קצת'], ['yes', 'כן'], ['known', 'כבר נבדק או בטיפול']]) },
    { id: 'impression', type: 'choice',
      he: 'מה ההתרשמות שלך מרמת האנגלית של ילדך, ביחס לילדים בכיתתו?',
      options: opts([['below', 'נמוכה יותר'], ['similar', 'דומה'], ['above', 'גבוהה יותר'], ['unknown', 'קשה לי לדעת']]) },
    { id: 'concern', type: 'text',
      he: 'יש משהו נוסף שחשוב לך שנדע, או דאגה מרכזית?' }
  ];

  LT.data.questionnaires = { child: child, parent: parent, faces: faces };
})(typeof window !== 'undefined' ? window : globalThis);
