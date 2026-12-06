# ביקורת מצב – התאוששות אחרי הפסקת סוכן התיקונים של P1

תאריך: 2026-12-06. ביקורת קריאה בלבד (לא שונה אף קובץ בפרויקט מלבד המסמך הזה). אין baseline ב-git לקוד P1 (הכול untracked), ולכן המצב נקבע לפי קריאת הקוד והרצת בדיקות.

## 1. תקציר

- **אין שגיאות תחביר** באף קובץ תחת `js/` ו-`tests/` (31 קבצים, `node --check`).
- **M1, M2, M3 (מנוע הביטחון), M5 ו-M7 (תוכן): תוקנו ומאומתים בקוד ובבדיקות.**
- **M6: לא תוקן** (אין שינוי בנתונים; ראו §4).
- **H1 ו-M4: פתוחים, ויש מימוש חלקי שאינו מחובר.** `js/core/storage.js` (נערך אחרון, 09:39) קיבל פונקציות ניקוי (`sanitizeEntries`, `normalizeChild` ועוזרים), אבל **אף אחת מהן לא נקראת מאף מקום**. התנהגות הריצה זהה להתנהגות שהמבקר תיעד. אין בנייה מחדש של אינדקס. צד ה-UI (`home.js`, `app.js`, `components.js`, `texts.js`, `base.css`) **לא נגע בכלל** (mtimes 08:23–08:33, ותוכן ללא שום סימן ל-H1).
- הבדיקות הקיימות עוברות (149 יחידה, content, 72+72 e2e), אבל **אף בדיקה לא מכסה את H1/M4**, ולכן "ירוק" אינו אומר שהם תוקנו.

## 2. מצב לפי קובץ

| קובץ | mtime | מצב |
|---|---|---|
| `js/core/storage.js` | 09:39 | תקין תחבירית ועקבי ל-callers (כל ה-API שה-UI והבדיקות משתמשים בו קיים באותה חתימה). **קוד מת:** `sanitizeEntries` (:93), `normalizeChild` (:104), `has` (:77), ועוזריהם `isSafeId`, `cleanNick`, `cleanAvatar`, `cleanGrade`, `enumOr`, `truncate`, `isNum` וקבועי `GRADES`, `STATION_STATUS`, `EXP_STATUS`, `FALLBACK_NICK`, `DEFAULT_AVATAR`, `LIMITS` – נגישים רק דרך שתי הפונקציות המתות. הנקודות שבהן היה צריך לחבר: `readIndex` (:200), `readChild` (:249), `parseImport` (:327). בלי כפילות הגדרות ובלי הפניות תלויות. |
| `js/ui/home.js` | 08:24 | לא שונה. `childrenSection` (:94) ו-`backupBanner` (:81) ממפים את כל הרשומות בלי `try/catch`. `childCard` (:127-128) קורא `stations[k].status`. `openDelete` (:191) משווה לכינוי גולמי. |
| `js/ui/app.js` | 08:24 | לא שונה. `showError` (:17-41) מציג רק כפתור "חזרה למסך הבית"; אין ייצוא/איפוס. |
| `js/ui/components.js` | 08:23 | לא שונה. |
| `js/data/texts.js` | 08:33 | לא שונה; אין מחרוזות להודעת "אינדקס נבנה מחדש", "ייצוא נתונים גולמיים" או "איפוס" (`errors` :186-190 כולל רק crash*). |
| `css/base.css` | 08:25 | לא שונה (L3 פתוח: `.child-head`/`.child-name` ב-:81-82 ללא `min-width:0`/`overflow-wrap`). |
| `index.html` | 09:01 | CSP עדיין עם `'unsafe-inline'` (L16 פתוח). |
| `js/engine/confidence.js` | 09:34 | מלא ועקבי (M1–M3). |
| `tests/unit/confidence.test.js` | 09:36 | 81 בדיקות, כולל M1/M2/M3. |
| `tests/unit/storage.test.js` | 08:26 | 28 בדיקות; **אין** בדיקה לסניטציה, לנתוני מבנה פגומים או לשחזור אינדקס. |
| `js/data/config.js` | 09:32 | כולל `conf.followupMinItemsPerMethod: 12` (:63). |
| `js/data/vocab.js`, `hebrew.js`, `pa.js`, `questionnaires.js` | 09:31 | נערכו על ידי המנהל (ראו §4). |
| `CLAUDE.md` (tracked, שונה) | – | שכתוב נרחב (≈350 שורות) לא מ-commit. לא קשור לתיקוני P1; יש לשים לב שהוא uncommitted. |
| `docs/04-contracts.md` (tracked, שונה) | 09:32 | עדכון פקודת הבדיקות ויומן שינויים §12. תואם לתיקונים, אבל ראו "סטיות תיעוד" ב-§6. |

