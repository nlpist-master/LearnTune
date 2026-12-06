# LearnTune – חוזים בין מודולים וקריטריוני קבלה (P0)

תאריך: 2026-12-06 · נכתב ע"י Opus בשלב P0 · מבוסס על [01](01-educational-model.md), [02](02-spec-architecture-plan.md) ו-[03 §13](03-implementation-handoff.md)

> **מה זה המסמך הזה:** "חוזה" הוא הגדרה מוסכמת של מה כל מודול מקבל ומה הוא מחזיר. כל סוכן פיתוח עובד לפי המסמך הזה, ולכן אפשר לבנות מודולים במקביל בלי שיתנגשו.
> אם חוזה צריך להשתנות, Opus מעדכן כאן **לפני** שמשנים קוד, ורושם את השינוי ביומן השינויים (§12).
> במקרה של סתירה: 01 ו-02 קובעים את **ה"מה"** (חינוכי ומוצרי). המסמך הזה קובע את **ה"איך"** (שמות, מבנים, ממשקים).

---

## 0. פרשנויות יישום שנדרשו (לא החלטות חדשות; ניתנות לשינוי ב-config)

במעבר מהמפרט לקוד נמצאו כמה נקודות שהמפרט לא מגדיר עד הסוף, או שיש בהן מתח פנימי. כל אחת מקבלת כאן ברירת מחדל, מרוכזת ב-`config.js`, **ומוצגת למשתמש** לאישור או לשינוי לפני השלב שבו היא נכנסת לשימוש (P3/P4).

| # | הנקודה במפרט | הבעיה | ברירת המחדל ביישום |
|---|---|---|---|
| I-1 | "גבוהה יחסית" דורשת ≥6 סבבים (01 §6); המסלול המלא הוא 5 סבבים (01 §1) | במסלול המלא כפי שהוגדר, "גבוהה יחסית" אינה ניתנת להשגה | `tracks.full.rounds = 5` נשאר. ההורה יכול להפעיל **סבב 6 אופציונלי** ("סבב חיזוק"). בלעדיו הרמה המרבית היא "בינונית". **ממתין לאישור המשתמש לפני P3.** |
| I-2 | שער הנתונים: פחות מ-4 סבבים → "אין מספיק מידע" (01 §6); המסלול המקוצר הוא 3 סבבים, עם תקרה "נמוכה" | לפי השער, המסלול המקוצר תמיד ייתן "אין מספיק מידע", והתקרה "נמוכה" לא תושג לעולם | `conf.gate.minRoundsShort = 3`: במסלול המקוצר השער הוא 3 סבבים, והתקרה נשארת "נמוכה" |
| I-3 | ניסוי D: 3 מילות העברה לשיטה בסבב → 15 פריטים ב-5 סבבים; השער דורש 16, ו"בינונית" דורשת 20 | אם רק המבחן המושהה נספר, ניסוי D לעולם לא עובר את השער | בניסוי D ה"אחרי" = **המבחן המיידי והמושהה יחד** של מילות ההעברה (6 פריטים לשיטה בסבב). הבדיקה "אותו כיוון במיידי ובמושהה" מחושבת בנפרד. בניסוי V התוצא הראשי נשאר המושהה בלבד (8 פריטים לשיטה בסבב) |
| I-4 | "שתי השיטות מעל הביקורת" (01 §6, בינונית) | לא מוגדר כמה "מעל" | לפי אותו סף של שלב 2: אפקט שיטה (שיטה פחות ביקורת) ≥ 15 נק' אחוז |
| I-5 | "ניצחון ב-4 מתוך 5" / "5 מתוך 6" | לא מוגדר עם מספר סבבים אחר | שבר ניצחונות: בינונית ≥ 0.8 מהסבבים; גבוהה ≥ 5/6. תיקו נספר בסבבים אבל לא כניצחון |
| I-6 | עצירה מוקדמת (4 טעויות רצופות) מול "פחות מ-75% מהפריטים הושלמו → ביטחון נמוך" | משימה שנעצרה בכלל העצירה תיחשב "לא הושלמה" | עצירה לפי הכלל = סיום תקין. הציון מחושב מתוך הפריטים שהועברו. "לא הושלם" = מפגש שננטש לפני סוף המשימה |
| I-7 | ציון תחום שמורכב ממשימות עם מספר אפשרויות שונה (למשל PA: 3, LET: 4) | מבחן בינומי רגיל מניח הסתברות ניחוש אחת | בדיקת "מעל ניחוש" לתחום משתמשת בהתפלגות Poisson-Binomial מדויקת (סכום הניחושים של כל הפריטים) |
| I-8 | ייבוא במצב "החלפה" דורש "גיבוי אוטומטי לפני החלפה" | לא מוגדר לאן | לפני החלפה **יורד קובץ** `learntune-before-import-YYYY-MM-DD.json` עם המצב הנוכחי, ורק אחר כך מתבצעת ההחלפה |
| I-9 | מבחן המעקב בניסוי V כולל T-MEAN ו-T-RECALL לכל מילות הניסוי (50 מילים → 100 פריטים) | ארוך מדי למפגש אחד | המבחן מתחלק לחלקים של עד 25 פריטים. כל החלקים חייבים להתבצע בחלון 7–9 הימים. ההשהיה נרשמת לכל חלק |

---

## 1. מוסכמות כלליות

### 1.1 קבצים וטעינה
- כל קובץ JS הוא **IIFE** (פונקציה שרצה מיד) שנרשם לאובייקט הגלובלי `LT`, ועובד **גם בדפדפן וגם ב-Node**:
```js
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  // ... קוד המודול ...
  LT.stats = { /* API ציבורי */ };
})(typeof window !== 'undefined' ? window : globalThis);
```
- אין `import`/`export`, אין `require` בתוך קובצי `js/`. בדיקות Node טוענות קבצים עם `require()` בסדר הנכון, דרך `tests/helpers/load.js` (§10.1).
- `var`/`let`/`const` ו-ES2020 מותרים (Chrome/Edge עדכניים). אין תחביר שדורש Build.
- **סדר הטעינה ב-`index.html`** (קבוע; מודול רשאי להשתמש רק במודולים שנטענו לפניו **בזמן טעינה**, ובכל מודול בזמן ריצה):
  1. `js/core/util.js`
  2. `js/data/config.js`, `js/data/texts.js`, `letters.js`, `vocab.js`, `rimes.js`, `pa.js`, `decoding.js`, `hebrew.js`, `listening.js`, `questionnaires.js`
  3. `js/engine/stats.js`, `items.js`, `assessment.js`, `experiments.js`, `confidence.js`, `adapt.js`, `referral.js`, `report.js`
  4. `js/core/storage.js`, `js/core/speech.js`, `js/core/router.js`
  5. `js/ui/components.js`, `home.js`, `kid-map.js`, `task-views.js`, `teach-views.js`, `task-runner.js`, `questionnaire.js`, `parents.js`
  6. `js/ui/app.js` (אחרון; מתחיל ב-`DOMContentLoaded`)
- קובץ שעוד לא קיים בשלב מסוים **לא** נכלל ב-`index.html` עד שנוצר.

