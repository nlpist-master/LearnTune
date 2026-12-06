// עמוד האזנה (F5). נטען מ-file://; אין רשת. משתמש בקולות מקומיים בלבד.
(function () {
  'use strict';
  var EN = [
    ['fen', 'fan', 'fin'], ['bit', 'bet', 'bat'], ['pin', 'pen', 'pan'], ['hop', 'hip', 'hep'],
    ['cup', 'cap', 'cop'], ['bug', 'bag', 'big'], ['sit', 'set', 'sat'], ['rot', 'rat', 'rut'],
    ['cap', 'cape'], ['hop', 'hope'], ['kit', 'kite'], ['tap', 'tape'], ['not', 'note'],
    ['ship', 'sheep'], ['ship', 'chip'], ['thin', 'tin'], ['three', 'tree'], ['shop', 'chop'],
    ['stop', 'top'], ['frog', 'fog'], ['clap', 'cap'], ['sun', 'sock', 'map', 'fig'],
    ['sop', 'lop', 'lass', 'jib', 'nib', 'cob'], ['mitt', 'poll', 'wok', 'mull', 'hex', 'nape'], ['seep', 'mope', 'lamb', 'plum', 'vest'], ['fuzz', 'fizz', 'fuss'], ['spin', 'pin', 'nip'], ['crib', 'rib', 'rob', 'bib']
  ];
  var HE = [['כלב', 'כדור', 'בית'], ['שמש', 'שולחן', 'דג'], ['תפוח', 'ספר', 'חתול'], ['אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש', 'שבע', 'שמונה', 'תשע']];
  var marks = {};

  function voicesFor(lang) {
    return speechSynthesis.getVoices().filter(function (v) { return v.lang.toLowerCase().indexOf(lang) === 0 && v.localService; });
  }
  function fill(sel, lang) {
    var cur = sel.value; sel.innerHTML = '';
    voicesFor(lang).forEach(function (v) { var o = document.createElement('option'); o.value = v.voiceURI; o.textContent = v.name; sel.appendChild(o); });
    if (cur) sel.value = cur;
    if (!sel.options.length) { var o = document.createElement('option'); o.textContent = '(אין קול מקומי)'; sel.appendChild(o); }
  }
  function say(text, lang) {
    speechSynthesis.cancel();
    var sel = document.getElementById(lang === 'en' ? 'enVoice' : 'heVoice');
    var v = speechSynthesis.getVoices().filter(function (x) { return x.voiceURI === sel.value; })[0];
    var u = new SpeechSynthesisUtterance(text);
    if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = lang === 'en' ? 'en-US' : 'he-IL'; }
    u.rate = parseFloat(document.getElementById('rate').value);
    speechSynthesis.speak(u);
  }
  function table(title, rows, lang) {
    var h = document.createElement('h2'); h.textContent = title; document.getElementById('tables').appendChild(h);
    var t = document.createElement('table');
    rows.forEach(function (row) {
      var key = lang + ':' + row.join('/');
      var tr = document.createElement('tr');
      row.forEach(function (w) {
        var td = document.createElement('td'); var b = document.createElement('button');
        b.textContent = '🔊 ' + w; b.lang = lang; b.addEventListener('click', function () { say(w, lang); });
        td.appendChild(b); tr.appendChild(td);
      });
      ['✔', '✘'].forEach(function (m) {
        var td = document.createElement('td'); var b = document.createElement('button'); b.textContent = m;
        b.addEventListener('click', function () { marks[key] = m; tr.style.background = m === '✔' ? '#e6ffe6' : '#ffe6e6'; });
        td.appendChild(b); tr.appendChild(td);
      });
      t.appendChild(tr);
    });
    document.getElementById('tables').appendChild(t);
  }
  document.addEventListener('DOMContentLoaded', function () {
    var refill = function () { fill(document.getElementById('enVoice'), 'en'); fill(document.getElementById('heVoice'), 'he'); };
    refill(); speechSynthesis.addEventListener('voiceschanged', refill); setTimeout(refill, 1500);
    table('אנגלית – תנועות קצרות, e שותקת, sh/ch/th, צירופים', EN, 'en');
    var L = (window.LT && LT.data && LT.data.letters) || [];
    var rows = []; for (var i = 0; i < L.length; i += 6) rows.push(L.slice(i, i + 6).map(function (x) { return x.name; }));
    if (rows.length) table('שמות אותיות (כפי שהאפליקציה תקריא אותן: a, b, c…)', rows, 'en');
    table('עברית – מילים וספרות', HE, 'he');
    document.getElementById('copy').addEventListener('click', function () {
      var lines = ['EN voice: ' + document.getElementById('enVoice').selectedOptions[0].textContent,
        'HE voice: ' + document.getElementById('heVoice').selectedOptions[0].textContent,
        'rate: ' + document.getElementById('rate').value];
      Object.keys(marks).forEach(function (k) { lines.push(marks[k] + ' ' + k); });
      var out = document.getElementById('out'); out.value = lines.join('\n'); out.select();
      try { document.execCommand('copy'); document.getElementById('copied').textContent = 'הועתק'; } catch (e) { /* בחירה ידנית */ }
    });
  });
})();