## 3. API של storage מול החוזה (04 §5.1 ו-§12)

כל הפונקציות שבחוזה קיימות: `setBackend`, `available`, `loadIndex`, `saveIndex`, `createChild`, `loadChild`, `saveChild`, `deleteChild`, `exportAll`, `parseImport`, `applyImport`, `migrate`, ובנוסף `KEYS`, `createMemoryBackend`, `getDebug`, `setDebug` (מאושרים ב-§12).

**מה מ-H1/M4 כבר ממומש:**
- קיימים (כקוד מת) כללי הניקוי המתוכננים: מזהה בטוח (`ID_RE`), כינוי 1–20 תווים עם הסרת תווי בקרה/כיווניות, אווטאר, `grade`, `track`, `foundations`, `audioCheck`, שדות `assessment.stations` 0–6 (כל תחנה מקבלת `status/seed/startedAt/doneAt/tasks/flags`), `experiments.V/D`, `practice`, `session`, `log`.
- `listKeys()` (:363) קיים ומשמש את `snapshot/restore/doReplace`, ואפשר להשתמש בו לסריקה.

**מה חסר:**
1. `normalizeChild` לא נקראת: `readChild` (:249) מחזיר את `p.value` אחרי `migrate` בלבד.
2. `sanitizeEntries` לא נקראת: `readIndex` (:200) מחזיר את האינדקס כפי שהוא (`normalizeIndex` מתקן רק `settings`, מערך `children` ו-`lastBackupAt`).
3. `parseImport` (:327) קורא `migrate(c)` ומשליך את התוצאה, כלומר אינו מנקה את הילדים המיובאים; ואינו מנקה את `idx.children`. התוצאה: `parseImport` מחזיר `ok:true` עבור קובץ עם `stations['0']=null`, `nickname` מספרי ו-`avatar` שהוא אובייקט (אומת).
4. אין בנייה מחדש של האינדקס: `loadIndex` (:207-218) מחזיר `defaultIndex()` כששני העותקים פגומים (אומת: 0 ילדים, 2 מפתחות ילד יתומים).
5. אין API למסך השגיאה: אין ייצוא גולמי (`exportRaw`) ואין איפוס (`resetAll`), והחוזה אינו מגדיר אותם.
6. `createChild` (:262) שומר את הכינוי עם `trim` בלבד (`buildChild` :235), לא עם `cleanNick`.

אימות התנהגות (סקריפט scratch ב-Node מול backend בזיכרון): `loadChild` עם `stations['0']=null` מחזיר את `null` כפי שהוא; `nickname` שהוא אובייקט מוחזר כאובייקט; `loadIndex` עם `null` ו-`{id:'x',avatar:{a:1}}` מחזיר אותם; אחרי פגיעה בשני עותקי האינדקס `children.length===0` ו-2 מפתחות ילד נשארים.

## 4. טבלת ממצאים

