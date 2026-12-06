// E2E של P1 (א): תשתית + מסך בית, ב-Chrome וב-Edge headless מ-file:// (כמו לחיצה כפולה על index.html).
// הרצה מתיקיית הפרויקט:  node tests/e2e/p1-home.e2e.js [chrome|edge]
// פלט זמני: tests/feasibility/out/ (לא ב-Git). מחזיר קוד יציאה 1 אם בדיקה כלשהי נכשלה.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, fileUrl, sleep, waitFor } = require('../tools/cdp');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'tests', 'feasibility', 'out');
const INDEX_URL = fileUrl(path.join(ROOT, 'index.html'));
fs.mkdirSync(OUT, { recursive: true });

const J = JSON.stringify;
const pad2 = (n) => (n < 10 ? '0' : '') + n;
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
const isErr = (m) => m.type === 'error' || m.type === 'exception' || m.type === 'log-error' || m.type === 'assert';

async function runBrowser(name) {
  const results = [];
  const check = (id, label, ok, detail) => {
    results.push({ browser: name, id, label, ok: !!ok, detail: ok ? undefined : detail });
    console.log(`[${name}] ${ok ? 'PASS' : 'FAIL'}  ${id}  ${label}${ok || detail === undefined ? '' : '  -> ' + (typeof detail === 'string' ? detail : J(detail))}`);
  };

  const profile = path.join(OUT, `p1-${name}-profile`);
  const dl = path.join(OUT, `p1-${name}-downloads`);
  fs.rmSync(profile, { recursive: true, force: true });
  fs.rmSync(dl, { recursive: true, force: true });
  fs.mkdirSync(dl, { recursive: true });
  const b = await launch(name, profile, { extraArgs: ['--window-size=1100,1000'] });
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 1000, deviceScaleFactor: 1, mobile: false });
  await b.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });

  // ---------- עזרים ----------
  const ev = (e) => b.evaluate(e);
  const exists = (s) => ev(`!!document.querySelector(${J(s)})`);
  const count = (s) => ev(`document.querySelectorAll(${J(s)}).length`);
  const text = (s) => ev(`(document.querySelector(${J(s)})||{}).textContent||''`);
  const until = (s, ms = 8000) => waitFor(() => exists(s), ms);
  const untilGone = (s, ms = 8000) => waitFor(async () => !(await exists(s)), ms);
  const click = async (s) => {
    await ev(`document.querySelector(${J(s)}).scrollIntoView({block:'center'})`);
    await sleep(60);
    await b.clickSelector(s);
  };
  const type = async (s, t) => {
    await ev(`(function(){var e=document.querySelector(${J(s)});e.focus();e.select();})()`);
    await b.send('Input.insertText', { text: t });
  };
  const key = async (k, code, vk) => {
    await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk });
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk });
  };
  const ls = (k) => ev(`localStorage.getItem(${J(k)})`);
  const lsAll = () => ev(`JSON.stringify(Object.keys(localStorage).sort().map(function(k){return [k, localStorage.getItem(k)];}))`);
  const index = async () => JSON.parse(await ls('learntune:index'));
  const reload = async () => {
    await ev('window.__marker = 1');
    await b.send('Page.reload');
    await waitFor(() => ev('window.__marker === undefined && document.readyState === "complete" && !!document.querySelector("#app h1")').catch(() => false), 10000);
  };
  const goHash = async (h) => { await ev(`location.hash = ${J(h)}`); await sleep(150); };
  const waitDownload = (re) => waitFor(() => {
    const f = fs.readdirSync(dl).find((n) => re.test(n));
    if (!f) return null;
    const p = path.join(dl, f);
    return fs.statSync(p).size > 0 ? p : null;
  }, 10000);
  const setFile = async (sel, file) => {
    const doc = await b.send('DOM.getDocument');
    const q = await b.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: sel });
    await b.send('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [file] });
  };
  const cardByName = (n) => ev(`Array.prototype.some.call(document.querySelectorAll('.child-card .child-name'), function(e){return e.textContent===${J(n)};})`);
  const childId = async (nick) => (await index()).children.find((c) => c.nickname === nick).id;

  async function addChild({ nick, grade, avatar, track, shot }) {
    await click('[data-action=add-child]');
    await until('.modal');
    await type('#child-nickname', nick);
    await click(`input[name=grade][value=${J(grade)}]`);
    await click(`input[name=avatar][value=${J(avatar)}]`);
    if (track) await click(`input[name=track][value=${J(track)}]`);
    if (shot) await b.screenshot(path.join(OUT, shot));
    await click('[data-action=save-child]');
    await untilGone('.modal');
  }
  async function deleteChildViaUi(nick) {
    const id = await childId(nick);
    await click(`[data-child-id=${J(id)}] [data-action=delete-child]`);
    await until('#delete-confirm');
    await type('#delete-confirm', nick);
    await click('[data-action=delete-confirm-btn]');
    await untilGone('.modal');
    return id;
  }

  try {
    // =============== A1: טעינה נקייה, lang/dir, CSP ===============
    await b.navigate(INDEX_URL);
    await until('#app h1');
    const page = await ev(`({
      lang: document.documentElement.lang, dir: document.documentElement.dir,
      csp: (document.querySelector('meta[http-equiv="Content-Security-Policy"]')||{}).content || '',
      inlineScripts: document.querySelectorAll('script:not([src])').length,
      inlineHandlers: document.querySelectorAll('[onclick],[onload],[onerror],[onchange],[oninput]').length,
      title: document.querySelector('#app h1').textContent,
      explain: document.querySelector('.info-card').textContent
    })`);
    check('P1-A1', 'index.html נטען מ-file:// עם lang="he" dir="rtl"', page.lang === 'he' && page.dir === 'rtl', page);
    check('P1-A1', 'CSP קיים ללא סקריפטים/handlers inline', /connect-src 'none'/.test(page.csp) && /script-src 'self'/.test(page.csp) && page.inlineScripts === 0 && page.inlineHandlers === 0, page);
    check('P1-A1', 'מסך הבית מציג כותרת והסבר "לא אבחון"', page.title === 'LearnTune' && page.explain.includes('לא אבחון'), page);
    const errs0 = b.consoleMsgs.filter(isErr);
    check('P1-A1', '0 שגיאות קונסול בטעינה', errs0.length === 0, errs0);
    check('A-empty', 'בלי ילדים מוצגת הודעת "עוד לא נוספו ילדים"', (await text('.empty')).includes('עוד לא נוספו ילדים'));

    // §12: השמעה לפני לחיצה → not-allowed, בלי לזרוק
    const sp0 = await ev(`LT.speech.speak('hello', 'en').then(function(r){ return { r: r, unlocked: LT.speech.unlocked() }; })`);
    check('X-speech', 'לפני לחיצה: unlocked=false ו-speak מחזיר {ok:false, reason:"not-allowed"}', sp0.unlocked === false && sp0.r.ok === false && sp0.r.reason === 'not-allowed', sp0);

    // =============== A2: הוספת 2 ילדים ===============
    // בדיקת ולידציה + מודאל: פוקוס, Esc
    await click('[data-action=add-child]');
    await until('.modal');
    const focusId = await ev('document.activeElement && document.activeElement.id');
    check('X-modal', 'פתיחת מודאל מעבירה פוקוס לשדה הכינוי', focusId === 'child-nickname', focusId);
    await click('[data-action=save-child]');
    const valErr = await text('.form-error');
    check('X-modal', 'שמירה בלי כינוי → הודעת שגיאה והמודאל נשאר פתוח', valErr.includes('כינוי') && (await exists('.modal')), valErr);
    await key('Escape', 'Escape', 27);
    await untilGone('.modal');
    check('X-modal', 'Esc סוגר את המודאל', !(await exists('.modal')));
    check('X-modal', 'אחרי סגירה הפוקוס חוזר לכפתור "הוספת ילד"', (await ev('document.activeElement.getAttribute("data-action")')) === 'add-child');

    await addChild({ nick: 'נועה', grade: 'ד', avatar: '🐼' });
    await until('.child-card');
    await click('[data-action=add-child]');
    await until('.modal');
    await type('#child-nickname', 'איתי');
    await click('input[name=grade][value="ה"]');
    await click('input[name=avatar][value="🦊"]');
    await click('input[name=track][value="short"]');
    await b.screenshot(path.join(OUT, `p1-${name}-add-child-modal.png`));
    await click('[data-action=save-child]');
    await untilGone('.modal');
    await waitFor(async () => (await count('.child-card')) === 2);
    check('P1-A2', 'הוספת 2 ילדים → 2 כרטיסים', (await count('.child-card')) === 2 && (await cardByName('נועה')) && (await cardByName('איתי')));
    const cardText = await text('.child-card');
    check('P1-A2', 'הכרטיס מציג כיתה, התקדמות "טרם התחיל", "להמשיך" ו"דוח להורים"', cardText.includes('כיתה ד׳') && cardText.includes('טרם התחיל') && cardText.includes('להמשיך') && cardText.includes('דוח להורים'), cardText);
    const idx = await index();
    const id1 = idx.children.find((c) => c.nickname === 'נועה').id, id2 = idx.children.find((c) => c.nickname === 'איתי').id;
    const k1 = 'learntune:child:' + id1, k2 = 'learntune:child:' + id2;
    const keysNow = JSON.parse(await ev('JSON.stringify(Object.keys(localStorage))'));
    check('P1-A2', 'כל ילד במפתח נפרד + :bak, ויש אינדקס + :bak', [k1, k1 + ':bak', k2, k2 + ':bak', 'learntune:index', 'learntune:index:bak'].every((k) => keysNow.includes(k)) && id1 !== id2, keysNow);
    const ch2 = JSON.parse(await ls(k2));
    check('P1-A2', 'פרופיל הילד נשמר (כיתה, אווטאר, מסלול מקוצר)', ch2.profile.grade === 'ה' && ch2.profile.avatar === '🦊' && ch2.profile.track === 'short' && ch2.assessment.stations['0'].status === 'available', ch2.profile);
    check('P1-A2', 'הקישורים בכרטיס מובילים ל-map, ל-parents/summary ול-parentq', (await ev(`Array.prototype.map.call(document.querySelectorAll('[data-child-id=${J(id1)}] a'), function(a){return a.getAttribute('href');}).join(' ')`)) === `#/child/${id1}/map #/child/${id1}/parents/summary #/child/${id1}/parentq`);
    await b.screenshot(path.join(OUT, `p1-${name}-home.png`));

    const before = { k1: await ls(k1), k1b: await ls(k1 + ':bak'), k2: await ls(k2), k2b: await ls(k2 + ':bak') };
    await reload();
    await waitFor(async () => (await count('.child-card')) === 2);
    check('P1-A2', 'רענון → שני הילדים נשארים', (await cardByName('נועה')) && (await cardByName('איתי')));
    check('P1-A2', 'רענון לא משנה את הנתונים השמורים', (await ls(k1)) === before.k1 && (await ls(k2)) === before.k2 && (await ls(k1 + ':bak')) === before.k1b && (await ls(k2 + ':bak')) === before.k2b);

    // ניווט מכרטיס למסך ביניים של המפה ולדוח הורים
    await click(`[data-child-id=${J(id1)}] [data-action=continue]`);
    await until('.map-page');
    check('X-route', '"להמשיך" פותח את מסך המפה עם שם הילד', (await ev('location.hash')) === `#/child/${id1}/map` && (await text('#app')).includes('נועה'));
    await goHash(`#/child/${id1}/parents/summary`);
    check('X-route', '#/child/:id/parents/:tab פותח מסך ביניים של אזור ההורים', (await text('#app')).includes('אזור ההורים') && (await text('#app')).includes('סיכום'));
    await goHash('#/nonexistent/route');
    await until('.child-card');
    check('X-route', 'מסלול לא מוכר חוזר למסך הבית', (await ev('location.hash')) === '#/');

    // =============== A5: הגדרות קול ===============
    await click('[data-action=go-voice]');
    await until('.voice-card');
    await waitFor(async () => (await count('.voice-card li[data-voice]')) > 0, 15000).catch(() => {});
    const v = await ev(`({
      he: Array.prototype.map.call(document.querySelectorAll('.voice-card[data-lang=he] li[data-voice]'), function(e){return e.textContent;}),
      en: Array.prototype.map.call(document.querySelectorAll('.voice-card[data-lang=en] li[data-voice]'), function(e){return e.textContent;}),
      localHe: speechSynthesis.getVoices().filter(function(x){return x.localService && /^(he|iw)/i.test(x.lang);}).length,
      localEn: speechSynthesis.getVoices().filter(function(x){return x.localService && /^en/i.test(x.lang);}).length,
      all: speechSynthesis.getVoices().length
    })`);
    check('P1-A5', 'מסך הקול מציג את הקולות המקומיים שזוהו (he ו-en) – ורק מקומיים', v.he.length === v.localHe && v.en.length === v.localEn && v.he.length >= 1 && v.en.length >= 1, v);
    check('P1-A5', 'כפתורי בדיקה לכל שפה + בורר מהירות', (await exists('[data-action=test-he]')) && (await exists('[data-action=test-en]')) && (await exists('#voice-rate')));
    await b.screenshot(path.join(OUT, `p1-${name}-voice.png`));
    await ev('LT.speech.volume = 0');          // שקט בזמן הבדיקה
    await click('[data-action=test-en]');
    await waitFor(() => exists('.voice-card[data-lang=en] .test-result[data-result]'), 15000).catch(() => {});
    const resEn = await ev(`(document.querySelector('.voice-card[data-lang=en] .test-result')||{}).getAttribute('data-result')`);
    check('P1-A5', 'לחיצה על "בדיקת קול" באנגלית: ההשמעה מסתיימת (ok)', resEn === 'ok', resEn);
    await click('[data-action=test-he]');
    await waitFor(() => exists('.voice-card[data-lang=he] .test-result[data-result]'), 15000).catch(() => {});
    const resHe = await ev(`(document.querySelector('.voice-card[data-lang=he] .test-result')||{}).getAttribute('data-result')`);
    check('P1-A5', 'לחיצה על "בדיקת קול" בעברית: ההשמעה מסתיימת (ok)', resHe === 'ok', resHe);
    check('X-speech', 'אחרי לחיצה: unlocked=true', (await ev('LT.speech.unlocked()')) === true);
    await ev(`(function(){var s=document.getElementById('voice-rate');s.value='0.8';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    check('P1-A5', 'שינוי מהירות נשמר ב-settings.rate', (await index()).settings.rate === 0.8);
    await ev(`(function(){var s=document.getElementById('voice-rate');s.value='0.9';s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    // סימולציה: אין קולות מקומיים → הנחיות התקנה; חזרה → הקולות חוזרים (בודק גם onVoicesChanged)
    await ev(`window.__gv = speechSynthesis.getVoices; speechSynthesis.getVoices = function(){return [];}; speechSynthesis.dispatchEvent(new Event('voiceschanged'));`);
    await until('.voice-card[data-lang=he] .install');
    const inst = await text('.voice-card[data-lang=he] .install');
    check('P1-A5', 'בלי קול מקומי → הנחיות התקנה ב-Windows (הגדרות ← זמן ושפה ← דיבור ← הוספת קולות)', inst.includes('הגדרות') && inst.includes('זמן ושפה') && inst.includes('דיבור') && inst.includes('הוספת קולות'), inst);
    const spNo = await ev(`LT.speech.speak('x','en')`);
    check('X-speech', 'בלי קול: speak מחזיר no-voice ולא זורק', spNo.ok === false && spNo.reason === 'no-voice', spNo);
    await ev(`speechSynthesis.getVoices = window.__gv; speechSynthesis.dispatchEvent(new Event('voiceschanged'));`);
    await waitFor(async () => (await count('.voice-card li[data-voice]')) > 0, 8000).catch(() => {});
    check('P1-A5', 'חזרת הקולות מתעדכנת במסך בלי רענון', (await count('.voice-card li[data-voice]')) > 0);

    // =============== A3: מחיקה – ילד זמני ===============
    await goHash('#/');
    await until('.child-card');
    await addChild({ nick: 'זמני', grade: 'אחר', avatar: '🐸' });
    await waitFor(async () => (await count('.child-card')) === 3);
    const idT = await childId('זמני'), kT = 'learntune:child:' + idT;
    check('P1-A3', 'לפני מחיקה: לילד הזמני יש שני מפתחות', !!(await ls(kT)) && !!(await ls(kT + ':bak')));
    const snap2 = { a: await ls(k1), b: await ls(k1 + ':bak'), c: await ls(k2), d: await ls(k2 + ':bak') };
    await click(`[data-child-id=${J(idT)}] [data-action=delete-child]`);
    await until('#delete-confirm');
    check('P1-A3', 'כפתור "מחיקה סופית" מושבת לפני הקלדת הכינוי', await ev(`document.querySelector('[data-action=delete-confirm-btn]').disabled`));
    await type('#delete-confirm', 'זמניי');
    check('P1-A3', 'כינוי שגוי משאיר את הכפתור מושבת', await ev(`document.querySelector('[data-action=delete-confirm-btn]').disabled`));
    await click('[data-action=cancel]');
    await untilGone('.modal');
    check('P1-A3', 'ביטול לא מוחק', !!(await ls(kT)) && (await count('.child-card')) === 3);
    await click(`[data-child-id=${J(idT)}] [data-action=delete-child]`);
    await until('#delete-confirm');
    await type('#delete-confirm', 'זמני');
    check('P1-A3', 'הכינוי הנכון מפעיל את הכפתור', !(await ev(`document.querySelector('[data-action=delete-confirm-btn]').disabled`)));
    await click('[data-action=delete-confirm-btn]');
    await untilGone('.modal');
    await waitFor(async () => (await count('.child-card')) === 2);
    check('P1-A3', 'אחרי מחיקה: כרטיס נעלם ושני המפתחות של הילד נמחקו, והאינדקס עודכן', (await ls(kT)) === null && (await ls(kT + ':bak')) === null && !(await index()).children.some((c) => c.id === idT));
    check('P1-A3', 'הילדים האחרים לא נפגעו (הנתונים זהים בית אחר בית)', (await ls(k1)) === snap2.a && (await ls(k1 + ':bak')) === snap2.b && (await ls(k2)) === snap2.c && (await ls(k2 + ':bak')) === snap2.d);

    // =============== A6: תזכורת גיבוי (#debug) ===============
    check('P1-A6', 'בלי debug אין פאנל בדיקה ואין באנר גיבוי', !(await exists('#debug-panel')) && !(await exists('.backup-banner')));
    await b.navigate('about:blank');
    await b.navigate(INDEX_URL + '#debug');
    await until('#debug-panel');
    check('P1-A6', '#debug מדליק מצב בדיקה ומפנה ל-#/', (await ev('location.hash')) === '#/' && JSON.stringify(JSON.parse(await ls('learntune:debug'))) === J({ enabled: true, clockOffsetMs: 0 }), await ls('learntune:debug'));
    await until('.child-card');
    check('P1-A6', 'בלי הזזת שעון אין באנר', !(await exists('.backup-banner')));
    for (let i = 1; i <= 6; i++) { await click('[data-action=debug-shift]'); await waitFor(async () => (await text('#debug-clock')).includes(String(i))); }
    check('P1-A6', 'אחרי 6 ימים אין עדיין באנר', !(await exists('.backup-banner')));
    await click('[data-action=debug-shift]');
    await waitFor(async () => (await text('#debug-clock')).includes('7'));
    check('P1-A6', 'אחרי 7 ימים (מעולם לא גובה) מופיע באנר תזכורת', (await exists('.backup-banner')) && (await text('.backup-banner')).includes('עדיין לא בוצע גיבוי'), await text('#app'));
    await click('[data-action=debug-reset]');
    await waitFor(async () => !(await exists('.backup-banner')));
    check('P1-A6', 'איפוס שעון מסיר את הבאנר', !(await exists('.backup-banner')) && (await text('#debug-clock')).includes('0'));

    // =============== A4: ייצוא ===============
    await click('[data-action=export]');
    const backupFile = await waitDownload(/^learntune-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const exported = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
    check('P1-A4', 'ייצוא מוריד learntune-backup-YYYY-MM-DD.json (תאריך היום)', path.basename(backupFile) === `learntune-backup-${today()}.json`, path.basename(backupFile));
    check('P1-A4', 'קובץ הייצוא תקין: app, schemaVersion, שני הילדים עם הנתונים המלאים', exported.app === 'LearnTune' && exported.schemaVersion === 1 && Object.keys(exported.children).sort().join() === [id1, id2].sort().join() && exported.children[id1].profile.nickname === 'נועה' && exported.children[id2].profile.track === 'short' && typeof exported.exportedAt === 'number', { app: exported.app, ids: Object.keys(exported.children) });
    check('P1-A4', 'הייצוא לא כולל את מפתח ה-debug', !JSON.stringify(exported).includes('clockOffsetMs'));
    await until('.backup-status');
    check('P1-A4', '"גיבוי אחרון" מתעדכן במסך ומוצגת הודעת הצלחה', (await text('.backup-status')).includes(today()) && (await text('.notice-success')).includes('הגיבוי הורד'), await text('.backup-status'));
    check('P1-A4', 'lastBackupAt נשמר באינדקס', typeof (await index()).lastBackupAt === 'number');
    // A6 המשך: ≥7 ימים מהגיבוי האחרון
    for (let i = 1; i <= 6; i++) { await click('[data-action=debug-shift]'); await waitFor(async () => (await text('#debug-clock')).includes(String(i))); }
    check('P1-A6', '6 ימים אחרי הגיבוי: אין באנר', !(await exists('.backup-banner')));
    await click('[data-action=debug-shift]');
    await waitFor(async () => (await text('#debug-clock')).includes('7'));
    check('P1-A6', '7 ימים אחרי הגיבוי: באנר "עברו 7 ימים"', (await text('.backup-banner')).includes('עברו 7 ימים'), await text('.backup-banner'));
    await click('[data-action=export-banner]');
    await waitFor(async () => !(await exists('.backup-banner')));
    check('P1-A6', 'ייצוא מהבאנר מסיר אותו', !(await exists('.backup-banner')));
    await waitFor(() => fs.readdirSync(dl).filter((n) => /^learntune-.*\.json$/.test(n)).length >= 2, 10000);   // הורדת הבאנר הסתיימה
    fs.readdirSync(dl).filter((n) => /^learntune-.*\.json$/.test(n) && n !== path.basename(backupFile)).forEach((n) => fs.rmSync(path.join(dl, n), { force: true }));
    await click('[data-action=debug-reset]');
    await sleep(200);

    // ----- ייבוא: מיזוג -----
    const raw1 = await ls(k1);
    await deleteChildViaUi('איתי');
    check('P1-A4', 'לפני ייבוא: איתי נמחק (נשאר ילד אחד)', (await count('.child-card')) === 1 && (await ls(k2)) === null);
    await setFile('#import-file', backupFile);
    await until('.modal .import-found');
    const found = await text('.import-found');
    const lis = await ev(`Array.prototype.map.call(document.querySelectorAll('.import-list li'), function(l){return l.getAttribute('data-id')+'|'+l.textContent;})`);
    check('P1-A4', 'תצוגה מקדימה: "נמצאו 2 ילדים" והתנגשות מסומנת', found.includes('נמצאו 2 ילדים') && lis.length === 2 && lis.find((s) => s.startsWith(id1)).includes('התנגשות') && lis.find((s) => s.startsWith(id2)).includes('חדש'), { found, lis });
    check('P1-A4', 'ברירת המחדל היא מיזוג', (await ev(`document.querySelector('input[name=import-mode]:checked').value`)) === 'merge');
    await click('[data-action=import-do]');
    await untilGone('.modal');
    await waitFor(async () => (await count('.child-card')) === 2);
    check('P1-A4', 'מיזוג משחזר את הילד שנמחק עם אותו תוכן בדיוק', JSON.stringify(JSON.parse(await ls(k2))) === JSON.stringify(exported.children[id2]));
    check('P1-A4', 'מיזוג לא נוגע בילד שכבר קיים עם אותה גרסה', (await ls(k1)) === raw1);
    check('P1-A4', 'הודעת סיכום המיזוג', (await text('.notice-success')).includes('נוספו 1, עודכנו 0, לא שונו 1'), await text('.notice-success'));

    // ----- ייבוא: החלפה (+ גיבוי אוטומטי קודם, I-8) -----
    await addChild({ nick: 'תוספת', grade: 'ד', avatar: '🐙' });
    await waitFor(async () => (await count('.child-card')) === 3);
    const idX = await childId('תוספת'), kX = 'learntune:child:' + idX;
    await setFile('#import-file', backupFile);
    await until('.modal .import-found');
    await click('input[name=import-mode][value=replace]');
    await click('[data-action=import-do]');
    const beforeFile = await waitDownload(/^learntune-before-import-\d{4}-\d{2}-\d{2}\.json$/);
    await untilGone('.modal');
    await waitFor(async () => (await count('.child-card')) === 2);
    const beforeData = JSON.parse(fs.readFileSync(beforeFile, 'utf8'));
    check('P1-A4', 'לפני החלפה ירד learntune-before-import-YYYY-MM-DD.json עם המצב הקודם (3 ילדים)', Object.keys(beforeData.children).length === 3 && !!beforeData.children[idX] && path.basename(beforeFile) === `learntune-before-import-${today()}.json`, path.basename(beforeFile));
    check('P1-A4', 'החלפה: נשארו בדיוק הילדים שבקובץ; הילד הנוסף נמחק (שני המפתחות)', (await ls(kX)) === null && (await ls(kX + ':bak')) === null && (await index()).children.map((c) => c.id).sort().join() === [id1, id2].sort().join());
    check('P1-A4', 'אחרי החלפה הנתונים זהים לקובץ הגיבוי', JSON.stringify(JSON.parse(await ls(k1))) === JSON.stringify(exported.children[id1]) && JSON.stringify(JSON.parse(await ls(k2))) === JSON.stringify(exported.children[id2]));
    check('P1-A4', 'הודעת סיכום ההחלפה', (await text('.notice-success')).includes('ההחלפה הושלמה'), await text('.notice-success'));

    // ----- ייבוא: קבצים פגומים -----
    const bad = [
      ['json', 'p1-bad-json.json', '{this is not json', 'אינו קובץ גיבוי תקין'],
      ['app', 'p1-bad-app.json', J({ app: 'SomethingElse', schemaVersion: 1 }), 'לא קובץ גיבוי של הכלי'],
      ['version', 'p1-bad-version.json', J({ app: 'LearnTune', schemaVersion: 99, index: { children: [] }, children: {} }), 'גרסה אחרת'],
      ['shape', 'p1-bad-shape.json', J({ app: 'LearnTune', schemaVersion: 1, index: { children: [{ id: 'zzz' }] }, children: {} }), 'מבנה הקובץ']
    ];
    for (const [kind, fname, content, expectText] of bad) {
      const f = path.join(OUT, fname);
      fs.writeFileSync(f, content);
      const snapBefore = await lsAll();
      await setFile('#import-file', f);
      await until('.modal');
      const t = await text('.modal');
      check('P1-A4', `קובץ פגום (${kind}): הודעה ברורה בלי שינוי בנתונים`, t.includes(expectText) && t.includes('לא בוצע שום שינוי') && (await lsAll()) === snapBefore, t);
      await click('.modal-actions .btn');
      await untilGone('.modal');
    }

    // =============== בדיקת שימוש רגיל נקי משגיאות ===============
    const errsNormal = b.consoleMsgs.filter(isErr);
    check('P1-A1', '0 שגיאות קונסול לאורך כל השימוש הרגיל (הוספה, מחיקה, ייצוא, ייבוא, קול)', errsNormal.length === 0, errsNormal);

    // =============== A8: מסך שגיאה גלובלי ===============
    const storeBefore = await lsAll();
    await click('[data-action=debug-throw]');
    await until('.error-screen');
    const errText = await text('.error-screen');
    check('P1-A8', 'שגיאה לא מטופלת → מסך "משהו השתבש – הנתונים שמורים" עם כפתור חזרה', errText.includes('משהו השתבש – הנתונים שמורים') && (await exists('[data-action=error-home]')), errText);
    check('P1-A8', 'הנתונים לא נפגעו', (await lsAll()) === storeBefore);
    await b.screenshot(path.join(OUT, `p1-${name}-error.png`));
    await click('[data-action=error-home]');
    await until('.child-card');
    check('P1-A8', 'כפתור "חזרה למסך הבית" מחזיר לבית עם הילדים', (await count('.child-card')) === 2);
    await ev(`setTimeout(function(){ Promise.reject(new Error('rejection test')); }, 0)`);
    await until('.error-screen');
    check('P1-A8', 'גם unhandledrejection מציג את מסך השגיאה', (await text('.error-screen')).includes('הנתונים שמורים'));
    await click('[data-action=error-home]');
    await until('.child-card');

    // =============== CSP חוסם רשת (A1) ===============
    const net = await ev(`fetch('https://example.com/').then(function(){return 'loaded';}, function(){return 'blocked';})`);
    check('P1-A1', 'CSP פעיל: fetch חיצוני נחסם', net === 'blocked', net);

    // =============== שגיאת שמירה (quota): הודעה + הצעת ייצוא ===============
    await ev(`window.__setItem = Storage.prototype.setItem; Storage.prototype.setItem = function(){ var e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; };`);
    const snapQ = await lsAll();
    await click('[data-action=add-child]');
    await until('.modal');
    await type('#child-nickname', 'מכסה');
    await click('input[name=grade][value="ד"]');
    await click('[data-action=save-child]');
    await until('[data-action=save-error-ok]');
    const qText = await text('.modal');
    check('X-quota', 'quota בשמירה → הודעה ברורה בעברית + כפתור ייצוא גיבוי', qText.includes('אין מספיק מקום') && (await exists('[data-action=save-error-export]')), qText);
    await click('[data-action=save-error-ok]');
    await untilGone('.modal');
    await ev('Storage.prototype.setItem = window.__setItem');
    check('X-quota', 'אחרי quota הנתונים נשארו כפי שהיו, ובלי כרטיס חדש', (await lsAll()) === snapQ && (await count('.child-card')) === 2);
  } catch (e) {
    check('E2E', 'הריצה הסתיימה בלי חריגה', false, e.stack || String(e));
    try { await b.screenshot(path.join(OUT, `p1-${name}-failure.png`)); } catch (e2) { /* ignore */ }
  } finally {
    await b.close();
  }
  return results;
}

(async () => {
  const which = process.argv[2] ? [process.argv[2]] : ['chrome', 'edge'];
  let all = [];
  for (const name of which) {
    try { all = all.concat(await runBrowser(name)); }
    catch (e) { console.error(name, 'LAUNCH FAILED', e.stack); all.push({ browser: name, id: 'E2E', label: 'launch', ok: false, detail: String(e) }); }
  }
  fs.writeFileSync(path.join(OUT, 'p1-e2e-results.json'), JSON.stringify(all, null, 2));
  const failed = all.filter((r) => !r.ok);
  for (const name of which) {
    const r = all.filter((x) => x.browser === name);
    console.log(`\n${name}: ${r.filter((x) => x.ok).length} passed, ${r.filter((x) => !x.ok).length} failed`);
  }
  process.exit(failed.length ? 1 : 0);
})();
