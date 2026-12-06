'use strict';
// בדיקות ל-LT.items (js/engine/items.js), 04 §4.2 ו-§9 P2-1 + P2-6 (בצד המנוע: view/mustHearAll/אין משוב בפריט).
// לכל taskId של התחנות: דטרמיניזם, התשובה באפשרויות, אין אפשרות כפולה, אין פריט כפול, parallel שונה מ-main, תרגול נפרד.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const LT = require('../helpers/load')([
  'js/core/util.js', 'js/data/config.js', 'js/data/letters.js', 'js/data/vocab.js', 'js/data/pa.js',
  'js/data/decoding.js', 'js/data/hebrew.js', 'js/data/listening.js', 'js/engine/stats.js', 'js/engine/items.js'
]);
const I = LT.items;

const TASKS = Object.keys(I.SPEC);
const SEEDS = [1, 7, 42, 2026, 123456789, 4294967295];
const PICK_VIEWS = ['pick', 'pick-audio'];
const j = (x) => JSON.stringify(x);
// מפתח זהות של פריט: מזהה מקור, אות או מילה
const keyOf = (it) => it.meta.source || it.meta.letter || it.meta.word || it.id;
// המפתחות שמותר שיופיעו בתרגול: רשומות LT.data.practice[taskId]
function practiceKeys(taskId) {
  const out = new Set();
  for (const r of LT.data.practice[taskId]) out.add(r.id || r.l || r.w || r.text);
  return out;
}

// חוקי החוזה §2.1 על רשימת פריטים של משימה אחת
function checkItems(items, taskId, label) {
  const spec = I.SPEC[taskId];
  const ids = new Set();
  for (const it of items) {
    const w = `${label} ${it.id}`;
    assert.ok(!ids.has(it.id), `${w}: duplicate item id`);
    ids.add(it.id);
    assert.equal(it.taskId, taskId, w);
    assert.ok(it.id.startsWith(taskId + ':'), `${w}: id must be taskId:key`);
    assert.equal(it.view, spec.view, w);
    assert.equal(typeof it.prompt.he, 'string', w);
    assert.ok(it.prompt.he.length > 0, `${w}: empty Hebrew prompt`);
    assert.ok(Array.isArray(it.prompt.speak), w);
    assert.ok(it.prompt.show && typeof it.prompt.show.kind === 'string', w);
    assert.equal(it.allowDontKnow, true, w);
    assert.equal(it.mustHearAll, it.view === 'pick-audio', `${w}: mustHearAll iff pick-audio`);
    assert.equal(typeof it.answer, 'string', w);
    assert.deepEqual(Object.keys(it).sort(), ['allowDontKnow', 'answer', 'id', 'meta', 'mustHearAll', 'nOptions', 'options', 'practice', 'prompt', 'set', 'taskId', 'view']);
    if (PICK_VIEWS.includes(it.view)) {
      assert.equal(it.options.length, spec.nOptions, `${w}: nOptions`);
      assert.equal(it.nOptions, it.options.length, w);
      const optIds = it.options.map((o) => o.id), vals = it.options.map((o) => o.value);
      assert.ok(optIds.includes(it.answer), `${w}: answer must be among option ids`);
      assert.equal(new Set(optIds).size, optIds.length, `${w}: duplicate option id`);
      assert.equal(new Set(vals).size, vals.length, `${w}: duplicate option value`);
      for (const o of it.options) {
        assert.ok(o.value !== '' && o.value != null, w);
        if (it.view === 'pick-audio') {
          assert.equal(o.kind, 'audio', w);
          assert.ok(o.speak && o.speak.text && o.speak.lang, `${w}: audio option needs speak`);
        }
      }
    } else {
      assert.deepEqual(it.options, [], w);
      assert.equal(it.nOptions, 0, w);
      assert.match(it.answer, /^[1-9]+$/, w);
    }
  }
  return ids;
}

test('items.js is pure: no DOM, storage, clock or Math.random', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'engine', 'items.js'), 'utf8');
  for (const bad of [/Math\.random/, /Date\.now/, /\bdocument\b/, /localStorage/]) {
    assert.ok(!bad.test(src), `items.js must not contain ${bad}`);
  }
});

