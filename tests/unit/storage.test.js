// בדיקות ל-js/core/storage.js עם backend בזיכרון. הרצה: node --test tests/unit/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const LT = require('../helpers/load')(['js/core/util.js', 'js/data/config.js', 'js/core/storage.js']);
const S = LT.storage;

const K = S.KEYS;
const ckey = (id) => K.childPrefix + id;
const bak = (k) => k + ':bak';

function fresh() {                       // backend חדש לכל בדיקה
  const be = S.createMemoryBackend();
  S.setBackend(be);
  return be;
}
function quotaError() { const e = new Error('quota'); e.name = 'QuotaExceededError'; return e; }
function mk(nick, extra) { return Object.assign({ nickname: nick, avatar: '🦁', grade: 'ד', track: 'full' }, extra); }
function rawKeys(be) { const out = []; for (let i = 0; i < be.length; i++) out.push(be.key(i)); return out.sort(); }

test('createChild: מבנה לפי 04 §2.4, נשמר, נוסף לאינדקס, ו-:bak קיים', () => {
  const be = fresh();
  const c = S.createChild(mk('נועה'));
  assert.ok(c.id && !c.error);
  assert.equal(c.schemaVersion, 1);
  assert.deepEqual(c.profile, { nickname: 'נועה', avatar: '🦁', grade: 'ד', track: 'full', foundations: null, audioCheck: null });
  assert.equal(c.parentQ, null);
  assert.deepEqual(c.childQ, []);
  assert.deepEqual(Object.keys(c.assessment.stations), ['0', '1', '2', '3', '4', '5', '6']);
  assert.equal(c.assessment.stations['0'].status, 'available');
  for (const s of ['1', '2', '3', '4', '5', '6']) assert.equal(c.assessment.stations[s].status, 'locked');
  for (const s of Object.keys(c.assessment.stations)) {
    assert.equal(typeof c.assessment.stations[s].seed, 'number');
    assert.deepEqual(c.assessment.stations[s].tasks, {});
  }
  assert.deepEqual(c.assessment.responses, []);
  assert.equal(c.assessment.verify, null);
  for (const e of ['V', 'D']) {
    assert.equal(c.experiments[e].status, 'locked');
    assert.deepEqual(c.experiments[e].rounds, []);
    assert.equal(c.experiments[e].followup, null);
  }
  assert.deepEqual(c.practice, { leitner: {}, sessions: [], responses: [] });
  assert.equal(c.session, null);
  assert.deepEqual(c.log, []);

  assert.ok(be.getItem(ckey(c.id)));
  assert.equal(be.getItem(bak(ckey(c.id))), be.getItem(ckey(c.id)));
  const idx = S.loadIndex();
  assert.equal(idx.children.length, 1);
  assert.deepEqual(idx.children[0], { id: c.id, nickname: 'נועה', avatar: '🦁', grade: 'ד', createdAt: c.createdAt });
  assert.ok(be.getItem(K.index) && be.getItem(bak(K.index)));
});

test('save/load: אחרי saveChild הנתונים חוזרים זהים, ו-updatedAt מתעדכן', () => {
  fresh();
  const c = S.createChild(mk('דור'));
  const t0 = c.updatedAt;
  c.assessment.responses.push({ taskId: 'LET-NAME', itemId: 'LET-NAME:b', choice: 'b', correct: true, rtMs: 1200, dontKnow: false, rapid: false, ts: 1 });
  c.session = { kind: 'station', ref: '0', step: 1, itemIndex: 3, seed: 5, startedAt: 1 };
  assert.deepEqual(S.saveChild(c), { ok: true });
  assert.ok(c.updatedAt >= t0);
  const r = S.loadChild(c.id);
  assert.equal(r.recovered, false);
  assert.deepEqual(r.child, JSON.parse(JSON.stringify(c)));
});

test('loadChild: ילד שלא קיים → missing', () => {
  fresh();
  assert.deepEqual(S.loadChild('nope'), { error: 'missing' });
});

test('בידוד בין ילדים: שמירה של אחד לא נוגעת בשני', () => {
  const be = fresh();
  const a = S.createChild(mk('א')), b = S.createChild(mk('ב'));
  const rawB = be.getItem(ckey(b.id)), rawBbak = be.getItem(bak(ckey(b.id)));
  a.log.push({ ts: 1, type: 'info', msg: 'x' });
  S.saveChild(a);
  assert.equal(be.getItem(ckey(b.id)), rawB);
  assert.equal(be.getItem(bak(ckey(b.id))), rawBbak);
  assert.equal(S.loadChild(a.id).child.log.length, 1);
  assert.equal(S.loadChild(b.id).child.log.length, 0);
  assert.notEqual(a.id, b.id);
  assert.equal(S.loadIndex().children.length, 2);
});

test('שחזור מ-:bak כשהמפתח הראשי פגום, ואז הראשי מתוקן', () => {
  const be = fresh();
  const c = S.createChild(mk('שחזור'));
  c.log.push({ ts: 1, type: 'info', msg: 'גרסה 2' });
  S.saveChild(c);                                   // :bak = גרסה 1 (ריקה), ראשי = גרסה 2
  const v1 = JSON.parse(be.getItem(bak(ckey(c.id))));
  be.setItem(ckey(c.id), '{"id": "corrupt');        // JSON פגום
  const r = S.loadChild(c.id);
  assert.equal(r.recovered, true);
  assert.deepEqual(r.child, v1);
  assert.deepEqual(JSON.parse(be.getItem(ckey(c.id))), v1);   // הראשי שוחזר
  assert.equal(S.loadChild(c.id).recovered, false);
});

test('שני המפתחות פגומים → corrupt; ראשי חסר ו-:bak תקין → משוחזר', () => {
  const be = fresh();
  const c = S.createChild(mk('פגום'));
  be.setItem(ckey(c.id), 'garbage'); be.setItem(bak(ckey(c.id)), 'also garbage');
  assert.deepEqual(S.loadChild(c.id), { error: 'corrupt' });
  const d = S.createChild(mk('חסר'));
  be.removeItem(ckey(d.id));
  const r = S.loadChild(d.id);
  assert.equal(r.recovered, true);
  assert.equal(r.child.id, d.id);
});

test('שמירה על ראשי פגום לא דורסת :bak תקין בגרסה הפגומה', () => {
  const be = fresh();
  const c = S.createChild(mk('הגנה'));
  S.saveChild(c);
  const goodBak = be.getItem(bak(ckey(c.id)));
  be.setItem(ckey(c.id), '{broken');
  const r = S.saveChild(c);
  assert.deepEqual(r, { ok: true });
  assert.equal(be.getItem(bak(ckey(c.id))), goodBak);
  assert.doesNotThrow(() => JSON.parse(be.getItem(ckey(c.id))));
});

test('אינדקס: שחזור מ-:bak כשהראשי פגום; בלי כלום → אינדקס ריק עם ברירות מחדל', () => {
  const be = fresh();
  assert.deepEqual(S.loadIndex(), { schemaVersion: 1, children: [], settings: { rate: 0.9, heVoiceURI: null, enVoiceURI: null, parentPin: null }, lastBackupAt: null });
  const c = S.createChild(mk('אינדקס'));
  be.setItem(K.index, '{{{');
  const idx = S.loadIndex();
  assert.equal(idx.children.length, 1);
  assert.equal(idx.children[0].id, c.id);
  assert.doesNotThrow(() => JSON.parse(be.getItem(K.index)));
});

test('migrate: גרסה נוכחית ללא שינוי; ישן מאוד ללא גרסה → משודרג; גרסה גבוהה → error version', () => {
  fresh();
  assert.deepEqual(S.migrate({ schemaVersion: 1, a: 1 }), { schemaVersion: 1, a: 1 });
  assert.deepEqual(S.migrate({ a: 1 }), { schemaVersion: 1, a: 1 });
  assert.deepEqual(S.migrate({ schemaVersion: 2 }), { error: 'version' });
  assert.deepEqual(S.migrate({ schemaVersion: 99 }), { error: 'version' });
  assert.deepEqual(S.migrate(null), { error: 'shape' });
  assert.deepEqual(S.migrate({ schemaVersion: 'x' }), { error: 'shape' });
});

