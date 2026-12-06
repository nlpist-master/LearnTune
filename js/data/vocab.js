// LearnTune – vocab: מילים באנגלית שאפשר להציג באימוג'י אחד (04 §3.1, 01 §9).
// set:'exp'  = מילות ניסוי V (מילים חדשות להוראה). לא קוגנטים של עברית, לא מילים שכיחות מאוד, לא מופיעות
//              במאגרים אחרים (letters/pa/decoding/listening/rimes) – נאכף ב-tests/content/check-content.js.
// set:'test' = מילים נפוצות לתחנה 4, משימת SPL-REC (שומעים מילה + תמונה, בוחרים כתיב נכון מ-3: המילה ושני כתיבים שגויים).
//              בכוונה נפוצות כדי שהמשימה תמדוד זיהוי כתיב ולא אוצר מילים. אסור להשתמש בהן בניסוי V.
//
// !! freq הוא הערכה שיפוטית (heuristic) בלבד. לא נמדד, לא מבוסס על נורמות או על רשימת משרד החינוך, ולא נבדק על ילדים.
// !! כל הפריטים (freq, he, regular, בחירת האימוג'י והקבוצות ב-vocabConfusable) דורשים סקירה של מבוגר דובר עברית לפני שימוש בשטח.
//
// letters  = מספר האותיות (מחושב מ-w). syll = מספר הברות.
// regular  = true כשהכתיב ניתן לפענוח בכללים מוקדמים (תנועות קצרות, CVCe, צירופי sh/ch/th/ck, ai/ee/ea/oa/oo,
//            אות+r כמו ar/er, צירופי עיצורים) בלי אותיות שותקות ובלי תנועות חריגות. false כשיש אות שותקת (island, ghost, castle),
//            תנועה חריגה (owl, wolf, foot, ow), c/g רכים (gem) או סיומת חריגה (turtle, candle).
// freq     = 'low' = להערכתי פחות ממחצית ילדי כיתות ד'-ה' מכירים את המילה באנגלית; 'mid' = חלק ניכר מהם מכירים.
//            מילים שלהערכתי רוב הילדים מכירים (למשל cherry, corn, candy, bell, spoon, frog, snake) הוסרו מהבריכה (review-P1 M6).
//            מילים ששמן העברי שילדים משתמשים בו הוא שאילה/קוגנט (pretzel, tulip, lobster, goggles, llama, buffalo, skate, speedboat, dartboard ועוד)
//            והוסרו או לא נכנסו (review-P1 L12). מילים שהאימוג'י שלהן דו-משמעי (palm, peak, paw ועוד) לא נכנסו.
// misspell = לפחות 2 כתיבים שגויים סבירים שאינם מילים אמיתיות באנגלית (משמשים כמסיחים ב-T-SPELL וב-SPL-REC).
// he       = תרגום עברי שילד מזהה. אימוג'י: Emoji 12.0 ומטה, בלי ZWJ/גוון עור/דגלים.
// vocabConfusable (בסוף הקובץ) = קבוצות מילות exp שהתמונה או המשמעות שלהן עלולות להתבלבל; לעולם לא באותו סבב (נאכף ב-P3).
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.data = LT.data || {};

  // [w, emoji, he, syll, regular, cat, freq, misspell[]]
  var EXP = [
    // ---- בעלי חיים ----
    ['snail',     '🐌', 'חילזון',       1, true,  'animals', 'low', ['snale', 'snayl']],
    ['swan',      '🦢', 'ברבור',        1, false, 'animals', 'low', ['swon', 'swen']],
    ['squid',     '🦑', 'דיונון',       1, true,  'animals', 'low', ['skwid', 'squed']],
    ['rooster',   '🐓', 'תרנגול',       2, true,  'animals', 'low', ['rooser', 'rewster']],
    ['hedgehog',  '🦔', 'קיפוד',        2, false, 'animals', 'low', ['hejhog', 'hedgehogg']],
    ['peacock',   '🦚', 'טווס',         2, false, 'animals', 'low', ['peecock', 'pekock']],
    ['ladybug',   '🐞', 'פרת משה רבנו', 3, false, 'animals', 'low', ['ladybugg', 'laydibug']],
    ['badger',    '🦡', 'גירית',        2, false, 'animals', 'low', ['badjer', 'badgur']],
    ['otter',     '🦦', 'לוטרה',        2, true,  'animals', 'low', ['oter', 'ottar']],
    ['sloth',     '🦥', 'עצלן',         1, false, 'animals', 'low', ['slawth', 'slothe']],
    ['raccoon',   '🦝', 'דביבון',       2, true,  'animals', 'low', ['raccon', 'rackoon']],
    ['boar',      '🐗', 'חזיר בר',      1, false, 'animals', 'low', ['boir', 'boarr']],
    ['dove',      '🕊️', 'יונה',         1, false, 'animals', 'low', ['duv', 'dovve']],
    ['oyster',    '🦪', 'צדפה',         2, false, 'animals', 'low', ['oister', 'oystur']],
    ['pufferfish','🐡', 'דג נפוח',      3, true,  'animals', 'low', ['puferfish', 'pufferfich']],
    ['ox',        '🐂', 'שור',          1, true,  'animals', 'low', ['oks', 'ocks']],
    ['owl',      '🦉', 'ינשוף',        1, false, 'animals', 'mid', ['oul', 'owel']],
    ['whale',     '🐳', 'לווייתן',      1, true,  'animals', 'mid', ['whail', 'wayl']],
    ['deer',      '🦌', 'צבי',          1, true,  'animals', 'mid', ['deir', 'deere']],
    ['goat',      '🐐', 'עז',           1, true,  'animals', 'mid', ['gote', 'goet']],
    ['eagle',     '🦅', 'נשר',          2, false, 'animals', 'mid', ['eagal', 'egel']],
    ['parrot',    '🦜', 'תוכי',         2, false, 'animals', 'mid', ['parot', 'perrot']],
    ['octopus',   '🐙', 'תמנון',        3, false, 'animals', 'mid', ['octapus', 'octopuss']],
    // ---- אוכל ----
    ['garlic',    '🧄', 'שום',          2, false, 'food', 'low', ['garlik', 'garrlic']],
    ['eggplant',  '🍆', 'חציל',         2, true,  'food', 'low', ['egplant', 'eggplent']],
    ['chestnut',  '🌰', 'ערמון',        2, false, 'food', 'low', ['chestnot', 'chestnutt']],
    ['lettuce',   '🥬', 'חסה',          2, false, 'food', 'low', ['letuce', 'lettus']],
    ['drumstick', '🍗', 'שוק עוף',      2, true,  'food', 'low', ['drumstik', 'drumstic']],
    ['lollipop',  '🍭', 'סוכריה על מקל', 3, true, 'food', 'low', ['lolipop', 'lolepop']],
    ['pear',      '🍐', 'אגס',          1, false, 'food', 'mid', ['paer', 'peir']],
    ['peach',     '🍑', 'אפרסק',        1, true,  'food', 'mid', ['peech', 'peache']],
    ['onion',     '🧅', 'בצל',          2, false, 'food', 'mid', ['unyon', 'onyun']],
    ['honey',     '🍯', 'דבש',          2, false, 'food', 'mid', ['hunny', 'honny']],
    ['peanut',    '🥜', 'בוטן',         2, true,  'food', 'mid', ['peenut', 'peanutt']],
    ['mushroom',  '🍄', 'פטרייה',       2, false, 'food', 'mid', ['mushrume', 'mushroon']],
    ['pumpkin',   '🎃', 'דלעת',         2, false, 'food', 'mid', ['pumpkn', 'pumkin']],
    // ---- חפצים ----
    ['anchor',    '⚓', 'עוגן',         2, false, 'objects', 'low', ['anchur', 'ankor']],
    ['bulb',      '💡', 'נורה',         1, false, 'objects', 'low', ['bulp', 'bulbb']],
    ['plug',      '🔌', 'תקע',          1, true,  'objects', 'low', ['plugg', 'plog']],
    ['thread',    '🧵', 'חוט',          1, false, 'objects', 'low', ['thred', 'thraed']],
    ['yarn',      '🧶', 'צמר',          1, true,  'objects', 'low', ['yern', 'yarne']],
    ['dice',      '🎲', 'קובייה',       1, true,  'objects', 'low', ['dise', 'dyce']],
    ['flashlight','🔦', 'פנס',          2, false, 'objects', 'low', ['flashlite', 'flashlyte']],
    ['purse',     '👛', 'ארנק',         1, false, 'objects', 'low', ['purrse', 'purce']],
    ['sled',      '🛷', 'מזחלת',        1, true,  'objects', 'low', ['sledd', 'slede']],
    ['gem',       '💎', 'אבן חן',       1, false, 'objects', 'low', ['jem', 'gemm']],
    ['lantern',   '🏮', 'פנס נייר',     2, true,  'objects', 'low', ['lantren', 'lanturn']],
    ['hourglass', '⌛', 'שעון חול',     2, false, 'objects', 'low', ['hourglas', 'owerglass']],
    ['ribbon',    '🎀', 'סרט',          2, true,  'objects', 'low', ['ribon', 'ribben']],
    ['compass',   '🧭', 'מצפן',         2, false, 'objects', 'low', ['compas', 'cumpass']],
    ['bathtub',   '🛁', 'אמבטיה',       2, true,  'objects', 'low', ['bathtubb', 'baftub']],
    ['scroll',    '📜', 'מגילה',        1, false, 'objects', 'low', ['skroll', 'scrole']],
    ['bandage',   '🩹', 'תחבושת',       2, false, 'objects', 'low', ['bandige', 'bandaje']],
    ['mailbox',   '📫', 'תיבת דואר',    2, true,  'objects', 'low', ['maelbox', 'malebox']],
    ['newspaper', '📰', 'עיתון',        3, false, 'objects', 'low', ['newspapar', 'nuspaper']],
    ['fountain',  '⛲', 'מזרקה',        2, false, 'objects', 'low', ['fountin', 'fowntain']],
    ['tower',     '🗼', 'מגדל',         2, false, 'objects', 'low', ['towr', 'towar']],
    ['pushpin',   '📌', 'נעץ',          2, false, 'objects', 'low', ['pushpen', 'poshpin']],
    ['ferry',     '⛴️', 'מעבורת',       2, false, 'objects', 'low', ['ferrie', 'fery']],
    ['tram',      '🚊', 'חשמלית',       1, true,  'objects', 'low', ['trahm', 'tramm']],
    ['parachute', '🪂', 'מצנח',         3, false, 'objects', 'low', ['parashute', 'parachoot']],
    ['cart',      '🛒', 'עגלה',         1, true,  'objects', 'low', ['carrt', 'cahrt']],
    ['statue',    '🗽', 'פסל',          2, false, 'objects', 'low', ['statu', 'statchue']],
    ['factory',   '🏭', 'מפעל',         3, false, 'objects', 'low', ['factry', 'factorie']],
    ['luggage',   '🧳', 'מזוודה',       2, false, 'objects', 'low', ['lugage', 'luggige']],
    ['chain',     '⛓️', 'שרשרת',        1, true,  'objects', 'low', ['chane', 'chayn']],
    ['scales',    '⚖️', 'מאזניים',      1, true,  'objects', 'low', ['skales', 'scayls']],
    ['headphones','🎧', 'אוזניות',      2, false, 'objects', 'mid', ['headfones', 'hedphones']],
    ['receipt',   '🧾', 'קבלה',         2, false, 'objects', 'low', ['reciept', 'receapt']],
    ['amulet',    '🧿', 'קמע',          3, false, 'objects', 'low', ['amulit', 'amullet']],
    ['locomotive','🚂', 'קטר',          4, false, 'objects', 'low', ['locomotiv', 'lokomotive']],
    ['railway',   '🛤️', 'מסילת ברזל',   2, false, 'objects', 'low', ['railwai', 'railwey']],
    ['trophy',    '🏆', 'גביע',         2, false, 'objects', 'mid', ['trofy', 'trophie']],
    ['drum',      '🥁', 'תוף',          1, true,  'objects', 'mid', ['drumm', 'drom']],
    ['tent',      '⛺', 'אוהל',         1, true,  'objects', 'mid', ['tant', 'tente']],
    ['kite',      '🪁', 'עפיפון',       1, true,  'objects', 'mid', ['kight', 'kyte']],
    ['candle',    '🕯️', 'נר',           2, false, 'objects', 'mid', ['candel', 'kandle']],
    ['envelope',  '✉️', 'מעטפה',        3, false, 'objects', 'mid', ['enveloap', 'envelupe']],
    ['shield',    '🛡️', 'מגן',          1, false, 'objects', 'mid', ['sheeld', 'sheild']],
    // ---- בגדים ----
    ['scarf',     '🧣', 'צעיף',         1, true,  'clothes', 'low', ['scarff', 'skarf']],
    ['swimsuit',  '🩱', 'בגד ים',       2, false, 'clothes', 'low', ['swimsoot', 'swimsute']],
    ['briefcase', '💼', 'תיק מסמכים',   2, false, 'clothes', 'low', ['breefcase', 'briefcaice']],
    ['sunglasses','🕶️', 'משקפי שמש',    3, false, 'clothes', 'mid', ['sunglases', 'sunglassis']],
    ['glove',     '🧤', 'כפפה',         1, false, 'clothes', 'mid', ['gluv', 'glov']],
    ['boot',      '🥾', 'מגף',          1, true,  'clothes', 'mid', ['bute', 'boott']],
    // ---- כלי עבודה ----
    ['broom',     '🧹', 'מטאטא',        1, true,  'tools', 'low', ['brum', 'broome']],
    ['axe',       '🪓', 'גרזן',         1, false, 'tools', 'low', ['aks', 'acks']],
    ['wrench',    '🔧', 'מפתח ברגים',   1, false, 'tools', 'low', ['rench', 'wrentch']],
    ['toolbox',   '🧰', 'ארגז כלים',    2, true,  'tools', 'low', ['toolboks', 'tulebox']],
    ['crayon',    '🖍️', 'עפרון שעווה',  2, false, 'tools', 'mid', ['crayen', 'craion']],
    ['paintbrush','🖌️', 'מכחול',        2, true,  'tools', 'low', ['paintbrosh', 'painbrush']],
    ['hammer',    '🔨', 'פטיש',         2, true,  'tools', 'mid', ['hamer', 'hammar']],
    // ---- גוף ----
    ['bone',      '🦴', 'עצם',          1, true,  'body', 'low', ['bown', 'boan']],
    ['beard',     '🧔', 'זקן',          1, false, 'body', 'low', ['beerd', 'beaird']],
    ['fist',      '✊', 'אגרוף',        1, true,  'body', 'low', ['fisst', 'fyst']],
    ['footprints','👣', 'עקבות רגליים', 2, false, 'body', 'low', ['footprins', 'futprints']],
    ['juggler',   '🤹', 'לוליין',       2, true,  'people', 'low', ['jugler', 'juggeler']],
    ['brain',     '🧠', 'מוח',          1, true,  'body', 'mid', ['brayn', 'braine']],
    ['tongue',    '👅', 'לשון',         1, false, 'body', 'mid', ['tungue', 'tunge']],
    // ---- טבע ----
    ['sunflower', '🌻', 'חמנייה',       3, false, 'nature', 'low', ['sunflour', 'sonflower']],
    ['comet',     '☄️', 'שביט',         2, true,  'nature', 'low', ['comit', 'commet']],
    ['clover',    '🍀', 'תלתן',         2, false, 'nature', 'low', ['clovur', 'clovar']],
    ['sprout',    '🌱', 'נבט',          1, false, 'nature', 'low', ['sprowt', 'sprought']],
    ['pine',      '🌲', 'אורן',         1, true,  'nature', 'low', ['pyne', 'pien']],
    ['blossom',   '🌼', 'פריחה',        2, true,  'nature', 'low', ['blosom', 'blossum']],
    ['island',    '🏝️', 'אי',           2, false, 'nature', 'mid', ['iyland', 'ilend']],
    ['desert',    '🏜️', 'מדבר',         2, false, 'nature', 'mid', ['dezert', 'dessurt']],
    ['shell',     '🐚', 'צדף',          1, true,  'nature', 'mid', ['shel', 'shelle']],
    ['lightning', '⚡', 'ברק',          2, false, 'nature', 'mid', ['litning', 'lightnning']],
    // ---- פנטזיה ודמויות ----
    ['fairy',     '🧚', 'פיה',          2, false, 'fantasy', 'mid', ['fairry', 'fayry']]
  ];

  // מילים נפוצות לכתיב (SPL-REC). אותו מבנה.
  var TEST = [
    ['cake',   '🍰', 'עוגה',    1, true,  'food',    'mid', ['kake', 'caik']],
    ['boat',   '⛵', 'סירה',    1, true,  'objects', 'mid', ['bote', 'boet']],
    ['rain',   '🌧️', 'גשם',     1, true,  'nature',  'mid', ['rane', 'raen']],
    ['shirt',  '👕', 'חולצה',   1, false, 'clothes', 'mid', ['shert', 'shurt']],
    ['money',  '💰', 'כסף',     2, false, 'objects', 'mid', ['muny', 'mony']],
    ['smile',  '😊', 'חיוך',    1, true,  'people',  'mid', ['smyle', 'smial']],
    ['chair',  '🪑', 'כיסא',    1, false, 'objects', 'mid', ['chare', 'cheir']],
    ['truck',  '🚚', 'משאית',   1, true,  'objects', 'mid', ['truk', 'truc']],
    ['flower', '🌸', 'פרח',     2, false, 'nature',  'mid', ['flowr', 'flouer']],
    ['mouse',  '🐭', 'עכבר',    1, false, 'animals', 'mid', ['mouce', 'mowse']],
    ['sleep',  '😴', 'לישון',   1, true,  'people',  'mid', ['sleap', 'slepe']],
    ['star',   '⭐', 'כוכב',    1, true,  'nature',  'mid', ['staar', 'stahr']],
    ['snow',   '❄️', 'שלג',     1, true,  'nature',  'mid', ['snoe', 'sno']],
    ['bike',   '🚲', 'אופניים', 1, true,  'objects', 'mid', ['biek', 'bik']],
    ['water',  '💧', 'מים',     2, false, 'nature',  'mid', ['wotar', 'wawter']],
    ['fire',   '🔥', 'אש',      1, false, 'nature',  'mid', ['fier', 'fyre']],
    // 8 מילים נוספות (P2): מנוע הפריטים לוקח main = 12 הראשונות ו-parallel = 12 האחרונות, ולכן 24 מילים נותנות שני חלונות זרים.
    ['sheep',  '🐑', 'כבשה',    1, true,  'animals', 'mid', ['shep', 'sheap']],
    ['bread',  '🍞', 'לחם',     1, false, 'food',    'mid', ['bredd', 'braed']],
    ['cloud',  '☁️', 'ענן',     1, false, 'nature',  'mid', ['clowd', 'cloude']],
    ['candy',  '🍬', 'סוכרייה', 2, false, 'food',    'mid', ['kandy', 'candie']],
    ['spoon',  '🥄', 'כף',      1, true,  'objects', 'mid', ['spune', 'spoone']],
    ['castle', '🏰', 'טירה',    2, false, 'fantasy', 'mid', ['cassle', 'kastle']],
    ['phone',  '📱', 'טלפון',   1, false, 'objects', 'mid', ['fone', 'phoan']],
    ['ghost',  '👻', 'רוח רפאים', 1, false, 'fantasy', 'mid', ['gost', 'goast']]
  ];

  function expand(rows, set) {
    return rows.map(function (r) {
      return {
        w: r[0], emoji: r[1], he: r[2], letters: r[0].length, syll: r[3], regular: r[4],
        cat: r[5], freq: r[6], misspell: r[7], set: set
      };
    });
  }

  LT.data.vocab = expand(EXP, 'exp').concat(expand(TEST, 'test'));

  // פריטי תרגול ל-SPL-REC (P2; 04 §12 "פריטי תרגול"): באותו מבנה כמו מילות test, set:'practice', מחוץ לבריכת vocab (לא exp ולא test),
  // כך שאינם בחלון main או parallel של המשימה. נאכף ב-check-content.js. מילים נפוצות מאוד, כתיב רגולרי, שני כתיבים שגויים שאינם מילים.
  LT.data.practice = LT.data.practice || {};
  LT.data.practice['SPL-REC'] = expand([
    ['ant',   '🐜', 'נמלה', 1, true, 'animals', 'mid', ['annt', 'antt']],
    ['crab',  '🦀', 'סרטן', 1, true, 'animals', 'mid', ['crabb', 'krab']],
    ['tooth', '🦷', 'שן',   1, true, 'people',  'mid', ['tuth', 'toth']]
  ], 'practice');

  // קבוצות מילות exp שהתמונה או המשמעות שלהן עלולות להתבלבל אצל ילד. מילים מאותה קבוצה לא ייכנסו לאותו סבב בניסוי V
  // (נאכף ב-P3; המבנה נבדק ב-tests/content/check-content.js). מילה מופיעה בקבוצה אחת לכל היותר.
  LT.data.vocabConfusable = [
    ['thread', 'yarn'],                              // חוט / צמר
    ['garlic', 'onion'],                             // שום / בצל
    ['chestnut', 'peanut'],                          // שני אגוזים חומים
    ['squid', 'octopus'],                            // יצורי ים רכים
    ['shell', 'oyster'],                             // צדפים
    ['swan', 'dove'],                                // ציפורים לבנות
    ['badger', 'raccoon'],                           // יונקים קטנים עם סימון שחור-לבן
    ['clover', 'sprout'],                            // צמחים ירוקים קטנים
    ['blossom', 'sunflower'],                        // פרחים צהובים
    ['flashlight', 'lantern', 'bulb', 'candle', 'pumpkin'], // מקורות אור (הדלעת בתמונה היא פנס דלעת)
    ['axe', 'hammer', 'wrench', 'toolbox'],          // כלי עבודה
    ['mailbox', 'envelope'],                         // דואר
    ['scroll', 'newspaper', 'receipt'],              // נייר כתוב
    ['purse', 'briefcase', 'luggage'],               // תיקים ומזוודות
    ['tram', 'railway', 'locomotive'],               // רכבות ומסילות
    ['paintbrush', 'crayon'],
    ['drum', 'drumstick']                            // תוף / שוק עוף (drumstick)
  ];
})(typeof window !== 'undefined' ? window : globalThis);