test('SPEC covers exactly the station taskIds, with counts from 01 §3', () => {
  assert.deepEqual(TASKS, ['AUDIO-CHECK', 'LET-NAME', 'LET-CASE', 'LET-SOUND', 'PA-FIRST', 'PA-RHYME', 'PA-DEL', 'HEB-READ', 'HEB-FIRST',
    'DEC-WORD', 'DEC-SIGHT', 'SPL-REC', 'VOC-WORD', 'VOC-PHRASE', 'MEM-DIGIT']);
  const n = { 'AUDIO-CHECK': 2, 'LET-NAME': 12, 'LET-CASE': 8, 'LET-SOUND': 12, 'PA-FIRST': 8, 'PA-RHYME': 8, 'PA-DEL': 8, 'HEB-READ': 12,
    'HEB-FIRST': 8, 'DEC-WORD': 16, 'DEC-SIGHT': 6, 'SPL-REC': 12, 'VOC-WORD': 16, 'VOC-PHRASE': 8 };
  const opts = { 'AUDIO-CHECK': 3, 'LET-NAME': 4, 'LET-CASE': 4, 'LET-SOUND': 4, 'PA-FIRST': 3, 'PA-RHYME': 3, 'PA-DEL': 3, 'HEB-READ': 3,
    'HEB-FIRST': 3, 'DEC-WORD': 3, 'DEC-SIGHT': 3, 'SPL-REC': 3, 'VOC-WORD': 4, 'VOC-PHRASE': 4 };
  for (const t of Object.keys(n)) {
    assert.equal(I.SPEC[t].n, n[t], t + ' n');
    assert.equal(I.SPEC[t].nOptions, opts[t], t + ' nOptions');
  }
  assert.equal(I.SPEC['MEM-DIGIT'].nOptions, 0);
  assert.equal(I.SPEC['MEM-DIGIT'].n, 14);   // אורכים 3..9, 2 ניסיונות לכל אורך (config.mem)
});

