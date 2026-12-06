// LearnTune – ui/components: רכיבי ממשק קטנים ומשותפים (04 §6).
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.ui = LT.ui || {};
  LT.ui.screens = LT.ui.screens || {};

  var h = LT.util.dom.h;
  var uid = 0;

  // מחליף {name} במחרוזות מ-texts.js
  function fmt(str, vars) {
    return String(str).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : m; });
  }

  // מילה באנגלית בתוך טקסט עברי: lang="en" dir="ltr"
  function enWord(text) { return h('span', { lang: 'en', dir: 'ltr' }, String(text)); }

  // button({ textHe, onClick, big, icon, ariaLabel, kind: 'primary'|'secondary'|'danger'|'ghost', href, id, action, disabled })
  // עם href מקבלים קישור (<a>) שנראה ככפתור – מתאים לניווט.
  function button(o) {
    o = o || {};
    var cls = 'btn btn-' + (o.kind || 'secondary') + (o.big ? ' btn-big' : '');
    var kids = [];
    if (o.icon) kids.push(h('span', { class: 'btn-icon', 'aria-hidden': 'true' }, o.icon));
    if (o.textHe) kids.push(o.textHe);
    var attrs = { class: cls, 'aria-label': o.ariaLabel, id: o.id, 'data-action': o.action };
    if (o.href) { attrs.href = o.href; return h('a', attrs, kids); }
    attrs.type = 'button';
    attrs.disabled = o.disabled ? true : null;
    attrs.onclick = o.onClick;
    return h('button', attrs, kids);
  }

  // כפתור 🔊: משמיע טקסט. אם אין קול מקומי לשפה – מושבת (ומתעדכן כשהקולות מגיעים).
  function speakButton(text, lang) {
    var T = LT.data.texts.kid;
    var b = button({ icon: '🔊', ariaLabel: T.speakLabel, kind: 'secondary', onClick: function () { LT.speech.speak(text, lang); } });
    b.classList.add('btn-speak');
    function sync() {
      var ok = LT.speech.has(lang);
      b.disabled = !ok;
      b.title = ok ? '' : T.speakUnavailable;
    }
    sync();
    var off = LT.speech.onVoicesChanged(function () { if (!b.isConnected) { off(); return; } sync(); });
    return b;
  }

  function progress(done, total) {
    var pct = total > 0 ? Math.round(100 * done / total) : 0;
    var fill = h('div', { class: 'progress-fill' });
    fill.style.width = pct + '%';
    return h('div', {
      class: 'progress', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': done,
      'aria-label': fmt(LT.data.texts.home.progressLabel, { done: done, total: total })
    }, fill);
  }

  function notice(text, kind) {
    kind = kind || 'info';
    return h('div', { class: 'notice notice-' + kind, role: kind === 'error' ? 'alert' : 'status' }, text);
  }

  var FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  // modal({ titleHe, bodyEl, actions: [{ id, textHe, kind, disabled, onClick(ctrl) }], onClose })
  // לחיצה על פעולה סוגרת את החלון, אלא אם onClick מחזיר false. Esc סוגר. הפוקוס נשאר בתוך החלון ונשחזר בסגירה.
  // מחזיר ctrl: { el, close(), setDisabled(id, bool) }
  function modal(o) {
    var doc = root.document;
    var prevFocus = doc.activeElement;
    var titleId = 'modal-title-' + (++uid);
    var buttons = {}, closed = false;
    var ctrl = {
      el: null,
      close: close,
      setDisabled: function (id, v) { if (buttons[id]) buttons[id].disabled = !!v; }
    };

    var actionsEl = h('div', { class: 'modal-actions' });
    (o.actions || []).forEach(function (a) {
      var b = button({
        textHe: a.textHe, kind: a.kind || 'secondary', disabled: a.disabled, action: a.id,
        onClick: function () { var r = a.onClick ? a.onClick(ctrl) : undefined; if (r !== false) close(); }
      });
      if (a.id) buttons[a.id] = b;
      actionsEl.appendChild(b);
    });

    var dialog = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1' }, [
      h('h2', { class: 'modal-title', id: titleId }, o.titleHe),
      h('div', { class: 'modal-body' }, o.bodyEl),
      actionsEl
    ]);
    var overlay = h('div', { class: 'modal-overlay' }, dialog);
    ctrl.el = overlay;

    function focusables() {
      return Array.prototype.filter.call(dialog.querySelectorAll(FOCUSABLE), function (el) { return el.offsetParent !== null; });
    }

    overlay.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') { ev.stopPropagation(); close(); return; }
      if (ev.key !== 'Tab') return;
      var f = focusables();
      if (!f.length) { ev.preventDefault(); return; }
      var first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && (doc.activeElement === first || doc.activeElement === dialog)) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && doc.activeElement === last) { ev.preventDefault(); first.focus(); }
    });

    function close() {
      if (closed) return;
      closed = true;
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (!doc.querySelector('.modal-overlay')) doc.body.classList.remove('modal-open');
      if (prevFocus && prevFocus.isConnected && prevFocus.focus) prevFocus.focus();
      if (o.onClose) o.onClose();
    }

    doc.body.appendChild(overlay);
    doc.body.classList.add('modal-open');
    var auto = dialog.querySelector('[data-autofocus]') || focusables()[0] || dialog;
    auto.focus();
    return ctrl;
  }

  // הודעה קצרה עם כפתור "הבנתי"
  function alertBox(textHe, titleHe) {
    return modal({
      titleHe: titleHe || LT.data.texts.errors.importTitle,
      bodyEl: h('p', {}, textHe),
      actions: [{ textHe: LT.data.texts.errors.ok, kind: 'primary' }]
    });
  }

  // הורדת קובץ טקסט מהדפדפן (Blob + <a download>) – עובד גם מ-file:// (F7)
  function downloadText(filename, text, mime) {
    var doc = root.document;
    var url = root.URL.createObjectURL(new root.Blob([text], { type: mime || 'application/json' }));
    var a = h('a', { href: url, download: filename });
    a.style.display = 'none';
    doc.body.appendChild(a);
    a.click();
    doc.body.removeChild(a);
    setTimeout(function () { root.URL.revokeObjectURL(url); }, 10000);
  }

  // ייצוא כל הנתונים לקובץ והורדתו. prefix: 'learntune-backup' | 'learntune-before-import'. מחזיר את שם הקובץ.
  // info (אופציונלי): אובייקט שמתמלא ב-info.unreadable = מזהי ילדים שלא נקראו ולכן לא נכללו בקובץ.
  function downloadBackup(prefix, info) {
    var now = LT.util.now();
    var file = LT.storage.exportAll(now);
    if (info) info.unreadable = file.unreadable || [];
    var name = prefix + '-' + LT.util.dateStamp(now) + '.json';
    downloadText(name, JSON.stringify(file, null, 2));
    return name;
  }

  LT.ui.components = {
    button: button, speakButton: speakButton, progress: progress, modal: modal, enWord: enWord,
    notice: notice, alert: alertBox, fmt: fmt, downloadText: downloadText, downloadBackup: downloadBackup
  };
})(typeof window !== 'undefined' ? window : globalThis);