test('נתונים בגרסה גבוהה: loadChild מחזיר version, loadIndex מסמן error ו-saveIndex לא דורס', () => {
  const be = fresh();
  const c = S.createChild(mk('עתיד'));
  const future = JSON.parse(be.getItem(ckey(c.id))); future.schemaVersion = 7;
  be.setItem(ckey(c.id), JSON.stringify(future));
  assert.deepEqual(S.loadChild(c.id), { error: 'version' });
  const idxRaw = JSON.parse(be.getItem(K.index)); idxRaw.schemaVersion = 7;
  be.setItem(K.index, JSON.stringify(idxRaw));
  const idx = S.loadIndex();
  assert.equal(idx.error, 'version');
  assert.deepEqual(S.saveIndex(idx), { ok: false, error: 'version' });
  assert.equal(JSON.parse(be.getItem(K.index)).schemaVersion, 7);
  assert.deepEqual(S.createChild(mk('חדש')), { error: 'version' });
});

// ---------- ייצוא / ייבוא ----------
function twoChildrenExport() {
  fresh();
  const a = S.createChild(mk('אורי')), b = S.createChild(mk('מיה', { grade: 'ה', avatar: '🐼', track: 'short' }));
  const file = S.exportAll(1700000000000);
  return { a, b, file, text: JSON.stringify(file) };
}

test('exportAll: מבנה 04 §2.6, כולל שני הילדים, ומעדכן lastBackupAt באינדקס', () => {
  const { a, b, file } = twoChildrenExport();
  assert.equal(file.app, 'LearnTune');
  assert.equal(file.schemaVersion, 1);
  assert.equal(file.exportedAt, 1700000000000);
  assert.deepEqual(Object.keys(file.children).sort(), [a.id, b.id].sort());
  assert.equal(file.index.children.length, 2);
  assert.equal(file.index.lastBackupAt, 1700000000000);
  assert.equal(S.loadIndex().lastBackupAt, 1700000000000);
  assert.equal(file.children[b.id].profile.track, 'short');
});

test('parseImport: ארבעה סוגי קובץ פגום', () => {
  fresh();
  assert.deepEqual(S.parseImport('not json at all {'), { ok: false, error: 'json' });
  assert.deepEqual(S.parseImport(''), { ok: false, error: 'json' });
  assert.deepEqual(S.parseImport('{"hello":1}'), { ok: false, error: 'app' });
  assert.deepEqual(S.parseImport('[]'), { ok: false, error: 'app' });
  assert.deepEqual(S.parseImport('"text"'), { ok: false, error: 'app' });
  assert.deepEqual(S.parseImport(JSON.stringify({ app: 'Other', schemaVersion: 1, index: {}, children: {} })), { ok: false, error: 'app' });
  assert.deepEqual(S.parseImport(JSON.stringify({ app: 'LearnTune', schemaVersion: 99, index: { children: [] }, children: {} })), { ok: false, error: 'version' });
  assert.deepEqual(S.parseImport(JSON.stringify({ app: 'LearnTune', schemaVersion: 0, index: { children: [] }, children: {} })), { ok: false, error: 'version' });
  // shape
  assert.deepEqual(S.parseImport(JSON.stringify({ app: 'LearnTune', schemaVersion: 1 })), { ok: false, error: 'shape' });
  assert.deepEqual(S.parseImport(JSON.stringify({ app: 'LearnTune', schemaVersion: 1, index: { children: [] }, children: [] })), { ok: false, error: 'shape' });
  assert.deepEqual(S.parseImport(JSON.stringify({ app: 'LearnTune', schemaVersion: 1, index: { children: [{ id: 'x' }] }, children: {} })), { ok: false, error: 'shape' });
  assert.deepEqual(S.parseImport(JSON.stringify({ app: 'LearnTune', schemaVersion: 1, index: { children: [] }, children: { c1: { id: 'other', profile: {}, updatedAt: 1 } } })), { ok: false, error: 'shape' });
  assert.deepEqual(S.parseImport(JSON.stringify({ app: 'LearnTune', schemaVersion: 1, index: { children: [] }, children: { 'bad key!': { id: 'bad key!', profile: {}, updatedAt: 1 } } })), { ok: false, error: 'shape' });
});

test('parseImport: ילד בגרסה גבוהה בתוך הקובץ → version', () => {
  const { a, file } = twoChildrenExport();
  const bad = JSON.parse(JSON.stringify(file)); bad.children[a.id].schemaVersion = 5;
  assert.deepEqual(S.parseImport(JSON.stringify(bad)), { ok: false, error: 'version' });
});

test('parseImport: קובץ תקין → preview עם התנגשויות לפי id קיים', () => {
  const { a, b, text } = twoChildrenExport();
  S.deleteChild(b.id);                       // b כבר לא קיים, a קיים
  const r = S.parseImport(text);
  assert.equal(r.ok, true);
  const byId = Object.fromEntries(r.preview.children.map((c) => [c.id, c]));
  assert.equal(r.preview.children.length, 2);
  assert.equal(byId[a.id].conflict, true);
  assert.equal(byId[a.id].nickname, 'אורי');
  assert.equal(byId[a.id].newer, false);     // אותו updatedAt
  assert.equal(byId[b.id].conflict, false);
  assert.equal(byId[b.id].nickname, 'מיה');
});

test('applyImport merge: ילד חדש נוסף; התנגשות – החדש יותר מנצח, הישן מתעלמים ממנו', () => {
  const { a, b, file } = twoChildrenExport();
  const localA = S.loadChild(a.id).child, localB = S.loadChild(b.id).child;
  const c3 = JSON.parse(JSON.stringify(localA)); c3.id = 'cNEW'; c3.profile.nickname = 'חדשה'; c3.updatedAt = 5;

  const data = JSON.parse(JSON.stringify(file));
  data.children[a.id].updatedAt = localA.updatedAt + 1000; data.children[a.id].profile.nickname = 'אורי-מהקובץ';   // חדש יותר
  data.children[b.id].updatedAt = localB.updatedAt - 1000; data.children[b.id].profile.nickname = 'מיה-ישנה';       // ישן יותר
  data.children.cNEW = c3; data.index.children.push({ id: 'cNEW', nickname: 'חדשה', avatar: '🦊', grade: 'ד', createdAt: 5 });

  const p = S.parseImport(JSON.stringify(data));
  assert.equal(p.ok, true);
  const byId = Object.fromEntries(p.preview.children.map((c) => [c.id, c]));
  assert.deepEqual([byId[a.id].conflict, byId[a.id].newer], [true, true]);
  assert.deepEqual([byId[b.id].conflict, byId[b.id].newer], [true, false]);
  assert.equal(byId.cNEW.conflict, false);

  const r = S.applyImport(p.data, 'merge');
  assert.equal(r.ok, true);
  assert.deepEqual([r.added, r.replaced, r.skipped], [1, 1, 1]);
  assert.equal(S.loadChild(a.id).child.profile.nickname, 'אורי-מהקובץ');
  assert.equal(S.loadChild(a.id).child.updatedAt, localA.updatedAt + 1000);   // updatedAt המיובא נשמר
  assert.equal(S.loadChild(b.id).child.profile.nickname, 'מיה');               // הישן יותר לא דרס
  assert.equal(S.loadChild('cNEW').child.profile.nickname, 'חדשה');
  const idx = S.loadIndex();
  assert.equal(idx.children.length, 3);
  assert.equal(idx.children.find((c) => c.id === a.id).nickname, 'אורי-מהקובץ');
});

