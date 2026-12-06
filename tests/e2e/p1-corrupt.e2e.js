// E2E של H1/M4 (docs/review-P1.md): נתונים פגומים-במבנה לא נועלים את האפליקציה, אינדקס שאבד נבנה מחדש,
// ומסך השגיאה מאפשר ייצוא גולמי ואיפוס. Chrome ו-Edge headless מ-file:// (כמו לחיצה כפולה על index.html).
// הרצה מתיקיית הפרויקט:  node tests/e2e/p1-corrupt.e2e.js [chrome|edge]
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
const norm = (o) => J(Object.keys(o).sort().map((k) => [k, o[k]]));
const isErr = (m) => m.type === 'error' || m.type === 'exception' || m.type === 'log-error' || m.type === 'assert';
const RAW_RE = /^learntune-raw-\d{4}-\d{2}-\d{2}( \(\d+\))?\.json$/;
const RAW_RESET_RE = /^learntune-raw-before-reset-\d{4}-\d{2}-\d{2}( \(\d+\))?\.json$/;

async function runBrowser(name) {
  const results = [];
  const check = (id, label, ok, detail) => {
    results.push({ browser: name, id, label, ok: !!ok, detail: ok ? undefined : detail });
    console.log(`[${name}] ${ok ? 'PASS' : 'FAIL'}  ${id}  ${label}${ok || detail === undefined ? '' : '  -> ' + (typeof detail === 'string' ? detail : J(detail))}`);
  };

  const profile = path.join(OUT, `p1c-${name}-profile`);
  const dl = path.join(OUT, `p1c-${name}-downloads`);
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
  const ls = (k) => ev(`localStorage.getItem(${J(k)})`);
  const lsKeys = async () => JSON.parse(await ev('JSON.stringify(Object.keys(localStorage).sort())'));
  const lsLearn = async () => (await lsKeys()).filter((k) => k.indexOf('learntune:') === 0);
  const reload = async () => {
    await ev('window.__marker = 1');
    await b.send('Page.reload');
    await waitFor(() => ev('window.__marker === undefined && document.readyState === "complete" && !!document.querySelector("#app h1")').catch(() => false), 10000);
  };
  const clearConsole = () => { b.consoleMsgs.length = 0; };
  const errors = () => b.consoleMsgs.filter(isErr);
  const waitDownload = (re) => waitFor(() => {
    const f = fs.readdirSync(dl).find((n) => re.test(n));
    if (!f) return null;
    const p = path.join(dl, f);
    return fs.statSync(p).size > 0 ? p : null;
  }, 10000);
  const clearDownloads = () => fs.readdirSync(dl).forEach((n) => fs.rmSync(path.join(dl, n), { force: true }));
  const setFile = async (sel, file) => {
    const doc = await b.send('DOM.getDocument');
    const q = await b.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: sel });
    await b.send('DOM.setFileInputFiles', { nodeId: q.nodeId, files: [file] });
  };
  const cardNames = () => ev(`Array.prototype.map.call(document.querySelectorAll('.child-card .child-name'), function(e){return e.textContent;})`);
  const noCrash = async () => !(await exists('.error-screen')) && !(await exists('[data-action=error-home]'));
  // התחלה נקייה: ריקון localStorage וטעינה מחדש של מסך הבית
  const freshStart = async (hash) => {
    await b.navigate('about:blank');
    await b.navigate(INDEX_URL);
    await until('#app h1');
    await ev('localStorage.clear()');
    if (hash) { await b.navigate('about:blank'); await b.navigate(INDEX_URL + hash); } else await reload();
    await until('#app h1');
  };
  // כפתור "מחיקה" של כרטיס → חלון אישור → הקלדה → (אופציונלי) אישור. מחזיר האם כפתור האישור מושבת אחרי ההקלדה
  async function openDeleteAndType(id, typed) {
    await click(`[data-child-id=${J(id)}] [data-action=delete-child]`);
    await until('#delete-confirm');
    return typeConfirm(typed);
  }
  async function typeConfirm(typed) {
    await type('#delete-confirm', typed);
    return ev(`document.querySelector('[data-action=delete-confirm-btn]').disabled`);
  }
  async function confirmDelete() {
    await click('[data-action=delete-confirm-btn]');
    await untilGone('.modal');
  }
  const keysOf = async (id) => ({ main: await ls('learntune:child:' + id), bak: await ls('learntune:child:' + id + ':bak') });

  try {
    // =============== A: נתונים פגומים-במבנה (אך JSON תקין) – מסך הבית נטען ===============
    await freshStart();
    const idsA = await ev(`(function(){
      var S = LT.storage, mk = function (n) { return S.createChild({ nickname: n, avatar: '🦁', grade: 'ד', track: 'full' }); };
      var ok = mk('תקין'), st = mk('תחנה'), ob = mk('אובייקט'), sp = mk('רווח'), br = mk('שבור');
      function mut(id, fn) { var k = 'learntune:child:' + id, o = JSON.parse(localStorage.getItem(k)); fn(o); localStorage.setItem(k, JSON.stringify(o)); }
      mut(st.id, function (o) { o.assessment.stations['0'] = null; o.assessment.stations['4'] = 'x'; o.assessment.responses = [null, 5]; });
      mut(ob.id, function (o) { o.profile.nickname = { a: 1 }; o.profile.avatar = { b: 2 }; });
      mut(sp.id, function (o) { o.profile.nickname = '  רווח  '; });
      var ix = JSON.parse(localStorage.getItem('learntune:index'));
      ix.children.forEach(function (e) {
        if (e.id === ob.id) { e.nickname = { a: 1 }; e.avatar = { b: 2 }; }
        if (e.id === sp.id) e.nickname = '  רווח  ';
      });
      ix.children.unshift(null);
      ix.children.push(7, 'x', { nickname: 'בלי מזהה' });
      localStorage.setItem('learntune:index', JSON.stringify(ix));
      localStorage.setItem('learntune:child:' + br.id, '{"id":');        // JSON פגום (לא ניתן לקריאה)
      localStorage.setItem('learntune:child:' + br.id + ':bak', 'junk');
      return { ok: ok.id, st: st.id, ob: ob.id, sp: sp.id, br: br.id };
    })()`);
    clearConsole();
    await reload();
    await until('.child-card');
    check('H1-A1', 'נתונים פגומים-במבנה: מסך הבית נטען בלי מסך שגיאה', await noCrash(), await text('#app'));
    check('H1-A1', 'כל 5 הילדים מוצגים (null/מספר/מחרוזת/בלי id באינדקס נזרקו)', (await count('.child-card')) === 5, await count('.child-card'));
    const names = await cardNames();
    check('H1-A1', 'כינוי אובייקט → "ילד/ה ללא שם"; כינוי עם רווחים → נקי', names.includes('ילד/ה ללא שם') && names.includes('רווח') && names.includes('תקין') && names.includes('תחנה'), names);
    check('H1-A1', 'ילד עם תחנה null: כרטיס רגיל ("טרם התחיל") עם כפתור "להמשיך"', (await text(`[data-child-id=${J(idsA.st)}]`)).includes('טרם התחיל') && (await exists(`[data-child-id=${J(idsA.st)}] [data-action=continue]`)));
    check('H1-A1', 'ילד לא קריא: כרטיס "פגום" עם הודעה וכפתור מחיקה', (await text(`[data-child-id=${J(idsA.br)}]`)).includes('לא ניתן לקרוא') && (await exists(`[data-child-id=${J(idsA.br)}] [data-action=delete-child]`)));
    check('H1-A1', '0 שגיאות קונסול', errors().length === 0, errors());
    check('H1-A1', 'אין סקריפטים inline ו-CSP ללא הרחבה', await ev(`document.querySelectorAll('script:not([src])').length === 0 && /script-src 'self'/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]').content) && !/script-src[^;]*unsafe/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]').content)`));
    await b.screenshot(path.join(OUT, `p1c-${name}-home-corrupt.png`));

    // מסך הילד שנפגע (מפה) נפתח ולא קורס
    await ev(`location.hash = ${J('#/child/' + idsA.st + '/map')}`);
    await until('.map-page');
    check('H1-A2', 'מסך המפה של הילד עם תחנה null נפתח בלי קריסה', (await noCrash()) && (await text('#app')).includes('תחנה'));
    await ev(`location.hash = '#/'`);
    await until('.child-card');

    // ---- מחיקה: כינוי אינו אמין → "מחיקה"; כינוי תקין → הכינוי ----
    const okBefore = await keysOf(idsA.ok);
    let dis = await openDeleteAndType(idsA.ob, 'ילד/ה ללא שם');
    check('H1-A3', 'כינוי לא אמין: הקלדת הכינוי החלופי לא מפעילה את המחיקה', dis === true);
    dis = await typeConfirm('מחיקה');
    check('H1-A3', 'כינוי לא אמין: הקלדת "מחיקה" מפעילה את המחיקה', dis === false);
    await confirmDelete();
    await waitFor(async () => (await count('.child-card')) === 4);
    const kOb = await keysOf(idsA.ob);
    check('H1-A3', 'הילד נמחק (שני המפתחות והאינדקס)', kOb.main === null && kOb.bak === null && !(await ls('learntune:index')).includes(idsA.ob));

    dis = await openDeleteAndType(idsA.sp, 'רווח');
    check('H1-A3', 'כינוי עם רווחים בקצוות: הקלדת הכינוי הנקי מפעילה את המחיקה', dis === false);
    await confirmDelete();
    await waitFor(async () => (await count('.child-card')) === 3);

    dis = await openDeleteAndType(idsA.br, 'מחיקה');
    check('H1-A3', 'ילד לא קריא עם כינוי אמין באינדקס: הקלדת "מחיקה" לא מפעילה (נדרש הכינוי)', dis === true);
    dis = await typeConfirm('שבור');
    check('H1-A3', 'ילד לא קריא: הקלדת הכינוי מפעילה את המחיקה', dis === false);
    await confirmDelete();
    await waitFor(async () => (await count('.child-card')) === 2);
    const kBr = await keysOf(idsA.br);
    check('H1-A3', 'הילד הלא קריא נמחק (שני המפתחות)', kBr.main === null && kBr.bak === null);
    const okAfter = await keysOf(idsA.ok);
    check('H1-A3', 'ילד תקין לא נפגע מהמחיקות', okAfter.main === okBefore.main && okAfter.bak === okBefore.bak);

    // ---- כשל רינדור של כרטיס (חריגה): כרטיס פגום, ושאר הכרטיסים ממשיכים להופיע ----
    await ev(`(function(){ window.__origLoad = LT.storage.loadChild; LT.storage.loadChild = function (id) { if (id === ${J(idsA.st)}) throw new Error('boom'); return window.__origLoad(id); }; LT.router.refresh(); })()`);
    await until(`[data-child-id=${J(idsA.st)}].child-card-broken`);
    check('H1-A4', 'חריגה ברינדור כרטיס → כרטיס פגום, בלי מסך שגיאה, והכרטיס השני תקין', (await noCrash()) && (await count('.child-card')) === 2 && (await exists(`[data-child-id=${J(idsA.ok)}] [data-action=continue]`)) && (await text(`[data-child-id=${J(idsA.st)}]`)).includes('לא ניתן לקרוא'));
    dis = await openDeleteAndType(idsA.st, 'תחנה');
    check('H1-A4', 'כרטיס פגום (חריגה): הכינוי לא מפעיל מחיקה', dis === true);
    dis = await typeConfirm('מחיקה');
    check('H1-A4', 'כרטיס פגום (חריגה): הקלדת "מחיקה" מפעילה מחיקה', dis === false);
    await confirmDelete();
    await ev('LT.storage.loadChild = window.__origLoad');
    await waitFor(async () => (await count('.child-card')) === 1);
    const kSt = await keysOf(idsA.st);
    check('H1-A4', 'הכרטיס הפגום נמחק (שני המפתחות והאינדקס)', kSt.main === null && kSt.bak === null && !(await ls('learntune:index')).includes(idsA.st));
    check('H1-A4', 'אין שגיאות קונסול (אזהרה בלבד על הכשל המכוון)', errors().length === 0, errors());

    // =============== A5: ייבוא קובץ עם נתונים פגומים-במבנה (דרך ה-UI) ===============
    await freshStart();
    const goodFile = await ev(`(function(){
      var S = LT.storage; S.createChild({ nickname: 'ייבוא-א', avatar: '🐼', grade: 'ה', track: 'full' }); S.createChild({ nickname: 'ייבוא-ב', avatar: '🦊', grade: 'ד', track: 'short' });
      return JSON.stringify(S.exportAll(Date.now()));
    })()`);
    const bad = JSON.parse(goodFile);
    const bids = Object.keys(bad.children);
    bad.children[bids[0]].assessment.stations['0'] = null;
    bad.children[bids[0]].profile.nickname = { evil: true };
    bad.children[bids[1]].profile.nickname = 12345;
    bad.children[bids[1]].profile.avatar = { x: 1 };
    bad.index.children.unshift(null);
    bad.index.children[2].avatar = { y: 2 };
    const badFile = path.join(OUT, 'p1c-corrupt-import.json');
    fs.writeFileSync(badFile, J(bad));
    await freshStart();
    clearConsole();
    await setFile('#import-file', badFile);
    await until('.modal .import-found');
    const lisA5 = await ev(`Array.prototype.map.call(document.querySelectorAll('.import-list li strong'), function(e){return e.textContent;})`);
    check('H1-A5', 'ייבוא קובץ פגום-במבנה: תצוגה מקדימה עם 2 ילדים וכינויים כמחרוזות תקינות', (await noCrash()) && lisA5.length === 2 && lisA5.every((t) => typeof t === 'string' && t.length > 0 && t !== '[object Object]'), lisA5);
    await click('[data-action=import-do]');
    await untilGone('.modal');
    await waitFor(async () => (await count('.child-card')) === 2);
    check('H1-A5', 'אחרי הייבוא: 2 כרטיסים ובלי מסך שגיאה', await noCrash());
    await reload();
    await until('.child-card');
    check('H1-A5', 'אחרי רענון: עדיין 2 כרטיסים ובלי מסך שגיאה', (await noCrash()) && (await count('.child-card')) === 2);
    check('H1-A5', '0 שגיאות קונסול בייבוא', errors().length === 0, errors());

    // =============== B: שני עותקי האינדקס פגומים (M4) ===============
    await freshStart();
    const idsB = await ev(`(function(){
      var S = LT.storage, mk = function (n, g) { return S.createChild({ nickname: n, avatar: '🦁', grade: g, track: 'full' }); };
      var a = mk('ראשון', 'ד'), b = mk('שני', 'ה'), c = mk('רק-גיבוי', 'ד');
      localStorage.removeItem('learntune:child:' + c.id);                      // לילד השלישי נשאר רק :bak
      localStorage.setItem('learntune:index', '{{{ junk');
      localStorage.setItem('learntune:index:bak', 'also junk');
      return { a: a.id, b: b.id, c: c.id };
    })()`);
    clearConsole();
    await reload();
    await until('.child-card');
    check('M4-B1', 'שני עותקי האינדקס פגומים: מסך הבית נטען בלי מסך שגיאה', await noCrash());
    check('M4-B1', 'כל 3 הילדים מופיעים (כולל זה שיש לו רק :bak)', (await count('.child-card')) === 3 && (await cardNames()).sort().join() === ['ראשון', 'שני', 'רק-גיבוי'].sort().join(), await cardNames());
    const noteB = await text('.index-rebuilt');
    check('M4-B1', 'מוצגת הודעה ברורה שרשימת הילדים שוחזרה, עם הצעה לייצא גיבוי', noteB.includes('שוחזרה') && noteB.includes('לייצא גיבוי') && (await exists('.index-rebuilt [data-action=export-rebuilt]')), noteB);
    check('M4-B1', 'הקריאה לא כתבה לדיסק (האינדקס הפגום נשאר עד שמירה רגילה)', (await ls('learntune:index')) === '{{{ junk');
    check('M4-B1', '0 שגיאות קונסול', errors().length === 0, errors());
    await b.screenshot(path.join(OUT, `p1c-${name}-home-rebuilt.png`));

    clearDownloads();
    await click('[data-action=export-rebuilt]');
    const fB = await waitDownload(/^learntune-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const expB = JSON.parse(fs.readFileSync(fB, 'utf8'));
    check('M4-B2', 'ייצוא מההודעה: קובץ הגיבוי כולל את 3 הילדים', Object.keys(expB.children).sort().join() === [idsB.a, idsB.b, idsB.c].sort().join() && !J(expB).includes('"rebuilt"'), Object.keys(expB.children));
    await untilGone('.index-rebuilt');
    const ixB = JSON.parse(await ls('learntune:index'));
    check('M4-B2', 'אחרי הייצוא האינדקס נשמר (3 ילדים, בלי דגל rebuilt) וההודעה נעלמה', ixB.children.length === 3 && ixB.rebuilt === undefined && !(await exists('.index-rebuilt')), ixB);
    await reload();
    await until('.child-card');
    check('M4-B2', 'אחרי רענון: 3 ילדים ובלי הודעה', (await count('.child-card')) === 3 && !(await exists('.index-rebuilt')) && (await noCrash()));

    // הוספת ילד אחרי פגיעה באינדקס לא "מאבדת" את הילדים הישנים
    await ev(`localStorage.setItem('learntune:index', 'junk'); localStorage.setItem('learntune:index:bak', 'junk');`);
    await reload();
    await until('.child-card');
    await click('[data-action=add-child]');
    await until('.modal');
    await type('#child-nickname', 'חדש');
    await click('input[name=grade][value="ד"]');
    await click('[data-action=save-child]');
    await untilGone('.modal');
    await waitFor(async () => (await count('.child-card')) === 4);
    check('M4-B3', 'הוספת ילד אחרי פגיעה באינדקס: 4 ילדים (הישנים לא נעלמו) ובאינדקס השמור', (await count('.child-card')) === 4 && JSON.parse(await ls('learntune:index')).children.length === 4);

    // =============== B4: אינדקס קריא שרשומה של ילד אחד בו נפגעה (יתום) + ייצוא עם ילד לא קריא ===============
    await freshStart();
    const idsB4 = await ev(`(function(){
      var S = LT.storage, mk = function (n) { return S.createChild({ nickname: n, avatar: '🦊', grade: 'ד', track: 'full' }); };
      var a = mk('א'), b = mk('ב'), c = mk('ג'), d = mk('ד');
      var ix = JSON.parse(localStorage.getItem('learntune:index'));
      ix.children = ix.children.map(function (e) { return e.id === b.id ? null : e; });     // הרשומה של b נפגעה
      localStorage.setItem('learntune:index', JSON.stringify(ix));
      localStorage.setItem('learntune:child:' + d.id, 'junk'); localStorage.setItem('learntune:child:' + d.id + ':bak', 'junk');   // d לא קריא
      return { a: a.id, b: b.id, c: c.id, d: d.id };
    })()`);
    clearConsole();
    await reload();
    await until('.child-card');
    check('M4-B4', 'אינדקס קריא עם רשומה null: כל 4 הילדים מוצגים (גם b שהרשומה שלו נפגעה) והודעת השחזור מוצגת', (await noCrash()) && (await count('.child-card')) === 4 && (await cardNames()).includes('ב') && (await exists('.index-rebuilt')), await cardNames());
    check('M4-B4', 'הקריאה לא כתבה לדיסק (האינדקס השמור עדיין כולל null)', JSON.parse(await ls('learntune:index')).children.some((e) => e === null));
    clearDownloads();
    await click('[data-action=export-rebuilt]');
    const fB4 = await waitDownload(/^learntune-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const expB4 = JSON.parse(fs.readFileSync(fB4, 'utf8'));
    check('M4-B4', 'הייצוא כולל את הילדים הקריאים (כולל היתום) ולא את הלא-קריא', Object.keys(expB4.children).sort().join() === [idsB4.a, idsB4.b, idsB4.c].sort().join(), Object.keys(expB4.children));
    await until('.notice-warn');
    const msgB4 = await text('.notice-warn');
    check('M4-B4', 'הודעת הייצוא מציינת שילד אחד לא נקרא ולא נכלל, עם המזהה שלו', msgB4.includes('אינם קריאים') && msgB4.includes(idsB4.d), msgB4);
    check('M4-B4', 'הנתונים הלא-קריאים לא נמחקו בייצוא', (await ls('learntune:child:' + idsB4.d)) === 'junk');
    const dis4 = await openDeleteAndType(idsB4.b, 'ב');
    check('M4-B4', 'מחיקת הילד ה"יתום" בכינוי שלו מפעילה את הכפתור', dis4 === false);
    await confirmDelete();
    await reload();
    await until('.child-card');
    const kB4 = await keysOf(idsB4.b);
    check('M4-B4', 'אחרי מחיקה ורענון הילד לא חוזר, ואין הודעת שחזור', kB4.main === null && kB4.bak === null && (await count('.child-card')) === 3 && !(await cardNames()).includes('ב') && !(await exists('.index-rebuilt')), await cardNames());
    check('M4-B4', '0 שגיאות קונסול', errors().length === 0, errors());

    // =============== N1: ייבוא עם ילד מקומי לא קריא – אזהרה וגיבוי כולל את הטקסט הגולמי ===============
    await freshStart();
    const n1Text = await ev(`(function(){ LT.storage.createChild({ nickname: 'מהקובץ', avatar: '🐧', grade: 'ד', track: 'full' }); return JSON.stringify(LT.storage.exportAll(Date.now())); })()`);
    const n1File = path.join(OUT, 'p1c-n1-import.json');
    fs.writeFileSync(n1File, n1Text);
    const seedN1 = async () => {
      await freshStart();
      const id = await ev(`(function(){
        var S = LT.storage; S.createChild({ nickname: 'תקין', avatar: '🦁', grade: 'ד', track: 'full' });
        var br = S.createChild({ nickname: 'שבור', avatar: '🐨', grade: 'ה', track: 'full' });
        localStorage.setItem('learntune:child:' + br.id, 'RAW-MAIN-{trunc'); localStorage.setItem('learntune:child:' + br.id + ':bak', 'RAW-BAK-{trunc');
        return br.id;
      })()`);
      await reload();
      await until('.child-card');
      return id;
    };
    // החלפה
    const idN1 = await seedN1();
    clearDownloads();
    await setFile('#import-file', n1File);
    await until('.modal .import-found');
    const warnN1 = await text('.modal .notice-warn');
    check('N1-1', 'בתצוגה המקדימה יש אזהרה על ילד מקומי לא קריא (והיא מציינת את הגיבוי האוטומטי)', warnN1.includes('אינם קריאים') && warnN1.includes('unreadableRaw') && warnN1.includes('"החלפה" ימחק'), warnN1);
    await click('input[name=import-mode][value=replace]');
    await click('[data-action=import-do]');
    const fN1 = await waitDownload(/^learntune-before-import-\d{4}-\d{2}-\d{2}\.json$/);
    const bN1 = JSON.parse(fs.readFileSync(fN1, 'utf8'));
    await untilGone('.modal');
    await waitFor(async () => (await count('.child-card')) === 1);
    check('N1-1', 'גיבוי לפני החלפה כולל את הטקסט הגולמי של שני המפתחות של הילד הלא קריא', !!bN1.unreadableRaw && bN1.unreadableRaw['learntune:child:' + idN1] === 'RAW-MAIN-{trunc' && bN1.unreadableRaw['learntune:child:' + idN1 + ':bak'] === 'RAW-BAK-{trunc', bN1.unreadableRaw);
    const kN1 = await keysOf(idN1);
    check('N1-1', 'אחרי ההחלפה הילד הלא קריא נמחק מהדפדפן (נשמר רק בגיבוי), והילד מהקובץ מוצג', kN1.main === null && kN1.bak === null && (await cardNames()).join() === 'מהקובץ', await cardNames());
    // מיזוג (ברירת מחדל) – גם אז יורד גיבוי עם הטקסט הגולמי כשיש ילד לא קריא
    const idN1b = await seedN1();
    clearDownloads();
    await setFile('#import-file', n1File);
    await until('.modal .import-found');
    check('N1-2', 'במיזוג: האזהרה מוצגת וברירת המחדל נשארת מיזוג', (await exists('.modal .notice-warn')) && (await ev(`document.querySelector('input[name=import-mode]:checked').value`)) === 'merge');
    await click('[data-action=import-do]');
    const fN1b = await waitDownload(/^learntune-before-import-\d{4}-\d{2}-\d{2}\.json$/);
    const bN1b = JSON.parse(fs.readFileSync(fN1b, 'utf8'));
    await untilGone('.modal');
    await waitFor(async () => (await count('.child-card')) === 3);
    check('N1-2', 'מיזוג עם ילד לא קריא מוריד גיבוי עם הטקסט הגולמי; הילד הלא קריא לא נמחק', bN1b.unreadableRaw && bN1b.unreadableRaw['learntune:child:' + idN1b] === 'RAW-MAIN-{trunc' && (await keysOf(idN1b)).main === 'RAW-MAIN-{trunc');
    // בלי ילד לא קריא: אין אזהרה, ובמיזוג לא יורד גיבוי
    await freshStart();
    await ev(`LT.storage.createChild({ nickname: 'רגיל', avatar: '🦁', grade: 'ד', track: 'full' }); LT.router.refresh();`);
    await until('.child-card');
    clearDownloads();
    await setFile('#import-file', n1File);
    await until('.modal .import-found');
    check('N1-3', 'בלי ילד לא קריא אין אזהרה', !(await exists('.modal .notice-warn')));
    await click('[data-action=import-do]');
    await untilGone('.modal');
    await sleep(500);
    check('N1-3', 'בלי ילד לא קריא מיזוג לא מוריד גיבוי אוטומטי', fs.readdirSync(dl).filter((n) => /before-import/.test(n)).length === 0);

    // =============== N3: מסך "נתונים בגרסה חדשה יותר" – ייצוא גולמי ואיפוס ===============
    await freshStart();
    await ev(`(function(){
      LT.storage.createChild({ nickname: 'עתידי', avatar: '🦊', grade: 'ד', track: 'full' });
      var ix = JSON.parse(localStorage.getItem('learntune:index')); ix.schemaVersion = 99; localStorage.setItem('learntune:index', JSON.stringify(ix));
    })()`);
    const rawIdxN3 = await ls('learntune:index');
    clearDownloads();
    await reload();
    check('N3-1', 'אינדקס מגרסה חדשה: מסך חוסם "גרסה חדשה יותר" עם ייצוא גולמי ואיפוס (בלי "חזרה למסך הבית")', (await text('.error-screen')).includes('גרסה חדשה יותר') && (await exists('[data-action=error-export-raw]')) && (await exists('[data-action=error-reset]')) && !(await exists('[data-action=error-home]')) && !(await exists('.child-card')), await text('#app'));
    await b.screenshot(path.join(OUT, `p1c-${name}-version.png`));
    await click('[data-action=error-export-raw]');
    const fN3 = await waitDownload(RAW_RE);
    const rN3 = JSON.parse(fs.readFileSync(fN3, 'utf8'));
    check('N3-1', 'הייצוא הגולמי מהמסך החוסם כולל את האינדקס המקורי (גרסה 99) כפי שנשמר, וגם את הילד', rN3['learntune:index'] === rawIdxN3 && Object.keys(rN3).some((k) => /^learntune:child:[^:]+$/.test(k)), Object.keys(rN3));
    await click('[data-action=error-reset]');
    check('N3-2', 'האיפוס במסך החוסם דורש אישור מוקלד (הכפתור מושבת עד הקלדת "מחיקה")', await ev(`document.querySelector('[data-action=error-reset-confirm]').disabled`));
    await type('#reset-confirm', 'מחיקה');
    await click('[data-action=error-reset-confirm]');
    await until('.empty');
    check('N3-2', 'אחרי איפוס המסך החוסם מתחלף במסך הבית הרגיל, והנתונים נמחקו (אחרי ייצוא גולמי אוטומטי)', (await lsLearn()).length === 0 && (await noCrash()) && !!(await waitDownload(RAW_RESET_RE)), await lsLearn());

    // =============== C: מסך השגיאה – ייצוא גולמי ואיפוס ===============
    await freshStart('#debug');
    await until('#debug-panel');
    await ev(`(function(){ var S = LT.storage; S.createChild({ nickname: 'לשמירה', avatar: '🐸', grade: 'ד', track: 'full' }); S.createChild({ nickname: 'גם', avatar: '🐙', grade: 'ה', track: 'full' }); LT.router.refresh(); })()`);
    await waitFor(async () => (await count('.child-card')) === 2);
    clearConsole();
    clearDownloads();
    await click('[data-action=debug-throw]');
    await until('.error-screen');
    check('H1-C1', 'מסך השגיאה כולל "ייצוא נתונים גולמיים" ו"איפוס" לצד "חזרה למסך הבית"', (await exists('[data-action=error-export-raw]')) && (await exists('[data-action=error-reset]')) && (await exists('[data-action=error-home]')) && (await text('[data-action=error-export-raw]')) === 'ייצוא נתונים גולמיים' && (await text('[data-action=error-reset]')) === 'איפוס');
    check('H1-C1', 'תיבת האישור של האיפוס מוסתרת בהתחלה', await ev(`document.querySelector('.reset-box').hidden`));
    await b.screenshot(path.join(OUT, `p1c-${name}-error.png`));

    const storeAtError = {};
    for (const k of await lsLearn()) storeAtError[k] = await ls(k);
    await click('[data-action=error-export-raw]');
    const fRaw = await waitDownload(RAW_RE);
    const rawParsed = JSON.parse(fs.readFileSync(fRaw, 'utf8'));
    check('H1-C2', 'ייצוא גולמי: קובץ learntune-raw-YYYY-MM-DD.json עם כל מפתחות learntune:* בדיוק כפי שנשמרו', norm(rawParsed) === norm(storeAtError) && Object.keys(rawParsed).length >= 6, { got: Object.keys(rawParsed), want: Object.keys(storeAtError) });
    check('H1-C2', 'הייצוא הגולמי לא שינה נתונים', norm(await (async () => { const o = {}; for (const k of await lsLearn()) o[k] = await ls(k); return o; })()) === norm(storeAtError));

    await click('[data-action=error-reset]');
    check('H1-C3', 'לחיצה על "איפוס" פותחת אישור; כפתור האישור מושבת', !(await ev(`document.querySelector('.reset-box').hidden`)) && (await ev(`document.querySelector('[data-action=error-reset-confirm]').disabled`)));
    check('H1-C3', 'עדיין לא נמחק דבר', (await lsLearn()).length >= 6);
    await type('#reset-confirm', 'לא');
    check('H1-C3', 'הקלדת מילה אחרת משאירה את האיפוס מושבת', await ev(`document.querySelector('[data-action=error-reset-confirm]').disabled`));
    await click('[data-action=error-reset-cancel]');
    check('H1-C3', 'ביטול סוגר את האישור ולא מוחק', (await ev(`document.querySelector('.reset-box').hidden`)) && (await lsLearn()).length >= 6);
    clearDownloads();
    await click('[data-action=error-reset]');
    await type('#reset-confirm', 'מחיקה');
    check('H1-C3', 'הקלדת "מחיקה" מפעילה את האיפוס', !(await ev(`document.querySelector('[data-action=error-reset-confirm]').disabled`)));
    await click('[data-action=error-reset-confirm]');
    await until('.empty');
    const fBefore = await waitDownload(RAW_RESET_RE);
    const beforeParsed = JSON.parse(fs.readFileSync(fBefore, 'utf8'));
    check('H1-C4', 'אחרי איפוס: ירד קובץ learntune-raw-before-reset עם הנתונים שנמחקו', Object.keys(beforeParsed).filter((k) => /^learntune:child:[^:]+$/.test(k)).length === 2 && !!beforeParsed['learntune:index'], Object.keys(beforeParsed));
    check('H1-C4', 'אחרי איפוס: אין אף מפתח learntune:* ב-localStorage', (await lsLearn()).length === 0, await lsLearn());
    check('H1-C4', 'אחרי איפוס: חזרה למסך הבית הריק (בלי מסך שגיאה)', (await noCrash()) && (await text('.empty')).includes('עוד לא נוספו ילדים'));

    // ---- קריסה קבועה: אין לולאה בלי מוצא – ייצוא/איפוס זמינים גם אחרי "חזרה למסך הבית" ----
    await freshStart();
    await ev(`LT.storage.createChild({ nickname: 'לולאה', avatar: '🐢', grade: 'ד', track: 'full' }); LT.router.refresh();`);
    await until('.child-card');
    clearDownloads();
    await ev(`(function(){ window.__origHome = LT.ui.screens.home.render; LT.ui.screens.home.render = function () { throw new Error('persistent crash'); }; LT.router.refresh(); })()`);
    await until('.error-screen');
    await click('[data-action=error-home]');
    await sleep(300);
    check('H1-C5', 'קריסה קבועה: "חזרה למסך הבית" מחזירה למסך השגיאה, והוא עדיין כולל ייצוא ואיפוס', (await exists('.error-screen')) && (await exists('[data-action=error-export-raw]')) && (await exists('[data-action=error-reset]')));
    await click('[data-action=error-reset]');
    await type('#reset-confirm', 'מחיקה');
    await click('[data-action=error-reset-confirm]');
    await waitDownload(RAW_RESET_RE);
    await waitFor(async () => (await lsLearn()).length === 0, 5000);
    check('H1-C5', 'קריסה קבועה: האיפוס עובד (הנתונים נמחקו אחרי ייצוא גולמי) וגם אז המסך נשאר שמיש', (await lsLearn()).length === 0 && (await exists('[data-action=error-home]')));
    await ev(`LT.ui.screens.home.render = window.__origHome`);
    await click('[data-action=error-home]');
    await until('.empty');
    check('H1-C5', 'אחרי תיקון הקריסה "חזרה למסך הבית" מחזירה לבית רגיל', await noCrash());
  } catch (e) {
    check('E2E', 'הריצה הסתיימה בלי חריגה', false, e.stack || String(e));
    try { await b.screenshot(path.join(OUT, `p1c-${name}-failure.png`)); } catch (e2) { /* ignore */ }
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
  fs.writeFileSync(path.join(OUT, 'p1-corrupt-e2e-results.json'), JSON.stringify(all, null, 2));
  const failed = all.filter((r) => !r.ok);
  for (const name of which) {
    const r = all.filter((x) => x.browser === name);
    console.log(`\n${name}: ${r.filter((x) => x.ok).length} passed, ${r.filter((x) => !x.ok).length} failed`);
  }
  process.exit(failed.length ? 1 : 0);
})();