for (const taskId of TASKS) {
  test(`${taskId}: deterministic by seed (main and parallel), order differs between seeds`, () => {
    for (const set of ['main', 'parallel']) {
      const variants = new Set();
      for (const seed of SEEDS) {
        const a = I.build(taskId, { seed, set }), b = I.build(taskId, { seed, set });
        assert.equal(j(a), j(b), `${taskId}/${set}/seed ${seed}: same seed must give identical items`);
        variants.add(j(a));
      }
      assert.ok(variants.size > 1, `${taskId}/${set}: different seeds should give different order/positions`);
    }
  });

  test(`${taskId}: counts, answer in options, no duplicate option or item (main + parallel)`, () => {
    for (const set of ['main', 'parallel']) {
      for (const seed of SEEDS) {
        const items = I.build(taskId, { seed, set });
        assert.equal(items.length, I.SPEC[taskId].n, `${taskId}/${set}/${seed}: planned item count`);
        for (const it of items) { assert.equal(it.set, set); assert.equal(it.practice, false); }
        checkItems(items, taskId, `${taskId}/${set}/${seed}`);
      }
    }
  });

  test(`${taskId}: set:'parallel' differs from 'main'`, () => {
    const seed = 99;
    const main = I.build(taskId, { seed, set: 'main' }), par = I.build(taskId, { seed, set: 'parallel' });
    const key = keyOf;
    const mIds = new Set(main.map(key)), pIds = new Set(par.map(key));
    const common = [...mIds].filter((x) => pIds.has(x));
    if (taskId === 'AUDIO-CHECK') {
      // מאגר יחיד: אין מקביל ואין סבב אימות למשימה הזו
      assert.equal(common.length, mIds.size);
    } else if (taskId === 'MEM-DIGIT') {
      // אותם מזהים (אורך/ניסיון) אבל רצפים אחרים
      for (let i = 0; i < main.length; i++) {
        assert.equal(main[i].id, par[i].id);
        assert.notEqual(main[i].answer, par[i].answer, `${main[i].id}: parallel digits must differ`);
      }
    } else {
      assert.equal(common.length, 0, `${taskId}: main and parallel must share no item (${common})`);
    }
  });

  test(`${taskId}: practice items come from LT.data.practice, deterministic, practice:true, not measurement items`, () => {
    for (const set of ['main', 'parallel']) {
      for (const seed of [3, 4242]) {
        const p = I.practice(taskId, { seed, set }), p2 = I.practice(taskId, { seed, set });
        assert.equal(j(p), j(p2));
        assert.equal(p.length, LT.config.practiceItems);
        const main = I.build(taskId, { seed, set });
        const mainIds = new Set(main.map((x) => x.id));
        const key = keyOf;
        const mainKeys = new Set(main.map(key));
        const isLetters = taskId.startsWith('LET-');
        for (const it of p) {
          assert.equal(it.practice, true);
          assert.equal(it.set, set);
          assert.ok(it.id.startsWith(taskId + ':p-'), 'practice id prefix');
          assert.ok(!mainIds.has(it.id));
          // חריג מתועד (04 §12): אותיות התרגול o/t/z הן מהחצי main, ולכן במפגש main הן עשויות לחזור בפריטי המדידה
          if (taskId !== 'MEM-DIGIT' && !(isLetters && set === 'main')) assert.ok(!mainKeys.has(key(it)), `${taskId}: practice item ${key(it)} must not be a measurement item`);
          if (taskId !== 'MEM-DIGIT') assert.ok(practiceKeys(taskId).has(key(it)), `${taskId}: practice item ${key(it)} must come from LT.data.practice`);
        }
        if (taskId === 'MEM-DIGIT') {
          for (const it of p) assert.equal(it.meta.len, LT.config.mem.practiceLen);
          const mainAnswers = new Set(main.map((x) => x.answer));
          for (const it of p) assert.ok(!mainAnswers.has(it.answer));
        }
        checkItems(p, taskId, `${taskId}/practice`);
      }
    }
  });

  test(`${taskId}: exclude removes ids; answer positions vary`, () => {
    const full = I.build(taskId, { seed: 5 });
    const gone = full.slice(0, 2).map((x) => x.id);
    const ex = I.build(taskId, { seed: 5, exclude: gone, n: 100 });
    for (const id of gone) assert.ok(!ex.some((x) => x.id === id), `${taskId}: ${id} must be excluded`);
    assert.ok(ex.length >= full.length - 2 - 1 || taskId === 'SPL-REC' || taskId === 'MEM-DIGIT' || taskId === 'AUDIO-CHECK');
    if (PICK_VIEWS.includes(I.SPEC[taskId].view)) {
      const pos = new Set();
      for (const seed of SEEDS) for (const it of I.build(taskId, { seed })) pos.add(it.options.findIndex((o) => o.id === it.answer));
      assert.ok(pos.size >= 2, `${taskId}: correct answer must not always be in the same position`);
    }
  });
}

// ---------- בדיקות ייעודיות לפי משימה ----------

test('LET-NAME: 8 lowercase + 4 uppercase, options share the target case and include its confusers', () => {
  for (const seed of SEEDS) {
    const items = I.build('LET-NAME', { seed });
    assert.equal(items.filter((x) => x.meta.upper).length, 4);
    assert.equal(items.filter((x) => !x.meta.upper).length, 8);
    assert.equal(new Set(items.map((x) => x.meta.letter)).size, 12, 'distinct letters');
    for (const it of items) {
      const L = LT.data.letters.find((l) => l.l === it.meta.letter);
      const f = (c) => (it.meta.upper ? c.toUpperCase() : c);
      assert.equal(it.answer, f(L.l));
      assert.deepEqual(it.options.map((o) => o.id).sort(), [L.l, ...L.confusers].map(f).sort());
      assert.deepEqual(it.prompt.speak, [{ text: L.name, lang: 'en' }]);
      assert.equal(it.prompt.show.kind, 'none');
    }
  }
});

test('LET-CASE: shows the capital, options are the lowercase letter plus confusers', () => {
  for (const it of I.build('LET-CASE', { seed: 11 })) {
    assert.equal(it.prompt.show.kind, 'letter');
    assert.equal(it.prompt.show.value, it.answer.toUpperCase());
    for (const o of it.options) assert.match(o.value, /^[a-z]$/);
  }
});

