// LearnTune – decoding: פריטי DEC-WORD ו-DEC-SIGHT (01 §3 תחנה 4). הילד רואה מילה כתובה, שומע 3 הקראות
// (המילה + 2 foils) ובוחר את זו שנקראת נכון. המילים אמיתיות ולא שכיחות מאוד, כדי שהמשימה תבדוק פענוח ולא זיהוי.
// foils = מילים אמיתיות בלבד (הקראה ממוחשבת של מילים בדויות אינה עקבית), בדרך כלל באותה אות פותחת ובתנועה שונה.
//
// main: 16 = 8 cvc + 4 cvce + 4 digraph, ועוד 6 sight.  parallel: אותו מבנה, למקביל (סבב אימות).
//  cvc     : צליל-תנועה-צליל. כולל סיומות ck/ll/ss/zz (עדיין 3 צלילים), כי יש מעט מילות CVC "טהורות" שאינן
//            בקבוצת ה-rimes (ו-check-content אוסר חפיפה עם rimes). טהורות: hem, fax, rim, pup, wed.
//  cvce    : תנועה ארוכה עם e שותקת; ה-foil הראשון הוא גרסת התנועה הקצרה (dime / dim).
//  digraph : sh / th / ch או צירוף עיצורים בתחילת המילה.
//  sight   : מילים חריגות שכיחות. ה-foils הן מילים אמיתיות דומות חזותית, והמסיח הרגולרי (own, wash...) הוא הקראה שגויה טיפוסית.
// אין כאן אף מילה (ולא foil) מקבוצות ה-rimes או מ-vocab.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.data = LT.data || {};

  // [kind, w, foil1, foil2]
  var MAIN = [
    ['cvc', 'hem', 'hum', 'him'],
    ['cvc', 'fax', 'fix', 'fox'],
    ['cvc', 'peck', 'pack', 'pick'],
    ['cvc', 'deck', 'dock', 'duck'],
    ['cvc', 'rim', 'ram', 'roam'],
    ['cvc', 'pill', 'pull', 'poll'],
    ['cvc', 'tuck', 'tack', 'tick'],
    ['cvc', 'dull', 'dill', 'doll'],
    ['cvce', 'dime', 'dim', 'dome'],
    ['cvce', 'robe', 'rob', 'rib'],
    ['cvce', 'rake', 'rack', 'rock'],
    ['cvce', 'tale', 'tell', 'till'],
    ['digraph', 'mash', 'mesh', 'mush'],
    ['digraph', 'thin', 'than', 'then'],
    ['digraph', 'chop', 'chap', 'chip'],
    ['digraph', 'flip', 'flap', 'flop'],
    ['sight', 'you', 'your', 'yes'],
    ['sight', 'said', 'sail', 'seed'],
    ['sight', 'one', 'own', 'on'],
    ['sight', 'was', 'wash', 'wax'],
    ['sight', 'there', 'three', 'these'],
    ['sight', 'come', 'cone', 'cope']
  ];

  var PARALLEL = [
    ['cvc', 'pup', 'pun', 'pep'],
    ['cvc', 'wed', 'wad', 'weed'],
    ['cvc', 'hull', 'hill', 'hall'],
    ['cvc', 'moss', 'mess', 'miss'],
    ['cvc', 'gull', 'gill', 'gall'],
    ['cvc', 'sack', 'sick', 'sock'],
    ['cvc', 'fuzz', 'fizz', 'fuss'],
    ['cvc', 'neck', 'nick', 'knock'],
    ['cvce', 'dune', 'done', 'dine'],
    ['cvce', 'woke', 'wok', 'wick'],
    ['cvce', 'rude', 'rod', 'red'],
    ['cvce', 'mule', 'mill', 'mull'],
    ['digraph', 'rich', 'rash', 'rush'],
    ['digraph', 'moth', 'math', 'mouth'],
    ['digraph', 'swim', 'swam', 'swum'],
    ['digraph', 'drip', 'drop', 'drab'],
    ['sight', 'have', 'hive', 'hay'],
    ['sight', 'were', 'wore', 'here'],
    ['sight', 'they', 'them', 'theme'],
    ['sight', 'what', 'white', 'wheat'],
    ['sight', 'some', 'same', 'sore'],
    ['sight', 'who', 'how', 'shoe']
  ];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function build(rows, set) {
    var tag = set === 'main' ? 'M' : 'P';
    var nDec = 0, nSight = 0;
    return rows.map(function (r) {
      var id = r[0] === 'sight' ? 'SGT-' + tag + pad(++nSight) : 'DEC-' + tag + pad(++nDec);
      return { id: id, w: r[1], foils: [r[2], r[3]], kind: r[0], set: set };
    });
  }

  LT.data.decoding = build(MAIN, 'main').concat(build(PARALLEL, 'parallel'));

  // ---- פריטי תרגול (P2; 04 §12 "פריטי תרגול"): 3 לכל משימה, אותו מבנה, set:'practice'. ----
  // DEC-WORD: מילות cvc פשוטות. DEC-SIGHT: מילות סף נפוצות עם מסיח של הקראה רגולרית שגויה. אף מילה (או foil) אינה במאגר הראשי/המקביל,
  // ב-rimes או ב-vocab; נאכף ב-check-content.js. מזהים DEC-Tnn / SGT-Tnn.
  function practice(rows, prefix, kind) {
    return rows.map(function (r, i) {
      return { id: prefix + '-T' + pad(i + 1), w: r[0], foils: [r[1], r[2]], kind: kind, set: 'practice' };
    });
  }
  LT.data.practice = LT.data.practice || {};
  LT.data.practice['DEC-WORD'] = practice([['nod', 'nun', 'nit'], ['fed', 'fad', 'fib'], ['yap', 'yum', 'yep']], 'DEC', 'cvc');
  LT.data.practice['DEC-SIGHT'] = practice([['of', 'off', 'if'], ['are', 'arm', 'ape'], ['do', 'doe', 'does']], 'SGT', 'sight');
})(typeof window !== 'undefined' ? window : globalThis);
