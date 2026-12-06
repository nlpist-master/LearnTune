// LearnTune – ui/taskViews: תצוגה של פריט אחד לפי סוג ה-view (04 §6).
//   LT.ui.taskViews[view](el, item, { onAnswer(choice, pos), onDontKnow(), onUnlock() }) → { reveal(answer), destroy() }
// el = אלמנט ריק שהמבנה של הפריט נבנה לתוכו. ה-view לא מודד זמן ולא שומר כלום: הוא רק מציג ומדווח.
//   onUnlock (הרחבה לחוזה): נקרא כשכפתורי התשובה נפתחים. ממנו מתחיל מדידת rtMs ב-taskRunner.
//   reveal(answer) (הרחבה): בתרגול בלבד – מסמן את התשובה שחיפשנו. במדידה לא נקרא לעולם.
// במדידה אין צבע/סימון של נכון או לא נכון: הבחירה מסומנת בצבע ניטרלי בלבד (is-chosen).
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.ui = LT.ui || {};

  var h = LT.util.dom.h;
  function C() { return LT.ui.components; }
  function T() { return LT.data.texts.kid.run; }

  // ---------- חלקים משותפים ----------
  function stimulus(show) {
    if (!show || !show.kind || show.kind === 'none' || show.kind === 'digits') return null;
    var v = show.value;
    switch (show.kind) {
      case 'emoji': return h('div', { class: 'stim stim-emoji', role: 'img', 'aria-label': T().stimImage, 'data-role': 'stimulus' }, v);
      case 'word': return h('div', { class: 'stim stim-word', lang: show.lang || 'en', dir: 'ltr', 'data-role': 'stimulus' }, v);
      case 'letter': return h('div', { class: 'stim stim-letter', lang: show.lang || 'en', dir: 'ltr', 'data-role': 'stimulus' }, v);
      case 'hebrew': return h('div', { class: 'stim stim-hebrew', lang: 'he', dir: 'rtl', 'data-role': 'stimulus' }, v);
      default: return null;
    }
  }

  // הוראה (עם 🔊) + גירוי + 🔊 לגירוי. noReplay: בלי השמעה חוזרת של הגירוי (ספן ספרות: רצף נשמע פעם אחת)
  function promptBlock(item, noReplay) {
    var c = C(), p = item.prompt || {};
    var he = p.he || (LT.data.texts.tasks[item.taskId] || {}).instruction || '';
    var speak = (p.speak || []).filter(function (s) { return s && s.text; });
    var kids = [h('div', { class: 'prompt-row' }, [
      h('p', { class: 'prompt-he', tabindex: '-1', 'data-role': 'prompt' }, c.richText(he)),
      he ? c.speakButton(he, 'he', T().speakInstruction) : null
    ])];
    var st = stimulus(p.show);
    var sp = speak.length && !noReplay ? c.speakButton(speak, null, T().speakWord) : null;
    if (st || sp) kids.push(h('div', { class: 'stim-row' }, [st, sp]));
    return h('div', { class: 'prompt' }, kids);
  }

  function optionContent(o) {
    switch (o.kind) {
      case 'letter': return h('span', { class: 'opt-letter', lang: o.lang || 'en', dir: 'ltr' }, o.value);
      case 'word': return h('span', { class: 'opt-word', lang: o.lang || 'en', dir: 'ltr' }, o.value);
      case 'emoji': return h('span', { class: 'opt-emoji' }, o.value);
      case 'hebrew': return h('span', { class: 'opt-hebrew', lang: 'he', dir: 'rtl' }, o.value);
      case 'face': return [h('span', { class: 'opt-emoji' }, o.value), o.he ? h('span', { class: 'opt-face-label' }, o.he) : null];
      default: return h('span', {}, String(o.value));
    }
  }

  function dontKnowButton(onClick) {
    var b = C().button({ textHe: T().dontKnow, ariaLabel: T().dontKnowAria, kind: 'secondary', action: 'dont-know', onClick: onClick });
    b.classList.add('dk-btn');
    return b;
  }

  function setDisabled(btn, v) {
    btn.disabled = !!v;
    if (v) btn.setAttribute('aria-disabled', 'true'); else btn.removeAttribute('aria-disabled');
  }

  function noop() { /* אין מה לנקות */ }

  // ---------- pick: בוחרים אפשרות אחת (אות/מילה/תמונה/עברית) ----------
  function pick(el, item, cbs) {
    var done = false, buttons = [], dk = null;
    var group = h('div', { class: 'options options-n' + item.options.length, role: 'group', 'aria-label': T().optionsLabel });
    item.options.forEach(function (o, i) {
      var b = h('button', { type: 'button', class: 'opt-btn opt-' + o.kind, 'data-option-id': o.id, 'data-pos': String(i) }, optionContent(o));
      b.addEventListener('click', function () {
        if (done) return;
        done = true; lock(); b.classList.add('is-chosen');
        cbs.onAnswer(o.id, i);
      });
      buttons.push(b); group.appendChild(b);
    });
    function lock() { buttons.forEach(function (b) { setDisabled(b, true); }); if (dk) setDisabled(dk, true); }
    el.appendChild(promptBlock(item));
    el.appendChild(group);
    if (item.allowDontKnow) {
      dk = dontKnowButton(function () { if (done) return; done = true; lock(); cbs.onDontKnow(); });
      el.appendChild(h('div', { class: 'dk-row' }, dk));
    }
    if (cbs.onUnlock) cbs.onUnlock();
    return {
      reveal: function (answer) { buttons.forEach(function (b) { if (b.getAttribute('data-option-id') === String(answer)) b.classList.add('is-answer'); }); },
      destroy: noop
    };
  }

  // ---------- pick-audio: כל אפשרות היא כפתור 🔊; כפתורי הבחירה נעולים עד שכל האפשרויות הושמעו (mustHearAll) ----------
  function pickAudio(el, item, cbs) {
    var c = C(), tx = T();
    var done = false, locked = item.mustHearAll === true, heard = {};
    var chooseBtns = [], dk = null;
    var hint = h('p', { class: 'lock-hint', role: 'status', 'data-role': 'lock-hint' });
    var group = h('div', { class: 'options options-audio options-n' + item.options.length, role: 'group', 'aria-label': tx.optionsLabel });

    item.options.forEach(function (o, i) {
      var n = i + 1;
      var mark = h('span', { class: 'heard-mark', 'aria-hidden': 'true', title: tx.heardMark }, '');
      var card = h('div', { class: 'audio-card', 'data-option-id': o.id, 'data-pos': String(i) });
      var parts = [];
      if (o.speak && o.speak.text) {
        var play = c.button({ icon: '🔊', textHe: String(n), ariaLabel: c.fmt(tx.playOption, { n: n }), kind: 'secondary', action: 'play-option', onClick: function () { playOne(o, card, mark); } });
        play.classList.add('btn-speak', 'play-btn');
        parts.push(play);
      } else {
        parts.push(h('span', { class: 'audio-num' }, String(n)));
      }
      if (o.kind !== 'audio') parts.push(h('span', { class: 'audio-label' }, optionContent(o)));
      var ch = c.button({ textHe: tx.chooseLabel, ariaLabel: c.fmt(tx.chooseOption, { n: n }), kind: 'primary', action: 'choose-option', onClick: function () { choose(o.id, i, card); } });
      ch.classList.add('choose-btn');
      chooseBtns.push(ch);
      parts.push(mark, ch);
      card.appendChild(h('div', { class: 'audio-card-row' }, parts));
      group.appendChild(card);
    });

    function playOne(o, card, mark) {
      c.speakSeq([o.speak]).then(function (r) {
        if (!card.isConnected) return;
        if (r.ok) {
          heard[o.id] = true; card.classList.add('is-heard'); mark.textContent = '●';
          hint.textContent = '';
          refresh();
        } else if (r.reason !== 'canceled') {
          hint.textContent = tx.playFailed;
        }
      });
    }
    function allHeard() { return item.options.every(function (o) { return !(o.speak && o.speak.text) || heard[o.id]; }); }
    function setEnabled(v) {
      chooseBtns.forEach(function (b) { setDisabled(b, !v); });
      if (dk) setDisabled(dk, !v);
    }
    function refresh() {
      if (done) return;
      if (locked && allHeard()) {
        locked = false; setEnabled(true);
        hint.textContent = tx.unlockedHint;
        if (cbs.onUnlock) cbs.onUnlock();
      }
    }
    function choose(id, pos, card) {
      if (done || locked) return;
      done = true; setEnabled(false); card.classList.add('is-chosen');
      cbs.onAnswer(id, pos);
    }

    el.appendChild(promptBlock(item));
    el.appendChild(group);
    if (item.allowDontKnow) {
      dk = dontKnowButton(function () { if (done || locked) return; done = true; setEnabled(false); cbs.onDontKnow(); });
      el.appendChild(h('div', { class: 'dk-row' }, dk));
    }
    el.appendChild(hint);
    if (locked) { setEnabled(false); hint.textContent = tx.lockedHint; }
    else if (cbs.onUnlock) cbs.onUnlock();
    return {
      reveal: function (answer) {
        Array.prototype.forEach.call(group.querySelectorAll('.audio-card'), function (cd) { if (cd.getAttribute('data-option-id') === String(answer)) cd.classList.add('is-answer'); });
      },
      destroy: noop
    };
  }

  // ---------- type: הקלדת מילה ----------
  function type(el, item, cbs) {
    var tx = T(), done = false;
    var input = h('input', { type: 'text', class: 'type-input', lang: 'en', dir: 'ltr', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': tx.typeLabel, 'data-role': 'type-input' });
    var ok = C().button({ textHe: tx.typeConfirm, kind: 'primary', big: true, action: 'type-confirm', onClick: submit });
    function submit() {
      var v = input.value.trim();
      if (done || !v) return;
      done = true; setDisabled(input, true); setDisabled(ok, true); if (dk) setDisabled(dk, true);
      cbs.onAnswer(v, null);
    }
    input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); submit(); } });
    var dk = null;
    el.appendChild(promptBlock(item));
    el.appendChild(h('div', { class: 'type-row' }, [input, ok]));
    if (item.allowDontKnow) {
      dk = dontKnowButton(function () { if (done) return; done = true; setDisabled(input, true); setDisabled(ok, true); setDisabled(dk, true); cbs.onDontKnow(); });
      el.appendChild(h('div', { class: 'dk-row' }, dk));
    }
    if (cbs.onUnlock) cbs.onUnlock();
    return {
      reveal: function (answer) { el.appendChild(h('p', { class: 'answer-reveal', lang: 'en', dir: 'ltr' }, String(answer))); },
      destroy: noop
    };
  }

  // ---------- digits: לוח מספרים (זיכרון ספרות). רצף חזותי (show.kind==='digits') מוצג זמן קצר ונעלם ----------
  function digits(el, item, cbs) {
    var tx = T(), doc = root.document;
    var len = String(item.answer).length, typed = '', done = false, timer = null, active = false;
    var visual = !!(item.prompt && item.prompt.show && item.prompt.show.kind === 'digits');
    var slots = [], keyBtns = [], dk = null;
    var slotBox = h('div', { class: 'digit-slots', role: 'group', 'aria-label': tx.digitsSlots, dir: 'ltr' });
    for (var s = 0; s < len; s++) { var sl = h('span', { class: 'digit-slot' }, ''); slots.push(sl); slotBox.appendChild(sl); }

    function paint() {
      slots.forEach(function (sl, i) { sl.textContent = typed.charAt(i) || ''; sl.classList.toggle('is-filled', i < typed.length); });
      setDisabled(back, !active || done || !typed.length);
      setDisabled(ok, !active || done || !typed.length);
    }
    function add(d) { if (!active || done || typed.length >= len) return; typed += d; paint(); }
    function backspace() { if (!active || done || !typed.length) return; typed = typed.slice(0, -1); paint(); }
    function submit() {
      if (!active || done || !typed.length) return;
      done = true; active = false; setAll(true);
      cbs.onAnswer(typed, null);
    }
    function setAll(disabled) {
      keyBtns.forEach(function (b) { setDisabled(b, disabled); });
      setDisabled(back, true); setDisabled(ok, true);
      if (dk) setDisabled(dk, disabled);
    }

    var pad = h('div', { class: 'keypad', role: 'group', 'aria-label': tx.digitsKeypad, dir: 'ltr' });
    ['1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach(function (d) { pad.appendChild(keyBtn(d)); });
    var back = C().button({ textHe: tx.digitBack, ariaLabel: tx.digitBackAria, kind: 'secondary', action: 'digit-back', onClick: backspace });
    var ok = C().button({ textHe: tx.digitConfirm, kind: 'primary', action: 'digit-confirm', onClick: submit });
    back.classList.add('key-btn', 'key-wide'); ok.classList.add('key-btn', 'key-wide');
    pad.appendChild(back); pad.appendChild(keyBtn('0')); pad.appendChild(ok);
    function keyBtn(d) {
      var b = C().button({ textHe: d, ariaLabel: C().fmt(tx.digitKey, { d: d }), kind: 'secondary', action: 'digit-' + d, onClick: function () { add(d); } });
      b.classList.add('key-btn'); keyBtns.push(b);
      return b;
    }

    function onKey(ev) {
      if (!el.isConnected) { doc.removeEventListener('keydown', onKey); return; }      // המסך הוחלף: המאזין מסיר את עצמו (ביקורת P2 H1)
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var tgt = ev.target, tag = tgt && tgt.tagName, onBtn = tag === 'BUTTON';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;           // שדות טופס שייכים לעצמם
      if (/^[0-9]$/.test(ev.key)) { ev.preventDefault(); add(ev.key); }
      else if (ev.key === 'Backspace') { ev.preventDefault(); backspace(); }
      else if (ev.key === 'Enter' && !onBtn) { ev.preventDefault(); submit(); }
    }
    doc.addEventListener('keydown', onKey);

    var status = h('p', { class: 'lock-hint', role: 'status', 'data-role': 'digits-status' });
    el.appendChild(promptBlock(item, true));      // ספן ספרות: הרצף נשמע פעם אחת, בלי כפתור השמעה חוזרת
    if (visual) {
      var show = h('div', { class: 'stim stim-digits', lang: 'en', dir: 'ltr', 'data-role': 'stimulus' }, String(item.prompt.show.value).split('').join(' '));
      el.appendChild(h('div', { class: 'stim-row' }, show));
      status.textContent = tx.digitsShowing;
      timer = setTimeout(function () {
        timer = null;
        if (show.parentNode) show.parentNode.removeChild(show);
        status.textContent = tx.digitsHidden;
        active = true; setAll(false); paint();
        if (cbs.onUnlock) cbs.onUnlock();
      }, len * LT.config.ui.visualMsPerDigit);
    } else {
      status.textContent = tx.digitsHidden;
    }
    el.appendChild(slotBox);
    el.appendChild(pad);
    if (item.allowDontKnow) {
      dk = dontKnowButton(function () { if (!active || done) return; done = true; active = false; setAll(true); cbs.onDontKnow(); });
      el.appendChild(h('div', { class: 'dk-row' }, dk));
    }
    el.appendChild(status);
    if (visual) { setAll(true); }
    else { active = true; paint(); if (cbs.onUnlock) cbs.onUnlock(); }
    return {
      reveal: function (answer) { el.appendChild(h('p', { class: 'answer-reveal', dir: 'ltr' }, String(answer).split('').join(' '))); },
      destroy: function () { doc.removeEventListener('keydown', onKey); if (timer) { clearTimeout(timer); timer = null; } }
    };
  }

  // ---------- faces: 5 פרצופים עם תווית מילולית (שאלון ילד) ----------
  function faces(el, item, cbs) {
    var done = false, buttons = [];
    var group = h('div', { class: 'faces', role: 'group', 'aria-label': LT.data.texts.kid.childQ.facesLabel });
    item.options.forEach(function (o, i) {
      var b = h('button', { type: 'button', class: 'opt-btn opt-face', 'data-option-id': o.id, 'data-pos': String(i), 'aria-label': o.he || null }, optionContent(o));
      b.addEventListener('click', function () {
        if (done) return;
        done = true; buttons.forEach(function (x) { setDisabled(x, true); }); b.classList.add('is-chosen');
        cbs.onAnswer(o.id, i);
      });
      buttons.push(b); group.appendChild(b);
    });
    el.appendChild(promptBlock(item));
    el.appendChild(group);
    if (cbs.onUnlock) cbs.onUnlock();
    return { reveal: noop, destroy: noop };
  }

  LT.ui.taskViews = { pick: pick, 'pick-audio': pickAudio, type: type, digits: digits, faces: faces };
})(typeof window !== 'undefined' ? window : globalThis);