test('LET-SOUND: no x, keyword spoken and shown, no sound-alike decoys (c/k/q, s/c, j/g)', () => {
  const alike = { c: 'ksq', s: 'c', k: 'cq', q: 'ck', j: 'g' };
  for (const set of ['main', 'parallel']) {
    for (const seed of SEEDS) {
      for (const it of I.build('LET-SOUND', { seed, set })) {
        const L = LT.data.letters.find((l) => l.l === it.meta.letter);
        assert.notEqual(L.l, 'x');
        assert.ok(!it.options.some((o) => o.id === 'x'), 'x is never an option');
        assert.deepEqual(it.prompt.speak, [{ text: L.keyword.w, lang: 'en' }]);
        assert.deepEqual(it.prompt.show, { kind: 'emoji', value: L.keyword.emoji });
        for (const bad of alike[L.l] || '') assert.ok(!it.options.some((o) => o.id === bad), `${L.l}: decoy ${bad} is sound-alike`);
      }
    }
  }
});

test('letter pools: main and parallel halves are disjoint and both include name/sound-different letters', () => {
  const m = new Set(I.build('LET-CASE', { seed: 1, n: 99 }).map((x) => x.meta.letter));
  const p = new Set(I.build('LET-CASE', { seed: 1, n: 99, set: 'parallel' }).map((x) => x.meta.letter));
  assert.equal(m.size + p.size, 26);
  assert.equal([...m].filter((x) => p.has(x)).length, 0);
  const diff = LT.data.letters.filter((l) => l.nameSoundDiffers).map((l) => l.l);
  assert.ok(diff.filter((l) => m.has(l)).length >= 2);
  assert.ok(diff.filter((l) => p.has(l)).length >= 2);
});

test('PA tasks: audio-only (target spoken, 3 audio options, must hear all); PA-DEL shows the removed sound', () => {
  for (const t of ['PA-FIRST', 'PA-RHYME', 'PA-DEL']) {
    for (const it of I.build(t, { seed: 8 })) {
      assert.equal(it.view, 'pick-audio');
      assert.equal(it.mustHearAll, true);
      assert.deepEqual(it.prompt.speak, [{ text: it.meta.target, lang: 'en' }]);
      assert.equal(it.options.length, 3);
      for (const o of it.options) assert.deepEqual(o.speak, { text: o.value, lang: 'en' });
      if (t === 'PA-DEL') {
        assert.equal(it.prompt.show.kind, 'hebrew');
        assert.ok(it.prompt.he.includes(it.meta.removeHe));
      } else assert.equal(it.prompt.show.kind, 'none');
      assert.ok(!/[a-z]/i.test(it.prompt.he), 'no English words inside the Hebrew prompt');
    }
  }
});

test('HEB tasks: HEB-READ shows picture + 3 written words; HEB-FIRST never exposes the Hebrew picture names', () => {
  for (const it of I.build('HEB-READ', { seed: 2 })) {
    assert.equal(it.prompt.show.kind, 'emoji');
    assert.ok(it.options.every((o) => o.kind === 'hebrew' && o.lang === 'he'));
    assert.deepEqual(it.prompt.speak, []);
  }
  for (const it of I.build('HEB-FIRST', { seed: 2 })) {
    assert.ok(it.options.every((o) => o.kind === 'emoji'));
    assert.ok(!/[֐-׿]/.test(it.options.map((o) => o.value).join('') + it.prompt.show.value), 'no Hebrew text in picture options');
    assert.equal(it.meta.optionsHe.length, 3);
  }
});

test('DEC-WORD: 16 = 8 cvc + 4 cvce + 4 digraph; foundations n=8 keeps 4/2/2; written word shown, 3 audio readings', () => {
  const count = (items) => items.reduce((a, x) => { a[x.meta.kind] = (a[x.meta.kind] || 0) + 1; return a; }, {});
  for (const seed of SEEDS) {
    assert.deepEqual(count(I.build('DEC-WORD', { seed })), { cvc: 8, cvce: 4, digraph: 4 });
    const f = I.build('DEC-WORD', { seed, n: 8 });
    assert.equal(f.length, 8);
    assert.deepEqual(count(f), { cvc: 4, cvce: 2, digraph: 2 });
    assert.equal(new Set(f.map((x) => x.id)).size, 8);
  }
  for (const it of I.build('DEC-WORD', { seed: 1 })) {
    assert.deepEqual(it.prompt.show, { kind: 'word', value: it.answer, lang: 'en' });
    assert.deepEqual(it.prompt.speak, []);
    assert.equal(it.options.length, 3);
  }
  assert.ok(I.build('DEC-SIGHT', { seed: 1 }).every((x) => x.meta.kind === 'sight'));
  assert.ok(I.build('DEC-WORD', { seed: 1 }).every((x) => x.meta.kind !== 'sight'));
});

