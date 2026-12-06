// LearnTune – rimes: משפחות חרוז (rime = תנועה + עיצור סוגר) של מילות CVC, לניסוי D ולשיטות C/W (01 §5.1, §5.3).
// בכל משפחה ≥7 מילים. לכל מילה 2 foils = מילים אמיתיות בלבד (מושמעות ע"י TTS, שמקריא מילים בדויות בצורה לא עקבית).
// ה-foils שונים מהמילה בצליל אחד, רצוי בתנועה (bug → bag, big); כשאין מילה אמיתית כזו משתנה העיצור.
// אף foil אינו חבר באותה משפחה (לא נגמר באותו rime). אין מילים פוגעניות; נמנענו ממילים שעלולות להיות רגישות (כמו pig, ham).
// אותיות פותחות ומילות מפתח לצליל הפותח: ב-LT.data.letters (keyword).
// שימו לב: מילים ממאגר זה לא מופיעות ב-decoding (פריטי תחנה 4) ולא ב-vocab; הנאכף ב-check-content.js.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.data = LT.data || {};

  // כל שורה: [rime, ['מילה foil1 foil2', ...]]
  var FAMILIES = [
    ['ug', ['bug bag big', 'hug hog hum', 'jug jig jog', 'mug mud mum', 'rug rag rig', 'tug tag tub', 'dug dig dog', 'lug log leg', 'pug peg pun']],
    ['ot', ['cot cat cut', 'dot dog date', 'hot hat hit', 'jot jet jut', 'lot let light', 'pot pat pit', 'rot rat rut']],
    ['et', ['bet bat bit', 'jet jot jut', 'let lit lot', 'met mat mitt', 'net nut not', 'pet pat pit', 'set sat sit', 'vet vat vote', 'wet wit wait']],
    ['at', ['bat bet bit', 'cat cot cut', 'hat hit hot', 'mat met mutt', 'pat pet pit', 'rat rot rut', 'sat set sit', 'vat vet vote']],
    ['ig', ['big bag bug', 'dig dog dug', 'fig fog fin', 'gig gag gap', 'jig jog jug', 'rig rag rug', 'wig wag win']],
    ['ap', ['cap cop cup', 'lap lip lamp', 'map mop mope', 'nap nip nape', 'rap rip rope', 'sap sip seep', 'tap tip tape']],
    ['in', ['bin ban bun', 'din dine den', 'fin fan fun', 'kin can king', 'pin pan pen', 'tin tan ton', 'win won wine']],
    ['ab', ['cab cub cob', 'dab dub dad', 'gab gap gag', 'jab job jib', 'lab lob lap', 'nab nib nub', 'tab tub tap']],
    ['og', ['bog bag big', 'cog cot cod', 'dog dig dug', 'fog fig fox', 'hog hug hot', 'jog jig jug', 'log lug leg']],
    ['ub', ['cub cab cob', 'hub hug hum', 'rub rib rug', 'sub sob sum', 'tub tab tug', 'dub dab dug', 'nub nab nib']],
    ['id', ['bid bad bud', 'did dad dud', 'hid had hood', 'kid kit kin', 'lid lad led', 'rid red rod', 'mid mad mud']],
    ['ag', ['bag bug big', 'lag leg log', 'nag nap nab', 'rag rug rig', 'tag tug tap', 'wag wig wax', 'jag jog jig']],
    ['ip', ['dip deep dive', 'hip hop hope', 'lip lap leap', 'nip nap nape', 'rip rap rope', 'sip sap seep', 'tip tap tape']],
    ['ad', ['bad bed bud', 'dad did dud', 'had hid hood', 'lad led lid', 'mad mud mood', 'pad pod paid', 'sad sod seed']],
    ['it', ['bit bat bet', 'fit fate feet', 'hit hat hot', 'kit cat cut', 'pit pat pet', 'sit sat set', 'wit wet white', 'lit lot let']],
    ['an', ['ban bun bin', 'can cone cane', 'fan fun fin', 'man men mine', 'pan pen pin', 'ran run rang', 'tan ton tin', 'van vain vine']],
    ['op', ['hop hip hope', 'mop map mope', 'pop pup pipe', 'top tip tape', 'cop cap cup', 'lop lap lip', 'sop sap sip']],
    ['ut', ['cut cat cot', 'gut get got', 'hut hat hot', 'jut jet jot', 'nut net not', 'rut rat rot', 'but bat bet']],
    ['en', ['den din done', 'fen fan fin', 'hen her hex', 'men man mean', 'pen pan pin', 'ten tan tin', 'yen yes yet']]
  ];

  LT.data.rimes = FAMILIES.map(function (f) {
    return {
      rime: f[0],
      words: f[1].map(function (s) {
        var p = s.split(' ');
        return { w: p[0], foils: [p[1], p[2]] };
      })
    };
  });
})(typeof window !== 'undefined' ? window : globalThis);