test('applyImport replace: מוחק ילדים שאינם בקובץ (עם :bak) ומחליף את האינדקס', () => {
  const { a, b, text } = twoChildrenExport();
  const d = S.createChild(mk('נמחק'));                      // קיים רק מקומית
  const r0 = S.parseImport(text);
  const r = S.applyImport(r0.data, 'replace');
  assert.equal(r.ok, true);
  const idx = S.loadIndex();
  assert.deepEqual(idx.children.map((c) => c.id).sort(), [a.id, b.id].sort());
  assert.deepEqual(S.loadChild(d.id), { error: 'missing' });
  assert.equal(S.loadChild(a.id).child.profile.nickname, 'אורי');
  assert.equal(idx.lastBackupAt, 1700000000000);
});

test('ייצוא → ייבוא (החלפה) ל-backend ריק משחזר בדיוק את אותם ילדים', () => {
  const { a, b, text } = twoChildrenExport();
  const exported = JSON.parse(text);
  const be2 = fresh();                                       // "מחשב אחר"
  const p = S.parseImport(text);
  assert.equal(p.ok, true);
  assert.ok(p.preview.children.every((c) => !c.conflict));
  assert.deepEqual(S.applyImport(p.data, 'replace').ok, true);
  assert.deepEqual(S.loadChild(a.id).child, exported.children[a.id]);
  assert.deepEqual(S.loadChild(b.id).child, exported.children[b.id]);
  assert.equal(S.loadIndex().children.length, 2);
  assert.ok(be2.getItem(bak(ckey(a.id))));                   // יש :bak גם אחרי ייבוא
});

test('ייבוא שנכשל באמצע (quota) משחזר את כל המצב הקודם', () => {
  const { text } = twoChildrenExport();
  const be = fresh();
  const x = S.createChild(mk('קיים1')), y = S.createChild(mk('קיים2'));
  const before = {}; rawKeys(be).forEach((k) => { before[k] = be.getItem(k); });
  const realSet = be.setItem.bind(be);
  let writes = 0;
  be.setItem = (k, v) => { if (++writes > 3) throw quotaError(); realSet(k, v); };
  const p = S.parseImport(text);
  const r = S.applyImport(p.data, 'replace');
  assert.deepEqual(r, { ok: false, error: 'quota' });
  be.setItem = realSet;
  const after = {}; rawKeys(be).forEach((k) => { after[k] = be.getItem(k); });
  assert.deepEqual(after, before);
  assert.ok(S.loadChild(x.id).child && S.loadChild(y.id).child);
});

test('applyImport: mode לא מוכר זורק', () => {
  const { text } = twoChildrenExport();
  assert.throws(() => S.applyImport(S.parseImport(text).data, 'nope'));
});

// ---------- מחיקה ----------
test('deleteChild: מוחק את שני המפתחות ואת הרשומה באינדקס; השני לא נפגע', () => {
  const be = fresh();
  const a = S.createChild(mk('למחיקה')), b = S.createChild(mk('נשאר'));
  S.saveChild(a);
  const rawB = be.getItem(ckey(b.id));
  assert.ok(be.getItem(ckey(a.id)) && be.getItem(bak(ckey(a.id))));
  assert.deepEqual(S.deleteChild(a.id), { ok: true });
  assert.equal(be.getItem(ckey(a.id)), null);
  assert.equal(be.getItem(bak(ckey(a.id))), null);
  assert.deepEqual(S.loadIndex().children.map((c) => c.id), [b.id]);
  assert.equal(be.getItem(ckey(b.id)), rawB);
  assert.deepEqual(S.deleteChild('לא-קיים'), { ok: true });   // מחיקה של לא קיים לא שוברת כלום
  assert.equal(S.loadIndex().children.length, 1);
});

// ---------- כשלי שמירה ----------
test('quota: setItem זורק → { ok:false, error:"quota" } והנתונים הישנים שלמים', () => {
  const be = fresh();
  const c = S.createChild(mk('מכסה'));
  const rawBefore = be.getItem(ckey(c.id)), bakBefore = be.getItem(bak(ckey(c.id)));
  be.setItem = () => { throw quotaError(); };
  c.log.push({ ts: 1, type: 'info', msg: 'לא נשמר' });
  assert.deepEqual(S.saveChild(c), { ok: false, error: 'quota' });
  assert.deepEqual(S.saveIndex(S.loadIndex()), { ok: false, error: 'quota' });
  assert.equal(be.getItem(ckey(c.id)), rawBefore);
  assert.equal(be.getItem(bak(ckey(c.id))), bakBefore);
  assert.deepEqual(S.loadChild(c.id).child.log, []);
});

test('quota ביצירת ילד: מחזיר error, ושום דבר לא נוסף', () => {
  const be = fresh();
  S.createChild(mk('קיים'));
  const keysBefore = rawKeys(be);
  be.setItem = () => { throw quotaError(); };
  const r = S.createChild(mk('נכשל'));
  assert.deepEqual(r, { error: 'quota' });
  assert.deepEqual(rawKeys(be), keysBefore);
  assert.equal(S.loadIndex().children.length, 1);
});

test('כישלון אחרי כתיבת הילד (האינדקס נכשל): הילד שנוצר מוסר', () => {
  const be = fresh();
  const realSet = be.setItem.bind(be);
  be.setItem = (k, v) => { if (k.indexOf(K.index) === 0) throw quotaError(); realSet(k, v); };
  assert.deepEqual(S.createChild(mk('חצי')), { error: 'quota' });
  assert.deepEqual(rawKeys(be), []);
});

test('verify: כתיבה שנבלעת בשקט → error verify, והערך הקודם נשאר', () => {
  const be = fresh();
  const c = S.createChild(mk('אימות'));
  const raw = be.getItem(ckey(c.id));
  const realSet = be.setItem.bind(be);
  be.setItem = (k, v) => { if (k === ckey(c.id)) return; realSet(k, v); };   // "נבלע"
  c.log.push({ ts: 1, type: 'info', msg: 'x' });
  assert.deepEqual(S.saveChild(c), { ok: false, error: 'verify' });
  assert.equal(be.getItem(ckey(c.id)), raw);
});

test('unavailable: גישה חסומה → available=false והשמירה מחזירה unavailable', () => {
  const blocked = () => { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; };
  S.setBackend({ getItem: blocked, setItem: blocked, removeItem: blocked, key: blocked, length: 0 });
  assert.equal(S.available(), false);
  assert.deepEqual(S.saveIndex(S.loadIndex()), { ok: false, error: 'unavailable' });
  assert.deepEqual(S.createChild(mk('חסום')), { error: 'unavailable' });
  fresh();
  assert.equal(S.available(), true);
});

test('debug: getDebug/setDebug, ולא נכלל בייצוא', () => {
  const be = fresh();
  assert.deepEqual(S.getDebug(), { enabled: false, clockOffsetMs: 0 });
  S.setDebug({ enabled: true, clockOffsetMs: 86400000 });
  assert.deepEqual(S.getDebug(), { enabled: true, clockOffsetMs: 86400000 });
  assert.equal(JSON.parse(be.getItem(K.debug)).enabled, true);
  S.createChild(mk('ד'));
  assert.ok(!JSON.stringify(S.exportAll(1)).includes('clockOffsetMs'));
  S.setDebug({ enabled: false });
  assert.equal(be.getItem(K.debug), null);
});

test('replace לא נוגע במפתח ה-debug', () => {
  const { text } = twoChildrenExport();
  const be = fresh();
  S.setDebug({ enabled: true, clockOffsetMs: 5 });
  S.createChild(mk('מקומי'));
  assert.equal(S.applyImport(S.parseImport(text).data, 'replace').ok, true);
  assert.deepEqual(S.getDebug(), { enabled: true, clockOffsetMs: 5 });
});

