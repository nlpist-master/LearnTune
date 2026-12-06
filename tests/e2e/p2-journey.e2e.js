// E2E של P2-3: ילד משלים תחנות 0–6 + שאלון ילד + שאלון הורה; המפה מציגה כוכבים לתחנות שהושלמו.
// כולל סריקות נגישות/גודל כפתורים ו-0 שגיאות קונסול. Chrome ו-Edge headless מ-file://.
// הרצה מתיקיית הפרויקט:  node tests/e2e/p2-journey.e2e.js [chrome|edge]      (דורש node 24; פלט זמני: tests/feasibility/out/ או P2_OUT)
'use strict';
const path = require('path');
const { main } = require('../tools/e2e-kit');

const SCAN = `(function(){var bad=[],small=[];document.querySelectorAll('.kid button, .kid a.btn, .kid a[href]').forEach(function(b){
  if(b.offsetParent===null)return;var name=(b.getAttribute('aria-label')||b.textContent||'').trim();
  if(!name)bad.push(b.outerHTML.slice(0,90));var r=b.getBoundingClientRect();if(r.height<55.5)small.push(Math.round(r.height)+':'+name.slice(0,20));});
  return {bad:bad,small:small};})()`;

main('p2-journey', async (P) => {
  const { check, ev, J } = P;
  await P.open();
  await ev('localStorage.clear()');
  await P.reload();

  // ---------- ילד דרך מסך הבית + כניסה למפה ----------
  const id = await (async () => { await P.addChildUi('נועה'); return P.childId('נועה'); })();
  await P.click(`[data-child-id=${J(id)}] [data-action=continue]`);
  await P.until('.map-page');
  await ev('LT.ui.taskRunner.timing.encourageMs = 20');
  const map0 = await ev(`({ n: document.querySelectorAll('.station-li').length, st: Array.prototype.map.call(document.querySelectorAll('.station'), function(e){return e.getAttribute('data-status');}),
    nobi: !!document.querySelector('.nobi svg'), stars: document.querySelectorAll('[data-role=star]').length, prog: document.querySelector('[data-role=map-progress]').textContent,
    next: document.querySelectorAll('.station.is-next').length })`);
  check('P2-3', 'המפה מציגה 7 תחנות: הראשונה "מוכנה" והשאר נעולות, בלי כוכבים, עם נוֹבִּי, ותחנה אחת מסומנת כבאה', map0.n === 7 && map0.st.join() === 'available,locked,locked,locked,locked,locked,locked' && map0.nobi && map0.stars === 0 && map0.next === 1 && map0.prog.includes('0 מתוך 7'), map0);
  let scan = await ev(SCAN);
  check('P2-a11y', 'מפה: אין כפתור בלי שם נגיש, וכל הכפתורים באזור הילד ≥56px', scan.bad.length === 0 && scan.small.length === 0, scan);
  await P.b.screenshot(path.join(P.OUT, `p2-journey-${P.name}-map0.png`));

  const seen = new Set();
  const untilNever = async (ph, cur) => {   // סריקות נגישות ראשונות לכל (שלב, view); לא עוצר
    const key = ph + ':' + (cur ? cur.view : '');
    if (!seen.has(key) && ph) {
      seen.add(key);
      const s = await ev(SCAN);
      if (s.bad.length || s.small.length) check('P2-a11y', `מסך ${key}: כפתורים בלי שם או נמוכים מ-56px`, false, s);
      if (/^(item|practice):/.test(key)) await P.b.screenshot(path.join(P.OUT, `p2-journey-${P.name}-${key.replace(':', '-')}.png`));
    }
    return false;
  };

  // ---------- תחנה 0: דרך כפתור במפה (לחיצה אמיתית), בדיקת שמע + שאלון ילד ----------
  await P.click('[data-station="0"]');
  await P.until('[data-phase]');
  check('P2-3', 'תחנה 0 נפתחת במסך פתיחה עם שם התחנה', (await P.phase()) === 'station-opening' && (await P.text('h1')).includes('מתכוננים'));
  let end = await P.drive({ until: untilNever });
  let c = await P.child(id);
  check('P2-3', 'תחנה 0 הושלמה: מסך סיום, status=done, התחנה הבאה נפתחה, session נוקה', end === 'station-end' && c.assessment.stations['0'].status === 'done' && c.assessment.stations['1'].status === 'available' && c.session === null, { end, s0: c.assessment.stations['0'].status, s1: c.assessment.stations['1'].status, session: c.session });
  const q0 = c.childQ[0];
  check('P2-3', 'שאלון ילד נשמר: when=start, 8 תשובות בטווח 1–5, completedAt', c.childQ.length === 1 && q0.when === 'start' && Object.keys(q0.answers).length === 8 && Object.values(q0.answers).every((v) => v >= 1 && v <= 5) && !!q0.completedAt, c.childQ);
  check('P2-3', 'בדיקת שמע עברה → profile.audioCheck="ok"', c.profile.audioCheck === 'ok', c.profile.audioCheck);

  // ---------- תחנות 1–6: מעבר ב"לתחנה הבאה" ----------
  for (let s = 1; s <= 6; s++) {
    await P.domClick('[data-action=next-station]');
    await P.until('[data-phase=station-opening]');
    end = await P.drive({ until: untilNever });
    c = await P.child(id);
    const st = c.assessment.stations[String(s)];
    const tasks = Object.keys(st.tasks);
    check('P2-3', `תחנה ${s} הושלמה (done, כל המשימות done, session נוקה)`, end === 'station-end' && st.status === 'done' && tasks.length > 0 && tasks.every((t) => st.tasks[t].done) && c.session === null, { end, status: st.status, tasks: st.tasks });
    if (s < 6) {
      const nxt = c.assessment.stations[String(s + 1)].status;
      if (nxt !== 'available') check('P2-3', `אחרי תחנה ${s} התחנה הבאה נפתחת`, false, nxt);
    }
    if (s === 1) {
      check('P2-7', 'ילד עם ציון אותיות גבוה → profile.foundations=false', c.profile.foundations === false, c.profile.foundations);
    }
  }

  // ---------- רשומות התשובה ----------
  const SPEC = await ev(`(function(){var o={};Object.keys(LT.items.SPEC).forEach(function(k){o[k]=LT.items.SPEC[k].n;});return o;})()`);
  const byTask = {};
  c.assessment.responses.forEach((r) => { (byTask[r.taskId] = byTask[r.taskId] || []).push(r); });
  const countsOk = Object.keys(SPEC).every((t) => (byTask[t] || []).length === SPEC[t]);
  check('P2-3', 'מספר התשובות לכל משימה = מספר הפריטים המתוכנן (בלי תרגול, בלי כפילויות)', countsOk, Object.keys(SPEC).map((t) => t + ':' + (byTask[t] || []).length + '/' + SPEC[t]));
  const allKeys = c.assessment.responses.every((r) => ['taskId', 'itemId', 'choice', 'correct', 'rtMs', 'dontKnow', 'rapid', 'ts', 'score', 'pos', 'set'].every((k) => k in r) && r.set === 'main' && typeof r.rtMs === 'number' && r.rtMs >= 0);
  check('P2-3', 'כל רשומת תשובה כוללת את שדות החוזה (§2.2), set=main ו-rtMs מספרי', allKeys, c.assessment.responses.find((r) => !('rtMs' in r)));
  const dupes = c.assessment.responses.length - new Set(c.assessment.responses.map((r) => r.itemId)).size;
  check('P2-3', 'אין itemId כפול בכל התשובות', dupes === 0, dupes);
  const memIds = (byTask['MEM-DIGIT'] || []).map((r) => r.itemId);
  check('P2-3', 'MEM-DIGIT בקול עברי (stub): מזהי הפריטים מציינים mode=he', memIds.length > 0 && memIds.every((x) => x.indexOf('MEM-DIGIT:he-') === 0), memIds.slice(0, 3));
  check('P2-3', 'דגל mem-mode:he נשמר בתחנה 6', c.assessment.stations['6'].flags.indexOf('mem-mode:he') >= 0, c.assessment.stations['6'].flags);

  // ---------- המפה: 7 כוכבים ----------
  await P.click('[data-action=to-map]');
  await P.until('.map-page');
  const mapEnd = await ev(`({ stars: document.querySelectorAll('[data-role=star]').length, done: document.querySelectorAll('.station[data-status=done]').length,
    prog: document.querySelector('[data-role=map-progress]').textContent, text: document.querySelector('[data-role=nobi-text]').textContent, next: document.querySelectorAll('.station.is-next').length })`);
  check('P2-3', 'המפה בסוף: 7 כוכבים, 7 תחנות הושלמו, אין תחנה "באה", והודעת סיום', mapEnd.stars === 7 && mapEnd.done === 7 && mapEnd.next === 0 && mapEnd.prog.includes('7 מתוך 7') && mapEnd.text.includes('סיימת'), mapEnd);
  await P.b.screenshot(path.join(P.OUT, `p2-journey-${P.name}-map-done.png`));

  // ---------- שאלון הורה (מסך הבית → טופס → שמירה) ----------
  await P.click('[data-action=back-home]');
  await P.until('.child-card');
  const cardText = await P.text('.child-progress-text');
  check('P2-3', 'כרטיס הילד במסך הבית: "7 מתוך 7 תחנות הושלמו"', cardText.includes('7 מתוך 7'), cardText);
  await P.click('[data-action=parent-q]');
  await P.until('.parent-q');
  const nFields = await P.count('.q-item');
  check('P2-3', 'טופס שאלון הורה מציג את 15 השאלות', nFields === 15, nFields);
  await P.type('#q-weeklyHours', '99');
  await P.click('[data-action=parentq-save]');
  const errTxt = await P.text('.q-item[data-qid=weeklyHours] .form-error');
  check('P2-3', 'ערך מחוץ לטווח (99 שעות) → הודעת שגיאה ובלי שמירה', errTxt.includes('ערך בין') && (await P.child(id)).parentQ === null, errTxt);
  await P.type('#q-weeklyHours', '3');
  await P.click('.q-item[data-qid=startGrade] input[type=radio]');
  await P.type('#q-homeLanguages', 'עברית');
  await P.click('[data-action=parentq-save]');
  await P.until('[data-action=to-map]');
  c = await P.child(id);
  const pq = c.parentQ;
  check('P2-3', 'שאלון הורה נשמר: 15 מפתחות, מספר/בחירה/טקסט נשמרו, השאר null, completedAt', !!pq && pq.completedAt > 0 && Object.keys(pq.answers).length === 15 && pq.answers.weeklyHours === 3 && pq.answers.startGrade === 'g1' && pq.answers.homeLanguages === 'עברית' && pq.answers.concern === null, pq);
  check('P2-5', 'ילד אחד בלבד בנתונים, וה-session נקי אחרי המסע', (await P.index()).children.length === 1 && c.session === null);

  const errs = P.errors();
  check('P2-3', '0 שגיאות קונסול לאורך כל המסע', errs.length === 0, errs);
});
