// LearnTune – ui/questionnaire: שאלון ילד ("איך אני מרגיש עם אנגלית", 5 פרצופים) ושאלון הורה (04 §3.1; 01 §3).
//   LT.ui.questionnaire.runChild({ container, child, session, onExit, onDone })
//       session = { kind:'childQ', ref:'start'|'end', step:0, itemIndex: n, seed, startedAt, partial:{answers} }
//       אחרי כל תשובה נשמרים באותה saveChild: session.partial.answers ו-session.itemIndex. בסוף: child.childQ.push({ when, answers, completedAt }).
//   LT.ui.screens.parentq (#/child/:id/parentq): טופס הורה בעמוד אחד; נשמר ב-child.parentQ = { answers, completedAt }.
// כל התשובות משמשות להקשר בלבד: בלי ניקוד, בלי ספי חיתוך, בלי אבחנה.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.ui = LT.ui || {};
  LT.ui.screens = LT.ui.screens || {};

  var dom = LT.util.dom, h = dom.h;
  function C() { return LT.ui.components; }
  function K() { return LT.data.texts.kid; }
  function Q() { return LT.data.texts.questionnaire; }


  // ---------- שאלון ילד ----------
  function runChild(o) {
    var c = C(), tx = K().run, ct = K().childQ;
    var child = o.child, session = o.session;
    var qs = LT.data.questionnaires.child, faces = LT.data.questionnaires.faces;
    var rootEl = h('div', { class: 'run kid', 'data-phase': 'childq' });
    o.container.appendChild(rootEl);
    var view = null, epoch = 0, saveErrShown = false;

    if (!session.partial || typeof session.partial !== 'object') session.partial = { answers: {} };
    if (!session.partial.answers) session.partial.answers = {};

    function alive() { return rootEl.isConnected; }
    function save() {
      var r = LT.storage.saveChild(child);
      if (!r.ok) { if (!saveErrShown) { saveErrShown = true; LT.app.reportSaveError(r); } } else saveErrShown = false;
      return r;
    }
    function stopMedia() {
      if (view) { try { view.destroy(); } catch (e) { /* ignore */ } view = null; }
      LT.speech.cancel(); c.speakSeq([]);
    }
    if (LT.app && LT.app.onLeave) LT.app.onLeave(function () { epoch++; stopMedia(); });      // כל החלפת מסך מנקה (ביקורת P2 H1)
    function pause() { epoch++; stopMedia(); save(); o.onExit(); }

    function frame(phase, progress) {
      epoch++; stopMedia();
      dom.clear(rootEl);
      rootEl.setAttribute('data-phase', phase);
      rootEl.appendChild(h('div', { class: 'run-top' }, [
        c.button({ textHe: tx.pause, ariaLabel: tx.pauseAria, icon: '⏸', kind: 'secondary', action: 'pause', onClick: pause }),
        h('div', { class: 'run-title' }, h('span', { class: 'run-task' }, ct.title))
      ]));
      if (progress) {
        rootEl.appendChild(h('div', { class: 'run-progress' }, [
          h('p', { class: 'run-progress-text', 'data-role': 'progress-text' }, c.fmt(ct.questionCount, { n: progress.n, total: progress.total })),
          c.progress(progress.done, progress.total)
        ]));
      }
      var main = h('section', { class: 'run-card' });
      rootEl.appendChild(main);
      return main;
    }

    function intro() {
      var main = frame('childq-intro');
      var resumed = session.itemIndex > 0;
      main.appendChild(h('div', { class: 'run-hero' }, c.nobi('happy')));
      main.appendChild(h('h2', { tabindex: '-1', 'data-role': 'heading' }, ct.title));
      main.appendChild(h('div', { class: 'intro-row' }, [h('p', { class: 'intro-text' }, ct.intro), c.speakButton(ct.intro, 'he', ct.speakIntro)]));
      if (resumed) main.appendChild(h('p', { class: 'muted' }, tx.taskResumeNote));
      main.appendChild(h('div', { class: 'btn-row' }, c.button({
        textHe: resumed ? ct.resume : ct.start, kind: 'primary', big: true, action: 'childq-start', onClick: function () { question(session.itemIndex); }
      })));
      var t = main.querySelector('[data-role=heading]'); if (t) t.focus({ preventScroll: true });
    }

    function question(i) {
      if (i >= qs.length) { complete(); return; }
      var q = qs[i];
      var main = frame('childq-item', { n: i + 1, total: qs.length, done: i });
      var my = epoch;
      rootEl.setAttribute('data-item-id', q.id);
      rootEl.setAttribute('data-index', String(i));
      var item = {
        id: q.id, taskId: 'CHILD-Q', view: 'faces', prompt: { he: q.he, speak: [], show: { kind: 'none' } },
        options: faces.map(function (f) { return { id: String(f.v), kind: 'face', value: f.emoji, he: f.he }; }),
        answer: null, nOptions: faces.length, allowDontKnow: false, practice: false, set: 'main'
      };
      var host = h('div', { class: 'item-host', 'data-view': 'faces' });
      var feedback = h('p', { class: 'feedback', role: 'status', 'aria-live': 'polite', 'data-role': 'feedback' });
      main.appendChild(host); main.appendChild(feedback);
      var answered = false;
      view = LT.ui.taskViews.faces(host, item, {
        onAnswer: function (choice) {
          if (answered || my !== epoch) return;
          answered = true;
          session.partial.answers[q.id] = Number(choice);
          session.itemIndex = i + 1;
          save();                                      // התשובה והאינדקס יחד
          feedback.textContent = tx.thanks;
          setTimeout(function () { if (my === epoch && alive()) question(i + 1); }, LT.config.ui.childQEncourageMs);
        },
        onDontKnow: function () { /* אין "לא יודע/ת" בשאלון */ },
        onUnlock: function () { /* לא נמדד זמן */ }
      });
      var p = host.querySelector('[data-role=prompt]');
      if (p) p.focus({ preventScroll: true });
      if (LT.speech.unlocked()) c.speakSeq([{ text: q.speakHe || q.he, lang: 'he' }]);
    }

    function complete() {
      var when = session.ref === 'end' ? 'end' : 'start';
      child.childQ = (child.childQ || []).filter(function (e) { return !(e && e.when === when && e.completedAt); });
      child.childQ.push({ when: when, answers: session.partial.answers, completedAt: LT.util.now() });
      child.session = null;
      save();
      epoch++; stopMedia();
      o.onDone();
    }

    intro();
    return { destroy: function () { epoch++; stopMedia(); } };
  }

  // ---------- שאלון הורה ----------
  function parentField(q, prev) {
    var c = C();
    var legend = h('legend', {}, c.richText(q.he));
    var fs = h('fieldset', { class: 'field-group q-item', 'data-qid': q.id }, legend);
    if (q.hint) fs.appendChild(h('p', { class: 'hint' }, q.hint));
    var read;
    if (q.type === 'choice') {
      (q.options || []).forEach(function (op) {
        fs.appendChild(h('label', { class: 'opt' }, [
          h('input', { type: 'radio', name: 'q-' + q.id, value: op.v, checked: prev === op.v }),
          h('span', { class: 'opt-text' }, h('span', { class: 'opt-label' }, op.he))
        ]));
      });
      fs.appendChild(c.button({
        textHe: Q().parentClear, kind: 'ghost', action: 'clear-' + q.id,
        onClick: function () { Array.prototype.forEach.call(fs.querySelectorAll('input[type=radio]'), function (r) { r.checked = false; }); }
      }));
      read = function () { var el = fs.querySelector('input[type=radio]:checked'); return { value: el ? el.value : null }; };
    } else if (q.type === 'number') {
      var inp = h('input', { type: 'number', id: 'q-' + q.id, inputmode: 'decimal', min: q.min != null ? String(q.min) : null, max: q.max != null ? String(q.max) : null, step: 'any', value: prev != null ? String(prev) : null, 'aria-label': q.unit || Q().parentNumberLabel });
      var err = h('p', { class: 'form-error', role: 'alert' });
      fs.appendChild(h('div', { class: 'num-row' }, [inp, q.unit ? h('span', { class: 'muted' }, q.unit) : null]));
      fs.appendChild(err);
      read = function () {
        err.textContent = '';
        var raw = inp.value.trim();
        if (raw === '') return { value: null };
        var n = Number(raw);
        if (!isFinite(n) || (q.min != null && n < q.min) || (q.max != null && n > q.max)) {
          err.textContent = (q.min != null && q.max != null) ? c.fmt(Q().parentRange, { min: q.min, max: q.max }) : Q().parentBadNumber;
          return { error: true, focus: inp };
        }
        return { value: n };
      };
    } else {
      var ta = h('textarea', { id: 'q-' + q.id, rows: '3', maxlength: String(LT.config.ui.parentTextMax), 'aria-label': Q().parentTextLabel });
      if (prev) ta.value = String(prev);
      fs.appendChild(ta);
      read = function () { var t = ta.value.trim(); return { value: t ? t : null }; };
    }
    return { el: fs, read: read };
  }

  function renderParent(container, params) {
    var c = C(), P = Q();
    var res = LT.storage.loadChild(params.id);
    dom.clear(container);
    var back = h('div', { class: 'back-bar' }, c.button({ textHe: LT.data.texts.home.homeBack, href: '#/', kind: 'ghost', icon: '→', action: 'back-home' }));
    if (res.error) {
      container.appendChild(h('div', { class: 'page' }, [back, h('h1', { tabindex: '-1' }, P.parentTitle), c.notice(P.parentMissing, 'error')]));
      return;
    }
    var child = res.child, prevAnswers = (child.parentQ && child.parentQ.answers) || {};
    var qs = LT.data.questionnaires.parent;
    var fields = qs.map(function (q) { return parentField(q, prevAnswers[q.id]); });
    var status = h('p', { class: 'form-error', role: 'alert', 'data-role': 'q-status' });
    var form = h('div', { class: 'form q-form' }, fields.map(function (f) { return f.el; }));
    function save() {
      status.textContent = '';
      var answers = {}, bad = null;
      qs.forEach(function (q, i) {
        var r = fields[i].read();
        if (r.error) { if (!bad) bad = r.focus; return; }
        answers[q.id] = r.value;
      });
      if (bad) { bad.focus(); status.textContent = P.parentInvalid; return; }
      child.parentQ = { answers: answers, completedAt: LT.util.now() };
      var r2 = LT.storage.saveChild(child);
      if (!r2.ok) { LT.app.reportSaveError(r2); return; }
      done();
    }
    function done() {
      dom.clear(container);
      container.appendChild(h('div', { class: 'page' }, [
        back,
        h('h1', { tabindex: '-1' }, P.parentSaved),
        c.notice(P.parentSavedNote, 'success'),
        h('div', { class: 'btn-row' }, [
          c.button({ textHe: P.parentToMap, href: '#/child/' + encodeURIComponent(child.id) + '/map', kind: 'primary', action: 'to-map' }),
          c.button({ textHe: P.parentToHome, href: '#/', action: 'to-home' })
        ])
      ]));
      var t = container.querySelector('h1'); if (t) t.focus({ preventScroll: true });
    }
    container.appendChild(h('div', { class: 'page parent-q' }, [
      back,
      h('h1', { tabindex: '-1' }, P.parentTitle),
      h('p', { class: 'strong' }, c.fmt(P.parentFor, { name: child.profile.nickname })),
      h('p', {}, P.parentIntro),
      child.parentQ ? c.notice(P.parentUpdated, 'info') : null,
      form,
      status,
      h('div', { class: 'btn-row' }, [
        c.button({ textHe: P.parentSave, kind: 'primary', big: true, action: 'parentq-save', onClick: save }),
        c.button({ textHe: P.parentCancel, href: '#/', action: 'parentq-cancel' })
      ])
    ]));
  }

  LT.ui.questionnaire = { runChild: runChild, renderParent: renderParent };
  LT.ui.screens.parentq = { render: renderParent };
})(typeof window !== 'undefined' ? window : globalThis);