test('log בילד נחתך ל-200 רשומות אחרונות', () => {
  fresh();
  const c = S.createChild(mk('לוג'));
  for (let i = 0; i < 250; i++) c.log.push({ ts: i, type: 'info', msg: 'm' + i });
  S.saveChild(c);
  const l = S.loadChild(c.id).child.log;
  assert.equal(l.length, 200);
  assert.equal(l[0].msg, 'm50');
});

// ======================================================================
// H1: נתונים תקינים-כ-JSON אך פגומים-במבנה לא נועלים את האפליקציה (docs/review-P1.md H1)
// ======================================================================
function getRaw(be, k) { return JSON.parse(be.getItem(k)); }
function putRaw(be, k, obj) { be.setItem(k, JSON.stringify(obj)); }
function nickOk(n) { return typeof n === 'string' && n.length >= 1 && n.length <= 20 && n === n.trim(); }
function mutateChild(be, id, fn) { const o = getRaw(be, ckey(id)); fn(o); putRaw(be, ckey(id), o); }
function mutateIndex(be, fn) { const o = getRaw(be, K.index); fn(o); putRaw(be, K.index, o); }

test('H1: assessment.stations["0"] = null → loadChild מחזיר תחנה תקינה, בלי חריגה, ושאר התחנות לא משתנות', () => {
  const be = fresh();
  const c = S.createChild(mk('תחנה'));
  const before = getRaw(be, ckey(c.id)).assessment.stations;
  mutateChild(be, c.id, (o) => { o.assessment.stations['0'] = null; o.assessment.stations['3'] = 7; });
  const r = S.loadChild(c.id);
  assert.ok(r.child);
  const st = r.child.assessment.stations;
  assert.equal(typeof st['0'], 'object');
  assert.notEqual(st['0'], null);
  assert.equal(st['0'].status, 'available');
  assert.equal(st['3'].status, 'locked');
  assert.deepEqual(st['1'], before['1']);
  assert.deepEqual(Object.keys(st), ['0', '1', '2', '3', '4', '5', '6']);
  assert.deepEqual(S.saveChild(r.child), { ok: true });          // אפשר לשמור את הגרסה המנורמלת
  assert.equal(S.loadChild(c.id).child.assessment.stations['0'].status, 'available');
});

test('H1: stations שאינו אובייקט / assessment חסר / ערכי status לא חוקיים → מנורמל', () => {
  const be = fresh();
  const a = S.createChild(mk('א')), b = S.createChild(mk('ב')), d = S.createChild(mk('ג'));
  mutateChild(be, a.id, (o) => { o.assessment.stations = 'oops'; });
  mutateChild(be, b.id, (o) => { delete o.assessment; });
  mutateChild(be, d.id, (o) => { o.assessment.stations['1'].status = { x: 1 }; o.assessment.stations['2'].tasks = []; o.assessment.stations['2'].flags = 'x'; });
  for (const id of [a.id, b.id, d.id]) {
    const st = S.loadChild(id).child.assessment.stations;
    assert.deepEqual(Object.keys(st), ['0', '1', '2', '3', '4', '5', '6']);
    assert.equal(st['0'].status, 'available');
    assert.equal(st['1'].status, 'locked');
    assert.ok(Array.isArray(st['2'].flags) && typeof st['2'].tasks === 'object' && !Array.isArray(st['2'].tasks));
  }
});

test('H1: nickname אובייקט / מספר / חסר / רווחים / ארוך / בקרה → כינוי תקין (1–20 תווים) בילד ובאינדקס, עם nickBad כשהוחלף', () => {
  const be = fresh();
  const cases = [
    ['אובייקט', { a: 1 }, true], ['מספר', 12345, true], ['חסר', undefined, true], ['רווחים', '   \t ', true],
    ['מערך', ['x'], true], ['ארוך', 'א'.repeat(30), false], ['רווחים בקצוות', '  נועה  ', false]
  ];
  for (const [label, val, bad] of cases) {
    be.removeItem(K.index);
    const c = S.createChild(mk('מקורי'));
    mutateChild(be, c.id, (o) => { if (val === undefined) delete o.profile.nickname; else o.profile.nickname = val; });
    mutateIndex(be, (o) => { const e = o.children.find((x) => x.id === c.id); if (val === undefined) delete e.nickname; else e.nickname = val; });
    const n = S.loadChild(c.id).child.profile.nickname;
    const e = S.loadIndex().children.find((x) => x.id === c.id);
    assert.ok(nickOk(n), label + ': ילד ' + JSON.stringify(n));
    assert.ok(nickOk(e.nickname), label + ': אינדקס ' + JSON.stringify(e.nickname));
    assert.equal(e.nickBad === true, bad, label + ': nickBad');
    if (label === 'ארוך') assert.equal(e.nickname, 'א'.repeat(20));
    if (label === 'רווחים בקצוות') assert.equal(e.nickname, 'נועה');
    S.deleteChild(c.id);
  }
});

test('H1: avatar שאינו מהרשימה (אובייקט/מחרוזת חופשית), grade/track לא חוקיים → ברירות מחדל', () => {
  const be = fresh();
  const c = S.createChild(mk('ברירות'));
  mutateChild(be, c.id, (o) => { o.profile.avatar = { e: '🦁' }; o.profile.grade = 5; o.profile.track = 'slow'; o.profile.foundations = 'yes'; o.profile.audioCheck = 3; });
  mutateIndex(be, (o) => { Object.assign(o.children[0], { avatar: { x: 1 }, grade: [] }); });
  const p = S.loadChild(c.id).child.profile;
  assert.equal(p.avatar, '🙂'); assert.equal(p.grade, 'אחר'); assert.equal(p.track, 'full');
  assert.equal(p.foundations, null); assert.equal(p.audioCheck, null);
  const e = S.loadIndex().children[0];
  assert.equal(e.avatar, '🙂'); assert.equal(e.grade, 'אחר');
  assert.ok(S.AVATARS.includes('🦁') && S.AVATARS.length === 12);
  const c2 = S.createChild({ nickname: '  דנה  ', avatar: 'not-in-list', grade: 'ו', track: 'x' });   // גם יצירה מנקה
  assert.deepEqual(c2.profile, { nickname: 'דנה', avatar: '🙂', grade: 'אחר', track: 'full', foundations: null, audioCheck: null });
});

test('H1: מערכים של תשובות/סבבים/לוג מסוננים לאובייקטים בלבד (null, מספרים, מחרוזות נזרקים)', () => {
  const be = fresh();
  const c = S.createChild(mk('מערכים'));
  const resp = { taskId: 'T', itemId: 'i', choice: 'a', correct: true };
  mutateChild(be, c.id, (o) => {
    o.assessment.responses = [null, resp, 5, 'x', [1]];
    o.childQ = [null, { when: 'start', answers: {}, completedAt: 1 }, 7];
    o.log = ['x', null, { ts: 1, type: 'info', msg: 'ok' }];
    o.practice.sessions = [null]; o.practice.responses = 'no';
    o.practice.leitner = { a: null, b: { box: 2, dueAt: 5 } };
    o.assessment.stations['1'].tasks = { t1: null, t2: { planned: 1 } };
    o.assessment.verify = { reason: [], tasks: [], responses: [null, resp] };
    o.experiments.V.rounds = [null, { n: 1, pre: [null, resp], imm: 'bad', del: 3 }, 'r', { n: 2, del: { responses: [null, resp] } }];
    o.experiments.V.followup = { parts: [null, { responses: [null, resp] }] };
    o.experiments.D.rounds = 'x';
  });
  const r = S.loadChild(c.id).child;
  assert.deepEqual(r.assessment.responses, [resp]);
  assert.equal(r.childQ.length, 1);
  assert.deepEqual(r.log, [{ ts: 1, type: 'info', msg: 'ok' }]);
  assert.deepEqual(r.practice.sessions, []); assert.deepEqual(r.practice.responses, []);
  assert.deepEqual(Object.keys(r.practice.leitner), ['b']);
  assert.deepEqual(Object.keys(r.assessment.stations['1'].tasks), ['t2']);
  assert.deepEqual(r.assessment.verify.responses, [resp]);
  const rounds = r.experiments.V.rounds;
  assert.equal(rounds.length, 2);
  assert.deepEqual(rounds[0].pre, [resp]); assert.deepEqual(rounds[0].imm, []); assert.equal(rounds[0].del, null);
  assert.deepEqual(rounds[1].del.responses, [resp]);
  assert.deepEqual(r.experiments.V.followup.parts, [{ responses: [resp] }]);
  assert.deepEqual(r.experiments.D.rounds, []);
});

