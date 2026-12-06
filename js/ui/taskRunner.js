// LearnTune – ui/taskRunner: מריץ שלבים של תחנה, פריט אחרי פריט (04 §6; 01 §3).
//   LT.ui.taskRunner.run({ container, child, session, steps, hooks, title, onExit, onDone }) → { destroy() }
//     steps  = [{ taskId, n, nOptions, opts? }]  (מ-LT.assessment.stationPlan; opts = אפשרויות נוספות ל-LT.items.build)
//     hooks.afterTask(step, { stopped }) → null | { render(main, decide) }   (למשל מסך עזרה אחרי בדיקת שמע; decide('next'|'retry'))
//     onExit() אחרי "הפסקה" (כבר נשמר) · onDone() אחרי שכל השלבים הושלמו
//   LT.ui.taskRunner.current() → { taskId, itemId, item, practice, index } | null   (לבדיקות E2E בלבד; קריאה בלבד)
//
// סדר המסכים לכל משימה: פתיחה (הסבר + 🔊) → 2 פריטי תרגול עם משוב עדין (לא נשמרים) → "עכשיו מתחילים באמת" → פריטי מדידה.
// במדידה אין משוב נכון/לא-נכון, רק "תודה! ממשיכים". אחרי כל תשובה נשמרים באותה saveChild: הרשומה, session.itemIndex (ו-step כשהמשימה הסתיימה),
// ומצב המשימה בתחנה. חזרה: הפריטים נבנים מחדש מ-seed (LT.util.subSeed(session.seed, taskId)) וממשיכים מ-session.itemIndex.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.ui = LT.ui || {};

  var dom = LT.util.dom, h = dom.h;
  function C() { return LT.ui.components; }
  function K() { return LT.data.texts.kid; }

  // ערך התחלתי מ-LT.config.ui.encourageMs; האובייקט נחשף ל-E2E כדי שאפשר יהיה לקצר בזמן ריצה.
  var timing = { encourageMs: LT.config.ui.encourageMs };
  var cur = null;

  function perfNow() { return (root.performance && root.performance.now) ? root.performance.now() : Date.now(); }

  function grade(item, choice, dontKnow) {
    if (dontKnow) return { correct: false, score: 0 };
    if (item.view === 'type') {
      var sc = LT.items && LT.items.scoreTyped ? LT.items.scoreTyped(item.answer, choice) : (String(choice).toLowerCase() === String(item.answer).toLowerCase() ? 1 : 0);
      return { correct: sc === 1, score: sc };
    }
    var ok = String(choice) === String(item.answer);
    return { correct: ok, score: ok ? 1 : 0 };
  }

  function run(o) {
    var c = C(), tx = K().run, TXT = LT.data.texts;
    var child = o.child, session = o.session, steps = o.steps;
    var rootEl = h('div', { class: 'run kid', 'data-phase': 'init' });
    o.container.appendChild(rootEl);

    var view = null, epoch = 0, offVoices = null, saveErrShown = false, built = null;

    function alive() { return rootEl.isConnected; }
    function teardown() { epoch++; stopMedia(); }
    if (LT.app && LT.app.onLeave) LT.app.onLeave(teardown);      // כל החלפת מסך (גם Back) מנקה מאזינים וטיימרים
    function station() { return child.assessment.stations[session.ref]; }
    function taskState(taskId) { return station().tasks[taskId]; }

    function save() {
      var r = LT.storage.saveChild(child);
      if (!r.ok) { if (!saveErrShown) { saveErrShown = true; LT.app.reportSaveError(r); } }
      else saveErrShown = false;
      return r;
    }

    function stopMedia() {
      if (view) { try { view.destroy(); } catch (e) { /* ignore */ } view = null; }
      if (offVoices) { offVoices(); offVoices = null; }
      LT.speech.cancel();
      c.speakSeq([]);          // מבטל רצף השמעות שעדיין רץ
    }

    function pause() {
      epoch++;
      stopMedia();
      save();
      o.onExit();
    }

    // מסגרת מסך: ניקוי, שורת עליונה עם "הפסקה", ואזור תוכן. מחזיר את אזור התוכן.
    function frame(phase, progressInfo) {
      epoch++;
      stopMedia();
      cur = null;
      dom.clear(rootEl);
      ['data-task-id', 'data-item-id', 'data-index', 'data-practice'].forEach(function (a) { rootEl.removeAttribute(a); });
      rootEl.setAttribute('data-phase', phase);
      var step = steps[session.step];
      var taskName = step && TXT.tasks[step.taskId] ? TXT.tasks[step.taskId].name : '';
      var top = h('div', { class: 'run-top' }, [
        c.button({ textHe: tx.pause, ariaLabel: tx.pauseAria, icon: '⏸', kind: 'secondary', action: 'pause', onClick: pause }),
        h('div', { class: 'run-title' }, [h('span', { class: 'run-station' }, o.title || ''), taskName ? h('span', { class: 'run-task' }, taskName) : null])
      ]);
      rootEl.appendChild(top);
      if (progressInfo) {
        rootEl.appendChild(h('div', { class: 'run-progress' }, [
          h('p', { class: 'run-progress-text', 'data-role': 'progress-text' }, c.fmt(progressInfo.practice ? tx.practiceCount : tx.progressText, { n: progressInfo.n, total: progressInfo.total })),
          progressInfo.practice ? h('span', { class: 'tag tag-practice' }, tx.practiceTag) : c.progress(progressInfo.done, progressInfo.total)
        ]));
      }
      var main = h('section', { class: 'run-card' });
      rootEl.appendChild(main);
      return main;
    }

    function focusHeading(main) {
      var t = main.querySelector('[data-role=heading]');
      if (t) t.focus({ preventScroll: true });
    }

    // ---------- בניית משימה ----------
    function buildStep(step) {
      var seed = LT.util.subSeed(session.seed, step.taskId);
      var opts = { seed: seed, set: 'main', n: step.n, nOptions: step.nOptions };
      var popts = { seed: seed };
      Object.keys(step.opts || {}).forEach(function (k) { opts[k] = step.opts[k]; popts[k] = step.opts[k]; });
      var items = LT.items.build(step.taskId, opts);
      if (!Array.isArray(items) || !items.length) return null;
      var practice = [];
      if (session.itemIndex === 0 && step.practice !== false) {
        var p = LT.items.practice(step.taskId, popts);
        practice = Array.isArray(p) ? p : [];
      }
      return { step: step, items: items, practice: practice, seed: seed };
    }

    // שפות שהפריטים צריכים להשמיע ואין להן קול מקומי. בדיקת שמע ומשימות שמחליטות על מצב לפי קולות – מחוץ לבדיקה
    function missingLangs(b) {
      if (b.step.taskId === 'AUDIO-CHECK') return [];
      var need = {};
      b.items.concat(b.practice).forEach(function (it) {
        ((it.prompt && it.prompt.speak) || []).forEach(function (s) { if (s && s.lang) need[s.lang] = true; });
        (it.options || []).forEach(function (op) { if (op && op.speak && op.speak.lang) need[op.speak.lang] = true; });
      });
      return Object.keys(need).filter(function (l) { return !LT.speech.has(l); });
    }

    function startStep() {
      if (!alive()) return;
      if (session.step >= steps.length) { epoch++; stopMedia(); o.onDone(); return; }
      var step = steps[session.step];
      if (!step) { showLoadFail(); return; }
      built = buildStep(step);
      if (!built) { showLoadFail(); return; }
      var ts = station().tasks[step.taskId];
      if (!ts) ts = station().tasks[step.taskId] = { planned: built.items.length, administered: 0, stopped: false, done: false };
      ts.planned = built.items.length;
      if (session.itemIndex >= built.items.length) {       // מצביע מעבר לסוף המשימה (למשל n השתנה): המשימה נחשבת גמורה, ממשיכים הלאה (ביקורת P2 M2)
        ts.done = true; ts.stopped = false;
        session.step += 1; session.itemIndex = 0;
        save();
        startStep();
        return;
      }
      showTaskOpening();
    }

    function showLoadFail() {
      var main = frame('load-fail');
      main.appendChild(h('h2', { tabindex: '-1', 'data-role': 'heading' }, tx.unavailableTitle));
      main.appendChild(c.notice(tx.loadFail, 'error'));
      focusHeading(main);
    }

    // ---------- פתיחת משימה ----------
    function showTaskOpening() {
      var b = built, step = b.step, info = LT.data.texts.tasks[step.taskId] || {};
      var resumed = session.itemIndex > 0;
      var main = frame('task-opening');
      var missing = missingLangs(b);
      main.appendChild(h('div', { class: 'run-hero' }, c.nobi('happy')));
      main.appendChild(h('h2', { tabindex: '-1', 'data-role': 'heading' }, info.name || step.taskId));
      main.appendChild(h('div', { class: 'intro-row' }, [
        h('p', { class: 'intro-text', 'data-role': 'intro' }, c.richText(info.intro || '')),
        info.intro ? c.speakButton(info.intro, 'he', tx.speakInstruction) : null
      ]));
      if (resumed) main.appendChild(h('p', { class: 'muted' }, tx.taskResumeNote));
      if (missing.length) {
        main.appendChild(h('div', { class: 'notice notice-warn', role: 'alert', 'data-role': 'unavailable' }, [
          h('strong', {}, tx.unavailableTitle), ' ', missing.indexOf('en') >= 0 ? tx.unavailableText : tx.unavailableHe
        ]));
        main.appendChild(h('div', { class: 'btn-row' }, c.button({ textHe: tx.unavailableVoice, href: '#/voice', icon: '🔊', action: 'go-voice' })));
        var my = epoch;
        offVoices = LT.speech.onVoicesChanged(function () { if (my === epoch && alive()) showTaskOpening(); });
      } else {
        main.appendChild(h('div', { class: 'btn-row' }, c.button({
          textHe: resumed ? tx.taskContinue : tx.taskStart, kind: 'primary', big: true, action: 'task-start', onClick: function () {
            if (resumed || !b.practice.length) showMeasured(session.itemIndex);
            else showPractice(0);
          }
        })));
      }
      focusHeading(main);
    }

    // ---------- תרגול ----------
    function showPractice(i) {
      if (i >= built.practice.length) { showReady(); return; }
      renderItem(built.practice[i], { practice: true, n: i + 1, total: built.practice.length, onNext: function () { showPractice(i + 1); } });
    }

    function showReady() {
      var main = frame('ready');
      main.appendChild(h('div', { class: 'run-hero' }, c.nobi('cheer')));
      main.appendChild(h('h2', { tabindex: '-1', 'data-role': 'heading' }, tx.readyTitle));
      main.appendChild(h('p', {}, tx.readyText));
      main.appendChild(h('div', { class: 'btn-row' }, c.button({ textHe: tx.readyBtn, kind: 'primary', big: true, action: 'ready-start', onClick: function () { showMeasured(session.itemIndex); } })));
      focusHeading(main);
    }

    // ---------- מדידה ----------
    function showMeasured(idx) {
      renderItem(built.items[idx], { practice: false, index: idx, total: built.items.length });
    }

    // מציג פריט אחד (תרגול או מדידה) ומטפל בתשובה
    function renderItem(item, ctx) {
      var main = frame(ctx.practice ? 'practice' : 'item', ctx.practice
        ? { practice: true, n: ctx.n, total: ctx.total }
        : { n: ctx.index + 1, total: ctx.total, done: ctx.index });
      var my = epoch;
      rootEl.setAttribute('data-task-id', item.taskId);
      rootEl.setAttribute('data-item-id', item.id);
      rootEl.setAttribute('data-practice', ctx.practice ? '1' : '0');
      if (!ctx.practice) rootEl.setAttribute('data-index', String(ctx.index));
      cur = { taskId: item.taskId, itemId: item.id, item: item, practice: !!ctx.practice, index: ctx.practice ? ctx.n - 1 : ctx.index, stationId: session.ref };

      var host = h('div', { class: 'item-host', 'data-view': item.view });
      var feedback = h('p', { class: 'feedback', role: 'status', 'aria-live': 'polite', 'data-role': 'feedback' });
      main.appendChild(host);
      main.appendChild(feedback);

      var renderedAt = perfNow(), unlockedAt = null, answered = false;
      var cbs = {
        onUnlock: function () { if (unlockedAt === null) unlockedAt = perfNow(); },
        onAnswer: function (choice, pos) { handle(choice, pos, false); },
        onDontKnow: function () { handle(null, null, true); }
      };
      view = LT.ui.taskViews[item.view](host, item, cbs);

      var prompt = host.querySelector('[data-role=prompt]');
      if (prompt) prompt.focus({ preventScroll: true });
      var sp = (item.prompt && item.prompt.speak) || [];
      if (sp.length && LT.speech.unlocked()) c.speakSeq(sp);

      function handle(choice, pos, dontKnow) {
        if (answered || my !== epoch) return;
        answered = true;
        var rt = Math.max(0, Math.round(perfNow() - (unlockedAt === null ? renderedAt : unlockedAt)));
        var g = grade(item, choice, dontKnow);
        if (ctx.practice) { practiceFeedback(g, item); return; }
        var step = built.step, st = station();
        var ts = st.tasks[step.taskId];
        var resp = {
          taskId: item.taskId, itemId: item.id, choice: choice, correct: g.correct, rtMs: rt, dontKnow: !!dontKnow,
          rapid: rt < LT.config.rapid.rtMs, ts: LT.util.now(), score: g.score, pos: dontKnow ? null : pos, set: item.set || 'main'
        };
        child.assessment.responses.push(resp);
        ts.administered = ctx.index + 1;
        var attempt = child.assessment.responses.filter(function (r) { return r.taskId === item.taskId && (r.set || 'main') === 'main'; });
        attempt = attempt.slice(Math.max(0, attempt.length - ts.administered));      // רק הניסיון הנוכחי (חזרה על בדיקת שמע)
        var last = ctx.index + 1 >= ctx.total;
        var stop = !last && LT.assessment.shouldStop(attempt) === true;
        if (last || stop) { ts.done = true; ts.stopped = stop; session.step += 1; session.itemIndex = 0; }
        else session.itemIndex = ctx.index + 1;
        save();                                           // רשומה + session.itemIndex + מצב משימה, יחד
        feedback.textContent = tx.thanks;                 // עידוד ניטרלי, זהה לכל תשובה
        setTimeout(function () {
          if (my !== epoch || !alive()) return;
          if (ts.done) finishTask(step, ts.stopped); else showMeasured(session.itemIndex);
        }, timing.encourageMs);
      }

      function practiceFeedback(g, it) {
        feedback.textContent = g.correct ? tx.practiceRight : tx.practiceOther;
        feedback.classList.add(g.correct ? 'fb-good' : 'fb-soft');
        if (!g.correct && view && view.reveal) view.reveal(it.answer);
        var next = c.button({ textHe: tx.practiceNext, kind: 'primary', big: true, action: 'practice-next', onClick: function () { if (my === epoch) ctx.onNext(); } });
        main.appendChild(h('div', { class: 'btn-row' }, next));
        next.focus({ preventScroll: true });
      }
    }

    // ---------- סוף משימה ----------
    function finishTask(step, stopped) {
      var res = o.hooks && o.hooks.afterTask ? o.hooks.afterTask(step, { stopped: stopped }) : null;
      if (res && typeof res.render === 'function') {
        var main = frame('after-task');
        res.render(main, function (decision) {
          if (!alive()) return;
          if (decision === 'retry') retryTask(step); else afterTask(stopped);
        });
        return;
      }
      afterTask(stopped);
    }

    function afterTask(stopped) {
      if (stopped && session.step < steps.length) {
        var main = frame('stopped');
        main.appendChild(h('div', { class: 'run-hero' }, c.nobi('wave')));
        main.appendChild(h('h2', { tabindex: '-1', 'data-role': 'heading' }, tx.stoppedTitle));
        main.appendChild(h('p', {}, tx.stoppedText));
        main.appendChild(h('div', { class: 'btn-row' }, c.button({ textHe: tx.stoppedBtn, kind: 'primary', big: true, action: 'stopped-continue', onClick: startStep })));
        focusHeading(main);
      } else {
        startStep();
      }
    }

    function retryTask(step) {
      var ts = taskState(step.taskId);
      var resps = child.assessment.responses, prev = 0, prevOk = 0;
      for (var ri = resps.length - 1; ri >= 0 && prev < ts.administered; ri--) {       // הניסיון הקודם מוחלף (בלי itemId כפולים); נשאר רישום ביומן
        var rr = resps[ri];
        if (rr && rr.taskId === step.taskId && (rr.set || 'main') === 'main') { prev++; if (rr.correct === true) prevOk++; resps.splice(ri, 1); }
      }
      child.log = child.log || [];
      child.log.push({ ts: LT.util.now(), type: 'info', msg: 'retry ' + step.taskId + ': replaced ' + prev + ' responses (' + prevOk + ' correct)' });
      ts.administered = 0; ts.done = false; ts.stopped = false;
      session.step = steps.indexOf(step); session.itemIndex = 0;
      save();
      startStep();
    }

    startStep();
    return { destroy: teardown };
  }

  LT.ui.taskRunner = {
    run: run,
    timing: timing,
    current: function () { return cur; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
