// כלי בדיקה בלבד (לא חלק מהאפליקציה): ערכת עזר משותפת לתסריטי E2E של P2 (tests/e2e/p2-*.e2e.js).
// פותחת Chrome/Edge headless מ-file://, מחליפה את LT.speech בגרסת בדיקה דטרמיניסטית (לא נשלחת למוצר),
// ומספקת "נהג" שמריץ תחנות עד הסוף דרך ה-DOM האמיתי של האפליקציה.
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, fileUrl, sleep, waitFor } = require('./cdp');

const ROOT = path.join(__dirname, '..', '..');
const OUT = process.env.P2_OUT || path.join(ROOT, 'tests', 'feasibility', 'out');
const INDEX_URL = fileUrl(path.join(ROOT, 'index.html'));
fs.mkdirSync(OUT, { recursive: true });
const J = JSON.stringify;
const isErr = (m) => m.type === 'error' || m.type === 'exception' || m.type === 'log-error' || m.type === 'assert';

// מוזרק לפני כל טעינה (גם אחרי reload). ההשמעה האמיתית בדוקה בנפרד (בלי stub) בתסריט עצמו.
const STUB_SRC = `document.addEventListener('DOMContentLoaded', function () {
  var S = window.LT && window.LT.speech; if (!S) return;
  window.__spoke = []; window.__speakDelay = 0; window.__unlocked = true; window.__noVoice = {};
  S.has = function (l) { return !window.__noVoice[l]; };
  S.unlocked = function () { return !!window.__unlocked; };
  S.speak = function (text, lang) {
    window.__spoke.push([text, lang]);
    return new Promise(function (res) { setTimeout(function () { res(window.__noVoice[lang] ? { ok: false, reason: 'no-voice' } : { ok: true }); }, window.__speakDelay); });
  };
});`;