test('H1: אינדקס עם רשומות פגומות (null, מספר, מחרוזת, בלי id, id לא חוקי, __proto__, ../x, כפולות) → רק הרשומות התקינות', () => {
  const be = fresh();
  const c = S.createChild(mk('תקין'));
  mutateIndex(be, (o) => {
    const good = o.children[0];
    o.children = [null, 5, 'x', [], { nickname: 'בלי id' }, { id: 5 }, { id: '' }, { id: '__proto__' }, { id: '../x' }, { id: 'a b' }, { id: 'x'.repeat(65) },
      good, Object.assign({}, good, { nickname: 'כפול' }), { id: 'only-id' }];
    o.settings = 'nope'; o.lastBackupAt = 'yesterday';
  });
  const idx = S.loadIndex();
  assert.deepEqual(idx.children.map((e) => e.id), [c.id, 'only-id']);
  assert.equal(idx.children[0].nickname, 'תקין');
  assert.equal(idx.children[1].nickBad, true);
  assert.equal(idx.lastBackupAt, null);
  assert.deepEqual(idx.settings, { rate: 0.9, heVoiceURI: null, enVoiceURI: null, parentPin: null });
  assert.equal(idx.rebuilt, undefined);
  assert.equal(S.loadChild('only-id').error, 'missing');
});

test('H1: ילד בלי id תקין = פגום: אין חריגה; main פגום-במבנה → :bak; שניהם פגומים → corrupt', () => {
  const be = fresh();
  const c = S.createChild(mk('פגום'));
  const raw = getRaw(be, ckey(c.id));
  for (const bad of [{ profile: raw.profile }, { id: 5, profile: raw.profile }, { id: c.id, profile: null }, { id: c.id, profile: [1] }, [1, 2], null, 'text', 5]) {
    be.setItem(ckey(c.id), JSON.stringify(bad));
    const r = S.loadChild(c.id);
    assert.equal(r.recovered, true);                             // :bak תקין מחזיר את הילד
    assert.equal(r.child.id, c.id);
  }
  be.setItem(ckey(c.id), JSON.stringify({ profile: raw.profile }));
  be.setItem(bak(ckey(c.id)), JSON.stringify({ id: 5 }));
  assert.deepEqual(S.loadChild(c.id), { error: 'corrupt' });
});

test('H1: schemaVersion שאינו תקין = פגום (לא "version"): ילד → :bak; אינדקס → :bak', () => {
  const be = fresh();
  const c = S.createChild(mk('סכמה'));
  mutateChild(be, c.id, (o) => { o.schemaVersion = 'x'; });
  const r = S.loadChild(c.id);
  assert.equal(r.recovered, true);
  mutateIndex(be, (o) => { o.schemaVersion = { v: 1 }; });
  const idx = S.loadIndex();
  assert.equal(idx.error, undefined);
  assert.equal(idx.children.length, 1);
  assert.doesNotThrow(() => JSON.parse(be.getItem(K.index)));
});

function corruptFile(extra) {
  const { a, b, file } = twoChildrenExport();
  const bad = JSON.parse(JSON.stringify(file));
  const ca = bad.children[a.id], cb = bad.children[b.id];
  ca.assessment.stations['0'] = null;                        // תחנה null
  ca.profile.nickname = { evil: true };                      // כינוי אובייקט
  cb.profile.nickname = 12345;                               // כינוי מספר
  cb.profile.avatar = { x: 1 };                              // אווטאר אובייקט
  bad.index.children.find((e) => e.id === b.id).avatar = { y: 2 };
  bad.index.children.unshift(null);                          // רשומת אינדקס null
  if (extra) extra(bad, ca, cb);
  return { a, b, bad, text: JSON.stringify(bad) };
}

test('H1: parseImport של קובץ עם כל הפגמים → ok, preview מנורמל, ו-applyImport (merge ו-replace) + loadChild/loadIndex עובדים', () => {
  const { a, b, text } = corruptFile();
  fresh();                                                   // "מחשב אחר" ריק
  const p = S.parseImport(text);
  assert.equal(p.ok, true);
  assert.equal(p.preview.children.length, 2);
  for (const pc of p.preview.children) assert.ok(nickOk(pc.nickname), JSON.stringify(pc));
  assert.equal(p.data.index.children.length, 2);                                // ה-null נזרק
  assert.ok(p.data.index.children.every((e) => nickOk(e.nickname)));
  assert.equal(p.data.index.children.find((e) => e.id === b.id).avatar, '🙂');
  assert.equal(p.data.children[a.id].assessment.stations['0'].status, 'available');
  assert.equal(S.applyImport(p.data, 'merge').ok, true);
  for (const id of [a.id, b.id]) { const r = S.loadChild(id); assert.ok(r.child && nickOk(r.child.profile.nickname)); }
  const idx = S.loadIndex();
  assert.deepEqual(idx.children.map((e) => e.id).sort(), [a.id, b.id].sort());
  assert.ok(idx.children.every((e) => nickOk(e.nickname) && e.nickBad === true));
  // החלפה
  fresh();
  assert.equal(S.applyImport(S.parseImport(text).data, 'replace').ok, true);
  assert.equal(S.loadIndex().children.length, 2);
  assert.equal(S.loadChild(a.id).child.assessment.stations['0'].status, 'available');
  assert.ok(S.exportAll(1).index.children.every((e) => typeof e.nickname === 'string'));
});

test('H1: parseImport – ילד שמבנהו לא ניתן לתיקון → shape (בלי חריגה); ילד בלי רשומה באינדקס נוספת; רשומה בלי ילד → shape', () => {
  const { a, b, file } = twoChildrenExport();
  const base = () => JSON.parse(JSON.stringify(file));
  let f = base(); f.children[a.id].profile = null;
  assert.deepEqual(S.parseImport(JSON.stringify(f)), { ok: false, error: 'shape' });
  f = base(); delete f.children[a.id].id;
  assert.deepEqual(S.parseImport(JSON.stringify(f)), { ok: false, error: 'shape' });
  f = base(); f.children[a.id].updatedAt = 'now';
  assert.deepEqual(S.parseImport(JSON.stringify(f)), { ok: false, error: 'shape' });
  const withProto = '{"app":"LearnTune","schemaVersion":1,"index":{"children":[]},"children":{"__proto__":{"id":"__proto__","profile":{},"updatedAt":1}}}';
  assert.deepEqual(S.parseImport(withProto), { ok: false, error: 'shape' });
  f = base(); f.index.children = f.index.children.filter((e) => e.id !== b.id);       // חסרה רשומה לילד b
  const p = S.parseImport(JSON.stringify(f));
  assert.equal(p.ok, true);
  assert.deepEqual(p.data.index.children.map((e) => e.id).sort(), [a.id, b.id].sort());
  f = base(); f.index.children.push({ id: 'ghost' });
  assert.deepEqual(S.parseImport(JSON.stringify(f)), { ok: false, error: 'shape' });
});