| ממצא | סטטוס | ראיות |
|---|---|---|
| **H1** נתוני מבנה פגומים נועלים את מסך הבית | **פתוח** (מימוש חלקי שלא מחובר) | צד אחסון: ראו §3. צד UI: `home.js:94` (map ללא try/catch), `:81` (`x.createdAt` על רשומת `null` נופל כבר ב-`backupBanner`), `:109` (`entry.id`), `:114-115`, `:127-128`, `:191`, `:253`; `app.js:17-41` (אין ייצוא/איפוס, ובלחיצה על "חזרה" חוזרים לאותה קריסה, `inError=false` ואז `refresh`). אין מחרוזות נדרשות ב-`texts.js`. |
| **M1** "אותו כיוון" מול השיטה המועדפת | **תוקן** | `confidence.js:146-152` (`sign(immD)===favoredSign && sign(delD)===favoredSign`, כשההפרש 0 אינו כיוון). בדיקות: `confidence.test.js:573-596` (4 בדיקות). |
| **M2** ביקורת חסרה + מעקב קטן | **תוקן** | `confidence.js:216-221` (`no-ctrl-data` כתקרת "נמוכה"), `:155-166` ו-`:225` (`followup-too-small`, סף מ-`conf.followupMinItemsPerMethod`), `config.js:63` (=12). בדיקות: `confidence.test.js:603-690` (גבול 11/12, סף נקרא בזמן קריאה, כל שיטה בנפרד, שער קודם ל-`no-ctrl-data`). |
| **M3** נתוני ספירה פגומים וסבב `null` | **תוקן** | `confidence.js:22-52` (`validCount`, `validArm`, `wellFormedRound`), `:99-106` (סינון + `invalidData`), `:159-161` (מעקב פגום), `:226/231` (`invalid-data`). בדיקות: `confidence.test.js:691-800` כולל fuzz. `stats.js` עדיין זורק על ספירות פגומות, אבל `compare` מסנן לפני כן. |
| **M4** שני עותקי אינדקס פגומים → ילדים יתומים | **פתוח** | `storage.js:207-218` מחזיר `defaultIndex()`. אין סריקת `learntune:child:*`. אומת בהרצה. |
| **M5** אימוג'י "מנורה" (HF-M04) | **תוקן** | `hebrew.js:56`: שורת 🚗 (HF-M04) עם מסיחים 🍌 בננה ו-🐙 תמנון; אין 💡/"מנורה"/"נורה" בקובץ. `check-content.js` עובר. (🔦 פנס מופיע בסט המקביל, :66, ללא התנגשות בצליל הראשון.) |
| **M6** בריכת מילים V רחבה / זוגות מבלבלים | **פתוח (נדחה ל-P3 לפי נוסח הביקורת)** | `vocab.js`: התפלגות `freq` בסט `exp` נשארה 66 `mid` / 36 `low` (102 מילים), כמו בביקורת. אין שדה `confusable`; `bowl` (:80), `spoon` (:79), `brush` (:108), `clock` (:78) ללא שינוי. הערה: מסיחי `lollypop`/`belle` (L11) כבר אינם בקובץ. |
| **M7** `calm2` בשלילה כפולה | **תוקן** | `questionnaires.js:30`: "זה בסדר מבחינתי לטעות באנגלית." (ניסוח חיובי, ניטרלי למין). |

### חומרה נמוכה (מבט מהיר, לא נדרש בבקשה)
- נראים כתוקנים: L11.
- נראים פתוחים: L2 (`home.js:418`), L3 (`base.css:81-82`), L5 (`exportAll` עדיין משמיט בשקט, :316-319), L8 (אין `bdi`/`dir="auto"` ב-`home.js`), L10, L15 (`STATIONS_TOTAL=7` ב-`home.js:11`, `maxlength:'20'` ב-:144), L16 (`unsafe-inline` ב-`index.html`).
- לא נבדקו אחד-אחד: L1, L4, L6, L7, L9, L12–L14.

## 5. תוצאות בדיקות (הורצו פעם אחת כל אחת; פלט מלא בקבצים)

| בדיקה | תוצאה | פלט מלא |
|---|---|---|
| `node --test "tests/unit/*.test.js"` | **149 עברו, 0 נכשלו** (6.6 שניות). confidence 81, stats 25, storage 28, util 15 | `C:\Users\ptladmin\AppData\Local\Temp\claude\s\334444268310\scratchpad\unit.out` |
| `node tests/content/check-content.js` | **PASS** (0 שגיאות, 1 אזהרה: חפיפות מותרות בין מאגרים) | `…\scratchpad\content.out` |
| `node tests/e2e/p1-home.e2e.js` (Chrome + Edge headless, `file://`, אין צורך בשרת) | **Chrome 72/72, Edge 72/72** (≈42 שניות) | `…\scratchpad\e2e.out` |
| `node --check` על 31 קבצים | 0 שגיאות | – |
| probe ב-Node לשחזור H1/M4 (scratch) | H1 ו-M4 משתחזרים (ראו §3) | `…\scratchpad\h1-storage-probe.js` |

הערה: ה-e2e כותב תחת `tests/feasibility/out/` (פרופילי דפדפן והורדות; תיקייה ב-`.gitignore`) ומוחק/יוצר שם פרופילים משלו. לא נגע בקבצים אחרים. בדיקת ה-e2e הקיימת מכסה "שגיאה לא מטופלת → error-home" (P1-A8) אבל לא נתונים פגומים-במבנה.

## 6. סתירות, חלקיות וסטיות

