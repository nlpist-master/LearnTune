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

  // השמעה ברצף: list = [{ text, lang }]. השמעה חדשה מבטלת רצף קודם. מחזיר Promise<{ ok, reason? }>:
  // ok:true רק אם כל הרצף הושמע עד הסוף. עוצר בכשל הראשון (canceled / no-voice / not-allowed / error).
  var seqId = 0;
  function speakSeq(list) {
    var my = ++seqId, i = 0, items = [].concat(list || []);
    function step() {
      if (i >= items.length) return Promise.resolve({ ok: true });          // הושמע עד הסוף: נחשב הושמע גם אם הותחל רצף חדש אחר כך
      if (my !== seqId) return Promise.resolve({ ok: false, reason: 'canceled' });
      var it = items[i++];
      return LT.speech.speak(it.text, it.lang).then(function (r) { return r && r.ok ? step() : (r || { ok: false, reason: 'error' }); });
    }
    return step();
  }

  // כפתור 🔊: משמיע טקסט (או רצף [{text, lang}]). אם אין קול מקומי לשפה – מושבת (ומתעדכן כשהקולות מגיעים).
  // label (אופציונלי): שם נגיש ספציפי, למשל "השמעת ההוראה".
  function speakButton(textOrList, lang, label) {
    var T = LT.data.texts.kid;
    var list = Array.isArray(textOrList) ? textOrList : [{ text: textOrList, lang: lang }];
    var b = button({ icon: '🔊', ariaLabel: label || T.speakLabel, kind: 'secondary', onClick: function () { speakSeq(list); } });
    b.classList.add('btn-speak');
    function sync() {
      var ok = list.length > 0 && list.every(function (it) { return LT.speech.has(it.lang); });
      b.disabled = !ok;
      b.title = ok ? '' : T.speakUnavailable;
    }
    sync();
    var off = LT.speech.onVoicesChanged(function () { if (!b.isConnected) { off(); return; } sync(); });
    return b;
  }

  // טקסט עברי שמכיל מילים באנגלית: כל רצף אותיות לטיניות נעטף ב-<span lang="en" dir="ltr"> (02 §3.3). מחזיר מערך צמתים.
  function richText(str) {
    var out = [], re = /[A-Za-z][A-Za-z'’\-]*/g, last = 0, m, s = String(str == null ? '' : str);
    while ((m = re.exec(s))) {
      if (m.index > last) out.push(s.slice(last, m.index));
      out.push(enWord(m[0]));
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  }

  // נוֹבִּי: הדמות המלווה, SVG פשוט ומקורי (גוף עגול, עיניים, כוכב על אנטנה). mood: 'happy' | 'wave' | 'cheer' | 'think'.
  // הקוד הוא קבוע סטטי (לא מכיל נתונים מהמשתמש), ולכן הכנסה דרך innerHTML בטוחה ועומדת ב-CSP.
  var NOBI_SVG = '<svg viewBox="0 0 120 130" xmlns="http://www.w3.org/2000/svg" focusable="false">' +
    '<g class="nobi-sparkles"><path d="M14 30l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#ffd23f"/><path d="M104 22l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill="#ffd23f"/></g>' +
    '<path d="M60 22 C60 14 58 10 56 6" stroke="#5b3fa8" stroke-width="4" fill="none" stroke-linecap="round"/>' +
    '<path d="M56 -2l2.4 5.2 5.6.7-4.1 3.9 1 5.6-4.9-2.7-4.9 2.7 1-5.6-4.1-3.9 5.6-.7z" transform="translate(0 4)" fill="#ffd23f" stroke="#e0a800" stroke-width="1.5"/>' +
    '<ellipse cx="60" cy="118" rx="26" ry="5" fill="#000" opacity=".12"/>' +
    '<ellipse cx="42" cy="114" rx="11" ry="7" fill="#4b2f96"/><ellipse cx="78" cy="114" rx="11" ry="7" fill="#4b2f96"/>' +
    '<path d="M60 20 C92 20 106 48 104 78 C102 102 84 116 60 116 C36 116 18 102 16 78 C14 48 28 20 60 20z" fill="#7c5cd6"/>' +
    '<ellipse cx="60" cy="86" rx="28" ry="24" fill="#a58df0" opacity=".55"/>' +
    '<g class="nobi-arm nobi-arm-l"><ellipse cx="16" cy="82" rx="9" ry="13" fill="#6a49c4" transform="rotate(20 16 82)"/></g>' +
    '<g class="nobi-arm nobi-arm-r"><ellipse cx="104" cy="82" rx="9" ry="13" fill="#6a49c4" transform="rotate(-20 104 82)"/></g>' +
    '<circle cx="44" cy="62" r="13" fill="#fff"/><circle cx="76" cy="62" r="13" fill="#fff"/>' +
    '<circle cx="46" cy="64" r="6.5" fill="#1d1340"/><circle cx="74" cy="64" r="6.5" fill="#1d1340"/>' +
    '<circle cx="48.5" cy="61.5" r="2.2" fill="#fff"/><circle cx="76.5" cy="61.5" r="2.2" fill="#fff"/>' +
    '<ellipse cx="32" cy="82" rx="7" ry="4.5" fill="#ff8fab" opacity=".7"/><ellipse cx="88" cy="82" rx="7" ry="4.5" fill="#ff8fab" opacity=".7"/>' +
    '<path class="nobi-mouth nobi-mouth-smile" d="M46 88 Q60 102 74 88" stroke="#1d1340" stroke-width="4" fill="none" stroke-linecap="round"/>' +
    '<ellipse class="nobi-mouth nobi-mouth-o" cx="60" cy="92" rx="6" ry="7" fill="#1d1340"/>' +
    '</svg>';

  function nobi(mood) {
    var el = h('span', { class: 'nobi nobi-' + (mood || 'happy'), 'aria-hidden': 'true' });
    el.innerHTML = NOBI_SVG;
    return el;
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
    setTimeout(function () { root.URL.revokeObjectURL(url); }, LT.config.ui.urlRevokeMs);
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
    button: button, speakButton: speakButton, speakSeq: speakSeq, richText: richText, nobi: nobi, progress: progress, modal: modal, enWord: enWord,
    notice: notice, alert: alertBox, fmt: fmt, downloadText: downloadText, downloadBackup: downloadBackup
  };
})(typeof window !== 'undefined' ? window : globalThis);