// ======================================================================
// M4: שני עותקי האינדקס פגומים → בנייה מחדש מ-learntune:child:*
// ======================================================================
test('M4: שני עותקי האינדקס פגומים → נבנה אינדקס עם שני הילדים, rebuilt:true, בזיכרון בלבד', () => {
  const be = fresh();
  const a = S.createChild(mk('ראשון')), b = S.createChild(mk('שני', { grade: 'ה', avatar: '🐼' }));
  be.setItem(K.index, '{{{ garbage'); be.setItem(bak(K.index), 'also garbage');
  const idx = S.loadIndex();
  assert.equal(idx.rebuilt, true);
  assert.equal(idx.error, undefined);
  const expectedOrder = [a, b].sort((x, y) => (x.createdAt - y.createdAt) || (x.id < y.id ? -1 : 1)).map((c) => c.id);   // לפי createdAt, ואז id (יצירה באותה מילישנייה אפשרית)
  assert.deepEqual(idx.children.map((e) => e.id), expectedOrder);
  assert.deepEqual(idx.children.find((e) => e.id === b.id), { id: b.id, nickname: 'שני', avatar: '🐼', grade: 'ה', createdAt: b.createdAt });
  assert.deepEqual(idx.settings, { rate: 0.9, heVoiceURI: null, enVoiceURI: null, parentPin: null });
  assert.equal(be.getItem(K.index), '{{{ garbage');                             // לא נכתב לדיסק בעצמו
  assert.equal(S.loadIndex().rebuilt, true);                                    // עדיין לא נשמר
  // שמירה רגילה: האינדקס נשמר בלי הדגל, והשחזור יציב
  assert.deepEqual(S.saveIndex(idx), { ok: true });
  assert.equal(getRaw(be, K.index).rebuilt, undefined);
  assert.equal(getRaw(be, K.index).children.length, 2);
  const again = S.loadIndex();
  assert.equal(again.rebuilt, undefined);
  assert.equal(again.children.length, 2);
});

test('M4: אחרי בנייה מחדש, יצירת ילד חדש/מחיקה/ייצוא שומרים את הרשימה המשוחזרת (הילדים הישנים לא נעלמים)', () => {
  const be = fresh();
  const a = S.createChild(mk('א')), b = S.createChild(mk('ב'));
  be.setItem(K.index, '[]'); be.removeItem(bak(K.index));                       // JSON תקין אך לא אינדקס + :bak חסר
  const c = S.createChild(mk('ג'));
  assert.deepEqual(S.loadIndex().children.map((e) => e.id).sort(), [a.id, b.id, c.id].sort());
  assert.equal(S.loadIndex().rebuilt, undefined);

  be.setItem(K.index, 'x'); be.setItem(bak(K.index), 'y');
  const exp = S.exportAll(5);
  assert.deepEqual(Object.keys(exp.children).sort(), [a.id, b.id, c.id].sort());
  assert.equal(exp.index.rebuilt, undefined);
  assert.equal(S.loadIndex().rebuilt, undefined);                               // הייצוא שמר את האינדקס המשוחזר
  assert.equal(S.loadIndex().lastBackupAt, 5);

  be.setItem(K.index, 'x'); be.setItem(bak(K.index), 'y');
  assert.deepEqual(S.deleteChild(a.id), { ok: true });
  assert.deepEqual(S.loadIndex().children.map((e) => e.id).sort(), [b.id, c.id].sort());
});

test('M4: ילד שיש לו רק :bak נכלל בבנייה מחדש (ושוחזר); ילד שאין אפשרות לקרוא נכלל כרשומה פגומה וניתן למחיקה', () => {
  const be = fresh();
  const a = S.createChild(mk('רגיל')), b = S.createChild(mk('רק-bak')), d = S.createChild(mk('אבוד'));
  be.removeItem(ckey(b.id));                                                    // נשאר רק :bak
  be.setItem(ckey(d.id), 'junk'); be.setItem(bak(ckey(d.id)), 'junk2');         // לא קריא בכלל
  be.setItem(K.index, 'junk'); be.setItem(bak(K.index), 'junk');
  const idx = S.loadIndex();
  assert.equal(idx.rebuilt, true);
  assert.equal(idx.children.length, 3);
  const byId = Object.fromEntries(idx.children.map((e) => [e.id, e]));
  assert.equal(byId[b.id].nickname, 'רק-bak');
  assert.equal(byId[a.id].nickname, 'רגיל');
  assert.ok(byId[d.id].nickBad === true && nickOk(byId[d.id].nickname));
  assert.deepEqual(S.loadChild(d.id), { error: 'corrupt' });
  assert.ok(be.getItem(ckey(b.id)));                                            // הראשי שוחזר מה-:bak
  assert.deepEqual(S.deleteChild(d.id), { ok: true });
  assert.equal(be.getItem(ckey(d.id)), null);
  assert.equal(be.getItem(bak(ckey(d.id))), null);
  assert.equal(S.loadIndex().children.length, 2);
});

test('M4: בלי ילדים אין rebuilt (אינדקס ריק רגיל); מפתחות לא קשורים/debug/id לא חוקי לא נספרים; אינדקס תקין → בלי rebuilt', () => {
  const be = fresh();
  be.setItem(K.index, 'junk'); be.setItem(bak(K.index), 'junk');
  be.setItem(K.debug, '{"enabled":true,"clockOffsetMs":0}');
  be.setItem('learntune:child:bad key', '{}'); be.setItem('learntune:child:', '{}'); be.setItem('learntune:childx:abc', '{}'); be.setItem('other:child:abc', '{}');
  const idx = S.loadIndex();
  assert.deepEqual(idx.children, []);
  assert.equal(idx.rebuilt, undefined);
  fresh();
  S.createChild(mk('רגיל'));
  assert.equal(S.loadIndex().rebuilt, undefined);
});

test('M4: אינדקס :bak בגרסה חדשה ואינדקס ראשי פגום → error version (לא בונים מחדש ולא דורסים)', () => {
  const be = fresh();
  S.createChild(mk('עתיד'));
  const future = getRaw(be, K.index); future.schemaVersion = 9;
  be.setItem(bak(K.index), JSON.stringify(future)); be.setItem(K.index, 'junk');
  const idx = S.loadIndex();
  assert.equal(idx.error, 'version');
  assert.deepEqual(S.saveIndex(idx), { ok: false, error: 'version' });
});

// ======================================================================
// exportRaw / resetAll (מסך השגיאה)
// ======================================================================
test('exportRaw: כל מפתחות learntune:* כפי שהם (גם פגומים, :bak ו-debug), ושום דבר אחר; לא זורק על אחסון ריק', () => {
  const be = fresh();
  assert.equal(S.exportRaw(), '{}');
  const a = S.createChild(mk('גולמי'));
  be.setItem(ckey(a.id), '{"id": corrupt');                                    // פגום
  S.setDebug({ enabled: true, clockOffsetMs: 3 });
  be.setItem('unrelated', 'x');
  const out = S.exportRaw();
  assert.equal(typeof out, 'string');
  const parsed = JSON.parse(out);
  const expected = {};
  rawKeys(be).filter((k) => k.indexOf('learntune:') === 0).forEach((k) => { expected[k] = be.getItem(k); });
  assert.deepEqual(parsed, expected);
  assert.equal(parsed[ckey(a.id)], '{"id": corrupt');
  assert.ok(parsed[bak(ckey(a.id))] && parsed[K.index] && parsed[bak(K.index)] && parsed[K.debug]);
  assert.ok(!('unrelated' in parsed));
});