1. **שינוי חלקי ב-`storage.js`:** קוד חדש (~80 שורות) שאינו מחובר. אין סתירה מבנית, אבל אם יישאר כך אין לו כל השפעה, והדוח "H1 תוקן בצד האחסון" יהיה שגוי.
2. **טקסט עברי בתוך `storage.js`:** `FALLBACK_NICK = 'ילד/ה ללא שם'` מוגדר בשכבת core ולא ב-`texts.js` (סטייה קלה מהפרדת תוכן/לוגיקה). מומלץ להעביר או להחליף במחרוזת ריקה שה-UI מציג כברירת מחדל.
3. **חוזה ו-§7:** `followupMinItemsPerMethod` אינו מופיע ברשימת מפתחות `conf` ב-04 §7 (`:425`); הוא מופיע רק ביומן. החוזה §5.1 גם לא מתעד את `{error:'version'|'shape'}` של `loadChild`/`loadIndex` ואת השדה `newer` ב-preview.
4. **שגיאת `shape` באינדקס:** `loadIndex` מחזיר `defaultIndex()+error:'shape'` כש-`schemaVersion` אינו מספר תקין (`migrate` :175-177); `app.js:103` מטפל רק ב-`'version'`, ולכן המסך ייפתח ריק ו-`saveIndex` יחזיר `shape` שמוצג כ"אחסון לא זמין". לא רלוונטי לשחזור שדווח, אבל כדאי לכסות.
5. **`CLAUDE.md` שונה ו-uncommitted:** לא קשור לתיקונים. אין שינויים אחרים שלא קשורים ל-P1.
6. **אין שינוי שגוי בקבצים שלא הוקצו:** `texts.js`, `base.css`, `components.js`, `app.js`, `home.js` ו-`storage.test.js` תואמים לזמני 08:2x–08:3x, כלומר מצב לפני הסוכן.

## 7. עבודה שנותרה להשלמת H1/M4 (ממוקדת, לפי סדר)

**א. `js/core/storage.js`**
1. `readChild(p, id)` (:249): אחרי `migrate` תקין להחזיר `normalizeChild(m, id)`. זה מכסה גם את נתיב `:bak` ב-`loadChild` (:282).
2. `readIndex(p)` (:200): אחרי `normalizeIndex`, להריץ `idx.children = sanitizeEntries(idx.children)`.
3. `parseImport` (:327): (א) להחליף את `migrate(c)` שמושלך ב-`ch[id] = normalizeChild(mc, id)`; (ב) לסנן/לתקן את `idx.children` עם `sanitizeEntries` ואז לבדוק התאמה לילדים (כרגע הבדיקה ב-:345-350 דוחה `shape` על כל רשומה בלי ילד; להחליט אם להחזיר `shape` או לבנות את הרשומה מחדש מ-`profile` של הילד – מומלץ לבנות את הרשומה מ-`summary(child)` ולא להסתמך על האינדקס שבקובץ); (ג) לבנות את ה-`preview` אחרי הנירמול כך ש-`imp.profile.nickname` תמיד מחרוזת.
4. `loadIndex` (:207): כשאין אינדקס תקין (לא הראשי ולא `:bak`), לסרוק `listKeys()` עם `/^learntune:child:([A-Za-z0-9_-]{1,64})(:bak)?$/` (כולל מפתח `:bak` בלבד), לקרוא כל מזהה עם `loadChild`, ולבנות רשומות מ-`summary(child)` (ממוינות לפי `createdAt`). אם נמצא לפחות ילד אחד להחזיר אינדקס ברירת מחדל עם `children` מהסריקה ועם דגל ארעי `rebuilt: true`, ולא לכתוב לדיסק בעצמו (הכתיבה מתבצעת בשמירה הבאה). `saveIndex` חייב להסיר `rebuilt` לפני הכתיבה (כמו שהוא חוסם `error`).
5. להעביר את הכינוי ב-`buildChild` (:235) דרך `cleanNick`, כדי שהכינוי באינדקס ובפרופיל יהיה זהה.
6. API חדש למסך השגיאה (להוסיף ל-`LT.storage` ול-04 §5.1/§12): `exportRaw()` → `{app:'LearnTune', raw:{key:rawString}}` לכל מפתחות `learntune:*` חוץ מ-`debug`, בלי תלות בפירסור; `resetAll()` → מוחק את כל מפתחות `learntune:*` (חוץ מ-`debug`) ומחזיר `{ok}`.

**ב. `js/data/texts.js`:** מחרוזות חדשות: `home.indexRebuilt` (נמצאו נתוני ילדים שלא הופיעו ברשימה), `errors.crashExportRaw`, `errors.crashReset`, `errors.crashResetConfirm` (+ כפתור אישור/ביטול), `errors.crashResetDone`, ולכינוי ברירת מחדל (אם מועבר מ-`storage.js`).

