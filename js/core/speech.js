// LearnTune – speech: הקראה עם Web Speech API, קולות מקומיים בלבד (04 §5.2 + יומן שינויים §12).
// עקרונות (מבדיקות ההיתכנות F4):
//  1. רק קולות localService:true. אין קול מקומי לשפה = השפה "לא זמינה" (ה-UI מציג הדרכת התקנה).
//  2. רשימת הקולות מגיעה בהדרגה (voiceschanged), לכן מאזינים כל הזמן ומודיעים ל-UI.
//  3. השמעה דורשת לחיצה קודמת של המשתמש בדף. לפני כן speak מחזיר { ok:false, reason:'not-allowed' }.
//  4. speak תמיד מסתיים (onend / onerror / timeout) ולא זורק.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};

  var synth = null;
  try { synth = root.speechSynthesis || null; } catch (e) { synth = null; }

  var HE_RE = /^(he|iw)([-_]|$)/i, EN_RE = /^en([-_]|$)/i;
  function matchLang(lang, v) { return (lang === 'he' ? HE_RE : EN_RE).test(v.lang || ''); }

  var natives = [];        // SpeechSynthesisVoice מקומיים בלבד
  var listeners = [];
  var current = null;      // מחזיקים התייחסות ל-utterance כדי שלא ייאסף ע"י GC לפני onend (באג ידוע ב-Chrome)
  var initPromise = null;

  function info(v) { return v ? { name: v.name, lang: v.lang, voiceURI: v.voiceURI, localService: v.localService } : null; }
  function signature(list) { return list.map(function (v) { return v.voiceURI; }).join('|'); }

  // קורא מחדש את הקולות; מחזיר true אם הרשימה השתנתה
  function collect() {
    var all = [];
    try { all = synth ? Array.prototype.slice.call(synth.getVoices()) : []; } catch (e) { all = []; }
    var local = all.filter(function (v) { return v.localService; });
    var changed = signature(local) !== signature(natives);
    natives = local;
    return changed;
  }

  function prefs() {
    try { return LT.storage.loadIndex().settings || {}; } catch (e) { return {}; }
  }

  // קול נבחר לשפה: העדפה שמורה → en-US (לאנגלית) → הקול המקומי הראשון בשפה
  function chosen(lang, voiceURI) {
    var list = natives.filter(function (v) { return matchLang(lang, v); });
    if (!list.length) return null;
    var pref = voiceURI || prefs()[lang + 'VoiceURI'];
    if (pref) {
      for (var i = 0; i < list.length; i++) if (list[i].voiceURI === pref) return list[i];
    }
    if (lang === 'en') {
      for (var j = 0; j < list.length; j++) if (/^en[-_]US$/i.test(list[j].lang)) return list[j];
    }
    return list[0];
  }

  function voices() { return { he: info(chosen('he')), en: info(chosen('en')), all: natives.map(info) }; }
  function list(lang) { return natives.filter(function (v) { return matchLang(lang, v); }).map(info); }
  function has(lang) { return !!chosen(lang); }

  function notify() {
    var snap = voices();
    listeners.slice().forEach(function (cb) { try { cb(snap); } catch (e) { /* מאזין תקול לא עוצר אחרים */ } });
  }

  // מוסיף מאזין לשינוי ברשימת הקולות; מחזיר פונקציית ביטול
  function onVoicesChanged(cb) {
    listeners.push(cb);
    return function () { var i = listeners.indexOf(cb); if (i >= 0) listeners.splice(i, 1); };
  }

  // מחכה עד config.speech.voicesWaitMs לקולות מקומיים, אבל ממשיך להאזין גם אחרי שהסתיים
  function init() {
    if (initPromise) return initPromise;
    initPromise = new Promise(function (resolve) {
      if (!synth) { resolve(voices()); return; }
      var done = false, timer = null;
      function finish() { if (done) return; done = true; clearTimeout(timer); resolve(voices()); }
      function onChange() {
        var changed = collect();
        if (changed) notify();
        if (natives.length) finish();
      }
      timer = setTimeout(finish, LT.config.speech.voicesWaitMs);
      if (synth.addEventListener) synth.addEventListener('voiceschanged', onChange);
      else synth.onvoiceschanged = onChange;
      collect();
      if (natives.length) finish();
    });
    return initPromise;
  }

  // ---------- "נעילה": השמעה מותרת רק אחרי לחיצה/מקש ראשונים בדף ----------
  var gesture = false;
  function markGesture() { gesture = true; }
  if (root.document && root.document.addEventListener) {
    ['pointerdown', 'keydown', 'click', 'touchend'].forEach(function (ev) {
      root.document.addEventListener(ev, markGesture, true);
    });
  }
  function unlocked() {
    if (gesture) return true;
    try { return !!(root.navigator && root.navigator.userActivation && root.navigator.userActivation.hasBeenActive); } catch (e) { return false; }
  }

  // opts: { rate, volume, voiceURI }. תמיד מחזיר Promise שמסתיים ב-{ ok, reason? } ולא זורק.
  function speak(text, lang, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var cfg = LT.config.speech;
      if (!synth || typeof root.SpeechSynthesisUtterance === 'undefined') return resolve({ ok: false, reason: 'no-voice' });
      if (!unlocked()) return resolve({ ok: false, reason: 'not-allowed' });
      var voice = chosen(lang, opts.voiceURI);
      if (!voice) return resolve({ ok: false, reason: 'no-voice' });
      var str = String(text), u, timer, finished = false;
      function done(r) {
        if (finished) return;
        finished = true; clearTimeout(timer);
        if (current === u) current = null;
        resolve(r);
      }
      try {
        u = new root.SpeechSynthesisUtterance(str);
        u.voice = voice; u.lang = voice.lang;
        u.rate = opts.rate || prefs().rate || cfg.rate;
        u.volume = opts.volume != null ? opts.volume : LT.speech.volume;
        u.onend = function () { done({ ok: true }); };
        u.onerror = function (ev) {
          var err = ev && ev.error;
          done({ ok: false, reason: err === 'not-allowed' ? 'not-allowed' : (err === 'canceled' || err === 'interrupted') ? 'canceled' : 'error' });
        };
        timer = setTimeout(function () { done({ ok: true, timedOut: true }); }, cfg.endTimeoutBaseMs + str.length * cfg.endTimeoutPerCharMs);
        current = u;
        if (synth.speaking || synth.pending) synth.cancel();
        synth.speak(u);
      } catch (e) { done({ ok: false, reason: 'error' }); }
    });
  }

  function cancel() { try { if (synth) synth.cancel(); } catch (e) { /* ignore */ } current = null; }

  LT.speech = {
    init: init, speak: speak, cancel: cancel, has: has, list: list, voices: voices,
    onVoicesChanged: onVoicesChanged, unlocked: unlocked,
    volume: 1     // 0 = שקט (לבדיקות E2E)
  };
})(typeof window !== 'undefined' ? window : globalThis);