### 1.2 שמות במרחב `LT`
| מרחב | קובץ | שכבה |
|---|---|---|
| `LT.util` | core/util.js | core (טהור ברובו; עזרי DOM מופרדים ב-`LT.util.dom`) |
| `LT.config` | data/config.js | data |
| `LT.data.texts`, `LT.data.letters`, `LT.data.vocab`, `LT.data.rimes`, `LT.data.pa`, `LT.data.decoding`, `LT.data.hebrew`, `LT.data.listening`, `LT.data.questionnaires` | data/*.js | data |
| `LT.stats`, `LT.items`, `LT.assessment`, `LT.experiments`, `LT.confidence`, `LT.adapt`, `LT.referral`, `LT.report` | engine/*.js | engine |
| `LT.storage`, `LT.speech`, `LT.router` | core/*.js | core |
| `LT.ui.components`, `LT.ui.screens.<name>`, `LT.ui.taskRunner`, `LT.ui.taskViews`, `LT.ui.teachViews`, `LT.app` | ui/*.js | ui |

### 1.3 כללי שכבות (נבדקים בביקורת)
- `js/engine/*` ו-`js/data/*`: **אסור** `document`, `window` (מלבד ה-IIFE), `localStorage`, `Date.now()`, `Math.random()`. זמן מגיע כפרמטר `now` (מספר ms), ואקראיות מגיעה דרך `seed`.
- `js/core/util.js`: החלק הטהור (`rng`, `shuffle`, `hash`, תאריכים, `editDistance`) נבדק ב-Node. עזרי ה-DOM יושבים תחת `LT.util.dom` ונקראים רק בדפדפן.
- כל הספים: **רק** ב-`LT.config`. מספר קסם בקוד המנוע = ממצא בביקורת.
- כל מחרוזת שמוצגת למשתמש: ב-`LT.data.texts` או בקובץ התוכן. לא מחרוזות עבריות מפוזרות בקוד UI (חריג: `aria-label` טכני קצר).
- כל מילה באנגלית בממשק נעטפת ב-`<span lang="en" dir="ltr">`.

### 1.4 זמן, מזהים ואקראיות
- זמן: מספר ms מאז epoch. בדפדפן מקבלים אותו רק דרך `LT.util.now()` = `Date.now() + debugOffsetMs`.
- מזהה ילד: `'c' + Date.now().toString(36) + 4 תווים אקראיים` (מ-`crypto.getRandomValues`).
- `LT.util.rng(seed) → () => number` (mulberry32, מחזיר [0,1)). `seed` הוא מספר שלם 32-bit.
- `LT.util.hash(str) → uint32` (FNV-1a). גזירת seed משנה: `LT.util.subSeed(seed, label) = hash(seed + ':' + label)`.
- `LT.util.shuffle(arr, rng) → מערך חדש` (Fisher-Yates; לא משנה את המקור).
- `LT.util.pick(arr, k, rng) → k איברים שונים`.
- `LT.util.editDistance(a, b) → number` (Levenshtein, case-insensitive).
- `LT.util.dateStamp(ms) → 'YYYY-MM-DD'` (שעון מקומי).

---

## 2. מבני נתונים

### 2.1 פריט (Item) – מה שהמנוע מייצר וה-UI מציג
```js
Item = {
  id: 'LET-NAME:b',          // יציב: `${taskId}:${key}`; ייחודי בתוך המשימה במפגש
  taskId: 'LET-NAME',        // מזהה משימה (§3.2)
  view: 'pick' | 'pick-audio' | 'type' | 'digits' | 'faces',
  prompt: {
    he: 'איזו אות שמעת?',      // הוראה בעברית: מוצגת תמיד, מוקראת בכפתור 🔊
    speak: [{ text: 'bee', lang: 'en' }],   // מה מושמע אוטומטית כשהפריט נפתח (וגם בכפתור 🔊)
    show: { kind: 'emoji'|'word'|'letter'|'hebrew'|'digits'|'none', value: '🦉', lang: 'en' }
  },
  options: [                 // ריק ב-type/digits
    { id: 'b', kind: 'letter'|'word'|'emoji'|'audio'|'hebrew'|'face', value: 'b', lang: 'en',
      speak: { text: 'bag', lang: 'en' } }   // speak רק ב-kind:'audio' (או אופציונלי למילים)
  ],
  answer: 'b',               // pick: id של אפשרות; type: המחרוזת הנכונה; digits: רצף כמחרוזת
  nOptions: 4,               // לחישוב רמת ניחוש (type/digits: 0)
  mustHearAll: false,        // true: כפתורי התשובה נפתחים רק אחרי שכל ההשמעות הושמעו פעם אחת
  allowDontKnow: true,       // כפתור "לא יודע/ת"
  practice: false,           // פריט תרגול: יש משוב, לא נשמר בתשובות
  set: 'main' | 'parallel',  // מאגר ראשי או מקביל (לסבב אימות)
  meta: {}                   // למנוע בלבד (word, cond, rime...). ה-UI לא מסיק ממנו כלום
}
```
**חוקים (נבדקים ביחידה):** התשובה הנכונה תמיד ברשימת האפשרויות; אין שתי אפשרויות עם אותו `value`; אותו `seed` → אותם פריטים, באותו סדר ובאותו מיקום תשובה.

### 2.2 רשומת תשובה (Response) – נשמרת אחרי כל תשובה
```js
Response = {
  taskId, itemId,            // מזהים מהפריט
  choice: 'b' | 'owl' | '473' | null,   // null כשבחר "לא יודע/ת"
  correct: true | false,     // dontKnow → false
  rtMs: 1834,                // מרגע שהתשובות נפתחו (אחרי mustHearAll) ועד הבחירה
  dontKnow: false,
  rapid: false,              // rtMs < config.rapid.rtMs
  ts: 1765000000000,
  // הרחבות (מוסכמות; לא חובה בכל משימה):
  score: 1,                  // 0..1. ברירת מחדל: correct ? 1 : 0. ב-T-RECALL: 1 / 0.5 / 0
  pos: 2,                    // אינדקס המיקום שנבחר (לזיהוי "אותו מיקום")
  set: 'main'                // 'main' | 'parallel'
}
```
ההקשר (תחנה, סבב, שלב מבחן) נקבע לפי **המקום** שבו המערך שמור (§2.4). הרשומה עצמה לא משתנה אחרי שנשמרה.

### 2.3 אינדקס (`learntune:index`)
```js
{
  schemaVersion: 1,
  children: [{ id, nickname, avatar, grade, createdAt }],   // grade: 'ד' | 'ה' | 'אחר'
  settings: { rate: 0.9, heVoiceURI: null, enVoiceURI: null, parentPin: null },  // parentPin: '1234' או null
  lastBackupAt: null
}
```

### 2.4 ילד (`learntune:child:<id>`)
```js
{
  schemaVersion: 1, id, createdAt, updatedAt,
  profile: { nickname, avatar, grade, track: 'full'|'short', foundations: null|true|false, audioCheck: null|'ok'|'fail' },
  parentQ: null | { answers: { [qid]: value }, completedAt },
  childQ: [ { when: 'start'|'end', answers: { [qid]: 1..5 }, completedAt } ],
  assessment: {
    stations: { '0': StationState, '1': ..., '6': ... },
    responses: [Response],                 // כל תשובות התחנות (set:'main')
    verify: null | { reason: ['S1','S2'], tasks: [taskId], seed, availableAt, startedAt, doneAt, responses: [Response] }
  },
  experiments: {
    V: ExperimentState,
    D: ExperimentState
  },
  practice: { leitner: { [word]: { box: 1..5, dueAt } }, sessions: [{ startedAt, doneAt, method, target }], responses: [Response] },
  session: null | Session,
  log: [{ ts, type: 'info'|'warn'|'error', msg }]   // עד 200 רשומות אחרונות
}

StationState = { status: 'locked'|'available'|'in-progress'|'done', seed, startedAt, doneAt,
                 tasks: { [taskId]: { planned: 12, administered: 9, stopped: true|false, done: true|false } },
                 flags: [] }   // למשל 'tech-issue', 'rapid-many', 'same-position'

ExperimentState = {
  status: 'locked'|'available'|'active'|'followup-wait'|'done'|'not-offered',
  seed,
  rounds: [Round],
  extraRound: false,                 // I-1: סבב 6 אופציונלי הופעל
  followup: null | { dueFrom, dueTo, parts: [{ startedAt, doneAt, delayDays, inWindow, responses: [Response] }] }
}

Round = {                             // ניסוי V
  n: 1, seed, startedAt, completedAt,          // completedAt = סוף המבחן המיידי
  candidates: ['owl', ...],                    // 14
  pre: [Response],                             // מבחן מקדים
  excluded: ['cat', ...],                      // מילים שזוהו נכון במבחן המקדים
  assign: { A: [...4], B: [...4], ctrl: [...2] },
  order: ['A','B'],                            // סדר בלוקי ההוראה
  teach: { A: { doneAt }, B: { doneAt } },     // תיעוד בלבד (לא נכנס לציון)
  imm: [Response],                             // T-MEAN, T-SND, T-SPELL
  del: null | { startedAt, doneAt, delayH, inWindow: true|false, responses: [Response] },  // T-MEAN, T-REC, T-RECALL
  flags: []
}
// ניסוי D: אותו מבנה, עם:
//   assign: { C: { rime, teach:[4], transfer:[3] }, W: {...}, ctrl: {...} }
//   candidates: 21 המילים; pre/imm/del: DEC-WORD לכל 21; excluded: [] (בניסוי D לא פוסלים)

Session = {
  kind: 'station'|'verify'|'V'|'D'|'followup-V'|'followup-D'|'practice'|'childQ'|'parentQ',
  ref: '3' | 2,               // מזהה תחנה / מספר סבב / מספר חלק
  step: 0,                    // אינדקס בתוכנית המפגש (משימה בתחנה, שלב בסבב)
  itemIndex: 0,               // הפריט הבא בתוך השלב
  seed,                       // מאפשר לבנות מחדש את אותם פריטים בדיוק
  startedAt
}
```
**כלל המשכיות:** אחרי כל תשובה נשמרים גם הרשומה וגם `session.itemIndex` המעודכן, **באותה קריאת `saveChild`**. בחזרה: בונים את פריטי השלב מחדש מ-`seed` וממשיכים מ-`itemIndex`. פריטי תרגול לא חוזרים אם `itemIndex > 0`; מסך הפתיחה של המשימה מוצג שוב.

### 2.5 מפתחות localStorage
| מפתח | תוכן |
|---|---|
| `learntune:index` | §2.3 |
| `learntune:child:<id>` | §2.4 |
| `learntune:child:<id>:bak` | העותק התקין האחרון של הילד |
| `learntune:index:bak` | העותק התקין האחרון של האינדקס |
| `learntune:debug` | `{ enabled: true, clockOffsetMs }`. לא נכלל בייצוא |

### 2.6 קובץ ייצוא
```js
{ app: 'LearnTune', schemaVersion: 1, exportedAt, index: {...}, children: { [id]: {...} } }
```
שם קובץ: `learntune-backup-YYYY-MM-DD.json`.

---

## 3. תוכן (`js/data/*`)

### 3.1 מבני המאגרים
```js
LT.data.letters = [ { l: 'b', upper: 'B', name: 'bee', confusers: ['d','p','q'], keyword: { w: 'bat', emoji: '🦇' }, nameSoundDiffers: false } ]  // 26
LT.data.vocab   = [ { w: 'owl', emoji: '🦉', he: 'ינשוף', letters: 3, syll: 1, regular: true, cat: 'animals', freq: 'low'|'mid', misspell: ['oul','owel'], set: 'exp'|'test' } ] // ≥90 ב-exp
LT.data.rimes   = [ { rime: 'ug', words: [ { w: 'bug', foils: ['bag','big'] }, ... ≥7 ] } ]   // ≥18 משפחות. foils = מילים אמיתיות בלבד, להשמעה
LT.data.pa      = [ { id, type: 'first'|'rhyme'|'del', target: 'sun', removeHe: 'ס'?, options: ['sock','map','fig'], answer: 'sock', set: 'main'|'parallel' } ]  // 24+24
LT.data.decoding= [ { id, w: 'fen', foils: ['fan','fin'], kind: 'cvc'|'cvce'|'digraph'|'sight', set: 'main'|'parallel' } ]  // 16+16, ועוד 6+6 sight
LT.data.hebrew  = { read: [ { id, w: 'כלב', emoji: '🐕', foils: ['כלכ','בלב'], set } ], first: [ { id, target: '🐟', options: ['🐊','🦁','🍌'], answer: '🐊', set } ] }  // 12+8 ומקבילים
LT.data.listening = [ { id, type: 'word'|'phrase', text: 'two red balls', options: ['🔴🔴','🔴','🔵🔵','⚽'], answer: 0, level: 1..3, set } ]  // 16+8 ומקבילים
LT.data.questionnaires = { child: [ { id, he, speakHe } ] /*8*/, parent: [ { id, he, type: 'choice'|'number'|'text', options? } ] /*15*/, faces: [ { v: 1..5, emoji, he } ] }
LT.data.texts   = { home: {...}, kid: {...}, parents: {...}, errors: {...}, tasks: { [taskId]: { intro, instruction } } }
```
- `foils` ו-`options` שמיועדים להשמעה חייבים להיות **מילים אמיתיות** באנגלית (הקראה של מילים בדויות לא עקבית).
- `foils` בעברית (HEB-READ) מוצגים בכתב בלבד ואינם מושמעים.
- כל אימוג'י חייב להיות מרשימת האימוג'י הוותיקים (Unicode ≤ 12.0) ונבדק בסקריפט התוכן.

### 3.2 מזהי משימות (taskId)
`AUDIO-CHECK`, `LET-NAME`, `LET-CASE`, `LET-SOUND`, `PA-FIRST`, `PA-RHYME`, `PA-DEL`, `HEB-READ`, `HEB-FIRST`, `DEC-WORD`, `DEC-SIGHT`, `SPL-REC`, `VOC-WORD`, `VOC-PHRASE`, `MEM-DIGIT`, ובמעבדה: `T-PRE`, `T-MEAN`, `T-SND`, `T-SPELL`, `T-REC`, `T-RECALL`, `D-DEC` (DEC-WORD בתוך ניסוי D), `PR-*` (חדר אימון).

### 3.3 סקריפט בדיקת תוכן
`node tests/content/check-content.js` → קוד יציאה 0 רק אם: כל השדות החובה קיימים; אין כפילות מילה בתוך מאגר; אין מילה שמופיעה גם ב-`vocab` (set:'exp') וגם ב-`listening`; כל `answer` נמצא ב-`options`; אין אפשרות כפולה; מסיחים שונים מהמטרה; כל אימוג'י ברשימה המותרת; גדלי המאגרים ≥ היעדים (01 §9).

---

## 4. API של המנועים (`js/engine/*`, טהורים)

### 4.1 `LT.stats`
| פונקציה | חוזה |
|---|---|
| `binomTailGE(k, n, p) → number` | P(X ≥ k), בינומי מדויק |
| `minAboveChance(n, nOptions, alpha=config.alpha) → k` | ה-k המינימלי עם P(X≥k) ≤ alpha. ידוע: (12,4)→7, (8,3)→6 |
| `poissonBinomTailGE(k, ps[]) → number` | P(X ≥ k) כשלכל פריט הסתברות ניחוש משלו (I-7) |
| `aboveChance(responses, nOptionsByItem) → {k, n, p, above}` | עוטף את הקודם |
| `wilson(k, n, z=1.96) → [lo, hi]` | רווח Wilson |
| `fisherOneSided(a, b, c, d) → p` ו-`fisherTwoSided(...)` | מבחן מדויק לטבלת 2×2 |
| `betaSample(a, b, rng) → number` | דגימת Beta (דרך שתי דגימות Gamma, Marsaglia-Tsang) |
| `diffInterval(groups, {level, draws, seed}) → {mean, lo, hi}` | `groups = {X:{post:{k,n}, pre:{k,n}|null}, Y:{...}}`; מחשב (gainX − gainY) בסימולציה עם prior Beta(1,1) לכל שיעור. דטרמיניסטי לפי seed |

### 4.2 `LT.items`
```js
LT.items.build(taskId, { seed, set: 'main'|'parallel', n, nOptions, words?, exclude?: [ids] }) → Item[]
LT.items.practice(taskId, { seed }) → Item[]   // config.practiceItems פריטים, practice:true
```
- דטרמיניסטי לפי `seed`. אותו פריט לא יופיע פעמיים במפגש.
- `words` משמש במעבדה (T-*): רשימת המילים לבדיקה; המסיחים ב-T-MEAN/T-REC הם מילים אחרות **מאותו סבב** (כדי שהמבחן יהיה זהה לכל התנאים).
- T-RECALL: `view:'type'`, `answer` = המילה. הניקוד ב-`LT.items.scoreTyped(answer, typed) → 1|0.5|0` (מרחק עריכה 0 → 1; 1 → `config.V.recallPartialCredit`; אחרת 0).

### 4.3 `LT.assessment`
```js
LT.assessment.STATIONS → [{ id: '0', domain: [...], tasks: [{ taskId, n, nOptions, view }] }, ...]  // לפי 01 §3
LT.assessment.stationPlan(stationId, { foundations }) → [{ taskId, n, nOptions }]   // מסלול יסודות מקצר את תחנה 4
LT.assessment.nextStation(child) → stationId | null
LT.assessment.shouldStop(taskResponses) → boolean     // 4 טעויות רצופות אחרי ≥4 פריטים (config.stopRule)
LT.assessment.taskScore(responses, nOptions) → { k, n, pct, dontKnow, rapid, samePos: bool, above, stopped }
LT.assessment.band(score) → 'notYet'|'beginning'|'onTheWay'|'mastered'   // לפי 01 §4 ו-config.bands
LT.assessment.letterGate(child) → { foundations: boolean, pct }          // LET-NAME + LET-SOUND < 50%
LT.assessment.profile(child) → {
  domains: { [code]: { band, k, n, pct, above, confidence: 'low'|'medium'|'high', flags: [], tasks: {...} } },
  mem: { span, mode: 'he'|'en'|'visual' },
  strengths: [code], challenges: [code],   // יחסית לילד עצמו
  complete: boolean
}
```

### 4.4 `LT.experiments`
```js
LT.experiments.V.status(child, now) → { next: 'locked'|'delayed'|'round'|'final-delayed'|'followup'|'wait'|'done', availableAt?, roundNo?, reason? }
LT.experiments.V.candidates(child, seed) → [14 words] | { error: 'pool-exhausted' }
LT.experiments.V.assign(candidates, preResponses, seed, prevOrders) → { excluded, assign: {A,B,ctrl}, order } | { error: 'too-few-unknown' }
LT.experiments.V.tests(phase: 'pre'|'imm'|'del'|'followup', words, seed, { foundations }) → Item[]
LT.experiments.V.scores(child) → { rounds: [{ n, A, B, ctrl, delayH, inWindow, flags }], followup }   // לכל תנאי: { post:{k,n}, pre:null, imm:{k,n} }

LT.experiments.D.status(child, now) → (כמו V)
LT.experiments.D.assign(child, seed) → { C: {rime, teach, transfer}, W: {...}, ctrl: {...}, order } | { error }
LT.experiments.D.tests(phase, assign, seed) → Item[]   // DEC-WORD 3AFC לכל 21 המילים
LT.experiments.D.scores(child) → { rounds: [{ n, C, W, ctrl, ... }], followup }   // post = מיידי+מושהה של מילות העברה (I-3)
```
- **איזון (V):** מתוך `config.V.balanceTries` חלוקות אקראיות לפי seed נבחרת זו עם העלות הנמוכה ביותר: הפרש סכום אותיות A/B, הפרש מספר מילים סדירות, ריכוז קטגוריה, ואות פותחת חוזרת בתוך תנאי.
- **אין מילה בשתי שיטות, לעולם:** מילה שהוקצתה (A/B/ctrl) או נפסלה לא חוזרת כמועמדת בסבב אחר.
- **סדר שיטות:** מתחלף; לא יותר מ-`config.V.maxSameOrderRun` סבבים רצופים באותו סדר.
- **חלונות זמן:** סבב n+1 נפתח רק אחרי `delayed.minH` שעות מ-`completedAt` של סבב n. מבחן מושהה אחרי `delayed.maxH` → `inWindow:false`. מעקב: `followup.minDays`–`followup.maxDays` אחרי הסבב האחרון.
- ניסוי D מוצע רק אם LET ≥ `config.D.requiresLetBand`.

### 4.5 `LT.confidence`
```js
LT.confidence.compare({
  rounds: [{ X: { post:{k,n}, pre:{k,n}|null, imm:{k,n} }, Y: {...}, ctrl: {...}, flags: [] }],
  labels: ['A','B'],  track: 'full'|'short',
  followup: null | { X:{k,n}, Y:{k,n}, ctrl:{k,n} },
  seed
}) → {
  level: 'insufficient'|'low'|'medium'|'high',
  preliminary: true|false,          // true אם אין מעקב 7 ימים שהושלם
  favored: 'X'|'Y'|null,
  d: number, ci90: [lo,hi], ci95: [lo,hi],   // בנקודות אחוז (0..100)
  wins: { X, Y, ties },
  taught: { X: boolean, Y: boolean },        // אפקט שיטה ≥ taughtMinDiff
  indistinguishable: null|'ceiling'|'floor',
  followupAgrees: null|true|false,
  reasons: ['gate-rounds', 'ci-includes-zero', ...]   // קודים, לטקסט "למה רק נמוכה"
}
```
סדר הבדיקות לפי 01 §6, עם I-1..I-5. במסלול המקוצר `level` לא עולה על `'low'`. "גבוהה יחסית" רק עם `followupAgrees === true`.

### 4.6 `LT.adapt`
```js
LT.adapt.afterMapping(profile, parentQ) → { foundations, firstExperiment: 'V'|'D', offerD: boolean, autoRead: boolean, practiceOptions: 3|4, rules: [{ code, he }] }
LT.adapt.recommend(compareV, compareD) → { words: { method: 'A'|'B', basis: 'child'|'default', labelHe }, reading: { method: 'C'|'W', basis, labelHe } }
```

### 4.7 `LT.referral`
```js
LT.referral.evaluate({ profile, parentQ, verify, compareV, compareD, audioCheck, roundsV, roundsD }) → {
  signs: [{ code: 'S1'..'S6', reasonHe }],
  needsVerification: boolean,           // S1+S2 בלי סבב אימות שהושלם
  recommendations: [{ level: 'consider'|'hearing-vision'|'teacher'|'none', textKey }]
}
```

### 4.8 `LT.report`
```js
LT.report.build(child, now) → {
  meta: { generatedAt, track, preliminary, stage },
  summary: [he...],                          // 3–5 משפטים
  domains: [{ code, nameHe, band, bandHe, k, n, confidence, flags, altExplanationHe? }],
  questionnaires: { child: [...], parent: [...] },
  experiments: { V: {...}, D: {...} },       // טבלת סבבים + מיידי / מושהה קצר / מעקב 7 ימים, בנפרד
  comparisons: { V: ConfidenceResult & { textHe }, D: ... },
  recommendations: [{ he, basedOn }],        // 3–6
  demo: { method, words: [...] },
  why: { he: [...], sources: [refId] },      // רק מקורות מאומתים
  referral: {...}, limitations: [he...]
}
```
**חוקי ניסוח (בדיקת יחידה סורקת את כל הטקסטים של הדוח ושל אזור ההורים):** אסורים: "דיסלקציה", "לקות", "בעיה", "הוכח", "סגנון למידה", "לומד חזותי", "לומד שמיעתי", "אחוז סיכון", "הסתברות ש". כל ממצא נמוך באנגלית מקבל `altExplanationHe` (חשיפה והוראה).

---

## 5. API של core

### 5.1 `LT.storage`
```js
LT.storage.setBackend(obj)        // ברירת מחדל: localStorage. ב-Node: אובייקט בזיכרון עם getItem/setItem/removeItem/key/length
LT.storage.available() → boolean
LT.storage.loadIndex() → Index    // יוצר ריק אם אין; משחזר מ-:bak אם פגום
LT.storage.saveIndex(index) → SaveResult
LT.storage.createChild({ nickname, avatar, grade, track }) → child   // נשמר + נוסף לאינדקס
LT.storage.loadChild(id) → { child, recovered: boolean } | { error: 'missing'|'corrupt' }
LT.storage.saveChild(child) → SaveResult    // :bak ← הגרסה הקודמת; כתיבה; קריאה חוזרת והשוואה
LT.storage.deleteChild(id)                  // מוחק את שני המפתחות ומהאינדקס
LT.storage.exportAll(now) → ExportFile
LT.storage.parseImport(text) → { ok: true, data, preview: { children: [{ id, nickname, conflict: bool }] } } | { ok: false, error: 'json'|'app'|'version'|'shape' }
LT.storage.applyImport(data, mode: 'merge'|'replace') → SaveResult   // ה-UI מוריד קודם קובץ גיבוי (I-8)
LT.storage.migrate(obj) → obj             // מעלה schemaVersion; גרסה גבוהה מהמוכרת → error 'version'
SaveResult = { ok: true } | { ok: false, error: 'quota'|'verify'|'unavailable' }
// נוספו ב-P1 (פירוט ביומן השינויים §12):
LT.storage.exportRaw() → string      // JSON: { '<מפתח learntune:*>': '<מחרוזת גולמית>' }
LT.storage.resetAll()                // מוחק את כל מפתחות learntune:*
LT.storage.AVATARS                   // רשימת האווטארים המותרים
// loadIndex עשוי להחזיר rebuilt:true (אינדקס שנבנה מחדש/ילדים יתומים שנוספו); רשומה עם nickBad:true = כינוי לא אמין
// exportAll מחזיר גם unreadable (מזהים שלא נקראו; לא נכתב לקובץ)
// כל קריאה וייבוא עוברים נרמול (normalizeChild/sanitizeEntries); ערכי enum מאומתים מול רשימות מותרות –
// ערך enum חדש בשלבים הבאים חייב להתווסף לרשימה המותרת, אחרת יוחלף בברירת מחדל (N5)
```
מיזוג: ילד שה-id שלו לא קיים נוסף; ילד עם אותו id מוחלף רק אם `updatedAt` שלו חדש יותר (מוצג בתצוגה המקדימה כ"התנגשות").

### 5.2 `LT.speech`
```js
LT.speech.init() → Promise<{ he: VoiceInfo|null, en: VoiceInfo|null, all: VoiceInfo[] }>   // מחכה ל-voiceschanged עד 3 שנ'
LT.speech.speak(text, lang: 'en'|'he', { rate }) → Promise<{ ok, reason? }>   // תמיד מסתיים: onend, onerror או timeout
LT.speech.cancel()
LT.speech.has(lang) → boolean
VoiceInfo = { name, lang, voiceURI, localService }
```
העדפת קול: קודם `settings.<lang>VoiceURI`, אחר כך מקומי (`localService:true`), אחר כך כל קול בשפה. timeout = `config.speech.endTimeoutBaseMs + text.length × endTimeoutPerCharMs`.

### 5.3 `LT.router`
```js
LT.router.on(pattern, handler)   // '#/child/:id/map' → handler({ id })
LT.router.go(hash)
LT.router.start()
```
מסלולים: `#/` · `#/voice` · `#/about` · `#/child/:id/map` · `#/child/:id/run` · `#/child/:id/lab` · `#/child/:id/practice` · `#/child/:id/parents/:tab` · `#debug` (מדליק מצב debug ומפנה ל-`#/`).

---

## 6. ממשקי UI

- `LT.ui.screens.<name>.render(container, params)`; כל מסך מנקה את ה-container ובונה אותו מחדש.
- `LT.ui.components`: `button({ textHe, onClick, big, icon, ariaLabel })`, `speakButton(text, lang)`, `progress(done, total)`, `modal({ titleHe, bodyEl, actions })`, `enWord(text)` (עוטף `lang="en" dir="ltr"`).
- `LT.ui.taskRunner.run({ child, session, steps, onExit, onDone })`: מריץ שלבים; לכל פריט: הצגה דרך `taskViews[item.view]`, מדידת rtMs, **שמירה אחרי כל תשובה**, כלל עצירה, כפתור "הפסקה" (שומר ויוצא למפה). במדידה אין משוב נכון/לא-נכון.
- `LT.ui.taskViews[view](el, item, { onAnswer(choice, pos), onDontKnow() })`.
- `LT.ui.teachViews[method](el, { words, onDone })` עבור `A`, `B`, `C`, `W`. B ו-W הם היחידים שמשובצים בהם פריטי בחירה; המשוב בהם מידעי ("המילה היא owl 🦉"), בלי אדום ובלי "טעות".
- כפתורים ≥ 56px באזור הילד; `aria-label` לכל כפתור אייקון.

---

## 7. `LT.config` – רשימת המפתחות (ערכים לפי 01/02)

```js
LT.config = {
  schemaVersion: 1,
  alpha: 0.05,
  bands: { beginningMax: 0.60, masteredMin: 0.85 },
  stopRule: { consecutiveErrors: 4, minItems: 4 },
  rapid: { rtMs: 500, samePositionFrac: 0.8, domainLowFrac: 0.20 },
  domainConf: { minCompletedFrac: 0.75, verifyBandTolerance: 1 },
  letterGate: { maxFrac: 0.50 },
  practiceItems: 2,
  backupReminderDays: 7,
  speech: { rate: 0.9, voicesWaitMs: 3000, endTimeoutBaseMs: 1500, endTimeoutPerCharMs: 120 },
  tracks: { full: { rounds: 5, followup: true, extraRoundAllowed: true }, short: { rounds: 3, followup: false } },
  delayed: { minH: 18, maxH: 24 },
  followup: { minDays: 7, maxDays: 9, maxItemsPerPart: 25 },
  V: { candidates: 14, perMethod: 4, ctrl: 2, exposures: 3, retrievalTries: 2, retryGap: 2, maxSameOrderRun: 2,
       breakSec: 30, distractSec: 45, recallPartialCredit: 0.5, balanceTries: 200 },
  D: { families: 3, teachWords: 4, transferWords: 3, exposures: 3, requiresLetBand: 'onTheWay' },
  conf: {
    gate: { minRounds: 4, minRoundsShort: 3, minItemsPerMethod: 16 },
    taughtMinDiff: 15,                       // נק' אחוז
    medium: { minRounds: 5, minItems: 20, minAbsD: 15, ci: 0.90, minWinFrac: 0.8 },
    high:   { minRounds: 6, minItems: 24, ci: 0.95, minWinFrac: 5 / 6 },
    ceilingPct: 90,
    sim: { draws: 20000, seed: 20261206 }
  },
  practice: { sessionMin: 5, leitnerDays: [0, 1, 3, 7, 14] }
};
```
כל מפתח מתועד בהערה שמסבירה שהוא **היוריסטיקה שלא כוילה מחקרית**, ומפנה לסעיף במפרט.

---

## 8. בדיקות היתכנות (תחילת P1, לפי 02 §5.1)

תוצאות נרשמות ב-`docs/feasibility.md`. כל בדיקה: עבר / נכשל / נבדק חלקית, ומה בדיוק נבדק.

| # | הנחה | איך נבדק | תנאי מעבר |
|---|---|---|---|
| F1 | localStorage ב-file:// נשמר אחרי סגירה | Chrome ו-Edge עם פרופיל זמני: טעינה 1 כותבת ערך; סגירה; טעינה 2 קוראת אותו | הערך נקרא בשני הדפדפנים |
| F2 | `<script>` רגילים נטענים מ-file:// | עמוד בדיקה עם 3 סקריפטים מתיקיית משנה שנרשמים ל-`LT` | שלושתם נטענו, אין שגיאות קונסול |
| F3 | CSP חוסם רשת ולא שובר file:// | אותו עמוד עם `<meta>` CSP: סקריפטים מקומיים רצים; `fetch` חיצוני ו-`<img>` חיצוני נחסמים | סקריפטים רצים + שני ניסיונות הרשת נחסמו |
| F4 | קולות עברית/אנגלית, מקומיים, `onend` אמין | `getVoices()` ב-Chrome וב-Edge; השמעה עם מדידת onend | יש לפחות קול `en` אחד; תיעוד קול `he`; onend נקרא או ה-timeout תופס |
| F5 | איכות הקראה של זוגות מינימליים ומילים עבריות | עמוד האזנה (`tests/feasibility/listen.html`) | **דורש אוזן אנושית.** מוכן להאזנת המשתמש; פריט שלא נשמע ברור יוחלף |
| F6 | אימוג'י במאגר מוצגים ב-Windows | צילום מסך של עמוד האימוג'י + זיהוי בזמן ריצה (רוחב ציור ב-canvas מול תו "חסר") | כל האימוג'י מוצגים; הזיהוי מבחין בתו שאינו נתמך |
| F7 | ייצוא (Blob/download) וייבוא (`<input type=file>`) מ-file:// | עמוד בדיקה: הורדה לתיקייה זמנית + קריאת קובץ | קובץ ירד עם התוכן הנכון; FileReader קרא קובץ |

הנחה שנכשלת → עצירה, הצגת חלופה למשתמש (CLAUDE.md).

---

## 9. קריטריוני קבלה לכל שלב

כל קריטריון הוא **אובייקטיבי**: פקודה שמחזירה 0, או פעולה בדפדפן עם תוצאה צפויה. שלב נסגר רק כשכולם עוברים, אחרי ביקורת עצמאית (P1–P5). הבדיקה בדפדפן נעשית בדפדפן המובנה מול שרת סטטי זמני (`python -m http.server 8000`, לבדיקה בלבד), ובנוסף בדיקת file:// ב-Chrome/Edge headless כשאפשר.

### P0 – חוזים
- [x] המסמך הזה קיים ומכסה: מבנה פריט, רשומת תשובה, מודל נתונים, API לכל מודול ב-02 §3, מפתחות config, בדיקות היתכנות, קריטריוני קבלה P1–P9.
- [x] פרשנויות היישום מרוכזות ב-§0 ומוצגות למשתמש.

### P1 – היתכנות, תשתית, תוכן, סטטיסטיקה
**היתכנות**
- P1-F: F1–F4, F6, F7 עברו ותועדו ב-`docs/feasibility.md`; F5 מוכן להאזנה ומסומן "ממתין לבדיקת אוזן".

**(א) תשתית ומסך בית**
- P1-A1: `index.html` נפתח (שרת ו-file://) בלי שגיאות קונסול; `<html lang="he" dir="rtl">`; CSP פעיל (לפי תוצאת F3).
- P1-A2: הוספת 2 ילדים → 2 כרטיסים; רענון → שניהם נשארים; כל ילד במפתח נפרד + `:bak`.
- P1-A3: מחיקת ילד דורשת הקלדת הכינוי; אחרי מחיקה שני המפתחות שלו נעלמו והשני לא נפגע.
- P1-A4: ייצוא מוריד `learntune-backup-YYYY-MM-DD.json` תקין; ייבוא שלו (מיזוג והחלפה) משחזר את אותם ילדים; קובץ פגום → הודעה ברורה, בלי שינוי בנתונים.
- P1-A5: מסך הגדרות קול מציג קולות he/en שזוהו, כפתורי ניסיון, מהירות; בלי קול → הנחיות התקנה.
- P1-A6: באנר תזכורת גיבוי מופיע כשעברו ≥7 ימים מאז הגיבוי (נבדק עם `#debug` והזזת שעון).
- P1-A7: `node --test "tests/unit/*.test.js"` עובר, כולל: `storage.test.js` (שמירה/טעינה, שחזור מ-`:bak` כשהראשי פגום, מיגרציה, ייבוא פגום ×4 סוגים, מיזוג עם התנגשות, בידוד בין ילדים) ו-`util.test.js` (rng דטרמיניסטי, shuffle לא משנה מקור, editDistance).
- P1-A8: handler גלובלי לשגיאות מציג מסך "הנתונים שמורים" (נבדק בזריקת שגיאה במצב debug).

**(ב) תוכן**
- P1-B1: כל המאגרים ב-§3.1 קיימים בגדלי היעד של 01 §9.
- P1-B2: `node tests/content/check-content.js` מחזיר 0.
- P1-B3: עמוד תצוגת אימוג'י של כל המאגר נבדק חזותית (צילום מסך) ואין תו חסר.

**(ג) סטטיסטיקה וביטחון**
- P1-C1: `stats.test.js`: `minAboveChance(12,4)=7`, `minAboveChance(8,3)=6`; `binomTailGE` מול ≥5 ערכים ידועים (סטייה < 1e-9); Wilson מול ערכים ידועים (< 1e-4); Fisher מול ערכים ידועים; `poissonBinomTailGE` שווה לבינומי כשכל ה-p זהים; `diffInterval` דטרמיניסטי ומכיל את ההפרש האמיתי בסימולציה.
- P1-C2: `confidence.test.js` מכסה לפחות: שער סבבים (מלא/מקוצר), שער פריטים, נתונים פגומים, "לא נמצאה עדות שהשיטה עזרה", בינונית שמתקבלת בדיוק בסף, בינונית שנופלת על כל תנאי בנפרד, גבוהה בלי מעקב → לא גבוהה, גבוהה עם מעקב באותו כיוון, מעקב בכיוון הפוך, מסלול מקוצר מוגבל ל"נמוכה", תקרה, רצפה, `preliminary` נכון.

### P2 – מסע המיפוי
- P2-1: `items.test.js`: לכל taskId של התחנות – דטרמיניזם (אותו seed → פריטים זהים), התשובה תמיד באפשרויות, אין אפשרות כפולה, אין פריט כפול במפגש, `set:'parallel'` שונה מ-`main`.
- P2-2: `assessment.test.js`: כלל עצירה, `taskScore`, `band` בגבולות (59/60/84/85%), שער אותיות (מתחת/מעל 50%), פרופיל עם ביטחון נמוך כשהושלם <75% או >20% ניחוש מהיר, זיהוי "אותו מיקום".
- P2-3 (דפדפן): ילד משלים תחנות 0–6 + שאלון ילד + שאלון הורה; המפה מציגה כוכבים לתחנות שהושלמו.
- P2-4 (דפדפן): יציאה ב"הפסקה" באמצע משימה → חזרה ממשיכה **באותו פריט**, אותו תוכן ואותו סדר אפשרויות.
- P2-5 (דפדפן): שני ילדים במקביל, אין זליגת תשובות (נבדק בתוכן `localStorage`).
- P2-6: במדידה אין משוב נכון/לא-נכון; ב-`pick-audio` הכפתורים נעולים עד שכל ההשמעות הושמעו.
- P2-7: מסלול יסודות מופעל כשהשער מתקיים, ותחנה 4 מתקצרת ל-8 פריטי פענוח בלי כתיב.

### P3 – ניסוי V
- P3-1: `experiments.test.js` (V): 14 מועמדים; פסילת מילים שזוהו; הקצאה 4/4/2; אין מילה בשתי שיטות לאורך 6 סבבים; איזון בגבולות; סדר שיטות מתחלף (≤2 רצופים); `too-few-unknown` ו-`pool-exhausted` מטופלים.
- P3-2: חלונות זמן: סבב לא נפתח לפני 18 שעות; מושהה אחרי 24 שעות → `inWindow:false` + `delayH` אמיתי; מעקב רק ב-7–9 ימים, מחולק לחלקים (I-9).
- P3-3: `scoreTyped`: מדויק=1, מרחק 1=0.5, אחרת 0; תוצא ראשי = T-MEAN + T-RECALL מושהים (יסודות: T-MEAN בלבד).
- P3-4 (דפדפן + `#debug`): 5 סבבים מלאים + מעקב 7 ימים עם הזזת שעון; כל המבחנים נשמרים; יציאה באמצע הוראה או מבחן וחזרה לאותה נקודה.
- P3-5: שיטות A ו-B: 3 חשיפות לכל מילה; B כולל 2 ניסיונות שליפה עם משוב מידעי ופריט שנכשל חוזר אחרי 2.
- P3-6: מסלול מקוצר: 3 סבבים, אין מעקב, הסטטוס "הושלם".

### P4 – ניסוי D, התאמה, הפניה, חדר אימון
- P4-1: `experiments.test.js` (D): 3 משפחות שונות בסבב ואין משפחה חוזרת; 4 לימוד + 3 העברה; מילות העברה לא מוצגות בהוראה; ציון העברה פחות ביקורת (I-3).
- P4-2: `adapt.test.js`: כל שורה בטבלת 01 §7; המלצה רק בביטחון ≥ בינונית, אחרת ברירת מחדל B/C עם התווית.
- P4-3: `referral.test.js`: כל רמת המלצה בטבלת 01 §8; S1+S2 בלי אימות → `needsVerification` ולא המלצה; אחרי אימות שחוזר → "מומלץ לשקול"; S1 בלבד → "לשוחח עם המורה".
- P4-4 (דפדפן): שיטה C עם גרירה **וגם** חלופת לחיצה (מגע/מקלדת); שיטה W; ניסוי D מוצע רק כש-LET ≥ "בדרך".
- P4-5 (דפדפן): חדר אימון נפתח אחרי מסע המיפוי, משתמש בשיטה המומלצת, ונתוניו **לא** נכנסים ל-`scores()` של הניסויים (נבדק ביחידה).
- P4-6: סבב אימות מוצע כש-S1+S2, ביום אחר, עם פריטים מקבילים.

### P5 – אזור ההורים
- P5-1: `report.test.js`: מבנה המודל מלא לילד ריק, לילד באמצע ולילד שסיים; סריקת מילים אסורות על כל הטקסטים עוברת; כל ממצא נמוך באנגלית כולל הסבר חלופי; מושהה קצר ומעקב 7 ימים מופיעים כשדות נפרדים; `preliminary` נכון.
- P5-2 (דפדפן): 10 הלשוניות מוצגות ללא שגיאות, לילד בשלושה מצבים (ריק / באמצע / סיים, האחרון נוצר ב-`#debug`).
- P5-3: השוואת שיטות מציגה הפרש **וטווח**, עקביות, רמת ביטחון ו"ראשונית"/"מבוססת מעקב מלא".
- P5-4: הדגמת השיטה המומלצת רצה ל-2–3 מילים; תצוגת הדפסה (`@media print`) נקייה, בלי כפתורים.
- P5-5: PIN אופציונלי חוסם כניסה עד הקלדה, ומוצג כ"מונע כניסה בטעות בלבד".
- P5-6: עמוד "איך הכלי עובד ומה המגבלות" קיים ונגיש מכל לשונית.

### P6 – ליטוש
- P6-1: ניווט מלא במקלדת בכל המסכים; focus גלוי; `aria-label` לכל כפתור אייקון (סריקה אוטומטית ב-DOM: 0 כפתורים בלי שם נגיש).
- P6-2: ניגודיות AA לטקסט ולכפתורים (בדיקה בסקריפט על צבעי ה-CSS).
- P6-3: `prefers-reduced-motion` מבטל אנימציות.
- P6-4: צילומי מסך תקינים ברוחב 375, 768 ו-1280 למסך הבית, המפה, משימה ודוח.
- P6-5: כל הבדיקות הקודמות עוברות (רגרסיה).

### P7 – ביקורת מערכתית
- P7-1: סוכן QA שלא כתב קוד מריץ את כל תסריטי ה-E2E (`tests/e2e/`) ומתעד תוצאה לכל אחד.
- P7-2: דוח ממצאים לפי חומרה ב-`docs/review-P7.md`.

### P8 – תיקונים
- P8-1: כל ממצא בחומרה גבוהה/בינונית תוקן או מתועד כמגבלה עם נימוק.
- P8-2: `node --test "tests/unit/*.test.js"` + `check-content.js` + תסריטי E2E עוברים.

### P9 – מסירה
- P9-1: `README.md` עם הוראות הפעלה ל-Windows (לחיצה כפולה, דפדפנים נתמכים, התקנת קולות, גיבוי).
- P9-2: `docs/LIMITATIONS.md` ו-handoff מעודכן: מה נבדק, מה לא, מה פתוח.
- P9-3: פתיחה ב-file:// ב-Chrome וב-Edge, יצירת ילד, סגירה ופתיחה מחדש → הנתונים קיימים.

---

## 10. בדיקות – מבנה

### 10.1 טעינה ב-Node
`tests/helpers/load.js`:
```js
const path = require('path');
module.exports = function load(files) {          // files: נתיבים יחסיים לשורש הפרויקט, בסדר הטעינה
  for (const f of files) require(path.join(__dirname, '..', '..', f));
  return globalThis.LT;
};
```
כל קובץ בדיקה טוען רק את מה שהוא צריך (למשל `util.js`, `config.js`, `stats.js`).

### 10.2 מבנה תיקיות
```
tests/unit/*.test.js          ← node --test "tests/unit/*.test.js"
tests/content/check-content.js
tests/feasibility/*.html      ← עמודי היתכנות (P1)
tests/e2e/*.md                ← תסריטי E2E ותוצאותיהם
```

---

## 11. בעלות על קבצים בשלב P1 (לסוכנים במקביל)

| סוכן | קבצים בבעלותו | אסור לגעת ב |
|---|---|---|
| (א) תשתית + בית | `index.html`, `css/base.css`, `js/core/storage.js`, `speech.js`, `router.js`, `js/ui/components.js`, `js/ui/home.js`, `js/ui/app.js`, `js/data/texts.js`, `tests/unit/storage.test.js`, `tests/unit/util.test.js` | `js/data/*` מלבד texts.js, `js/engine/*`, `js/core/util.js` |
| (ב) תוכן | `js/data/letters.js`, `vocab.js`, `rimes.js`, `pa.js`, `decoding.js`, `hebrew.js`, `listening.js`, `questionnaires.js`, `tests/content/*` | כל השאר |
| (ג) סטטיסטיקה | `js/engine/stats.js`, `js/engine/confidence.js`, `tests/unit/stats.test.js`, `tests/unit/confidence.test.js` | כל השאר |
| Opus | `js/core/util.js`, `js/data/config.js`, `docs/*`, `tests/feasibility/*`, `tests/helpers/load.js` | — |

`tests/helpers/load.js` נכתב ע"י Opus לפני שהסוכנים מתחילים, כדי ששלושתם ישתמשו בו. `js/core/util.js` נכתב ע"י Opus לפני הסוכנים, כי (ג) תלוי ב-`rng`.

---

## 12. יומן שינויים בחוזים
| תאריך | שינוי | סיבה |
|---|---|---|
| 2026-12-06 | גרסה ראשונה (P0) | — |
| 2026-12-06 | `LT.speech`: (1) רק קולות `localService:true`; אין מקומי → השפה "לא זמינה". (2) `init` מאזין ל-`voiceschanged` ומעדכן לאורך זמן, ו-`LT.speech.onVoicesChanged(cb)` מודיע ל-UI. (3) `LT.speech.unlocked()` → האם כבר הייתה לחיצה; ההשמעה הראשונה בכל טעינה חייבת להיות מתוך לחיצה, ו-`speak` לפני כן מחזיר `{ok:false, reason:'not-allowed'}` בלי לזרוק | בדיקות היתכנות F4 (docs/feasibility.md) |
| 2026-12-06 | CSP קבוע ב-`index.html` (הנוסח ב-docs/feasibility.md); אין `<script>` inline | F3 |
| 2026-12-06 | תוכן: `LT.data.audioCheck = { en: {text, options, answer}, he: {...} }` (ב-listening.js, לתחנה 0); `LT.data.hebrew.digits` (מילות ספרות 0–9 ל-MEM-DIGIT); ב-`hebrew.first` נוספו `targetHe`, `optionsHe` (שמות התמונות, לבדיקת התוכן). אוצר מילים לניסוי: יעד ≥100 (מעל המינימום 90, כדי להקטין סיכון למיצוי המאגר ב-6 סבבים) | חסר במבנה §3.1 |
| 2026-12-06 | `LT.confidence.compare`: לכל תנאי בסבב גם `imm` ו-`del` (לבדיקת "אותו כיוון"), ו-`input.chance` (הסתברות ניחוש של פריטי התוצא הראשי, לזיהוי רצפה). סבב עם `flags` שכולל `'invalid'` לא נספר. הפלט כולל גם `effect`, `gain`, `items`, `validRounds` | הגדרה מדויקת לפני מימוש |
| 2026-12-06 | פקודת בדיקות היחידה: `node --test "tests/unit/*.test.js"` (ב-Node 24.19 `node --test tests/unit/` נכשל עם MODULE_NOT_FOUND – נבדק) | ממצא P1-A |
| 2026-12-06 | הרחבות שאושרו מ-P1(א): `createChild`/`migrate` מחזירים `{error}` במקום לזרוק; `loadIndex`/`loadChild` מחזירים `'version'` לנתונים מגרסה חדשה יותר, ו-`saveIndex` לא דורס אותם; `applyImport` מחזיר גם `{added, replaced, skipped}`; `speak` עשוי להחזיר `canceled`/`error` ו-`{ok:true, timedOut:true}`; `LT.speech.volume`, `voices()`, `list(lang)`; `LT.router.refresh()`, `setNotFound()`; `LT.storage.KEYS/getDebug/setDebug/createMemoryBackend`; `LT.ui.components.fmt/notice/alert/downloadText/downloadBackup`. **שמות מסכים:** `LT.ui.screens.{home, voice, about, map, run, lab, practice, parents}` | דוח סוכן P1(א) |
| 2026-12-06 | `LT.confidence`: נוספו קודי סיבה `rounds-for-medium`, `items-for-medium`; בכשל שער `indistinguishable` = null; בלי `input.chance` לא נבדקת רצפה | דוח סוכן P1(ג) |
| 2026-12-06 | ביקורת P1: (1) "אותו כיוון" נבדק מול השיטה המועדפת (M1). (2) סבב בלי נתוני ביקורת → `no-ctrl-data` ותקרה "נמוכה"; מעקב נחשב "הושלם" רק עם ≥ `conf.followupMinItemsPerMethod` (12) פריטים לכל שיטה, אחרת `followup-too-small` (M2). (3) `compare` לא זורק על קלט פגום; סבבים פגומים לא נספרים, `invalid-data` (M3). (4) נתוני אינדקס/ילד פגומים לא נועלים את האפליקציה; אינדקס שאבד נבנה מחדש ממפתחות הילדים (H1, M4) | docs/review-P1.md |
| 2026-12-06 | השלמת H1/M4/M6 (החלטת Opus): (1) `LT.storage` מנרמל כל ילד ורשומת אינדקס בקריאה ובייבוא (`normalizeChild`/`sanitizeEntries`); ילד שלא ניתן לנרמל (אין `id` תקין) מוצג כ"כרטיס פגום" עם מחיקה שדורשת הקלדת "מחיקה". (2) אם גם `learntune:index` וגם `:bak` לא קריאים, `loadIndex` בונה אינדקס מסריקת `learntune:child:*` ומחזיר `rebuilt:true` (בזיכרון; נשמר בשמירה הבאה); מסך הבית מציג הודעה. (3) חדשים: `LT.storage.exportRaw()` → מחרוזת JSON של כל מפתחות `learntune:*` כפי שהם; `LT.storage.resetAll()` → מוחק את כל מפתחות `learntune:*`. מסך השגיאה מציע "ייצוא נתונים גולמיים" ו"איפוס" (הקלדת "מחיקה" + ייצוא גולמי אוטומטי לפני המחיקה). (4) `LT.data.vocabConfusable = [[w, w, ...], ...]`: מילים באותה קבוצה לא ייכנסו לאותו סבב בניסוי V (נאכף ב-P3, נבדק ב-`check-content.js`) | docs/review-P1.md, docs/audit-P1-recovery.md |
| 2026-12-06 | פרטי מימוש H1/M4 (אושרו): `exportRaw()` מחזיר מפה שטוחה מפתח→מחרוזת גולמית, כולל `learntune:debug` (ו-`resetAll` מוחק גם אותו). רשומת אינדקס עם כינוי לא אמין מסומנת `nickBad:true`. `schemaVersion` לא תקין = פגום (נופל ל-`:bak`). `parseImport` מקבל ילד בלי רשומת אינדקס (נבנית מהילד); רשומה בלי ילד = `shape`. אווטארים: `LT.storage.AVATARS` (12, ברירת מחדל '🙂'). `loadIndex` מוסיף גם לאינדקס תקין ילדים יתומים (`rebuilt:true`). `exportAll` מחזיר `unreadable` (מזהים שלא נקראו; לא נכתב לקובץ) ו-`downloadBackup(prefix, info)` ממלא `info.unreadable`. `deleteChild`: קודם אינדקס, אחר כך מפתחות; כשל בהסרת מפתח מחזיר שגיאה | דוח סוכן תיקון H1/M4 |
| 2026-12-06 | P2 מנוע (אושר): `LT.items.SPEC` (n, nOptions, view, domain לכל משימה); ב-`STATIONS` לכל משימה גם `domain`. `build/practice` מקבלים `mode` ל-MEM-DIGIT (`he`/`en`/`visual`); מזהה פריט MEM כולל את המצב. מחרוזות `prompt.he` של המנוע בטבלת HE ב-items.js (העברה ל-texts.js – ליטוש P6). סדר טעינה: items.js לפני assessment.js. `profile.domains[x]`: גם `verify`; `band`/`pct` = null כש-n=0; `pct` בסקאלה 0–100; דגלים: `incomplete`, `rapid-many`, `same-position`, `tech-issue`, `not-administered`, `not-planned`, `verify-mismatch`. `band()` מחזיר null כש-n=0. `profile.foundations===null` → שער האותיות אחרי תחנה 1. config חדש: `rapid.samePositionMinItems`, `foundations.decWordItems`, `mem{startLen,maxLen,trialsPerLen,practiceLen}`, `relative{marginPct,minDomains}` | דוח סוכן מנוע P2 |
| 2026-12-06 | **פריטי תרגול (החלטת Opus):** פריט תרגול לעולם לא נלקח מהמאגר המקביל (`parallel`, משמש לסבב האימות) ולא מפריטי המדידה של אותו מפגש. תוכן: `LT.data.practice[taskId] = [פריטים במבנה המאגר של המשימה]`, לפחות `config.practiceItems` לכל משימה. חריג: משימות אותיות (26 אותיות בלבד) – התרגול משתמש במבנה משימה עם אות שמחוץ לחצאי main/parallel אם יש, אחרת חפיפה מתועדת כמגבלה | 2 חשיפות לפריטי אימות לפני סבב האימות |
| 2026-12-06 | P2 ממשק (אושר): מסלול `#/child/:id/parentq` + כפתור "שאלון הורה" בכרטיס הילד; דגל תחנה `mem-mode:<mode>`; `session.partial.answers` לשאלון ילד שנקטע; `LT.ui.components.speakSeq/richText/nobi`; כלי בדיקה משותף `tests/tools/e2e-kit.js`. קבועי תזמון של ה-UI עוברים ל-`config.ui` | דוח סוכן ממשק P2 |
| 2026-12-06 | תיקוני ביקורת P2: `LT.app.onLeave(fn)` – ניקוי (מאזינים, טיימרים) בכל מעבר מסך; כל מסך/תצוגה שמוסיפים מאזין גלובלי חייבים להירשם אליו. `normalizeSession` ב-storage: session לא תקין → null (ה-UI בונה מחדש ממצב המשימות). `itemIndex` מעבר לסוף → המשימה מסומנת done. ניסיון חוזר בבדיקת שמע מחליף את תשובות הניסיון הקודם (+רשומת log). פרופיל: `audioCheck==='fail'` או `tech-issue` בתחנה 0 → `tech-issue` וביטחון נמוך בתחומים תלויי שמע (LET, PA, DEC, SPL, VOC). `config.mem.{digits, runLen, seqTries}`, `config.ui` | docs/review-P2.md |