test('SPL-REC: word spoken, picture shown, options are the word + 2 misspellings', () => {
  for (const it of I.build('SPL-REC', { seed: 6 })) {
    const v = LT.data.vocab.find((x) => x.set === 'test' && x.w === it.answer);
    assert.deepEqual(it.prompt.speak, [{ text: v.w, lang: 'en' }]);
    assert.deepEqual(it.prompt.show, { kind: 'emoji', value: v.emoji });
    assert.deepEqual(it.options.map((o) => o.id).sort(), [v.w, ...v.misspell.slice(0, 2)].sort());
    assert.ok(it.options.every((o) => o.kind === 'word'));
  }
});

test('VOC tasks: difficulty rises (level non-decreasing), practice uses the easiest level', () => {
  for (const t of ['VOC-WORD', 'VOC-PHRASE']) {
    for (const seed of SEEDS) {
      const lv = I.build(t, { seed }).map((x) => x.meta.level);
      assert.deepEqual(lv, [...lv].sort((a, b) => a - b));
      assert.ok(I.practice(t, { seed }).every((x) => x.meta.level === 1));
    }
  }
  const lv = I.build('VOC-WORD', { seed: 3 }).map((x) => x.meta.level);
  assert.deepEqual([1, 2, 3].map((l) => lv.filter((x) => x === l).length), [5, 6, 5]);
  for (const it of I.build('VOC-WORD', { seed: 3 })) {
    assert.equal(it.options.length, 4);
    assert.deepEqual(it.prompt.speak, [{ text: it.meta.text, lang: 'en' }]);
  }
});

test('AUDIO-CHECK: one English and one Hebrew word, 3 picture options', () => {
  const items = I.build('AUDIO-CHECK', { seed: 9 });
  assert.deepEqual(items.map((x) => x.prompt.speak[0].lang), ['en', 'he']);
  assert.deepEqual(items.map((x) => x.id), ['AUDIO-CHECK:en', 'AUDIO-CHECK:he']);
});

test('MEM-DIGIT: lengths 3..9 with 2 trials each, distinct digits, no ascending/descending run, mode-independent digits', () => {
  for (const seed of SEEDS) {
    const items = I.build('MEM-DIGIT', { seed });
    assert.deepEqual(items.map((x) => x.meta.len), [3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9]);
    assert.deepEqual(items.map((x) => x.meta.trial), [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2]);
    const answers = new Set();
    for (const it of items) {
      assert.equal(it.answer.length, it.meta.len);
      assert.equal(new Set(it.answer).size, it.answer.length, 'distinct digits');
      assert.ok(!it.answer.includes('0'));
      assert.ok(!/123|234|345|456|567|678|789|987|876|765|654|543|432|321/.test(it.answer) || it.meta.len === 9, `no run in ${it.answer}`);
      assert.equal(it.prompt.speak.length, it.meta.len);
      assert.equal(it.view, 'digits');
      answers.add(it.answer);
    }
    assert.equal(answers.size, items.length, 'no repeated sequence in a session');
    for (let k = 0; k < items.length; k += 2) assert.notEqual(items[k].answer, items[k + 1].answer);
    // מצבים: אותן ספרות, הקראה אחרת
    const en = I.build('MEM-DIGIT', { seed, mode: 'en' }), vis = I.build('MEM-DIGIT', { seed, mode: 'visual' });
    assert.deepEqual(en.map((x) => x.answer), items.map((x) => x.answer));
    assert.deepEqual(vis.map((x) => x.answer), items.map((x) => x.answer));
    assert.ok(items[0].id.startsWith('MEM-DIGIT:he-') && en[0].id.startsWith('MEM-DIGIT:en-') && vis[0].id.startsWith('MEM-DIGIT:visual-'));
  }
  const he = I.build('MEM-DIGIT', { seed: 1 })[0], en = I.build('MEM-DIGIT', { seed: 1, mode: 'en' })[0], vis = I.build('MEM-DIGIT', { seed: 1, mode: 'visual' })[0];
  assert.ok(he.prompt.speak.every((s) => s.lang === 'he' && LT.data.hebrew.digits.includes(s.text)));
  assert.ok(en.prompt.speak.every((s) => s.lang === 'en' && /^(one|two|three|four|five|six|seven|eight|nine)$/.test(s.text)));
  assert.deepEqual(vis.prompt.speak, []);
  assert.deepEqual(vis.prompt.show, { kind: 'digits', value: vis.answer });
  assert.equal(I.build('MEM-DIGIT', { seed: 1, n: 5 }).length, 5);
  assert.equal(I.build('MEM-DIGIT', { seed: 1, mode: 'klingon' })[0].meta.mode, 'he');
});