**ג. `js/ui/app.js` (`showError`, :17-41):** להוסיף כפתור "ייצוא נתונים גולמיים" (הורדה דרך `Blob` מקומי, בלי תלות ב-`components` כי המסך נועד לעבוד גם כשהם שבורים), כפתור "איפוס כל הנתונים" עם אישור כפול (הקלדת מילה או שני צעדים) שקורא `LT.storage.resetAll()` ואז `location.hash='#/'` + `refresh`. לוודא שהאיפוס אינו זמין בלי אישור.

**ד. `js/ui/home.js`:**
1. `childrenSection` (:94): לעטוף כל `childCard(e, container)` ב-`try/catch`; בכשל להחזיר כרטיס שבור (טקסט `T.cardBroken` קיים; כפתור מחיקה שמבוסס על `entry.id` בלבד).
2. `backupBanner` (:81): להגן על `x.createdAt` (`x && x.createdAt`).
3. `openDelete` (:191): אם `entry.nickname` ריק או ברירת המחדל, לדרוש הקלדת "מחיקה".
4. `renderHome`: להציג `c.notice(T.indexRebuilt, 'warn')` כש-`index.rebuilt`.

**ה. בדיקות:**
- `tests/unit/storage.test.js`: (1) `stations['0']=null` → `loadChild` מחזיר תחנה תקינה; (2) `nickname` אובייקט/מספר/ריק/ארוך מ-20 → כינוי מנורמל; (3) `avatar` אובייקט ו-`grade/track` לא תקינים; (4) `index.children` עם `null`, מספר, אובייקט בלי `id`, `id` כפול, `id` חריג (`__proto__`, `../x`) → מסוננים; (5) שני עותקי אינדקס פגומים + 2 ילדים → `loadIndex` בונה 2 רשומות עם `rebuilt:true`, ואחרי `saveIndex` הדגל לא נשמר; (6) מפתח `:bak` בלבד נכלל בסריקה; (7) `parseImport` מנקה/דוחה נתונים פגומים ו-`applyImport` ואז `loadChild` עובד; (8) `exportRaw` ו-`resetAll`.
- `tests/e2e/p1-home.e2e.js`: תרחיש חדש: לשתול בפועל ב-localStorage (א) ילד עם `stations['0']=null`, (ב) אינדקס עם `null`, (ג) שני עותקי אינדקס פגומים; לוודא שמסך הבית נטען, שאר הכרטיסים מוצגים, יש הודעת "נבנה מחדש", מסך השגיאה כולל ייצוא ואיפוס, ושהכפתורים עובדים.

**ו. תיעוד:** להוסיף שורה ליומן 04 §12 ל-API החדש, ולעדכן §5.1 ו-§7 (ראו §6 סעיף 3).

## 8. סיכונים

- **שיבוש נתוני ילד אמיתיים:** `normalizeChild` משנה את האובייקט בתוך הזיכרון בלבד, אבל `saveChild` הבא יכתוב את הגרסה המנורמלת. מקרה קצה: ילד עם `nickname` ארוך מ-20 ייחתך. מקובל, אך ראוי לציין.
- **ניקוי רדוד:** `normalizeChild` מתקן רק את המבנה העליון. רשומות בתוך `responses`, `rounds`, `tasks`, `log` לא נבדקות; קוד P2+ שיקרא אותן ייפול על ערכי `null`. יש להגדיר מדיניות (סינון בקריאה במנועים או ולידציה עמוקה יותר).
- **"תחייה" של ילד שנמחק:** אם `deleteChild` נכשל אחרי שמירת האינדקס, מפתחות הילד נשארים; בנייה מחדש עתידית (כששני העותקים פגומים) תחזיר אותו. מומלץ שמחיקה תנסה שוב ותדווח על כשל, או לתעד כמגבלה.
- **שני כותבים באותו קובץ:** אם יופעל סוכן חדש, הוא צריך להיות הבעלים היחיד של `storage.js`, `home.js`, `app.js`, `texts.js` כדי למנוע התנגשות עם קוד המת הקיים.
- **אי-אמון ב"ירוק":** כל הבדיקות עוברות, ו-P1 הוכרז "עובר בתנאי" בתנאי H1/M4 שעדיין פתוחים. אין להתקדם ל-P2 או לשימוש אמיתי לפני סגירתם.
- **M6:** אם הוא נשאר פתוח, P3 עלול להיכשל ב-`too-few-unknown`/`pool-exhausted`; מומלץ לתעד ב-handoff שהוא נדחה במפורש.
- **נתונים מ-`shape` באינדקס (§6 סעיף 4):** מסך ריק אפשרי בשגיאת סכמה; כדאי לכסות יחד עם H1.
