// LearnTune – גיליון אימוג'י (tests/content/emoji-sheet.html): מציג כל אימוג'י שבמאגרי התוכן ליד המילה שלו,
// ומסמן במסגרת אדומה כאלה ש-LT.util.dom.emojiSupported מזהה כלא-צבעוניים במערכת הזו. בלי inline script (CSP).
(function () {
  'use strict';
  var LT = window.LT, D = LT.data, h = LT.util.dom.h;

  function graphemes(s) {
    try { return Array.from(new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s), function (x) { return x.segment; }); }
    catch (e) { return Array.from(s); }
  }
  function codepoints(s) {
    return Array.from(s).map(function (c) { return c.codePointAt(0).toString(16).toUpperCase(); }).join(' ');
  }

  // כל קבוצה: { title, items: [{ e, label }] }; רצף אימוג'י (צירופי listening) מפורק לאימוג'י בודדים.
  var groups = [];
  function group(title) { var g = { title: title, items: [] }; groups.push(g); return g; }
  function add(g, e, label) {
    graphemes(e).forEach(function (one) { g.items.push({ e: one, label: label }); });
  }

  var g = group('letters – מילות מפתח');
  (D.letters || []).forEach(function (r) { add(g, r.keyword.emoji, r.l + ': ' + r.keyword.w); });

  g = group('vocab – set exp (ניסוי V)');
  (D.vocab || []).filter(function (v) { return v.set === 'exp'; }).forEach(function (v) { add(g, v.emoji, v.w + ' (' + v.he + ')'); });
  g = group('vocab – set test (SPL-REC)');
  (D.vocab || []).filter(function (v) { return v.set === 'test'; }).forEach(function (v) { add(g, v.emoji, v.w + ' (' + v.he + ')'); });

  g = group('hebrew – HEB-READ');
  ((D.hebrew && D.hebrew.read) || []).forEach(function (r) { add(g, r.emoji, r.w); });
  g = group('hebrew – HEB-FIRST');
  ((D.hebrew && D.hebrew.first) || []).forEach(function (r) {
    add(g, r.target, r.targetHe + ' (מטרה)');
    r.options.forEach(function (o, i) { add(g, o, r.optionsHe[i] + (o === r.answer ? ' (תשובה)' : '')); });
  });

  g = group('listening – מילים (התשובה הנכונה ומסיחים)');
  (D.listening || []).filter(function (x) { return x.type === 'word'; }).forEach(function (x) {
    x.options.forEach(function (o, i) { add(g, o, i === x.answer ? x.text : x.id + ' מסיח'); });
  });
  g = group("listening – צירופים (כל אימוג'י בנפרד)");
  (D.listening || []).filter(function (x) { return x.type === 'phrase'; }).forEach(function (x) {
    x.options.forEach(function (o, i) { add(g, o, i === x.answer ? x.text : x.id + ' מסיח'); });
  });

  g = group('audioCheck + faces');
  if (D.audioCheck) ['en', 'he'].forEach(function (k) {
    D.audioCheck[k].options.forEach(function (o) { add(g, o, 'audioCheck ' + k + ': ' + D.audioCheck[k].text + (o === D.audioCheck[k].answer ? ' (תשובה)' : '')); });
  });
  ((D.questionnaires && D.questionnaires.faces) || []).forEach(function (f) { add(g, f.emoji, 'פרצוף ' + f.v + ': ' + f.he); });

  // ספירה (אימוג'י ייחודיים)
  var seen = {}, unsupported = [];
  groups.forEach(function (gr) {
    gr.items.forEach(function (it) {
      it.ok = LT.util.dom.emojiSupported(it.e);
      if (!seen.hasOwnProperty(it.e)) { seen[it.e] = it.ok; if (!it.ok) unsupported.push(it.e); }
    });
  });
  var total = Object.keys(seen).length;

  var summary = document.getElementById('summary');
  summary.textContent = 'אימוג\'י ייחודיים: ' + total + ' | לא נתמכים במערכת הזו: ' + unsupported.length + (unsupported.length ? ' → ' + unsupported.join(' ') : '');
  if (unsupported.length) summary.className = 'bad';

  var sheet = document.getElementById('sheet');
  groups.forEach(function (gr) {
    var cells = gr.items.map(function (it) {
      return h('div', { class: 'cell' + (it.ok ? '' : ' bad'), 'data-ok': it.ok ? '1' : '0', title: it.label }, [
        h('div', { class: 'e' }, it.e),
        h('div', { class: 'l' }, it.label),
        h('div', { class: 'cps' }, codepoints(it.e))
      ]);
    });
    sheet.appendChild(h('h2', {}, gr.title + ' (' + gr.items.length + ')'));
    sheet.appendChild(h('div', { class: 'grid' }, cells));
  });

  document.getElementById('only-bad').addEventListener('change', function (ev) {
    var onlyBad = ev.target.checked;
    Array.prototype.forEach.call(sheet.querySelectorAll('.cell'), function (c) {
      c.style.display = onlyBad && c.getAttribute('data-ok') === '1' ? 'none' : '';
    });
  });
})();