test('04 §12: practice pools exist for every station task and are never part of the main or parallel pools', () => {
  for (const taskId of TASKS) {
    if (taskId === 'MEM-DIGIT') continue;            // אין מאגר תרגול: רצפים קצרים נגזרים מה-seed (נבדק בנפרד)
    const pool = LT.data.practice[taskId];
    assert.ok(Array.isArray(pool) && pool.length >= LT.config.practiceItems, `${taskId}: LT.data.practice needs >= config.practiceItems entries`);
    const used = new Set();
    for (const seed of SEEDS) for (const set of ['main', 'parallel']) for (const it of I.practice(taskId, { seed, set })) used.add(keyOf(it));
    assert.ok(used.size >= LT.config.practiceItems);
    // כל המאגר המלא (n גדול) של main ושל parallel, בכמה seeds
    for (const set of ['main', 'parallel']) {
      const measured = new Set();
      for (const seed of [1, 2, 3]) for (const it of I.build(taskId, { seed, set, n: 100 })) measured.add(keyOf(it));
      for (const k of used) {
        const documented = taskId.startsWith('LET-') && set === 'main' && ['o', 't', 'z'].includes(k);   // חריג מתועד
        if (!documented) assert.ok(!measured.has(k), `${taskId}: practice item ${k} appears in the ${set} pool`);
      }
    }
  }
  // אותיות: כל אותיות התרגול (o, t, z) בחצי main, ואף אחת לא בחצי parallel
  for (const taskId of ['LET-NAME', 'LET-CASE', 'LET-SOUND']) {
    assert.deepEqual(LT.data.practice[taskId].map((l) => l.l), ['o', 't', 'z']);
    const par = new Set(I.build(taskId, { seed: 1, set: 'parallel', n: 100 }).map((x) => x.meta.letter));
    const main = new Set(I.build(taskId, { seed: 1, set: 'main', n: 100 }).map((x) => x.meta.letter));
    for (const l of ['o', 't', 'z']) { assert.ok(!par.has(l), `${taskId}: ${l} must not be in parallel`); assert.ok(main.has(l), `${taskId}: ${l} is in main (documented overlap)`); }
  }
});

test('04 §12: SPL-REC has 24 test words and the main/parallel windows are disjoint; practice words are outside both', () => {
  const tests = LT.data.vocab.filter((v) => v.set === 'test').map((v) => v.w);
  assert.equal(tests.length, 24);
  const m = new Set(I.build('SPL-REC', { seed: 1, n: 100 }).map((x) => x.answer));
  const p = new Set(I.build('SPL-REC', { seed: 1, n: 100, set: 'parallel' }).map((x) => x.answer));
  assert.equal(m.size, 12);
  assert.equal(p.size, 12);
  assert.equal([...m].filter((w) => p.has(w)).length, 0);
  for (const it of I.practice('SPL-REC', { seed: 1 })) assert.ok(!tests.includes(it.answer) && !m.has(it.answer) && !p.has(it.answer));
});

test('practice for AUDIO-CHECK mirrors the check (English word then Hebrew word) with different words', () => {
  const p = I.practice('AUDIO-CHECK', { seed: 2 }), main = I.build('AUDIO-CHECK', { seed: 2 });
  assert.deepEqual(p.map((x) => x.prompt.speak[0].lang), ['en', 'he']);
  assert.deepEqual(p.map((x) => x.practice), [true, true]);
  for (const it of p) assert.ok(!main.some((m) => m.meta.word === it.meta.word));
});