async function open(name, tag, { stub = true } = {}) {
  const results = [];
  const check = (id, label, ok, detail) => {
    results.push({ browser: name, id, label, ok: !!ok, detail: ok ? undefined : detail });
    console.log(`[${name}] ${ok ? 'PASS' : 'FAIL'}  ${id}  ${label}${ok || detail === undefined ? '' : '  -> ' + (typeof detail === 'string' ? detail : J(detail))}`);
  };
  const profile = path.join(OUT, `${tag}-${name}-profile`);
  fs.rmSync(profile, { recursive: true, force: true });
  const b = await launch(name, profile, { extraArgs: ['--window-size=1100,1000'] });
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 1000, deviceScaleFactor: 1, mobile: false });
  if (stub) await b.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB_SRC });

  const ev = (e) => b.evaluate(e);
  const P = { b, name, results, check, ev, J, sleep, waitFor, OUT, INDEX_URL };
  P.exists = (s) => ev(`!!document.querySelector(${J(s)})`);
  P.count = (s) => ev(`document.querySelectorAll(${J(s)}).length`);
  P.text = (s) => ev(`(document.querySelector(${J(s)})||{}).textContent||''`);
  P.until = (s, ms = 8000) => waitFor(() => P.exists(s), ms);
  P.untilGone = (s, ms = 8000) => waitFor(async () => !(await P.exists(s)), ms);
  P.click = async (s) => {                  // לחיצת עכבר אמיתית (CDP)
    await ev(`document.querySelector(${J(s)}).scrollIntoView({block:'center'})`);
    await sleep(60);
    await b.clickSelector(s);
  };
  P.domClick = (s) => ev(`document.querySelector(${J(s)}).click()`);   // אירוע click ישיר (מהיר; לנהג)
  P.type = async (s, t) => {
    await ev(`(function(){var e=document.querySelector(${J(s)});e.focus();if(e.select)e.select();})()`);
    await b.send('Input.insertText', { text: t });
  };
  P.key = async (k) => {                    // לחיצת מקש אמיתית (CDP) על האלמנט הממוקד: ספרה / Enter / Backspace
    const vk = k.length === 1 ? k.toUpperCase().charCodeAt(0) : { Enter: 13, Backspace: 8 }[k];
    const code = /^[0-9]$/.test(k) ? 'Digit' + k : k;
    const text = k.length === 1 ? k : k === 'Enter' ? '\r' : undefined;
    await b.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: k, code, windowsVirtualKeyCode: vk, text });
    await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk });
  };
  P.ls = (k) => ev(`localStorage.getItem(${J(k)})`);
  P.lsJson = async (k) => JSON.parse(await P.ls(k));
  P.child = (id) => P.lsJson('learntune:child:' + id);
  P.index = () => P.lsJson('learntune:index');
  P.childId = async (nick) => (await P.index()).children.find((c) => c.nickname === nick).id;
  P.goHash = async (h) => { await ev(`location.hash = ${J(h)}`); await sleep(200); };
  P.reload = async () => {
    await ev('window.__marker = 1');
    await b.send('Page.reload');
    await waitFor(() => ev('window.__marker === undefined && document.readyState === "complete" && !!document.querySelector("#app h1, #app .run, #app .run-card")').catch(() => false), 10000);
  };
  P.open = async () => {
    await b.navigate(INDEX_URL);
    await P.until('#app h1');
  };
  P.phase = () => ev(`(function(){var e=document.querySelector('[data-phase]');return e?e.getAttribute('data-phase'):null;})()`);
  P.cur = () => ev(`(function(){var c=LT.ui.taskRunner.current();if(!c)return null;return {taskId:c.taskId,itemId:c.itemId,practice:c.practice,index:c.index,view:c.item.view,answer:c.item.answer,mustHearAll:!!c.item.mustHearAll,options:c.item.options.map(function(o){return o.id;})};})()`);
  P.errors = () => b.consoleMsgs.filter(isErr);
  P.noteErrors = () => b.consoleMsgs.filter(isErr).map((m) => m.text);

  // --- יצירת ילד דרך ה-UI האמיתי של מסך הבית ---
  P.addChildUi = async (nick, { grade = 'ד', avatar = '🐼', track = 'full' } = {}) => {
    await P.click('[data-action=add-child]');
    await P.until('.modal');
    await P.type('#child-nickname', nick);
    await P.click(`input[name=grade][value=${J(grade)}]`);
    await P.click(`input[name=avatar][value=${J(avatar)}]`);
    await P.click(`input[name=track][value=${J(track)}]`);
    await P.click('[data-action=save-child]');
    await P.untilGone('.modal');
    return P.childId(nick);
  };

  // --- מענה על פריט (לפי ה-view) ---
  P.answer = async (c, correct) => {
    const wrongId = c.options.find((o) => o !== c.answer);
    if (c.view === 'pick') {
      const id = correct ? c.answer : wrongId;
      await ev(`Array.prototype.find.call(document.querySelectorAll('.opt-btn'),function(b){return b.getAttribute('data-option-id')===${J(id)};}).click()`);
    } else if (c.view === 'pick-audio') {
      const id = correct ? c.answer : wrongId;
      await ev(`Array.prototype.forEach.call(document.querySelectorAll('.play-btn'),function(b){b.click();})`);
      await waitFor(() => ev(`Array.prototype.every.call(document.querySelectorAll('.choose-btn'),function(b){return !b.disabled;})`), 5000);
      await ev(`document.querySelector('.audio-card[data-option-id=${J(id)}] .choose-btn').click()`);
    } else if (c.view === 'digits') {
      let d = String(c.answer);
      if (!correct) d = String((Number(d[0]) % 9) + 1) + d.slice(1);
      await waitFor(() => ev(`!document.querySelector('[data-action=digit-1]').disabled`), 15000);
      for (const ch of d) await ev(`document.querySelector('[data-action=digit-${ch}]').click()`);
      await ev(`document.querySelector('[data-action=digit-confirm]').click()`);
    } else {
      throw new Error('unsupported view ' + c.view);
    }
  };

  // --- נהג: מריץ מסכי הרצה עד שהתנאי until(phase, cur) מתקיים (או עד station-end) ---
  // opts.policy(cur) → true (נכון) | false (שגוי). opts.onAudioFail: 'continue' | 'retry'. opts.until: async (phase, cur) => bool
  P.drive = async (opts = {}) => {
    const t0 = Date.now();
    for (;;) {
      if (Date.now() - t0 > 180000) throw new Error('drive timeout');
      const ph = await P.phase();
      let cur = null;
      if (ph === 'item' || ph === 'practice') cur = await P.cur();
      if (opts.until && (await opts.until(ph, cur))) return ph;
      if (ph === 'station-end') return ph;
      const key = await ev(`(function(){var e=document.querySelector('[data-phase]');return e?[e.getAttribute('data-phase'),e.getAttribute('data-item-id'),e.getAttribute('data-index'),e.getAttribute('data-practice'),e.getAttribute('data-task-id')].join('|'):'';})()`);
      switch (ph) {
        case 'station-opening': await P.domClick('[data-action=station-start]'); break;
        case 'task-opening': await P.domClick('[data-action=task-start]'); break;
        case 'practice':
          await P.answer(cur, true);
          await P.until('[data-action=practice-next]', 3000);
          await P.domClick('[data-action=practice-next]');
          break;
        case 'ready': await P.domClick('[data-action=ready-start]'); break;
        case 'item': await P.answer(cur, opts.policy ? opts.policy(cur) : true); break;
        case 'stopped': await P.domClick('[data-action=stopped-continue]'); break;
        case 'after-task': await P.domClick(opts.onAudioFail === 'retry' ? '[data-action=audio-retry]' : '[data-action=audio-continue]'); break;
        case 'childq-intro': await P.domClick('[data-action=childq-start]'); break;
        case 'childq-item': await ev(`document.querySelectorAll('.opt-face')[${opts.face == null ? 3 : opts.face}].click()`); break;
        case 'load-fail': throw new Error('load-fail screen');
        default: await sleep(50);
      }
      await waitFor(async () => {
        const k = await ev(`(function(){var e=document.querySelector('[data-phase]');return e?[e.getAttribute('data-phase'),e.getAttribute('data-item-id'),e.getAttribute('data-index'),e.getAttribute('data-practice'),e.getAttribute('data-task-id')].join('|'):'';})()`);
        return k !== key;
      }, 8000).catch(() => { /* אותו מסך (למשל retry לאותו פריט) – ממשיכים */ });
    }
  };

  P.finish = async () => {
    try { await b.close(); } catch (e) { /* closing */ }
  };
  return P;
}

