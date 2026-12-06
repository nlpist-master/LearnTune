// LearnTune – עמוד בדיקות היתכנות (P1, 02 §5.1). לא חלק מהאפליקציה.
// כל הבדיקות חשופות ב-window.FEAS כדי שסקריפט CDP יפעיל אותן ויקרא את התוצאות.
(function () {
  'use strict';
  var errors = [];
  var violations = [];
  window.addEventListener('error', function (e) { errors.push(String(e.message || e.type)); });
  document.addEventListener('securitypolicyviolation', function (e) {
    violations.push({ directive: e.violatedDirective, blocked: e.blockedURI });
  });

  function el(id) { return document.getElementById(id); }

  var FEAS = window.FEAS = {
    errors: errors,
    violations: violations,

    // F2: שלושת הסקריפטים מ-lib/ נרשמו ל-LT
    scripts: function () {
      var LT = window.LT || {};
      return { a: !!(LT.a && LT.a.loaded), b: !!(LT.b && LT.b.loaded), c: !!(LT.c && LT.c.loaded), errors: errors.slice() };
    },

    // F1: localStorage
    lsWrite: function (v) { localStorage.setItem('learntune:feas', v); return localStorage.getItem('learntune:feas'); },
    lsRead: function () { return localStorage.getItem('learntune:feas'); },
    lsClear: function () { localStorage.removeItem('learntune:feas'); },

    // F3: ניסיונות רשת – צריכים להיחסם ע"י CSP
    net: function () {
      var out = {};
      var p1 = fetch('https://example.com/').then(function () { out.fetch = 'allowed'; }, function (e) { out.fetch = 'blocked: ' + e.message; });
      var p2 = new Promise(function (res) {
        var img = new Image();
        img.onload = function () { out.img = 'allowed'; res(); };
        img.onerror = function () { out.img = 'blocked-or-failed'; res(); };
        img.src = 'https://www.google.com/favicon.ico?x=' + Date.now();
        setTimeout(function () { if (!out.img) { out.img = 'timeout'; res(); } }, 8000);
      });
      return Promise.all([p1, p2]).then(function () { out.violations = violations.slice(); return out; });
    },

    // F4: קולות
    voices: function () {
      return new Promise(function (res) {
        var done = false;
        function finish() {
          if (done) return; done = true;
          res(speechSynthesis.getVoices().map(function (v) {
            return { name: v.name, lang: v.lang, local: v.localService, uri: v.voiceURI, def: v.default };
          }));
        }
        if (speechSynthesis.getVoices().length) return finish();
        speechSynthesis.addEventListener('voiceschanged', finish);
        setTimeout(finish, 3000);
      });
    },

    // F4: השמעה ומדידת onend. נקרא מתוך לחיצה (user activation)
    speakResults: [],
    speak: function (text, lang, volume) {
      var vs = speechSynthesis.getVoices().filter(function (v) { return v.lang.toLowerCase().indexOf(lang) === 0; });
      var local = vs.filter(function (v) { return v.localService; });
      var voice = local[0] || vs[0] || null;
      var u = new SpeechSynthesisUtterance(text);
      if (voice) u.voice = voice;
      u.lang = voice ? voice.lang : (lang === 'he' ? 'he-IL' : 'en-US');
      u.volume = volume == null ? 1 : volume;
      var t0 = performance.now();
      var rec = { text: text, lang: lang, voice: voice ? voice.name : null, started: false, ended: false, error: null, ms: null };
      FEAS.speakResults.push(rec);
      u.onstart = function () { rec.started = true; };
      u.onend = function () { rec.ended = true; rec.ms = Math.round(performance.now() - t0); };
      u.onerror = function (e) { rec.error = e.error; rec.ms = Math.round(performance.now() - t0); };
      speechSynthesis.speak(u);
    },

    // F6: זיהוי אימוג'י שלא מוצג. שיטה: ציור על canvas; אימוג'י נתמך הוא צבעוני,
    // שונה מתו "חסר" (קוד פרטי U+E000), וברוחב של תו אחד בערך.
    emojiProbe: function (list) {
      var c = document.createElement('canvas'); c.width = 64; c.height = 64;
      var ctx = c.getContext('2d', { willReadFrequently: true });
      var font = '40px "Segoe UI Emoji","Segoe UI Symbol","Apple Color Emoji","Noto Color Emoji",sans-serif';
      function render(s) {
        ctx.clearRect(0, 0, 64, 64); ctx.font = font; ctx.textBaseline = 'top'; ctx.fillStyle = '#000';
        ctx.fillText(s, 4, 4);
        var d = ctx.getImageData(0, 0, 64, 64).data, color = 0, ink = 0, sig = 0;
        for (var i = 0; i < d.length; i += 4) {
          if (d[i + 3] > 20) { ink++; sig = (sig * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + i) >>> 0;
            if (Math.abs(d[i] - d[i + 1]) > 30 || Math.abs(d[i + 1] - d[i + 2]) > 30) color++; }
        }
        return { color: color, ink: ink, sig: sig, w: ctx.measureText(s).width };
      }
      var tofu = render(''), ref = render('\u{1F600}');
      return list.map(function (e) {
        var r = render(e);
        var ok = r.color > 20 && r.sig !== tofu.sig && r.w <= ref.w * 1.5;
        return { e: e, ok: ok, color: r.color, w: Math.round(r.w) };
      });
    },

    // F7: ייצוא (Blob + a.download)
    exportTest: function () {
      var data = JSON.stringify({ app: 'LearnTune', test: true, he: 'בדיקה' });
      var blob = new Blob([data], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'learntune-feas-export.json';
      document.body.appendChild(a); a.click(); a.remove();
      return data;
    },
    imported: null
  };

  // F7: ייבוא דרך <input type=file>
  document.addEventListener('DOMContentLoaded', function () {
    el('imp').addEventListener('change', function (ev) {
      var f = ev.target.files[0];
      var r = new FileReader();
      r.onload = function () { FEAS.imported = { name: f.name, text: r.result }; };
      r.onerror = function () { FEAS.imported = { error: String(r.error) }; };
      r.readAsText(f);
    });
    el('speakBtn').addEventListener('click', function () {
      FEAS.speak('cat', 'en', 0);
      setTimeout(function () { FEAS.speak('שלום', 'he', 0); }, 50);
    });
    el('status').textContent = 'ready';
  });
})();