test('L7: MEM-DIGIT sequence building is driven by config.mem (digits, maxLen clamp, runLen, seqTries)', () => {
  const saved = LT.config.mem;
  const withMem = (patch, fn) => { LT.config.mem = Object.assign({}, saved, patch); try { fn(); } finally { LT.config.mem = saved; } };
  const hasStep = (a) => [...a].some((ch, i) => i > 0 && Math.abs(+ch - +a[i - 1]) === 1);
  // digits: רק 4 ספרות -> maxLen נחתך ל-4 (אין חזרות): אורכים 3,4 בלבד
  withMem({ digits: [1, 2, 3, 4], maxLen: 9 }, () => {
    const items = I.build('MEM-DIGIT', { seed: 3 });
    assert.deepEqual(items.map((x) => x.meta.len), [3, 3, 4, 4]);
    assert.equal(I.SPEC['MEM-DIGIT'].n, 4);
    for (const it of items) assert.match(it.answer, /^[1-4]+$/);
  });
  // runLen=3 דוחה 567/765 מתוך שלוש ספרות; לשני הניסיונות נשארים רצפים שונים
  withMem({ digits: [5, 6, 7], maxLen: 3 }, () => {
    for (const seed of SEEDS) {
      const [a, b] = I.build('MEM-DIGIT', { seed }).map((x) => x.answer);
      assert.ok(!['567', '765'].includes(a) && !['567', '765'].includes(b), `${a},${b}`);
      assert.notEqual(a, b);
    }
  });
  // runLen=2 דוחה כל צעד של ±1; seqTries=1 מבטל את הדחייה (לפחות רצף אחד עם צעד ±1 בין ה-seeds)
  withMem({ maxLen: 5, runLen: 2 }, () => {
    for (const seed of SEEDS) for (const it of I.build('MEM-DIGIT', { seed })) assert.ok(!hasStep(it.answer), it.answer);
  });
  withMem({ maxLen: 5, runLen: 2, seqTries: 1 }, () => {
    const all = SEEDS.flatMap((seed) => I.build('MEM-DIGIT', { seed }).map((x) => x.answer));
    assert.ok(all.some(hasStep), 'with a single try the run filter is not applied');
  });
  assert.equal(LT.config.mem, saved);
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'engine', 'items.js'), 'utf8');
  for (const gone of ['DIGIT_POOL', 'MEM_SEQ_TRIES', 'MEM_RUN_LEN']) assert.ok(!src.includes(gone), `${gone} moved to config.mem`);
});

test('nOptions override drops random foils but keeps the answer', () => {
  for (const t of ['PA-FIRST', 'VOC-WORD', 'LET-NAME']) {
    const items = I.build(t, { seed: 4, nOptions: 2 });
    for (const it of items) {
      assert.equal(it.options.length, 2);
      assert.equal(it.nOptions, 2);
      assert.ok(it.options.some((o) => o.id === it.answer));
    }
  }
});

test('LT.items.scoreTyped: edit distance 0 -> 1, 1 -> config partial credit, else 0', () => {
  assert.equal(I.scoreTyped('owl', 'owl'), 1);
  assert.equal(I.scoreTyped('owl', ' OWL '), 1);
  assert.equal(I.scoreTyped('owl', 'oul'), LT.config.V.recallPartialCredit);
  assert.equal(I.scoreTyped('owl', 'ow'), 0.5);
  assert.equal(I.scoreTyped('owl', 'owls'), 0.5);
  assert.equal(I.scoreTyped('owl', 'oil'), 0.5);
  assert.equal(I.scoreTyped('owl', 'cat'), 0);
  assert.equal(I.scoreTyped('owl', ''), 0);
  assert.equal(I.scoreTyped('owl', undefined), 0);
  const old = LT.config.V.recallPartialCredit;
  LT.config.V.recallPartialCredit = 0.25;
  try { assert.equal(I.scoreTyped('owl', 'oul'), 0.25); } finally { LT.config.V.recallPartialCredit = old; }
});

test('errors: unknown taskId and missing seed are rejected', () => {
  assert.throws(() => I.build('T-MEAN', { seed: 1 }), /unknown taskId/);
  assert.throws(() => I.practice('NOPE', { seed: 1 }), /unknown taskId/);
  assert.throws(() => I.build('PA-FIRST', {}), /seed/);
  assert.throws(() => I.build('PA-FIRST'), /seed/);
  assert.throws(() => I.build('PA-FIRST', { seed: NaN }), /seed/);
});
