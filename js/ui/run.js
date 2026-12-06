// LearnTune – ui/run: מסך הרצה של תחנה (#/child/:id/run) – תזמור מעל taskRunner (04 §6; 01 §3; 02 §1.2).
//   מה כאן: התחלה/המשך של תחנה (session), מסך פתיחת תחנה, בדיקת שמע בתחנה 0 (עם מסך עזרה), שאלון ילד אחרי בדיקת השמע,
//   סיום תחנה (סטטוס, פתיחת התחנה הבאה, שער האותיות אחרי תחנה 1) ומסך סיום חגיגי.
//   LT.ui.run.begin(child, stationId) → SaveResult   (נקרא מהמפה: פותח/ממשיך תחנה ושומר session)
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.ui = LT.ui || {};
  LT.ui.screens = LT.ui.screens || {};

  var dom = LT.util.dom, h = dom.h;
  function C() { return LT.ui.components; }
  function K() { return LT.data.texts.kid; }

  function mapHash(id) { return '#/child/' + encodeURIComponent(id) + '/map'; }
  function runHash(id) { return '#/child/' + encodeURIComponent(id) + '/run'; }
  // הפניה לא-יזומה מהמסך (אין מה להריץ): מחליפה את רשומת ה-history כדי ש"אחורה" לא יחזיר ללולאה (ביקורת P2 L1)
  function redirectToMap(id) { root.location.replace(mapHash(id)); }

  function newSession(kind, ref, seed, step, itemIndex) {
    return { kind: kind, ref: ref, step: step, itemIndex: itemIndex, seed: seed, startedAt: LT.util.now() };
  }
  function hasChildQ(child, when) {
    return (child.childQ || []).some(function (q) { return q && q.when === when && q.completedAt; });
  }

  // תוכנית התחנה (LT.assessment.stationPlan) → steps ל-taskRunner. מסלול יסודות משפיע על תחנה 4 דרך stationPlan.
  function stationSteps(child, id) {
    var plan = LT.assessment.stationPlan(id, { foundations: child.profile.foundations === true }) || [];
    var st = child.assessment.stations[id];
    return plan.filter(function (t) { return t && t.taskId && t.taskId !== 'CHILD-Q'; }).map(function (t) {
      var step = { taskId: t.taskId, n: t.n, nOptions: t.nOptions };
      if (t.taskId === 'MEM-DIGIT') step.opts = { mode: memMode(st) };
      if (t.taskId === 'AUDIO-CHECK') step.practice = false;      // בדיקת שמע בלי פריטי תרגול
      return step;
    });
  }

  // מצב MEM-DIGIT (01 §3): קול עברי → עברית; אחרת אנגלית; אחרת רצף חזותי (מדד אחר). נקבע פעם אחת ונשמר כדגל בתחנה,
  // כדי שחזרה באמצע תבנה בדיוק את אותם פריטים גם אם הקולות השתנו.
  function memMode(st) {
    var f = (st.flags || []).filter(function (x) { return typeof x === 'string' && x.indexOf('mem-mode:') === 0; })[0];
    if (f) return f.slice('mem-mode:'.length);
    var mode = LT.speech.has('he') ? 'he' : LT.speech.has('en') ? 'en' : 'visual';
    st.flags = st.flags || [];
    st.flags.push('mem-mode:' + mode);
    return mode;
  }

  // מצב התחלתי (או משוחזר) של session לתחנה, לפי מצב המשימות השמור
  function deriveSession(child, id) {
    var st = child.assessment.stations[id];
    var steps = stationSteps(child, id);
    for (var i = 0; i < steps.length; i++) {
      var ts = st.tasks[steps[i].taskId];
      if (!ts || !ts.done) return newSession('station', id, st.seed, i, ts && ts.administered > 0 ? ts.administered : 0);
    }
    if (id === '0' && !hasChildQ(child, 'start')) return newSession('childQ', 'start', LT.util.subSeed(st.seed, 'childQ'), 0, 0);
    return newSession('station', id, st.seed, steps.length, 0);
  }

  function begin(child, id) {
    var st = child.assessment.stations[id];
    if (!st) return { ok: false, error: 'unavailable' };
    if (st.status === 'available') { st.status = 'in-progress'; st.startedAt = LT.util.now(); }
    var s = child.session;
    var keep = s && ((s.kind === 'station' && s.ref === id) || (id === '0' && s.kind === 'childQ' && s.ref === 'start'));
    if (!keep) child.session = deriveSession(child, id);
    return LT.storage.saveChild(child);
  }

  // ---------- מסך ----------
  function render(container, params) {
    var res = LT.storage.loadChild(params.id);
    dom.clear(container);
    if (res.error) {
      container.appendChild(h('div', { class: 'page kid' }, [
        h('h1', { tabindex: '-1' }, K().mapTitle), C().notice(K().childMissing, 'error'),
        h('div', { class: 'btn-row' }, C().button({ textHe: K().backToHome, href: '#/', kind: 'primary' }))
      ]));
      return;
    }
    var child = res.child, session = child.session;
    if (!session || !child.assessment.stations[session.kind === 'childQ' ? '0' : session.ref]) { redirectToMap(child.id); return; }
    var page = h('div', { class: 'page kid run-page' });
    container.appendChild(page);
    if (session.kind === 'station') runStation(page, child, session);
    else if (session.kind === 'childQ') runChildQ(page, child, session);
    else redirectToMap(child.id);
  }

  function loadingView(page, title) {
    dom.clear(page);
    page.appendChild(h('h1', { class: 'visually-hidden', tabindex: '-1' }, title));
    page.appendChild(h('p', { class: 'muted', role: 'status' }, K().run.loading));
  }

  function stationTitle(id) { return C().fmt(K().run.stationOpenTitle, { n: Number(id) + 1, name: K().stations[id].name }); }

  // ---------- תחנה ----------
  function runStation(page, child, session) {
    var id = session.ref, st = child.assessment.stations[id];
    if (st.status === 'done') { redirectToMap(child.id); return; }
    loadingView(page, stationTitle(id));
    LT.speech.init().then(function () {
      if (!page.isConnected) return;
      var steps = stationSteps(child, id);
      var fresh = session.step === 0 && session.itemIndex === 0 && !Object.keys(st.tasks).some(function (k) { return st.tasks[k] && st.tasks[k].administered > 0; });
      function launch() {
        dom.clear(page);
        page.appendChild(h('h1', { class: 'visually-hidden', tabindex: '-1' }, stationTitle(id)));
        LT.ui.taskRunner.run({
          container: page, child: child, session: session, steps: steps, title: stationTitle(id),
          hooks: { afterTask: function (step) { return id === '0' && step.taskId === 'AUDIO-CHECK' ? audioCheckHook(child, st) : null; } },
          onExit: function () { LT.router.go(mapHash(child.id)); },
          onDone: function () { afterTasks(page, child, st, id); }
        });
      }
      if (fresh && steps.length) stationOpening(page, child, id, launch); else launch();
    });
  }

  function stationOpening(page, child, id, start) {
    var tx = K().run, info = K().stations[id], c = C();
    dom.clear(page);
    page.appendChild(h('div', { class: 'run-card station-open', 'data-phase': 'station-opening' }, [
      h('div', { class: 'run-hero' }, c.nobi('wave')),
      h('h1', { tabindex: '-1', 'data-role': 'heading' }, [h('span', { class: 'station-icon', 'aria-hidden': 'true' }, info.icon), ' ', stationTitle(id)]),
      h('div', { class: 'intro-row' }, [h('p', { class: 'intro-text' }, info.blurb), c.speakButton(info.blurb, 'he', tx.speakInstruction)]),
      h('p', { class: 'muted' }, c.fmt(tx.stationMinutes, { min: info.minutes })),
      h('div', { class: 'btn-row' }, [
        c.button({ textHe: tx.stationOpenStart, kind: 'primary', big: true, action: 'station-start', onClick: start }),
        c.button({ textHe: K().mapTitle, href: mapHash(child.id), kind: 'ghost', action: 'to-map' })
      ])
    ]));
  }

  // בדיקת שמע (תחנה 0): הצלחה = כל פריטי הניסיון האחרון נכונים. כישלון → סימון tech-issue + מסך עזרה
  function audioCheckHook(child, st) {
    var ts = st.tasks['AUDIO-CHECK'];
    var attempt = child.assessment.responses.filter(function (r) { return r.taskId === 'AUDIO-CHECK'; });
    attempt = attempt.slice(Math.max(0, attempt.length - (ts ? ts.administered : 0)));
    var ok = attempt.length > 0 && attempt.every(function (r) { return r.correct === true; });
    child.profile.audioCheck = ok ? 'ok' : 'fail';
    if (!ok && st.flags.indexOf('tech-issue') < 0) st.flags.push('tech-issue');
    if (ok) st.flags = st.flags.filter(function (f) { return f !== 'tech-issue'; });   // ניסיון חוזר מוצלח (N1)
    LT.storage.saveChild(child);
    if (ok) return null;
    return { render: function (main, decide) { audioHelp(main, decide); } };
  }

  function audioHelp(main, decide) {
    var tx = K().run, c = C();
    main.appendChild(h('div', { class: 'run-hero' }, c.nobi('think')));
    main.appendChild(h('h2', { tabindex: '-1', 'data-role': 'heading' }, tx.audioHelpTitle));
    main.appendChild(h('p', {}, tx.audioHelpText));
    main.appendChild(h('ul', { class: 'help-list' }, tx.audioHelpSteps.map(function (t) { return h('li', {}, t); })));
    main.appendChild(h('div', { class: 'btn-row' }, [
      c.button({ textHe: tx.audioHelpRetry, kind: 'primary', big: true, action: 'audio-retry', onClick: function () { decide('retry'); } }),
      c.button({ textHe: tx.audioHelpGo, kind: 'secondary', action: 'audio-continue', onClick: function () { decide('next'); } }),
      c.button({ textHe: tx.audioHelpVoices, href: '#/voice', icon: '🔊', kind: 'ghost', action: 'go-voice' })
    ]));
    var t = main.querySelector('[data-role=heading]');
    if (t) t.focus({ preventScroll: true });
  }

  // כל המשימות בתחנה הסתיימו
  function afterTasks(page, child, st, id) {
    if (id === '0' && !hasChildQ(child, 'start')) {
      child.session = newSession('childQ', 'start', LT.util.subSeed(st.seed, 'childQ'), 0, 0);
      LT.storage.saveChild(child);
      runChildQ(page, child, child.session);
      return;
    }
    finishStation(page, child, id);
  }

  function runChildQ(page, child, session) {
    var id = '0';
    loadingView(page, stationTitle(id));
    LT.speech.init().then(function () {
      if (!page.isConnected) return;
      dom.clear(page);
      page.appendChild(h('h1', { class: 'visually-hidden', tabindex: '-1' }, K().childQ.title));
      LT.ui.questionnaire.runChild({
        container: page, child: child, session: session,
        onExit: function () { LT.router.go(mapHash(child.id)); },
        onDone: function () { finishStation(page, child, id); }
      });
    });
  }

  // ---------- סיום תחנה ----------
  function finishStation(page, child, id) {
    var st = child.assessment.stations[id], stations = child.assessment.stations;
    if (st.status !== 'done') {
      st.status = 'done'; st.doneAt = LT.util.now();
      var nextId = String(Number(id) + 1), nx = stations[nextId];
      if (nx && nx.status === 'locked') nx.status = 'available';
      if (id === '1') child.profile.foundations = LT.assessment.letterGate(child).foundations === true;   // שער אותיות (01 §3)
    }
    child.session = null;
    var r = LT.storage.saveChild(child);
    if (!r.ok) LT.app.reportSaveError(r);
    stationEnd(page, child, id);
  }

  function stationEnd(page, child, id) {
    var tx = K().run, c = C(), nextId = String(Number(id) + 1), last = !child.assessment.stations[nextId];
    LT.speech.cancel();
    dom.clear(page);
    var buttons = [];
    if (!last) {
      buttons.push(c.button({
        textHe: tx.nextStation, kind: 'primary', big: true, action: 'next-station',
        onClick: function () {
          var r = begin(child, nextId);
          if (!r.ok) { LT.app.reportSaveError(r); return; }
          LT.router.go(runHash(child.id));
        }
      }));
    }
    buttons.push(c.button({ textHe: tx.toMap, href: mapHash(child.id), kind: last ? 'primary' : 'secondary', big: last, action: 'to-map' }));
    page.appendChild(h('div', { class: 'run-card station-end', 'data-phase': 'station-end', 'data-station': id }, [
      h('div', { class: 'run-hero' }, [c.nobi('cheer'), h('span', { class: 'big-star', 'aria-hidden': 'true' }, '⭐')]),
      h('h1', { tabindex: '-1', 'data-role': 'heading' }, tx.stationDoneTitle),
      h('p', {}, last ? tx.stationDoneLast : c.fmt(tx.stationDoneText, { name: K().stations[id].name })),
      h('div', { class: 'btn-row' }, buttons)
    ]));
    var t = page.querySelector('[data-role=heading]');
    if (t) t.focus({ preventScroll: true });
  }

  LT.ui.run = { begin: begin };
  LT.ui.screens.run = { render: render };
})(typeof window !== 'undefined' ? window : globalThis);