// ריצה על כל הדפדפנים וסיכום. fn(P) מקבל ערכת עזר ורושם בדיקות.
async function main(tag, fn) {
  const which = process.argv[2] ? [process.argv[2]] : ['chrome', 'edge'];
  let all = [];
  for (const name of which) {
    let P = null;
    try {
      P = await open(name, tag, fn.options || {});
      await fn(P);
    } catch (e) {
      const r = { browser: name, id: 'E2E', label: 'הריצה הסתיימה בלי חריגה', ok: false, detail: e.stack || String(e) };
      console.log(`[${name}] FAIL  E2E  ${r.label}  -> ${r.detail}`);
      if (P) { P.results.push(r); try { await P.b.screenshot(path.join(OUT, `${tag}-${name}-failure.png`)); } catch (e2) { /* ignore */ } }
      else all.push(r);
    } finally {
      if (P) { await P.finish(); all = all.concat(P.results); }
    }
  }
  fs.writeFileSync(path.join(OUT, `${tag}-results.json`), JSON.stringify(all, null, 2));
  for (const name of which) {
    const r = all.filter((x) => x.browser === name);
    console.log(`\n${name}: ${r.filter((x) => x.ok).length} passed, ${r.filter((x) => !x.ok).length} failed`);
  }
  process.exit(all.some((r) => !r.ok) ? 1 : 0);
}

module.exports = { open, main, J, isErr, sleep, waitFor, OUT, ROOT };