test('resetAll: מוחק את כל מפתחות learntune:* (כולל :bak ו-debug) ורק אותם', () => {
  const be = fresh();
  S.createChild(mk('א')); S.createChild(mk('ב'));
  S.setDebug({ enabled: true, clockOffsetMs: 1 });
  be.setItem('unrelated', 'x');
  assert.deepEqual(S.resetAll(), { ok: true });
  assert.deepEqual(rawKeys(be), ['unrelated']);
  assert.equal(S.exportRaw(), '{}');
  assert.deepEqual(S.loadIndex().children, []);
  assert.deepEqual(S.resetAll(), { ok: true });                                // על אחסון ריק – בסדר
  const blocked = () => { const e = new Error('blocked'); e.name = 'SecurityError'; throw e; };
  S.setBackend({ getItem: blocked, setItem: blocked, removeItem: blocked, key: blocked, length: 1 });
  assert.equal(S.resetAll().ok, false);
  assert.doesNotThrow(() => S.exportRaw());
  fresh();
});

// ======================================================================
// השלמת יתומים: אינדקס קריא שחסרה בו רשומה לילד ששמור (רשומה שנפגעה/נמחקה)
// ======================================================================
test('יתומים: אינדקס קריא בלי רשומה לילד שמור → הילד נוסף בסוף, rebuilt:true, ונשמר בשמירה הבאה (בלי הדגל)', () => {
  const be = fresh();
  const a = S.createChild(mk('א')), b = S.createChild(mk('ב')), c = S.createChild(mk('ג'));
  mutateIndex(be, (o) => { o.children = o.children.filter((e) => e.id === a.id); });     // b ו-c נשארו שמורים אך לא ברשימה
  const idx = S.loadIndex();
  assert.equal(idx.rebuilt, true);
  assert.equal(idx.children[0].id, a.id);                                                // הקיימים בראש, היתומים אחריהם (בין היתומים: createdAt, ואז id)
  assert.deepEqual(idx.children.slice(1).map((e) => e.id).sort(), [b.id, c.id].sort());
  assert.equal(idx.children.find((e) => e.id === b.id).nickname, 'ב');
  assert.equal(getRaw(be, K.index).children.length, 1);                                  // לא נכתב בקריאה
  assert.deepEqual(S.saveIndex(idx), { ok: true });
  assert.equal(getRaw(be, K.index).rebuilt, undefined);
  assert.equal(getRaw(be, K.index).children.length, 3);
  assert.equal(S.loadIndex().rebuilt, undefined);
});

test('יתומים: רשומת אינדקס null גורמת לילד להופיע שוב; ילד עם :bak בלבד ועם מפתחות פגומים נכללים', () => {
  const be = fresh();
  const a = S.createChild(mk('רגיל')), b = S.createChild(mk('רק-bak')), d = S.createChild(mk('אבוד')), e = S.createChild(mk('נפגעה-רשומה'));
  be.removeItem(ckey(b.id));
  be.setItem(ckey(d.id), 'junk'); be.setItem(bak(ckey(d.id)), 'junk');
  mutateIndex(be, (o) => { o.children = o.children.map((x) => (x.id === e.id ? null : x)).filter((x) => !x || x.id === a.id || x.id === e.id); });
  const idx = S.loadIndex();
  assert.equal(idx.rebuilt, true);
  const byId = Object.fromEntries(idx.children.map((x) => [x.id, x]));
  assert.deepEqual(Object.keys(byId).sort(), [a.id, b.id, d.id, e.id].sort());
  assert.equal(byId[b.id].nickname, 'רק-bak');
  assert.equal(byId[e.id].nickname, 'נפגעה-רשומה');
  assert.ok(byId[d.id].nickBad === true && nickOk(byId[d.id].nickname));
});

test('יתומים: גם כשהאינדקס הראשי פגום ושוחזר מ-:bak, יתומים נוספים; בלי יתומים אין rebuilt', () => {
  const be = fresh();
  const a = S.createChild(mk('א'));
  be.setItem(K.index, 'junk');                                                           // :bak מכיל את האינדקס עם a בלבד
  const b = S.createChild(mk('ב'));                                                      // createChild: loadIndex משחזר מ-:bak ושומר a+b
  assert.equal(S.loadIndex().rebuilt, undefined);
  be.setItem(K.index, 'junk');
  mutateIndexBak(be, (o) => { o.children = o.children.filter((e) => e.id === a.id); });
  const idx = S.loadIndex();
  assert.equal(idx.rebuilt, true);
  assert.deepEqual(idx.children.map((e) => e.id), [a.id, b.id]);
});
function mutateIndexBak(be, fn) { const o = getRaw(be, bak(K.index)); fn(o); putRaw(be, bak(K.index), o); }

test('מחיקה: אחרי deleteChild הילד לא חוזר (גם דרך השלמת יתומים), וגם יתום ניתן למחיקה', () => {
  const be = fresh();
  const a = S.createChild(mk('נשאר')), b = S.createChild(mk('נמחק')), o = S.createChild(mk('יתום'));
  assert.deepEqual(S.deleteChild(b.id), { ok: true });
  let idx = S.loadIndex();
  assert.equal(idx.rebuilt, undefined);
  assert.deepEqual(idx.children.map((e) => e.id), [a.id, o.id]);
  assert.equal(be.getItem(ckey(b.id)), null); assert.equal(be.getItem(bak(ckey(b.id))), null);
  mutateIndex(be, (x) => { x.children = x.children.filter((e) => e.id !== o.id); });     // o נהיה יתום
  assert.equal(S.loadIndex().rebuilt, true);
  assert.deepEqual(S.deleteChild(o.id), { ok: true });
  idx = S.loadIndex();
  assert.equal(idx.rebuilt, undefined);
  assert.deepEqual(idx.children.map((e) => e.id), [a.id]);
  assert.equal(be.getItem(ckey(o.id)), null);
});

test('מחיקה: שמירת האינדקס נכשלה → שום דבר לא נמחק; מחיקת המפתחות נכשלה → שגיאה והילד חוזר לרשימה (לא נעלם בשקט)', () => {
  const be = fresh();
  const a = S.createChild(mk('א')), b = S.createChild(mk('ב'));
  const realSet = be.setItem.bind(be);
  be.setItem = () => { throw quotaError(); };
  assert.deepEqual(S.deleteChild(b.id), { ok: false, error: 'quota' });
  be.setItem = realSet;
  assert.ok(be.getItem(ckey(b.id)) && be.getItem(bak(ckey(b.id))));
  assert.equal(S.loadIndex().children.length, 2);
  // מחיקת המפתחות נכשלת (removeItem "נבלע")
  const realRemove = be.removeItem.bind(be);
  be.removeItem = (k) => { if (k.indexOf('learntune:child:') === 0) return; realRemove(k); };
  assert.deepEqual(S.deleteChild(b.id), { ok: false, error: 'unavailable' });
  be.removeItem = realRemove;
  const idx = S.loadIndex();
  assert.equal(idx.rebuilt, true);                                                       // הילד שנשאר שמור מופיע שוב ומסומן
  assert.deepEqual(idx.children.map((e) => e.id).sort(), [a.id, b.id].sort());
  assert.deepEqual(S.deleteChild(b.id), { ok: true });                                   // ניסיון חוזר עובד
  assert.deepEqual(S.loadIndex().children.map((e) => e.id), [a.id]);
});

