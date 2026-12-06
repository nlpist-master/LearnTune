// LearnTune – app: אתחול, חיבור ה-router למסכים, טיפול בשגיאות גלובלי, פאנל debug (02 §3.2, 04 §5.3).
// נטען אחרון. מסך שעוד לא קיים (kid-map, parents...) מוחלף במסך ביניים עד שהמודול שלו ייטען.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  var doc = root.document;

  var dom = LT.util.dom, h = dom.h;
  var main = null;          // <main id="app">
  var inError = false;      // מונע לולאת שגיאות

  function TX() { return LT.data.texts; }
  function C() { return LT.ui.components; }

  // ---------- שגיאות ----------
  // הורדת קובץ טקסט (Blob + <a download>). מקומי כאן בכוונה: מסך השגיאה לא תלוי ב-components.
  function saveFile(name, text) {
    var url = root.URL.createObjectURL(new root.Blob([text], { type: 'application/json' }));
    var a = h('a', { href: url, download: name });
    a.style.display = 'none';
    doc.body.appendChild(a);
    a.click();
    doc.body.removeChild(a);
    setTimeout(function () { root.URL.revokeObjectURL(url); }, 10000);
  }
  function rawName(prefix) {
    var stamp;
    try { stamp = LT.util.dateStamp(LT.util.now()); } catch (e) { stamp = String(Date.now()); }
    return prefix + '-' + stamp + '.json';
  }

  // דרך החוצה כשהנתונים עצמם פגומים או לא ניתנים לפתיחה: "ייצוא נתונים גולמיים" ו"איפוס" (הקלדת "מחיקה" + ייצוא גולמי אוטומטי קודם).
  // משותף למסך השגיאה ולמסך "גרסה חדשה יותר". afterReset: מה עושים אחרי איפוס מוצלח.
  // מחזיר { buttons: [...] (לשורת הכפתורים), rest: [...] (הסברים, תיבת אישור והודעת מצב) }.
  function escapeHatch(afterReset) {
    var E = TX().errors;
    var status = h('p', { class: 'form-error', role: 'alert', 'data-role': 'error-status' });
    var exportBtn = h('button', { type: 'button', class: 'btn btn-secondary', 'data-action': 'error-export-raw' }, E.crashExportRaw);
    exportBtn.addEventListener('click', function () {
      status.textContent = '';
      try { saveFile(rawName('learntune-raw'), LT.storage.exportRaw()); }
      catch (e4) { status.textContent = E.crashExportFailed; }
    });

    var resetInput = h('input', { type: 'text', id: 'reset-confirm', autocomplete: 'off', 'aria-label': E.crashResetInputLabel });
    var resetGo = h('button', { type: 'button', class: 'btn btn-danger', 'data-action': 'error-reset-confirm', disabled: true }, E.crashResetConfirm);
    var resetCancel = h('button', { type: 'button', class: 'btn btn-secondary', 'data-action': 'error-reset-cancel' }, E.crashResetCancel);
    var resetBox = h('div', { class: 'reset-box', hidden: true }, [
      h('p', {}, E.crashResetExplain), resetInput, h('div', { class: 'btn-row' }, [resetGo, resetCancel])
    ]);
    var resetOpen = h('button', { type: 'button', class: 'btn btn-danger-outline', 'data-action': 'error-reset' }, E.crashReset);
    resetOpen.addEventListener('click', function () { resetBox.hidden = false; resetInput.focus(); });
    resetCancel.addEventListener('click', function () { resetInput.value = ''; resetGo.disabled = true; resetBox.hidden = true; });
    resetInput.addEventListener('input', function () { resetGo.disabled = resetInput.value.trim() !== E.crashResetWord; });
    resetGo.addEventListener('click', function () {
      if (resetInput.value.trim() !== E.crashResetWord) return;
      status.textContent = '';
      try { saveFile(rawName('learntune-raw-before-reset'), LT.storage.exportRaw()); }    // קודם גיבוי גולמי; אם נכשל – לא מוחקים
      catch (e5) { status.textContent = E.crashExportFailed; return; }
      var r = LT.storage.resetAll();
      if (!r || !r.ok) { status.textContent = E.crashResetFailed; return; }
      afterReset();
    });
    return { buttons: [exportBtn, resetOpen], rest: [h('p', { class: 'hint' }, E.crashExportRawHint), h('p', { class: 'hint' }, E.crashResetHint), resetBox, status] };
  }

  // מסך "משהו השתבש – הנתונים שמורים". בכוונה לא תלוי ברכיבים (components) כדי שיעבוד גם אם הם שבורים.
  function showError(err) {
    try { root.console.error('[LearnTune]', err); } catch (e) { /* ignore */ }
    if (inError) return;
    inError = true;
    try {
      var E = TX().errors, target = main || doc.getElementById('app') || doc.body;
      function goHome() {
        inError = false;
        if ((root.location.hash || '#/') === '#/') LT.router.refresh(); else root.location.hash = '#/';
      }
      var home = h('button', { type: 'button', class: 'btn btn-primary btn-big', 'data-action': 'error-home' }, E.crashHome);
      home.addEventListener('click', goHome);
      var hatch = escapeHatch(goHome);

      var msg = err && (err.stack || err.message) ? String(err.stack || err.message) : String(err);
      dom.clear(target);
      target.appendChild(h('div', { class: 'page error-screen', role: 'alert' }, [
        h('h1', { tabindex: '-1' }, E.crashTitle),
        h('p', {}, E.crashBody),
        h('div', { class: 'btn-row' }, [home].concat(hatch.buttons)),
        h('div', {}, hatch.rest),
        h('details', { class: 'tech' }, [h('summary', {}, E.crashDetails), h('pre', {}, msg)])
      ]));
      var title = target.querySelector('h1');
      if (title) title.focus({ preventScroll: true });
    } catch (e2) {
      try { root.document.body.textContent = TX().errors.crashTitle; } catch (e3) { /* ignore */ }
    }
  }

  // תוצאת שמירה שנכשלה: הודעה ברורה + הצעת ייצוא גיבוי (quota/verify)
  function reportSaveError(res) {
    var E = TX().errors, c = C();
    var map = { quota: E.saveQuota, verify: E.saveVerify, unavailable: E.saveUnavailable, version: E.saveVersion };
    var text = map[res && res.error] || E.saveUnavailable;
    var canExport = res && (res.error === 'quota' || res.error === 'verify');
    c.modal({
      titleHe: E.saveTitle, bodyEl: h('p', {}, text),
      actions: (canExport ? [{ id: 'save-error-export', textHe: E.saveExport, kind: 'primary', onClick: function () { c.downloadBackup('learntune-backup'); } }] : [])
        .concat([{ id: 'save-error-ok', textHe: E.ok, kind: canExport ? 'secondary' : 'primary' }])
    });
  }

  // מסך חוסם (אחסון חסום / נתונים מגרסה חדשה). withData: מוסיף ייצוא גולמי ואיפוס (אחרי איפוס מצליח מאתחלים מחדש).
  function blockingScreen(title, body, withData) {
    dom.clear(main);
    var kids = [h('h1', { tabindex: '-1' }, title), h('p', {}, body)];
    if (withData) {
      var hatch = escapeHatch(init);
      kids.push(h('div', { class: 'btn-row' }, hatch.buttons), h('div', {}, hatch.rest));
    }
    main.appendChild(h('div', { class: 'page error-screen', role: 'alert' }, kids));
  }

  // ---------- פאנל debug (רק כש-learntune:debug.enabled) ----------
  function renderDebugPanel() {
    var T = TX().home.debug, d = LT.storage.getDebug();
    var old = doc.getElementById('debug-panel');
    if (!d.enabled) { if (old) old.parentNode.removeChild(old); return; }
    if (old) old.parentNode.removeChild(old);
    function apply(ms) {
      LT.storage.setDebug({ enabled: true, clockOffsetMs: ms });
      LT.router.refresh();       // מרענן את המסך הנוכחי (למשל כדי להציג את באנר הגיבוי) ואת הפאנל
    }
    var panel = h('div', { id: 'debug-panel', class: 'debug-panel', role: 'region', 'aria-label': T.label }, [
      h('strong', {}, T.label),
      h('span', { class: 'debug-clock', id: 'debug-clock' }, C().fmt(T.clock, { days: (d.clockOffsetMs / LT.util.DAY).toFixed(0) })),
      C().button({ textHe: T.shift, action: 'debug-shift', onClick: function () { apply(LT.storage.getDebug().clockOffsetMs + LT.util.DAY); } }),
      C().button({ textHe: T.reset, action: 'debug-reset', onClick: function () { apply(0); } }),
      C().button({ textHe: T.throwError, action: 'debug-throw', onClick: function () { setTimeout(function () { throw new Error(T.testError); }, 0); } }),
      C().button({ textHe: T.off, action: 'debug-off', onClick: function () { LT.storage.setDebug({ enabled: false }); LT.router.refresh(); } })
    ]);
    doc.body.appendChild(panel);
  }

  // ---------- מסכים ----------
  function resolveScreen(name) {
    var S = LT.ui.screens;
    return S[name] || S[name + 'Placeholder'] || S.comingLater;
  }

  // מסכים שמחזיקים משאבים חיים (מאזיני מקלדת, טיימרים, השמעה) נרשמים כאן; כל החלפת מסך מנקה אותם (ביקורת P2 H1)
  var leaveHooks = [];
  function onLeave(fn) { leaveHooks.push(fn); }
  function runLeaveHooks() {
    var list = leaveHooks; leaveHooks = [];
    list.forEach(function (fn) { try { fn(); } catch (e) { /* ניקוי לא אמור להפיל ניווט */ } });
  }

  function show(name, params) {
    runLeaveHooks();
    LT.speech.cancel();
    try { resolveScreen(name).render(main, params || {}); }
    catch (e) { showError(e); return; }
    inError = false;
    var title = main.querySelector('h1');
    doc.title = (title ? title.textContent + ' – ' : '') + 'LearnTune';
    if (title) title.focus({ preventScroll: true });
    root.scrollTo(0, 0);
    renderDebugPanel();
  }

  function init() {
    main = doc.getElementById('app');
    if (!LT.storage.available()) { blockingScreen(TX().errors.storageTitle, TX().errors.storageBody); return; }
    if (LT.storage.loadIndex().error === 'version') { blockingScreen(TX().errors.versionTitle, TX().errors.versionBody, true); return; }

    LT.speech.init();      // טוען את רשימת הקולות מראש; ההשמעה עצמה רק אחרי לחיצה
    var R = LT.router;
    R.on('#/', function () { show('home'); });
    R.on('#/voice', function () { show('voice'); });
    R.on('#/about', function () { show('about'); });
    R.on('#/child/:id/map', function (p) { show('map', p); });
    R.on('#/child/:id/run', function (p) { show('run', p); });
    R.on('#/child/:id/parentq', function (p) { show('parentq', p); });
    R.on('#/child/:id/lab', function (p) { show('lab', p); });
    R.on('#/child/:id/practice', function (p) { show('practice', p); });
    R.on('#/child/:id/parents/:tab', function (p) { show('parents', p); });
    R.setNotFound(function () { R.go('#/'); });
    R.start();
  }

  // handler גלובלי: כל שגיאה לא מטופלת → מסך "הנתונים שמורים"
  root.onerror = function (msg, src, line, col, err) { showError(err || msg); return false; };
  root.addEventListener('unhandledrejection', function (ev) { showError(ev.reason || 'unhandledrejection'); });

  LT.app = { init: init, show: show, onLeave: onLeave, showError: showError, reportSaveError: reportSaveError, renderDebugPanel: renderDebugPanel };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
