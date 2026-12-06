// LearnTune – util: עזרים כלליים. החלק הטהור (rng, hash, shuffle, תאריכים, editDistance)
// עובד גם ב-Node ונבדק ביחידה. עזרי DOM נמצאים תחת LT.util.dom ונקראים רק בדפדפן.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};

  // mulberry32: מחולל אקראי עם seed. אותו seed → אותה סדרה, תמיד.
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // FNV-1a 32-bit על מחרוזת
  function hash(str) {
    str = String(str);
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function subSeed(seed, label) { return hash(String(seed >>> 0) + ':' + label); }

  // Fisher-Yates; מחזיר מערך חדש, לא משנה את המקור
  function shuffle(arr, r) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pick(arr, k, r) {
    if (k > arr.length) throw new Error('pick: k > length');
    return shuffle(arr, r).slice(0, k);
  }

  // Levenshtein, ללא תלות ברישיות
  function editDistance(a, b) {
    a = String(a).toLowerCase(); b = String(b).toLowerCase();
    var m = a.length, n = b.length, prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  // 'YYYY-MM-DD' לפי שעון מקומי
  function dateStamp(ms) {
    var d = new Date(ms);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  var HOUR = 3600 * 1000, DAY = 24 * HOUR;

  // זמן "עכשיו" של האפליקציה. במצב debug מוסיפים היסט (הזזת שעון). בדפדפן בלבד.
  function now() {
    var off = 0;
    try {
      var raw = root.localStorage && root.localStorage.getItem('learntune:debug');
      if (raw) { var d = JSON.parse(raw); if (d && d.enabled) off = Number(d.clockOffsetMs) || 0; }
    } catch (e) { /* אין localStorage – בלי היסט */ }
    return Date.now() + off;
  }

  function newId() {
    var s = '';
    var c = root.crypto;
    if (c && c.getRandomValues) {
      var b = new Uint8Array(4); c.getRandomValues(b);
      for (var i = 0; i < 4; i++) s += (b[i] % 36).toString(36);
    } else {
      s = Math.floor(Math.random() * 1679616).toString(36);
    }
    return 'c' + Date.now().toString(36) + s;
  }

  function newSeed() {
    var c = root.crypto;
    if (c && c.getRandomValues) { var b = new Uint32Array(1); c.getRandomValues(b); return b[0] >>> 0; }
    return (Math.random() * 4294967296) >>> 0;
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // ---- עזרי DOM (דפדפן בלבד) ----
  var dom = {
    // יצירת אלמנט: h('button', {class:'x', onclick: fn, 'aria-label': '...'}, [ילדים או טקסט])
    h: function (tag, attrs, children) {
      var el = root.document.createElement(tag);
      attrs = attrs || {};
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else el.setAttribute(k, v === true ? '' : v);
      });
      [].concat(children == null ? [] : children).forEach(function (c) {
        if (c == null || c === false) return;
        el.appendChild(typeof c === 'string' || typeof c === 'number' ? root.document.createTextNode(String(c)) : c);
      });
      return el;
    },
    clear: function (el) { while (el.firstChild) el.removeChild(el.firstChild); return el; },
    // escape לטקסט שנכנס ל-HTML (עדיף להשתמש ב-textContent)
    escape: function (s) {
      return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
    },
    // האם אימוג'י מוצג בצבע במערכת הזו (F6). מחזיר true/false.
    emojiSupported: (function () {
      var cache = {}, ctx = null, tofuSig = null, refW = null;
      function render(s) {
        ctx.clearRect(0, 0, 64, 64);
        ctx.font = '40px "Segoe UI Emoji","Segoe UI Symbol","Apple Color Emoji","Noto Color Emoji",sans-serif';
        ctx.textBaseline = 'top'; ctx.fillStyle = '#000'; ctx.fillText(s, 4, 4);
        var d = ctx.getImageData(0, 0, 64, 64).data, color = 0, sig = 0;
        for (var i = 0; i < d.length; i += 4) {
          if (d[i + 3] > 20) {
            sig = (sig * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + i) >>> 0;
            if (Math.abs(d[i] - d[i + 1]) > 30 || Math.abs(d[i + 1] - d[i + 2]) > 30) color++;
          }
        }
        return { color: color, sig: sig, w: ctx.measureText(s).width };
      }
      return function (e) {
        if (e in cache) return cache[e];
        try {
          if (!ctx) {
            var c = root.document.createElement('canvas'); c.width = 64; c.height = 64;
            ctx = c.getContext('2d', { willReadFrequently: true });
            tofuSig = render('').sig; refW = render('😀').w;
          }
          var r = render(e);
          cache[e] = r.color > 20 && r.sig !== tofuSig && r.w <= refW * 1.5;
        } catch (err) { cache[e] = true; }
        return cache[e];
      };
    })()
  };

  LT.util = {
    rng: rng, hash: hash, subSeed: subSeed, shuffle: shuffle, pick: pick,
    editDistance: editDistance, dateStamp: dateStamp, now: now, newId: newId, newSeed: newSeed,
    clone: clone, HOUR: HOUR, DAY: DAY, dom: dom
  };
})(typeof window !== 'undefined' ? window : globalThis);