// ======================================================================
// exportAll: מזהי ילדים שלא נקראו (לא נעלמים בשקט, ולא נכנסים לקובץ)
// ======================================================================
test('exportAll: unreadable = מזהי הילדים שלא נקראו; לא נכנס לקובץ; בלי כאלה → []', () => {
  const be = fresh();
  const a = S.createChild(mk('תקין')), b = S.createChild(mk('פגום')), c = S.createChild(mk('פגום2'));
  const ok = S.exportAll(1);
  assert.deepEqual(ok.unreadable, []);
  be.setItem(ckey(b.id), 'junk'); be.setItem(bak(ckey(b.id)), 'junk');
  be.setItem(ckey(c.id), JSON.stringify({ id: c.id, profile: null })); be.removeItem(bak(ckey(c.id)));
  const file = S.exportAll(2);
  assert.deepEqual(file.unreadable.slice().sort(), [b.id, c.id].sort());
  assert.deepEqual(Object.keys(file).sort(), ['app', 'children', 'exportedAt', 'index', 'schemaVersion', 'unreadableRaw']);
  assert.deepEqual(Object.keys(file.children), [a.id]);
  assert.deepEqual(file.index.children.map((e) => e.id), [a.id]);
  assert.ok(!('unreadable' in JSON.parse(JSON.stringify(file))));                        // המערך עצמו לא נכנס לקובץ
  assert.equal(file.unreadableRaw[ckey(b.id)], 'junk');                                  // הטקסט הגולמי כן נשמר (N1)
  assert.equal(file.unreadableRaw[bak(ckey(b.id))], 'junk');
  assert.equal(file.unreadableRaw[ckey(c.id)], JSON.stringify({ id: c.id, profile: null }));
  assert.ok(!(bak(ckey(c.id)) in file.unreadableRaw));
  assert.ok('unreadableRaw' in S.exportAll(3));                                          // ושוב בקריאה נוספת
  fresh();                                                                               // בלי ילדים לא קריאים אין שדה
  S.createChild(mk('תקין'));
  assert.ok(!('unreadableRaw' in S.exportAll(4)));
  assert.deepEqual(S.parseImport(JSON.stringify(file)).ok, true);                        // הקובץ עדיין תקין לייבוא
  assert.ok(be.getItem(ckey(b.id)) === 'junk');                                          // הנתונים הפגומים לא נמחקו
});

// ======================================================================
// N1: ייבוא "החלפה"/מיזוג לא מוחק בשקט נתונים גולמיים של ילד לא קריא
// ======================================================================
test('N1: preview.localUnreadable מונה ילדים מקומיים לא קריאים; בלי כאלה → []', () => {
  const { text } = twoChildrenExport();
  assert.deepEqual(S.parseImport(text).preview.localUnreadable, []);
  const be = fresh();
  const a = S.createChild(mk('תקין')), b = S.createChild(mk('שבור')), c = S.createChild(mk('חתוך'));
  be.setItem(ckey(b.id), '{"id": "tru'); be.setItem(bak(ckey(b.id)), '{"id":');
  be.setItem(ckey(c.id), JSON.stringify({ id: c.id })); be.removeItem(bak(ckey(c.id)));   // JSON תקין בלי profile
  const p = S.parseImport(text);
  assert.equal(p.ok, true);
  assert.deepEqual(p.preview.localUnreadable.slice().sort(), [b.id, c.id].sort());
  assert.ok(!p.preview.localUnreadable.includes(a.id));
});

test('N1: גיבוי לפני החלפה שומר את הטקסט הגולמי של הילד הלא קריא, גם אחרי שההחלפה מוחקת אותו מהדפדפן', () => {
  const { text } = twoChildrenExport();
  const be = fresh();
  S.createChild(mk('תקין'));
  const b = S.createChild(mk('שבור'));
  const rawMain = '{"id": "trunc', rawBak = '{"id": 7, "profile": ';
  be.setItem(ckey(b.id), rawMain); be.setItem(bak(ckey(b.id)), rawBak);
  const p = S.parseImport(text);
  assert.deepEqual(p.preview.localUnreadable, [b.id]);
  const backup = JSON.parse(JSON.stringify(S.exportAll(10)));                      // כמו downloadBackup('learntune-before-import')
  assert.equal(S.applyImport(p.data, 'replace').ok, true);
  assert.equal(be.getItem(ckey(b.id)), null);                                      // ההחלפה מחקה אותו מהדפדפן...
  assert.equal(be.getItem(bak(ckey(b.id))), null);
  assert.equal(backup.unreadableRaw[ckey(b.id)], rawMain);                         // ...והטקסט הגולמי שלו בגיבוי
  assert.equal(backup.unreadableRaw[bak(ckey(b.id))], rawBak);
  assert.equal(S.parseImport(JSON.stringify(backup)).ok, true);                    // והגיבוי עדיין ניתן לייבוא (השדה מתעלמים ממנו)
});

test('P2: session.partial.answers ו-flags "mem-mode:*" נשמרים כמות שהם אחרי save → load (וגם אחרי נירמול של קובץ שנערך ידנית)', () => {
  const be = fresh();
  const c = S.createChild(mk('חידוש'));
  c.assessment.stations['5'].flags = ['mem-mode:visual', 'tech-issue'];
  c.session = { kind: 'childQ', ref: 'start', step: 0, itemIndex: 2, seed: 12345, startedAt: 1, partial: { answers: { 'CQ-1': 4, 'CQ-2': 2 } } };
  assert.deepEqual(S.saveChild(c), { ok: true });
  const r = S.loadChild(c.id).child;
  assert.deepEqual(r.session, c.session);
  assert.deepEqual(r.assessment.stations['5'].flags, ['mem-mode:visual', 'tech-issue']);
  mutateChild(be, c.id, (o) => { o.profile.grade = 'ה'; });          // הקובץ הגולמי נערך; הנירמול בטעינה לא מוחק את התוכן
  const r2 = S.loadChild(c.id).child;
  assert.deepEqual(r2.session.partial.answers, { 'CQ-1': 4, 'CQ-2': 2 });
  assert.deepEqual(r2.assessment.stations['5'].flags, ['mem-mode:visual', 'tech-issue']);
});

test('P2 (ביקורת M1): session פגום → null (ה-UI בונה מחדש מהמשימות); session תקין נשמר; שדות משניים מתוקנים; בלי חריגה', () => {
  const be = fresh();
  const base = () => ({ kind: 'station', ref: '0', step: 0, itemIndex: 0, seed: 123, startedAt: 5 });
  const bad = [
    ['בלי step/itemIndex', { kind: 'station', ref: '0', seed: 1, startedAt: 1 }],
    ['itemIndex שלילי', Object.assign(base(), { itemIndex: -1 })],
    ['step שבר', Object.assign(base(), { step: 1.5 })],
    ['step מחרוזת', Object.assign(base(), { step: '2' })],
    ['itemIndex NaN (null ב-JSON)', Object.assign(base(), { itemIndex: null })],
    ['seed חסר', (() => { const o = base(); delete o.seed; return o; })()],
    ['kind לא מוכר', Object.assign(base(), { kind: 'weird' })],
    ['ref לא מוכר לתחנה', Object.assign(base(), { ref: '9' })],
    ['ref של childQ לא חוקי', { kind: 'childQ', ref: 'x', step: 0, itemIndex: 0, seed: 1 }],
    ['מערך', [1, 2]], ['מחרוזת', 'x'], ['מספר', 7], ['אובייקט ריק', {}]
  ];
  const ids = bad.map(([nick]) => S.createChild(mk(nick)).id);
  bad.forEach(([, sess], i) => mutateChild(be, ids[i], (o) => { o.session = sess; }));
  ids.forEach((id, i) => assert.equal(S.loadChild(id).child.session, null, bad[i][0]));

  const g = S.createChild(mk('תקין'));
  mutateChild(be, g.id, (o) => { o.session = Object.assign(base(), { startedAt: 'x', partial: 'zzz' }); });
  let r = S.loadChild(g.id).child.session;
  assert.equal(r.startedAt, null);
  assert.equal('partial' in r, false);
  mutateChild(be, g.id, (o) => { o.session = { kind: 'childQ', ref: 'start', step: 0, itemIndex: 3, seed: 9, startedAt: null, partial: { answers: [1, 2] } }; });
  r = S.loadChild(g.id).child.session;
  assert.deepEqual(r.partial, { answers: {} });
  assert.equal(r.itemIndex, 3);
  mutateChild(be, g.id, (o) => { o.session = Object.assign(base(), { step: 2, itemIndex: 7 }); });
  assert.deepEqual(S.loadChild(g.id).child.session, Object.assign(base(), { step: 2, itemIndex: 7 }));   // לא נחתך: חיתוך itemIndex לפי n הוא באחריות ה-UI
});
