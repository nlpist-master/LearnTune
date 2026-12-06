// E2E של P2-4…P2-7 ושל מצבי קצה: הפסקה וחזרה לאותו פריט, בידוד בין ילדים, בלי משוב נכון/שגוי במדידה,
// נעילת pick-audio עד שכל ההשמעות הושמעו, מסלול יסודות, כשל בדיקת שמע, אין קול, MEM חזותי, והשמעה אמיתית.
// Chrome ו-Edge headless מ-file://. הרצה מתיקיית הפרויקט:  node tests/e2e/p2-behavior.e2e.js [chrome|edge]
'use strict';
const { main, open, sleep, waitFor } = require('../tools/e2e-kit');

main('p2-behavior', async (P) => {
  const { check, ev, J } = P;
  await P.open();
  await ev('localStorage.clear()');
  await P.reload();

  // ---------- עזרים ----------
  const mk = (nick) => ev(`LT.storage.createChild({nickname:${J(nick)},grade:'ד',avatar:'🐼',track:'full'}).id`);
  const mutate = (id, body) => ev(`(function(){var c=LT.storage.loadChild(${J(id)}).child;${body};LT.storage.saveChild(c);})()`);
  const setStations = (id, doneUpTo) => mutate(id, `for(var i=0;i<=${doneUpTo};i++){c.assessment.stations[String(i)].status='done';}c.assessment.stations[String(${doneUpTo}+1)].status='available'`);
  const toMap = async (id) => { await P.goHash(`#/child/${id}/map`); await P.until('.map-page'); };
  const startStation = async (id, sid) => { await toMap(id); await P.domClick(`[data-station="${sid}"]`); await P.until('[data-phase]'); };
  const snapItem = () => ev(`(function(){var r=document.querySelector('.run');var o=Array.prototype.map.call(document.querySelectorAll('.opt-btn,.audio-card'),function(e){return e.getAttribute('data-option-id');});
    var p=document.querySelector('[data-role=prompt]');var s=document.querySelector('[data-role=stimulus]');
    return {id:r.getAttribute('data-item-id'),index:r.getAttribute('data-index'),practice:r.getAttribute('data-practice'),options:o,prompt:p?p.textContent:'',stim:s?s.textContent:''};})()`);
  const respCount = async (id, taskId) => (await P.child(id)).assessment.responses.filter((r) => !taskId || r.taskId === taskId).length;
  const untilItem = (taskId, index) => async (ph, cur) => ph === 'item' && cur.taskId === taskId && cur.index === index;
  const doStation0 = async (id) => { await startStation(id, '0'); await ev('LT.ui.taskRunner.timing.encourageMs = 20'); await P.drive(); };
  const BAD_CLASSES = '.is-answer, .fb-good, .fb-soft';

  // =============== P2-4: הפסקה וחזרה לאותו פריט ===============
  const R1 = await mk('רונית');
  await doStation0(R1);
  await toMap(R1);
  await P.domClick('[data-station="1"]');
  await P.until('[data-phase]');
  await ev('LT.ui.taskRunner.timing.encourageMs = 20');
  await P.drive({ until: untilItem('LET-NAME', 3) });
  const before = await snapItem();
  await P.click('[data-action=pause]');
  await P.until('.map-page');
  let c = await P.child(R1);
  check('P2-4', 'הפסקה באמצע משימה: חוזרים למפה, ו-session נשמר (itemIndex=3, step=0, תחנה 1)', c.session && c.session.kind === 'station' && c.session.ref === '1' && c.session.step === 0 && c.session.itemIndex === 3 && (await respCount(R1, 'LET-NAME')) === 3 && c.assessment.stations['1'].tasks['LET-NAME'].administered === 3, c.session);
  const btn = await ev(`(function(){var b=document.querySelector('[data-station="1"]');return {status:b.getAttribute('data-status'),go:b.querySelector('.station-go').textContent};})()`);
  check('P2-4', 'במפה התחנה מסומנת "באמצע" עם כפתור "ממשיכים"', btn.status === 'in-progress' && btn.go === 'ממשיכים', btn);
  await P.domClick('[data-station="1"]');
  await P.until('[data-phase=task-opening]');
  const resumeNote = await P.text('.run-card');
  await P.domClick('[data-action=task-start]');
  await P.until('[data-phase=item]');
  const after = await snapItem();
  check('P2-4', 'חזרה: מסך הפתיחה מוצג שוב, והפריט הבא הוא אותו פריט (id, תוכן, סדר אפשרויות) ובלי תרגול', resumeNote.includes('ממשיכים מאותו מקום') && after.id === before.id && after.index === '3' && after.practice === '0' && JSON.stringify(after.options) === JSON.stringify(before.options) && after.prompt === before.prompt && after.stim === before.stim, { before, after });
  // רענון דפדפן באמצע פריט (כמו סגירה ופתיחה): אותו פריט שוב
  await P.reload();
  await ev('LT.ui.taskRunner.timing.encourageMs = 20');
  await P.until('[data-phase=task-opening]');
  await P.domClick('[data-action=task-start]');
  await P.until('[data-phase=item]');
  const afterReload = await snapItem();
  check('P2-4', 'רענון באמצע פריט: ממשיכים באותו פריט ובאותו סדר אפשרויות; עדיין 3 תשובות שמורות', afterReload.id === before.id && JSON.stringify(afterReload.options) === JSON.stringify(before.options) && (await respCount(R1, 'LET-NAME')) === 3, { before, afterReload });
  // הפסקה באמצע pick-audio (תחנה 2): אותו פריט
  await P.drive({ until: async (ph) => ph === 'station-end' });
  await P.domClick('[data-action=next-station]');
  await P.until('[data-phase=station-opening]');
  await P.drive({ until: untilItem('PA-FIRST', 2) });
  const paBefore = await snapItem();
  await P.domClick('[data-action=pause]');
  await P.until('.map-page');
  await P.domClick('[data-station="2"]');
  await P.until('[data-phase=task-opening]');
  await P.domClick('[data-action=task-start]');
  await P.until('[data-phase=item]');
  const paAfter = await snapItem();
  check('P2-4', 'הפסקה וחזרה ב-pick-audio: אותו פריט ואותו סדר אפשרויות', paAfter.id === paBefore.id && JSON.stringify(paAfter.options) === JSON.stringify(paBefore.options) && paAfter.index === '2', { paBefore, paAfter });
  // הפסקה בזמן תרגול: itemIndex נשאר 0, ובחזרה התרגול מוצג שוב
  await P.domClick('[data-action=pause]');
  await P.until('.map-page');
  const R2 = await mk('תרגול');
  await doStation0(R2);
  await toMap(R2);
  await P.domClick('[data-station="1"]');
  await P.until('[data-phase]');
  await P.drive({ until: async (ph) => ph === 'practice' });
  await P.domClick('[data-action=pause]');
  await P.until('.map-page');
  c = await P.child(R2);
  check('P2-4', 'הפסקה בזמן תרגול: itemIndex=0 ואין תשובות מדידה', c.session.itemIndex === 0 && (await respCount(R2, 'LET-NAME')) === 0, c.session);
  await P.domClick('[data-station="1"]');
  await P.until('[data-phase]');
  await P.drive({ until: async (ph) => ph === 'task-opening' });     // (אין עדיין תשובות: מוצג גם מסך פתיחת התחנה)
  await P.domClick('[data-action=task-start]');
  await P.until('[data-phase]');
  check('P2-4', 'חזרה אחרי הפסקה בזמן תרגול: התרגול מוצג שוב', (await P.phase()) === 'practice');

  // =============== P2-5: שני ילדים, בלי זליגת תשובות ===============
  const A = await mk('אלה');
  const B = await mk('בן');
  await doStation0(A);                       // A: תחנה 0 מלאה
  await startStation(B, '0');
  await P.drive({ until: async (ph, cur) => ph === 'item' && cur.index === 1 });   // B: פריט מדידה ראשון נענה
  await P.domClick('[data-action=pause]');
  await P.until('.map-page');
  const rawB0 = await P.ls('learntune:child:' + B);
  await startStation(A, '1');
  await P.drive({ until: untilItem('LET-NAME', 2) });
  await P.domClick('[data-action=pause]');
  await P.until('.map-page');
  const rawB1 = await P.ls('learntune:child:' + B);
  const rawA1 = await P.ls('learntune:child:' + A);
  check('P2-5', 'פעילות של ילד א לא שינתה את הנתונים של ילד ב (המחרוזת השמורה זהה בתו)', rawB0 === rawB1);
  await startStation(B, '0');
  await P.drive({ until: async (ph) => ph === 'station-end' });
  const rawA2 = await P.ls('learntune:child:' + A);
  check('P2-5', 'השלמת תחנה 0 של ילד ב לא שינתה את הנתונים של ילד א', rawA1 === rawA2);
  const cA = await P.child(A), cB = await P.child(B);
  const tasksOf = (ch) => ch.assessment.responses.map((r) => r.taskId + ':' + r.itemId);
  check('P2-5', 'התשובות של כל ילד נשארו אצלו: א = 2 בדיקת שמע + 2 LET-NAME; ב = 2 בדיקת שמע בלבד', cA.assessment.responses.length === 4 && cB.assessment.responses.length === 2 && cB.assessment.responses.every((r) => r.taskId === 'AUDIO-CHECK'), { a: tasksOf(cA), b: tasksOf(cB) });
  check('P2-5', 'לכל ילד seed משלו, ושאלון הילד של כל אחד נשמר אצלו (1 לכל ילד)', cA.assessment.stations['1'].seed !== cB.assessment.stations['1'].seed && cB.childQ.length === 1 && cA.childQ.length === 1, [cA.assessment.stations['1'].seed, cB.assessment.stations['1'].seed]);
  await toMap(B);
  const starsB = await P.count('[data-role=star]');
  await toMap(A);
  const starsA = await P.count('[data-role=star]');
  check('P2-5', 'המפות נפרדות: לכל ילד כוכב אחד (תחנה 0) ושתיהן מציגות את שם הילד הנכון', starsA === 1 && starsB === 1 && (await P.text('h1')).includes('אלה'), { starsA, starsB });
  const keys = JSON.parse(await ev('JSON.stringify(Object.keys(localStorage).sort())'));
  check('P2-5', 'ב-localStorage: אינדקס + מפתח נפרד לכל ילד + עותק :bak לכל אחד', [A, B].every((x) => keys.includes('learntune:child:' + x) && keys.includes('learntune:child:' + x + ':bak')), keys);

  // =============== P2-6: בלי משוב נכון/שגוי במדידה; תרגול כן; נעילת pick-audio ===============
  const C6 = await mk('דנה');
  await doStation0(C6);
  await startStation(C6, '1');
  await ev('LT.ui.taskRunner.timing.encourageMs = 600');
  await P.drive({ until: async (ph) => ph === 'practice' });
  const before6 = await respCount(C6);
  const pc = await P.cur();
  await P.answer(pc, false);
  await P.until('[data-action=practice-next]');
  const pr = await ev(`({ fb: document.querySelector('[data-role=feedback]').textContent, answerMark: document.querySelectorAll('.is-answer').length })`);
  check('P2-6', 'בתרגול יש משוב עדין והתשובה שחיפשנו מסומנת', pr.answerMark === 1 && pr.fb.includes('כמעט'), pr);
  await P.drive({ until: async (ph, cur) => ph === 'item' && cur.index === 0 });
  check('P2-6', 'פריטי תרגול לא נשמרו כתשובות', (await respCount(C6)) === before6, [before6, await respCount(C6)]);
  const feedbackOf = async (correct) => {
    const cur = await P.cur();
    await P.answer(cur, correct);
    return ev(`({ fb: document.querySelector('[data-role=feedback]').textContent, bad: document.querySelectorAll(${J(BAD_CLASSES)}).length,
      chosen: document.querySelectorAll('.is-chosen').length, marks: (document.querySelector('.run-card').textContent.match(/[✓✗✔✘]/g) || []).length, disabled: Array.prototype.every.call(document.querySelectorAll('.opt-btn'), function(b){return b.disabled;}) })`);
  };
  const fWrong = await feedbackOf(false);
  await P.drive({ until: async (ph, cur) => ph === 'item' && cur.index === 1 });
  const fRight = await feedbackOf(true);
  check('P2-6', 'במדידה: אחרי תשובה שגויה ואחרי נכונה מוצג אותו עידוד ניטרלי בלבד ("תודה! ממשיכים")', fWrong.fb === 'תודה! ממשיכים' && fRight.fb === fWrong.fb, { fWrong, fRight });
  check('P2-6', 'במדידה אין שום סימון נכון/שגוי (בלי is-answer/fb-good/fb-soft/סימוני ✓), רק בחירה ניטרלית, והכפתורים ננעלים', fWrong.bad === 0 && fRight.bad === 0 && fWrong.marks === 0 && fRight.marks === 0 && fWrong.chosen === 1 && fRight.chosen === 1 && fWrong.disabled && fRight.disabled, { fWrong, fRight });
  await ev('LT.ui.taskRunner.timing.encourageMs = 20');

  // נעילת pick-audio (תחנה 2): הכפתורים נעולים עד שכל האפשרויות הושמעו; rtMs נמדד מרגע הפתיחה
  await P.drive({ until: async (ph) => ph === 'station-end' });
  await P.domClick('[data-action=next-station]');
  await P.until('[data-phase=station-opening]');
  await ev('window.__speakDelay = 150');
  await P.drive({ until: async (ph, cur) => ph === 'item' && cur.view === 'pick-audio' && cur.index === 0 });
  const t0 = Date.now();
  const lockInfo = () => ev(`({ choose: Array.prototype.map.call(document.querySelectorAll('.choose-btn'), function(b){return b.disabled;}), dk: document.querySelector('.dk-btn').disabled,
    heard: document.querySelectorAll('.audio-card.is-heard').length, hint: document.querySelector('[data-role=lock-hint]').textContent })`);
  const li0 = await lockInfo();
  const resBefore = await respCount(C6);
  await ev(`document.querySelectorAll('.choose-btn')[0].click(); document.querySelector('.dk-btn').click();`);
  await sleep(100);
  check('P2-6', 'pick-audio: לפני השמעה כל כפתורי הבחירה ו"לא יודע/ת" נעולים, עם הסבר, ולחיצה עליהם לא עונה', li0.choose.length === 3 && li0.choose.every(Boolean) && li0.dk === true && li0.hint.includes('מקשיבים') && (await respCount(C6)) === resBefore, { li0 });
  const spokeAuto = await ev('window.__spoke.length');
  const itemInfo = await ev(`(function(){var it=LT.ui.taskRunner.current().item;return {prompt:it.prompt.speak[0].text,opts:it.options.map(function(o){return o.speak.text;})};})()`);
  const spokeFirst = await ev('window.__spoke.slice(-1)[0][0]');
  check('P2-6', 'פתיחת הפריט משמיעה אוטומטית את מילת ההוראה (אחרי לחיצה קודמת בדף)', spokeFirst === itemInfo.prompt, { spokeAuto, itemInfo });
  await ev(`document.querySelectorAll('.play-btn')[0].click()`);
  await sleep(350);
  const li1 = await lockInfo();
  await ev(`document.querySelectorAll('.play-btn')[1].click()`);
  await sleep(350);
  const li2 = await lockInfo();
  check('P2-6', 'pick-audio: אחרי שמיעת 1 ואז 2 מתוך 3 הבחירה עדיין נעולה', li1.heard === 1 && li1.choose.every(Boolean) && li2.heard === 2 && li2.choose.every(Boolean), { li1, li2 });
  await sleep(700);                                  // זמן "לפני הפתיחה" שלא אמור להיכנס ל-rtMs
  await ev(`document.querySelectorAll('.play-btn')[2].click()`);
  await waitFor(() => ev(`Array.prototype.every.call(document.querySelectorAll('.choose-btn'), function(b){return !b.disabled;})`), 3000, 20);
  const li3 = await lockInfo();
  const heardStyle = await ev(`(function(){var probe=document.createElement('i');probe.style.color='var(--kid-good-line)';document.body.appendChild(probe);var good=getComputedStyle(probe).color;probe.remove();
    var card=document.querySelector('.audio-card.is-heard'),mark=card.querySelector('.heard-mark'),gs=getComputedStyle(card);
    return {good:good,cardBorder:gs.borderTopColor,cardShadow:gs.boxShadow,markColor:getComputedStyle(mark).color,markText:mark.textContent,after:getComputedStyle(card,'::after').content};})()`);
  check('P2-L3', 'pick-audio: סימון "הושמע" ניטרלי (לא בצבע "התשובה הנכונה" של התרגול, בלי ✓)', heardStyle.cardBorder !== heardStyle.good && heardStyle.markColor !== heardStyle.good && heardStyle.markText !== '✓' && !/✓/.test(heardStyle.after), heardStyle);
  const unlockAt = Date.now();
  const heardSpoken = await ev(`window.__spoke.slice(-3).map(function(s){return s[0];})`);
  await ev(`document.querySelectorAll('.choose-btn')[1].click()`);
  await sleep(150);
  const lastResp = (await P.child(C6)).assessment.responses.slice(-1)[0];
  check('P2-6', 'pick-audio: אחרי ששלוש האפשרויות הושמעו הכפתורים נפתחים (ו"לא יודע/ת" גם)', li3.heard === 3 && li3.choose.every((x) => !x) && li3.dk === false && heardSpoken.slice().sort().join() === itemInfo.opts.slice().sort().join(), { li3, heardSpoken, opts: itemInfo.opts });
  check('P2-6', 'rtMs נמדד מרגע שהתשובות נפתחו: הילד המתין >1.2 שנ׳ לפני הפתיחה אך rtMs קטן מ-600', unlockAt - t0 > 1200 && lastResp.taskId === 'PA-FIRST' && lastResp.rtMs < 600, { rtMs: lastResp.rtMs, elapsed: unlockAt - t0 });

  // השמעה אוטומטית רק אחרי לחיצה ראשונה בדף: כש-unlocked()=false לא מושמע דבר בפתיחת פריט
  await waitFor(() => ev(`document.querySelector('.run').getAttribute('data-index') === '1'`), 5000, 20);
  await ev('window.__unlocked = false');
  const spokeBeforeNext = await ev('window.__spoke.length');
  await ev(`document.querySelectorAll('.play-btn').forEach(function(b){b.click();})`);   // ההשמעה בכפתור מתבצעת ע"י ה-stub (הלחיצה היא "המחווה")
  await waitFor(() => ev(`Array.prototype.every.call(document.querySelectorAll('.choose-btn'), function(b){return !b.disabled;})`), 3000, 20);
  await ev(`document.querySelectorAll('.choose-btn')[0].click()`);
  await waitFor(() => ev(`document.querySelector('.run').getAttribute('data-index') === '2'`), 5000, 20);
  await sleep(300);
  const spokeAfterOpen = await ev('window.__spoke.length');
  check('P2-6', 'כש-LT.speech.unlocked()=false פתיחת פריט לא משמיעה אוטומטית (רק 3 השמעות מלחיצות מפורשות)', spokeAfterOpen - spokeBeforeNext === 3, { spokeBeforeNext, spokeAfterOpen });
  await ev('window.__unlocked = true; window.__speakDelay = 0');

  // =============== P2-7: מסלול יסודות ===============
  const F = await mk('פלג');
  await doStation0(F);
  await startStation(F, '1');
  await P.drive({ policy: () => false });          // כל התשובות באותיות שגויות: כלל העצירה אחרי 4
  let cf = await P.child(F);
  const t1 = cf.assessment.stations['1'].tasks;
  check('P2-7', 'כלל עצירה: 4 טעויות רצופות מסיימות משימה אחרי 4 פריטים (stopped=true) בכל משימות האותיות', ['LET-NAME', 'LET-CASE', 'LET-SOUND'].every((t) => t1[t] && t1[t].administered === 4 && t1[t].stopped === true && t1[t].done === true), t1);
  check('P2-7', 'שער אותיות: ציון נמוך ב-LET → profile.foundations=true', cf.profile.foundations === true, cf.profile.foundations);
  for (const sid of ['2', '3']) {
    await P.domClick('[data-action=next-station]');
    await P.until('[data-phase=station-opening]');
    await P.drive();
  }
  await P.domClick('[data-action=next-station]');
  await P.until('[data-phase=station-opening]');
  await P.drive();
  cf = await P.child(F);
  const s4 = cf.assessment.stations['4'];
  const dec = cf.assessment.responses.filter((r) => r.taskId === 'DEC-WORD');
  check('P2-7', 'מסלול יסודות: תחנה 4 כוללת רק DEC-WORD עם 8 פריטים (בלי DEC-SIGHT ובלי SPL-REC)', JSON.stringify(Object.keys(s4.tasks)) === '["DEC-WORD"]' && s4.tasks['DEC-WORD'].planned === 8 && s4.tasks['DEC-WORD'].administered === 8 && dec.length === 8 && !cf.assessment.responses.some((r) => r.taskId === 'SPL-REC' || r.taskId === 'DEC-SIGHT') && s4.status === 'done', { tasks: s4.tasks, dec: dec.length });

  // =============== בדיקת שמע: כישלון → מסך עזרה → ניסיון חוזר ===============
  const G = await mk('גלית');
  await startStation(G, '0');
  await P.drive({ policy: () => false, until: async (ph) => ph === 'after-task' });
  cf = await P.child(G);
  const help = await ev(`({ steps: document.querySelectorAll('.help-list li').length, retry: !!document.querySelector('[data-action=audio-retry]'), go: !!document.querySelector('[data-action=audio-continue]'), voices: !!document.querySelector('[data-action=go-voice]') })`);
  check('P2-3', 'בדיקת שמע שנכשלה: מסך עזרה (3 הצעות + ניסיון חוזר + המשך + הגדרות קול), audioCheck="fail" ודגל tech-issue', help.steps === 3 && help.retry && help.go && help.voices && cf.profile.audioCheck === 'fail' && cf.assessment.stations['0'].flags.indexOf('tech-issue') >= 0, { help, a: cf.profile.audioCheck });
  await P.domClick('[data-action=audio-retry]');
  await P.drive({ until: async (ph) => ph === 'childq-intro' });
  cf = await P.child(G);
  check('P2-3', 'ניסיון חוזר מוצלח → audioCheck="ok"', cf.profile.audioCheck === 'ok', cf.profile.audioCheck);
  check('P2-L2', 'ניסיון חוזר בבדיקת שמע מחליף את תשובות הניסיון הקודם: בדיוק 2 תשובות AUDIO-CHECK (בלי itemId כפולים), ונשאר רישום ביומן', (() => {
    const r = cf.assessment.responses.filter((x) => x.taskId === 'AUDIO-CHECK');
    return r.length === 2 && new Set(r.map((x) => x.itemId)).size === 2 && r.every((x) => x.correct === true) && cf.log.some((l) => /retry AUDIO-CHECK: replaced 2 responses \(0 correct\)/.test(l.msg));
  })(), { n: cf.assessment.responses.filter((x) => x.taskId === 'AUDIO-CHECK').length, log: cf.log });
  // N1: אחרי ניסיון חוזר מוצלח הדגל tech-issue של תחנה 0 מוסר, ולכן פרופיל עם תשובות LET מלאות לא מקבל tech-issue / ביטחון נמוך.
  // הביקורת (control): אותו ילד עם הדגל מוחזר ידנית מקבל tech-issue + low, כלומר הבדיקה אכן מבחינה.
  const n1 = await ev(`(function(){ var c = ${JSON.stringify(cf)}, S = LT.items.SPEC, rs = [];
    Object.keys(S).filter(function(t){ return S[t].domain === 'LET'; }).forEach(function(t){ for (var i = 0; i < S[t].n; i++) rs.push({ taskId: t, itemId: t + ':t' + i, choice: 'a', correct: i % 5 !== 0, rtMs: 2000, dontKnow: false, rapid: false, ts: 1, pos: i % 3, set: 'main' }); });
    c.assessment.responses = c.assessment.responses.concat(rs);
    var a = LT.assessment.profile(c).domains.LET;
    c.assessment.stations['0'].flags = ['tech-issue'];
    var b = LT.assessment.profile(c).domains.LET;
    return { n: rs.length, after: { confidence: a.confidence, flags: a.flags }, control: { confidence: b.confidence, flags: b.flags } }; })()`);
  check('P2-N1', 'בדיקת שמע שנכשלה ואז הצליחה בניסיון חוזר: בתחנה 0 אין tech-issue (נשמר), ופרופיל LET עם תשובות מלאות בלי tech-issue וברמת ביטחון "בינונית" (ובביקורת עם הדגל: low + tech-issue)', cf.assessment.stations['0'].flags.indexOf('tech-issue') < 0 && n1.n > 0 && n1.after.flags.indexOf('tech-issue') < 0 && n1.after.confidence === 'medium' && n1.control.flags.indexOf('tech-issue') >= 0 && n1.control.confidence === 'low', { flags: cf.assessment.stations['0'].flags, n1 });

  // שאלון ילד: הפסקה באמצע וחזרה לאותה שאלה, התשובות נשמרו
  await P.drive({ until: async (ph) => ph === 'childq-item' && (await ev(`document.querySelector('.run').getAttribute('data-index')`)) === '3' });
  const qBefore = await ev(`document.querySelector('.run').getAttribute('data-item-id')`);
  await P.domClick('[data-action=pause]');
  await P.until('.map-page');
  cf = await P.child(G);
  check('P2-4', 'הפסקה בשאלון ילד: session מסוג childQ עם itemIndex=3 ו-3 תשובות חלקיות; תחנה 0 עדיין "באמצע"', cf.session.kind === 'childQ' && cf.session.itemIndex === 3 && Object.keys(cf.session.partial.answers).length === 3 && cf.assessment.stations['0'].status === 'in-progress' && cf.childQ.length === 0, cf.session);
  await P.domClick('[data-station="0"]');
  await P.until('[data-phase=childq-intro]');
  await P.domClick('[data-action=childq-start]');
  await P.until('[data-phase=childq-item]');
  const qAfter = await ev(`document.querySelector('.run').getAttribute('data-item-id')`);
  check('P2-4', 'חזרה לשאלון הילד ממשיכה באותה שאלה', qAfter === qBefore, [qBefore, qAfter]);
  await P.drive();
  cf = await P.child(G);
  check('P2-3', 'שאלון הילד הושלם אחרי חזרה: 8 תשובות, התחנה הושלמה, session נוקה', cf.childQ.length === 1 && Object.keys(cf.childQ[0].answers).length === 8 && cf.assessment.stations['0'].status === 'done' && cf.session === null, cf.childQ);

  // =============== אין קול באנגלית: מסך "צריך קול" ===============
  const H = await mk('חן');
  await setStations(H, 0);
  await ev(`window.__noVoice = { en: true }`);
  await startStation(H, '1');
  await P.domClick('[data-action=station-start]');
  await P.until('[data-phase=task-opening]');
  const un = await ev(`({ notice: !!document.querySelector('[data-role=unavailable]'), start: !!document.querySelector('[data-action=task-start]'), link: !!document.querySelector('[data-action=go-voice]'), text: (document.querySelector('[data-role=unavailable]')||{}).textContent||'' })`);
  check('P2-3', 'אין קול באנגלית: משימת שמע מסומנת "לא זמינה" עם הדרכה וקישור להגדרות קול, בלי כפתור התחלה', un.notice && !un.start && un.link && un.text.includes('קול'), un);
  await ev(`window.__noVoice = {}`);

  // =============== MEM-DIGIT חזותי כשאין קול כלל ===============
  const M = await mk('מיה');
  await setStations(M, 5);
  await ev(`window.__noVoice = { en: true, he: true }`);
  await startStation(M, '6');
  await P.domClick('[data-action=station-start]');
  await P.until('[data-phase=task-opening]');
  const noNotice = !(await P.exists('[data-role=unavailable]'));
  await P.domClick('[data-action=task-start]');
  await P.until('[data-phase=practice]');
  const vis = await ev(`({ digits: !!document.querySelector('.stim-digits'), locked: document.querySelector('[data-action=digit-1]').disabled })`);
  await waitFor(() => ev(`!document.querySelector('[data-action=digit-1]').disabled`), 8000);
  const vis2 = await ev(`({ digits: !!document.querySelector('.stim-digits') })`);
  await P.domClick('[data-action=pause]');
  await P.until('.map-page');
  cf = await P.child(M);
  check('P2-3', 'בלי קול כלל: MEM-DIGIT במצב חזותי (בלי "צריך קול"), הספרות מוצגות ואז נעלמות והלוח נפתח, והמצב נשמר כדגל', noNotice && vis.digits && vis.locked && !vis2.digits && cf.assessment.stations['6'].flags.indexOf('mem-mode:visual') >= 0, { noNotice, vis, vis2, flags: cf.assessment.stations['6'].flags });
  await ev(`window.__noVoice = {}`);

  // =============== ביקורת P2 H1: מאזין מקלדת של MEM-DIGIT לא שורד ניווט (Back) ===============
  const Z = await mk('זיו');
  await setStations(Z, 5);
  await startStation(Z, '6');
  await ev('LT.ui.taskRunner.timing.encourageMs = 20');
  await P.drive({ until: async (ph, cur) => ph === 'item' && cur.taskId === 'MEM-DIGIT' });
  await waitFor(() => ev(`!document.querySelector('[data-action=digit-1]').disabled`), 15000);
  const zBefore = await P.child(Z);
  const zResp = zBefore.assessment.responses.length;
  await ev(`document.activeElement && document.activeElement.blur()`);
  await P.key('1'); await P.key('2');
  const typedSlots = await ev(`Array.prototype.map.call(document.querySelectorAll('.digit-slot'),function(s){return s.textContent;}).join('')`);
  await ev(`history.back()`);
  await P.until('.map-page');
  await ev(`document.activeElement && document.activeElement.blur()`);
  await P.key('Enter'); await P.key('5'); await P.key('Backspace');
  await sleep(300);
  let zc = await P.child(Z);
  check('P2-H1', 'ספרות הוקשו במסך MEM-DIGIT (12), Back למפה, ואז Enter/ספרות/Backspace במפה: אין תשובת MEM חדשה ואין דריסה', typedSlots.startsWith('12') && zc.assessment.responses.length === zResp, { typedSlots, before: zResp, after: zc.assessment.responses.length });
  await P.goHash(`#/child/${Z}/parentq`);
  await P.until('.parent-q');
  await ev(`document.querySelector('#q-weeklyHours').focus()`);
  await P.key('3');
  const numVal = await ev(`document.querySelector('#q-weeklyHours').value`);
  check('P2-H1', 'אחרי Back ממסך MEM-DIGIT אפשר להקליד ספרות בשדה מספר בשאלון הורה (המאזין הישן לא בולע אותן)', numVal === '3', numVal);
  await P.click('[data-action=parentq-save]');
  await P.until('[data-action=to-map]');
  await ev(`document.activeElement && document.activeElement.blur()`);
  await P.key('Enter'); await P.key('7');
  await sleep(300);
  zc = await P.child(Z);
  check('P2-H1', 'שאלון הורה נשמר ואינו נדרס אחרי Enter/ספרה (parentQ קיים, weeklyHours=3, אין תשובות MEM חדשות)', !!zc.parentQ && zc.parentQ.answers.weeklyHours === 3 && zc.assessment.responses.length === zResp, { pq: zc.parentQ && zc.parentQ.answers.weeklyHours, n: zc.assessment.responses.length, zResp });
  // אותו דבר דרך router.go (ניווט מתוכנת, לא Back)
  await toMap(Z);
  await P.domClick('[data-station="6"]');
  await P.until('[data-phase]');
  await P.drive({ until: async (ph, cur) => ph === 'item' && cur.taskId === 'MEM-DIGIT' || ph === 'station-end' });
  if ((await P.phase()) === 'item') {
    await waitFor(() => ev(`!document.querySelector('[data-action=digit-1]').disabled`), 15000);
    const n0 = (await P.child(Z)).assessment.responses.length;
    await P.key('4');
    await ev(`LT.router.go('#/')`);
    await P.until('.child-card');
    await ev(`document.activeElement && document.activeElement.blur()`);
    await P.key('Enter');
    await sleep(300);
    check('P2-H1', 'ניווט מתוכנת (router.go) מפריט MEM-DIGIT: Enter במסך הבית לא שומר תשובה', (await P.child(Z)).assessment.responses.length === n0, n0);
  }

  // =============== ביקורת P2 M1/M2/L1/L6: session פגום, מצביע מעבר לסוף, הפניה בלי מלכודת Back, מפה לא עקבית ===============
  const rawSession = (id, sess) => ev(`(function(){var k='learntune:child:'+${J(id)};var o=JSON.parse(localStorage.getItem(k));o.session=${JSON.stringify(sess)};localStorage.setItem(k,JSON.stringify(o));})()`);
  const Y = await mk('יעל');
  await rawSession(Y, { kind: 'station', ref: '0', seed: 5, startedAt: 1 });
  await toMap(Y);
  await P.domClick('[data-station="0"]');
  await P.until('[data-phase]', 8000);
  const yPhase = await P.phase();
  const yc = await P.child(Y);
  check('P2-M1', 'session חלקי (בלי step/itemIndex) לא תוקע את הילד: נפתחת פתיחת התחנה, ו-session נבנה מחדש בצורה תקינה', yPhase === 'station-opening' && yc.session && Number.isInteger(yc.session.step) && Number.isInteger(yc.session.itemIndex), { yPhase, session: yc.session });
  await rawSession(Y, { kind: 'station', ref: '0', step: 'x', itemIndex: -3, seed: 5 });
  await P.goHash(`#/child/${Y}/map`);
  await P.until('.map-page');
  await P.goHash(`#/child/${Y}/run`);
  await P.until('.map-page');
  check('P2-M1', 'session עם ערכים לא חוקיים + כניסה ישירה ל-#/run: חוזרים למפה בלי מסך טעינה תקוע', (await ev('location.hash')).endsWith('/map') && !(await P.exists('[data-phase]')), await ev('location.hash'));

  const X = await mk('אורי');
  await setStations(X, 0);
  const xSeed = (await P.child(X)).assessment.stations['1'].seed;
  await rawSession(X, { kind: 'station', ref: '1', step: 0, itemIndex: 50, seed: xSeed, startedAt: 1 });
  await toMap(X);
  await P.domClick('[data-station="1"]');
  await P.until('[data-phase=task-opening]', 8000);
  const xc = await P.child(X);
  const xHead = await P.text('[data-role=heading]');
  check('P2-M2', 'itemIndex=50 (מעבר לסוף המשימה): אין קריסה; המשימה נחשבת גמורה ועוברים למשימה הבאה (פתיחת משימה, step=1, itemIndex=0)', xc.assessment.stations['1'].tasks['LET-NAME'].done === true && xc.session.step === 1 && xc.session.itemIndex === 0 && xHead.length > 0 && !(await P.exists('.notice-error')), { tasks: xc.assessment.stations['1'].tasks, session: xc.session, xHead });

  const W = await mk('ויקי');
  await P.goHash('#/');
  await P.until('.child-card');
  await toMap(W);
  await P.goHash(`#/child/${W}/run`);
  await P.until('.map-page');
  await ev(`history.back()`);
  await sleep(300);
  await ev(`history.back()`);
  await sleep(400);
  const hAfter = await ev('location.hash');
  check('P2-L1', '#/run בלי session מפנה למפה בלי להוסיף רשומת history: שני Back מגיעים לדף שלפני המפה (לא נתקעים במפה/ריצה)', hAfter === '#/' || hAfter === '', hAfter);

  const V = await mk('ורד');
  await mutate(V, `c.assessment.stations['0'].status='done';c.assessment.stations['1'].status='locked'`);
  await toMap(V);
  const v1 = await ev(`(function(){var e=document.querySelector('[data-station="1"]');return {tag:e.tagName,status:e.getAttribute('data-status'),next:e.classList.contains('is-next')};})()`);
  await P.domClick('[data-station="1"]');
  await P.until('[data-phase=station-opening]');
  const vc = await P.child(V);
  check('P2-L6', 'מפה לא עקבית (תחנה 0 הושלמה, תחנה 1 נעולה): התחנה הבאה לפי nextStation ניתנת ללחיצה, נפתחת, והסטטוס נשמר "באמצע"', v1.tag === 'BUTTON' && v1.status === 'available' && v1.next && vc.assessment.stations['1'].status === 'in-progress', { v1, st: vc.assessment.stations['1'].status });

  const errs = P.errors();
  check('P2-6', '0 שגיאות קונסול בכל תסריט ההתנהגות', errs.length === 0, errs);

  // =============== השמעה אמיתית (בלי stub): pick-audio נפתח אחרי שכל ההשמעות הושמעו בפועל ===============
  const R = await open(P.name, 'p2-real', { stub: false });
  try {
    await R.open();
    await R.ev('localStorage.clear()');
    await R.reload();
    const hasVoices = await R.ev(`LT.speech.init().then(function(){ return { en: LT.speech.has('en'), he: LT.speech.has('he') }; })`);
    if (!hasVoices.en) {
      R.check('P2-6', 'השמעה אמיתית: לא נבדק (אין קול מקומי באנגלית בסביבה הזו)', true);
    } else {
      const id = await R.ev(`LT.storage.createChild({nickname:'אמיתי',grade:'ד',avatar:'🐼',track:'full'}).id`);
      await R.ev(`(function(){var c=LT.storage.loadChild(${J(id)}).child;for(var i=0;i<=3;i++)c.assessment.stations[String(i)].status='done';c.assessment.stations['4'].status='available';LT.storage.saveChild(c);LT.speech.volume=0;})()`);
      await R.goHash(`#/child/${id}/map`);
      await R.until('.map-page');
      await R.click('[data-station="4"]');
      await R.until('[data-action=station-start]');
      await R.click('[data-action=station-start]');
      await R.until('[data-action=task-start]');
      await R.click('[data-action=task-start]');
      await R.until('[data-phase=practice]');
      const mustHear = await R.ev(`LT.ui.taskRunner.current().item.mustHearAll === true`);
      const locked0 = await R.ev(`Array.prototype.every.call(document.querySelectorAll('.choose-btn'), function(b){return b.disabled;})`);
      for (let i = 0; i < 3; i++) {
        await R.click(`.audio-card[data-pos="${i}"] .play-btn`);                     // לחיצת עכבר אמיתית + קול מקומי אמיתי (עוצמה 0)
        await waitFor(() => R.ev(`document.querySelectorAll('.audio-card.is-heard').length >= ${i + 1}`), 15000, 100);
        if (i < 2 && mustHear && !(await R.ev(`Array.prototype.every.call(document.querySelectorAll('.choose-btn'), function(b){return b.disabled;})`))) R.check('P2-6', 'השמעה אמיתית: נפתח מוקדם מדי', false, i);
      }
      const unlocked = await waitFor(() => R.ev(`Array.prototype.every.call(document.querySelectorAll('.choose-btn'), function(b){return !b.disabled;})`), 15000, 100);
      R.check('P2-6', 'השמעה אמיתית (קולות מקומיים, עוצמה 0, לחיצות עכבר): הכפתורים נעולים עד ששלוש האפשרויות הושמעו עד הסוף, ואז נפתחים', (mustHear ? locked0 : true) && unlocked, { mustHear, locked0, unlocked });
    }
    R.check('P2-6', 'השמעה אמיתית: 0 שגיאות קונסול', R.errors().length === 0, R.errors());
  } finally {
    P.results.push(...R.results);
    await R.finish();
  }
});
