// LearnTune – storage: שמירה בטוחה ב-localStorage, שחזור מ-:bak, מיגרציה, ייצוא/ייבוא (04 §5.1).
// הקובץ לא נוגע ב-DOM; הגישה ל-localStorage עוברת דרך "backend" שאפשר להחליף (בדיקות Node).
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};

  var P = 'learntune:';
  var KEYS = { index: P + 'index', childPrefix: P + 'child:', debug: P + 'debug', bak: ':bak' };
  var ID_RE = /^[A-Za-z0-9_-]{1,64}$/;   // מזהה ילד תקין (מגן מפני מפתחות מוזרים בקובץ ייבוא)
  var LIMITS = { nicknameMax: 20 };
  var GRADES = ['ד', 'ה', 'אחר'];
  var AVATARS = ['🦁', '🐼', '🦊', '🐸', '🐙', '🦄', '🐢', '🐧', '🐨', '🦉', '🐯', '🐶'];   // אימוג'י ותיקים (Unicode ≤ 12); מקור יחיד גם ל-UI
  var DEFAULT_AVATAR = '🙂';
  // כינוי חלופי לכינוי חסר/פגום. כינוי השווה לו נחשב "לא אמין" (nickBad): מחיקה דורשת הקלדת המילה "מחיקה" ולא הכינוי.
  var FALLBACK_NICK = 'ילד/ה ללא שם';
  var STATION_STATUS = ['locked', 'available', 'in-progress', 'done'];
  var EXP_STATUS = ['locked', 'available', 'active', 'followup-wait', 'done', 'not-offered'];

  function ver() { return LT.config.schemaVersion; }
  function childKey(id) { return KEYS.childPrefix + id; }
  function bakKey(k) { return k + KEYS.bak; }
  function fail(code) { return { ok: false, error: code }; }

  // ---------- backend ----------
  // אחסון בזיכרון: ברירת המחדל ב-Node, ולבדיקות. תואם לממשק של localStorage.
  function createMemoryBackend() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; },
      key: function (i) { var ks = Object.keys(m); return i < ks.length ? ks[i] : null; },
      get length() { return Object.keys(m).length; }
    };
  }

  var backend = null;
  function be() {
    if (backend) return backend;
    if (typeof root.window === 'undefined' || root.window !== root) {
      backend = createMemoryBackend();          // Node
    } else {
      try { backend = root.localStorage; if (!backend) throw new Error('no localStorage'); }
      catch (e) {                                // גישה חסומה (עוגיות/נתוני אתרים חסומים)
        var err = function () { var x = new Error('storage blocked'); x.name = 'SecurityError'; throw x; };
        backend = { getItem: err, setItem: err, removeItem: err, key: err, length: 0 };
      }
    }
    return backend;
  }
  function setBackend(obj) { backend = obj || null; }

  function classify(e) {
    var n = e && e.name;
    return (n === 'SecurityError' || n === 'InvalidStateError' || n === 'NotSupportedError') ? 'unavailable' : 'quota';
  }

  function available() {
    try {
      var b = be(), k = P + '__probe';
      b.setItem(k, '1');
      var ok = b.getItem(k) === '1';
      b.removeItem(k);
      return ok;
    } catch (e) { return false; }
  }

  function safeGet(key) { try { return be().getItem(key); } catch (e) { return null; } }

  function parse(text) {
    if (text == null) return { state: 'missing' };
    try { return { state: 'ok', value: JSON.parse(text) }; } catch (e) { return { state: 'corrupt' }; }
  }

  // ---------- ניקוי וולידציה (H1): נתונים תקינים-כ-JSON אך פגומים-במבנה לא יפילו את האפליקציה ----------
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function isSafeId(id) { return typeof id === 'string' && ID_RE.test(id) && id !== '__proto__'; }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function truncate(str, max) {            // לפי יחידות UTF-16 (כמו maxlength), בלי לפצל זוגות ממלאי מקום
    var cps = Array.from(str), out = '', n = 0;
    for (var i = 0; i < cps.length; i++) { if (n + cps[i].length > max) break; out += cps[i]; n += cps[i].length; }
    return out;
  }
  function cleanNick(v) {
    if (typeof v !== 'string') return '';
    var t = v.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
    return truncate(t, LIMITS.nicknameMax).trim();
  }
  function cleanAvatar(v) { return AVATARS.indexOf(v) >= 0 ? v : DEFAULT_AVATAR; }
  function cleanGrade(v) { return GRADES.indexOf(v) >= 0 ? v : 'אחר'; }
  function enumOr(v, list, dflt) { return list.indexOf(v) >= 0 ? v : dflt; }
  function objArray(v) { return Array.isArray(v) ? v.filter(isObj) : []; }       // מערך של אובייקטים בלבד
  function fixObjArrays(o, keys) {                                               // רק שדות שקיימים; לא מוסיף שדות חדשים
    keys.forEach(function (k) { if (has(o, k)) o[k] = objArray(o[k]); });
  }
  function dropNonObjects(map) { Object.keys(map).forEach(function (k) { if (!isObj(map[k])) delete map[k]; }); }

  // רשומות אינדקס: מוחק רשומות לא-אובייקט / בלי מזהה תקין / כפולות; מתקן שדות פגומים.
  // nickBad: true רק כשהכינוי חסר/פגום (הכינוי הוחלף בחלופי) – ה-UI דורש אז הקלדת "מחיקה".
  function sanitizeEntries(list) {
    var out = [], seen = Object.create(null);
    (Array.isArray(list) ? list : []).forEach(function (e) {
      if (!isObj(e) || !isSafeId(e.id) || seen[e.id]) return;
      seen[e.id] = true;
      var nick = cleanNick(e.nickname) || FALLBACK_NICK;
      var o = { id: e.id, nickname: nick, avatar: cleanAvatar(e.avatar), grade: cleanGrade(e.grade), createdAt: isNum(e.createdAt) ? e.createdAt : 0 };
      if (nick === FALLBACK_NICK) o.nickBad = true;
      out.push(o);
    });
    return out;
  }

  // session (04 §2.4): מצביע המשך. מבנה פגום (kind/ref לא מוכרים, step/itemIndex שאינם שלמים ≥0, seed חסר) → null, וה-UI בונה מחדש
  // מהמצב השמור של המשימות. שדות משניים (startedAt, partial) מתוקנים במקום. תוכן תקין נשמר כמות שהוא (למשל partial.answers).
  function normalizeSession(s) {
    if (!isObj(s)) return null;
    var okRef = (s.kind === 'station' && typeof s.ref === 'string' && /^[0-6]$/.test(s.ref)) ||
                (s.kind === 'childQ' && (s.ref === 'start' || s.ref === 'end'));
    function isIdx(v) { return isNum(v) && v >= 0 && Math.floor(v) === v; }
    if (!okRef || !isIdx(s.step) || !isIdx(s.itemIndex) || !isNum(s.seed)) return null;
    if (s.startedAt !== null && !isNum(s.startedAt)) s.startedAt = null;
    if (has(s, 'partial')) {
      if (!isObj(s.partial)) delete s.partial;
      else if (!isObj(s.partial.answers)) s.partial.answers = {};
    }
    return s;
  }

  // ילד: מתקן מבנה (בלי להוסיף שדות לילד תקין). דורש profile שהוא אובייקט (isChild).
  function normalizeChild(c, id) {
    var p = c.profile, i, s, e, k;
    p.nickname = cleanNick(p.nickname) || FALLBACK_NICK;
    p.avatar = cleanAvatar(p.avatar);
    p.grade = cleanGrade(p.grade);
    p.track = p.track === 'short' ? 'short' : 'full';
    if (p.foundations !== true && p.foundations !== false) p.foundations = null;
    if (p.audioCheck !== 'ok' && p.audioCheck !== 'fail') p.audioCheck = null;
    if (!isNum(c.createdAt)) c.createdAt = isNum(c.updatedAt) ? c.updatedAt : 0;
    if (!isNum(c.updatedAt)) c.updatedAt = c.createdAt;
    if (c.parentQ !== null && !isObj(c.parentQ)) c.parentQ = null;
    c.childQ = objArray(c.childQ);
    if (!isObj(c.assessment)) c.assessment = {};
    var a = c.assessment;
    if (!isObj(a.stations)) a.stations = {};
    a.responses = objArray(a.responses);
    if (a.verify !== null && !isObj(a.verify)) a.verify = null;
    if (a.verify) fixObjArrays(a.verify, ['responses']);
    var sKeys = ['0', '1', '2', '3', '4', '5', '6'];
    Object.keys(a.stations).forEach(function (k2) { if (sKeys.indexOf(k2) < 0 && !isObj(a.stations[k2])) delete a.stations[k2]; });
    for (i = 0; i < sKeys.length; i++) {
      k = sKeys[i];
      s = isObj(a.stations[k]) ? a.stations[k] : (a.stations[k] = {});     // תחנה שאינה אובייקט (למשל null) מוחלפת בתחנה ברירת מחדל
      s.status = enumOr(s.status, STATION_STATUS, k === '0' ? 'available' : 'locked');
      if (!isNum(s.seed)) s.seed = LT.util.subSeed(LT.util.hash(id), 'station' + k);
      if (s.startedAt !== null && !isNum(s.startedAt)) s.startedAt = null;
      if (s.doneAt !== null && !isNum(s.doneAt)) s.doneAt = null;
      if (!isObj(s.tasks)) s.tasks = {};
      dropNonObjects(s.tasks);
      if (!Array.isArray(s.flags)) s.flags = [];
    }
    if (!isObj(c.experiments)) c.experiments = {};
    ['V', 'D'].forEach(function (x) {
      e = isObj(c.experiments[x]) ? c.experiments[x] : (c.experiments[x] = {});
      e.status = enumOr(e.status, EXP_STATUS, 'locked');
      if (!isNum(e.seed)) e.seed = LT.util.subSeed(LT.util.hash(id), 'exp' + x);
      e.rounds = objArray(e.rounds);
      e.rounds.forEach(function (r) {
        fixObjArrays(r, ['pre', 'imm']);
        if (has(r, 'del') && r.del !== null) { if (isObj(r.del)) fixObjArrays(r.del, ['responses']); else r.del = null; }
      });
      if (typeof e.extraRound !== 'boolean') e.extraRound = false;
      if (e.followup !== null && !isObj(e.followup)) e.followup = null;
      if (e.followup && has(e.followup, 'parts')) {
        e.followup.parts = objArray(e.followup.parts);
        e.followup.parts.forEach(function (part) { fixObjArrays(part, ['responses']); });
      }
    });
    if (!isObj(c.practice)) c.practice = {};
    if (!isObj(c.practice.leitner)) c.practice.leitner = {};
    dropNonObjects(c.practice.leitner);
    c.practice.sessions = objArray(c.practice.sessions);
    c.practice.responses = objArray(c.practice.responses);
    c.session = normalizeSession(c.session);
    c.log = objArray(c.log);
    return c;
  }

  // ---------- שמירה בטוחה ----------
  // :bak ← הגרסה התקינה הקודמת; כתיבה; קריאה חוזרת והשוואה. כשל → הערך הקודם נשאר.
  function safeWrite(key, value) {
    var b, text, prev;
    try { b = be(); text = JSON.stringify(value); prev = b.getItem(key); }
    catch (e) { return fail('unavailable'); }
    var prevOk = prev != null && parse(prev).state === 'ok';
    try {
      if (prevOk) b.setItem(bakKey(key), prev);                       // לא מעתיקים גרסה פגומה על ה-:bak
      else if (prev == null && b.getItem(bakKey(key)) == null) b.setItem(bakKey(key), text);   // כתיבה ראשונה
      b.setItem(key, text);
    } catch (e) { return fail(classify(e)); }
    var back = null;
    try { back = b.getItem(key); } catch (e) { /* נכשל באימות */ }
    if (back !== text) {
      try { if (prev == null) b.removeItem(key); else b.setItem(key, prev); } catch (e) { /* best effort */ }
      return fail('verify');
    }
    return { ok: true };
  }

  // ---------- מיגרציה ----------
  var MIGRATIONS = {};   // { [fromVersion]: function (obj) → obj }. כרגע גרסה 1 היא הראשונה.
  function migrate(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { error: 'shape' };
    var v = obj.schemaVersion == null ? 0 : obj.schemaVersion;   // בלי גרסה = ישן מאוד
    if (typeof v !== 'number' || isNaN(v) || v < 0) return { error: 'shape' };
    if (v > ver()) return { error: 'version' };
    while (v < ver()) {
      if (MIGRATIONS[v]) obj = MIGRATIONS[v](obj);
      v++;
      obj.schemaVersion = v;
    }
    return obj;
  }

  // ---------- אינדקס ----------
  function defaultSettings() { return { rate: LT.config.speech.rate, heVoiceURI: null, enVoiceURI: null, parentPin: null }; }
  function defaultIndex() { return { schemaVersion: ver(), children: [], settings: defaultSettings(), lastBackupAt: null }; }
  // מתקן אינדקס (גם מקובץ ייבוא): הגדרות, רשימת ילדים (sanitizeEntries) ו-lastBackupAt. לא זורק.
  function normalizeIndex(idx) {
    var s = defaultSettings(), k, src = isObj(idx.settings) ? idx.settings : {};
    for (k in src) { if (k !== '__proto__') s[k] = src[k]; }
    if (!isNum(s.rate) || s.rate <= 0) s.rate = defaultSettings().rate;
    if (typeof s.heVoiceURI !== 'string') s.heVoiceURI = null;
    if (typeof s.enVoiceURI !== 'string') s.enVoiceURI = null;
    if (typeof s.parentPin !== 'string') s.parentPin = null;
    idx.settings = s;
    idx.children = sanitizeEntries(idx.children);
    if (!isNum(idx.lastBackupAt)) idx.lastBackupAt = null;
    return idx;
  }
  function isIndex(v) { return isObj(v) && Array.isArray(v.children); }

  // null = חסר/פגום (מנסים :bak ואז בנייה מחדש). { error: 'version' } = נתונים מגרסה חדשה (לא דורסים).
  function readIndex(p) {
    if (p.state !== 'ok' || !isIndex(p.value)) return null;
    var m = migrate(p.value);
    if (m.error === 'version') return { error: 'version' };
    if (m.error) return null;                          // schemaVersion שאינו תקין = פגום
    return normalizeIndex(m);
  }

  // בנייה מחדש (M4) והשלמת יתומים: סורקים learntune:child:* (כולל ילד שיש לו רק :bak).
  // ילד שלא ניתן לקרוא מקבל רשומה "פגומה" (כדי שיהיה גלוי וניתן למחיקה). בזיכרון בלבד: נשמר בשמירה הבאה.
  var CHILD_KEY_RE = /^learntune:child:([A-Za-z0-9_-]{1,64})(:bak)?$/;
  function scanChildIds() {
    var ids = [], seen = Object.create(null);
    try {
      listKeys().forEach(function (k) {
        var m = CHILD_KEY_RE.exec(k);
        if (m && isSafeId(m[1]) && !seen[m[1]]) { seen[m[1]] = true; ids.push(m[1]); }
      });
    } catch (e) { return []; }
    return ids;
  }
  function entriesFromIds(ids) {
    return ids.map(function (id) {
      var r = loadChild(id);
      return r.child ? summary(r.child) : { id: id, nickname: FALLBACK_NICK, avatar: DEFAULT_AVATAR, grade: 'אחר', createdAt: 0, nickBad: true };
    }).sort(function (x, y) { return (x.createdAt - y.createdAt) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0); });
  }
  function rebuildIndex() {
    var ids = scanChildIds();
    if (!ids.length) return null;
    var idx = defaultIndex();
    idx.children = entriesFromIds(ids);
    idx.rebuilt = true;
    return idx;
  }
  // אינדקס קריא: ילדים ששמורים אך אינם ברשימה (למשל רשומה שנפגעה) נוספים בסוף, ו-rebuilt:true מסמן ל-UI להציג הודעה.
  function addOrphans(idx) {
    var known = Object.create(null);
    idx.children.forEach(function (e) { known[e.id] = true; });
    var extra = entriesFromIds(scanChildIds().filter(function (id) { return !known[id]; }));
    if (extra.length) { idx.children = idx.children.concat(extra); idx.rebuilt = true; }
    return idx;
  }

  function loadIndex() {
    var main = readIndex(parse(safeGet(KEYS.index)));
    if (main && main.error) { var e = defaultIndex(); e.error = main.error; return e; }
    if (main) return addOrphans(main);
    var rawBak = safeGet(bakKey(KEYS.index));
    var bak = readIndex(parse(rawBak));
    if (bak && bak.error) { var e2 = defaultIndex(); e2.error = bak.error; return e2; }
    if (bak) {                                        // פגום/חסר → שחזור מ-:bak
      try { be().setItem(KEYS.index, rawBak); } catch (e3) { /* נשחזר שוב בטעינה הבאה */ }
      return addOrphans(bak);
    }
    return rebuildIndex() || defaultIndex();
  }

  function saveIndex(index) {
    if (index && index.error) return fail(index.error);   // אינדקס שלא נקרא (גרסה חדשה) – לא דורסים
    index.schemaVersion = ver();
    var out = {};
    Object.keys(index).forEach(function (k) { if (k !== 'rebuilt') out[k] = index[k]; });   // דגל ארעי לא נשמר
    return safeWrite(KEYS.index, out);
  }

  // ---------- ילדים ----------
  function buildChild(o, now) {
    var stations = {};
    ['0', '1', '2', '3', '4', '5', '6'].forEach(function (s) {
      stations[s] = { status: s === '0' ? 'available' : 'locked', seed: LT.util.newSeed(), startedAt: null, doneAt: null, tasks: {}, flags: [] };
    });
    function exp() { return { status: 'locked', seed: LT.util.newSeed(), rounds: [], extraRound: false, followup: null }; }
    return {
      schemaVersion: ver(), id: LT.util.newId(), createdAt: now, updatedAt: now,
      profile: { nickname: cleanNick(o.nickname), avatar: cleanAvatar(o.avatar), grade: cleanGrade(o.grade),
                 track: o.track === 'short' ? 'short' : 'full', foundations: null, audioCheck: null },
      parentQ: null, childQ: [],
      assessment: { stations: stations, responses: [], verify: null },
      experiments: { V: exp(), D: exp() },
      practice: { leitner: {}, sessions: [], responses: [] },
      session: null, log: []
    };
  }

  // ילד תקין-במבנה: אובייקט עם id מחרוזת ועם profile אובייקט. אחרת "פגום" (broken).
  function isChild(v) { return isObj(v) && typeof v.id === 'string' && isObj(v.profile); }

  // null = חסר/פגום (מנסים :bak). { error: 'version' } = נתונים מגרסה חדשה. אחרת הילד אחרי נירמול (לא זורק).
  function readChild(p, id) {
    if (p.state !== 'ok' || !isChild(p.value) || p.value.id !== id) return null;
    var m = migrate(p.value);
    if (m.error === 'version') return { error: 'version' };
    if (m.error) return null;
    return normalizeChild(m, id);
  }

  function writeChild(child) { return safeWrite(childKey(child.id), child); }   // בלי לגעת ב-updatedAt

  function summary(child) {
    var e = { id: child.id, nickname: child.profile.nickname, avatar: child.profile.avatar, grade: child.profile.grade, createdAt: child.createdAt };
    if (e.nickname === FALLBACK_NICK) e.nickBad = true;
    return e;
  }

  // מחזיר child, או { error } אם נכשל (שונה מהחוזה: החוזה לא מגדיר כשל)
  function createChild(o) {
    var idx = loadIndex();
    if (idx.error) return { error: idx.error };
    var child = buildChild(o || {}, LT.util.now());
    var r = writeChild(child);
    if (!r.ok) return { error: r.error };
    idx.children.push(summary(child));
    r = saveIndex(idx);
    if (!r.ok) { removeChildKeys(child.id); return { error: r.error }; }
    return child;
  }

  function loadChild(id) {
    var key = childKey(id), pm = parse(safeGet(key));
    var main = readChild(pm, id);
    if (main && main.error) return { error: main.error };
    if (main) return { child: main, recovered: false };
    var rawBak = safeGet(bakKey(key)), pb = parse(rawBak);
    var bak = readChild(pb, id);
    if (bak && bak.error) return { error: bak.error };
    if (bak) {
      try { be().setItem(key, rawBak); } catch (e) { /* נשחזר שוב בטעינה הבאה */ }
      return { child: bak, recovered: true };
    }
    return { error: (pm.state === 'missing' && pb.state === 'missing') ? 'missing' : 'corrupt' };
  }

  function saveChild(child) {
    child.updatedAt = LT.util.now();
    if (child.log && child.log.length > 200) child.log = child.log.slice(-200);
    return writeChild(child);
  }

  // true רק אם שני המפתחות באמת נעלמו
  function removeChildKeys(id) {
    try {
      var k = childKey(id);
      be().removeItem(k); be().removeItem(bakKey(k));
      return be().getItem(k) == null && be().getItem(bakKey(k)) == null;
    } catch (e) { return false; }
  }

  // סדר המחיקה: קודם האינדקס, אחר כך מפתחות הילד. אם שמירת האינדקס נכשלה – שום דבר לא נמחק.
  // אם מחיקת המפתחות נכשלה (נדיר מאוד) – מוחזרת שגיאה, והילד יופיע שוב ברשימה (addOrphans) במקום להיעלם ולהישאר "יתום" בשקט.
  function deleteChild(id) {
    var idx = loadIndex();
    if (idx.error) return fail(idx.error);
    idx.children = idx.children.filter(function (c) { return c.id !== id; });
    var r = saveIndex(idx);
    if (!r.ok) return r;
    return removeChildKeys(id) ? { ok: true } : fail('unavailable');
  }

  // ---------- ייצוא ----------
  function exportAll(now) {
    if (now == null) now = LT.util.now();
    var idx = loadIndex();
    idx.lastBackupAt = now;
    saveIndex(idx);                  // עדכון "גיבוי אחרון"; כשל בשמירה לא מונע את הייצוא עצמו
    var children = {}, list = [], unreadable = [];
    idx.children.forEach(function (c) {
      var r = loadChild(c.id);
      if (r.child) { children[c.id] = r.child; list.push(c); } else unreadable.push(c.id);
    });
    var exported = LT.util.clone(idx);
    exported.children = list;
    delete exported.error;
    delete exported.rebuilt;
    var file = { app: 'LearnTune', schemaVersion: ver(), exportedAt: now, index: exported, children: children };
    // ילדים שלא נקראו לא נכנסים ל-children (הייבוא לא יכול להשתמש בהם), אבל הטקסט הגולמי של המפתחות שלהם נשמר בשדה
    // אופציונלי unreadableRaw – כדי שהגיבוי (גם זה שלפני ייבוא "החלפה") לא ישמיט אותם בשקט. הייבוא מתעלם משדה זה.
    var raw = {};
    unreadable.forEach(function (id) {
      [childKey(id), bakKey(childKey(id))].forEach(function (k) { var v = safeGet(k); if (v != null) raw[k] = v; });
    });
    if (Object.keys(raw).length) file.unreadableRaw = raw;
    // מזהי ילדים שלא נקראו. לא-ניתן-למנייה, כדי שלא ייכנס לקובץ עצמו (JSON.stringify מתעלם ממנו).
    Object.defineProperty(file, 'unreadable', { value: unreadable, enumerable: false });
    return file;
  }

  // ---------- ייבוא ----------
  // מזהי ילדים שברשימה המקומית ושלא ניתן לקרוא. ייבוא "החלפה" מוחק אותם, ומיזוג עם אותו id דורס אותם (ה-UI מזהיר ומוריד גיבוי).
  function localUnreadableIds() {
    var out = [];
    loadIndex().children.forEach(function (e) { if (!loadChild(e.id).child) out.push(e.id); });
    return out;
  }

  function parseImport(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return { ok: false, error: 'json' }; }
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.app !== 'LearnTune') return { ok: false, error: 'app' };
    var v = data.schemaVersion;
    if (typeof v === 'number' && (v > ver() || v < 1)) return { ok: false, error: 'version' };
    if (typeof v !== 'number') return { ok: false, error: 'shape' };

    var idx = data.index, ch = data.children;
    if (!isIndex(idx) || !isObj(ch)) return { ok: false, error: 'shape' };
    var ids = Object.keys(ch);
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i], c = ch[id];
      if (!isSafeId(id) || !isChild(c) || c.id !== id || !isNum(c.updatedAt)) return { ok: false, error: 'shape' };
      var mc = migrate(c);
      if (mc.error) return { ok: false, error: mc.error === 'version' ? 'version' : 'shape' };
      ch[id] = normalizeChild(mc, id);                // ממשיכים עם הגרסה המנורמלת (לא זורק)
    }
    var mi = migrate(idx);
    if (mi.error) return { ok: false, error: mi.error === 'version' ? 'version' : 'shape' };
    normalizeIndex(idx);                              // מסנן רשומות פגומות (null, בלי id תקין, כפולות)
    var order = [], inOrder = Object.create(null);
    for (var j = 0; j < idx.children.length; j++) {
      var eid = idx.children[j].id;
      if (!has(ch, eid)) return { ok: false, error: 'shape' };   // רשומה בלי ילד בקובץ
      inOrder[eid] = true; order.push(eid);
    }
    ids.forEach(function (cid) { if (!inOrder[cid]) order.push(cid); });   // ילד בלי רשומה: הרשומה נבנית ממנו
    idx.children = order.map(function (cid) { return summary(ch[cid]); }); // הרשומות נבנות מהילדים המנורמלים

    var preview = { localUnreadable: localUnreadableIds(), children: ids.map(function (cid) {
      var local = loadChild(cid), imp = ch[cid];
      return { id: cid, nickname: imp.profile.nickname, conflict: !!local.child,
               newer: local.child ? imp.updatedAt > local.child.updatedAt : true };
    }) };
    return { ok: true, data: data, preview: preview };
  }

  function listKeys() {
    var b = be(), out = [], n = b.length;
    for (var i = 0; i < n; i++) { var k = b.key(i); if (k && k.indexOf(P) === 0) out.push(k); }
    return out;
  }
  // תמונת מצב של כל מפתחות LearnTune (חוץ מ-debug) – לשחזור אם ייבוא נכשל באמצע
  function snapshot() {
    var s = {};
    listKeys().forEach(function (k) { if (k !== KEYS.debug) s[k] = be().getItem(k); });
    return s;
  }
  function restore(s) {
    try {
      listKeys().forEach(function (k) { if (k !== KEYS.debug && !(k in s)) be().removeItem(k); });
      Object.keys(s).forEach(function (k) { be().setItem(k, s[k]); });
    } catch (e) { /* best effort */ }
  }

  function doMerge(data) {
    var idx = loadIndex();
    if (idx.error) return fail(idx.error);
    var added = 0, replaced = 0, skipped = 0;
    Object.keys(data.children).forEach(function (id) {
      var imp = data.children[id];
      var local = loadChild(id);
      var isNew = !local.child, newer = !isNew && imp.updatedAt > local.child.updatedAt;
      if (!isNew && !newer) { skipped++; return; }
      var r = writeChild(imp);
      if (!r.ok) throw Object.assign(new Error('write'), { result: r });
      var entry = summary(imp), pos = -1;
      idx.children.forEach(function (c, i) { if (c.id === id) pos = i; });
      if (pos >= 0) idx.children[pos] = entry; else idx.children.push(entry);
      if (isNew) added++; else replaced++;
    });
    var r2 = saveIndex(idx);
    if (!r2.ok) return r2;
    return { ok: true, added: added, replaced: replaced, skipped: skipped };
  }

  function doReplace(data) {
    var ids = Object.keys(data.children), keep = Object.create(null);
    ids.forEach(function (id) {
      keep[id] = true;
      var r = writeChild(data.children[id]);
      if (!r.ok) throw Object.assign(new Error('write'), { result: r });
    });
    listKeys().forEach(function (k) {            // מחיקת ילדים מקומיים שאינם בקובץ (כולל יתומים)
      if (k.indexOf(KEYS.childPrefix) !== 0) return;
      var id = k.slice(KEYS.childPrefix.length).replace(/:bak$/, '');
      if (!keep[id]) be().removeItem(k);
    });
    var idx = normalizeIndex(LT.util.clone(data.index));
    var r2 = saveIndex(idx);
    if (!r2.ok) return r2;
    return { ok: true, added: ids.length, replaced: 0, skipped: 0 };
  }

  // mode: 'merge' | 'replace'. ה-UI מוריד קודם קובץ גיבוי (04 §0 I-8). כשל → כל המצב הקודם משוחזר.
  function applyImport(data, mode) {
    if (mode !== 'merge' && mode !== 'replace') throw new Error('applyImport: mode');
    var snap = snapshot();
    try {
      var r = mode === 'replace' ? doReplace(data) : doMerge(data);
      if (!r.ok) restore(snap);
      return r;
    } catch (e) {
      restore(snap);
      return e && e.result ? e.result : fail(classify(e));
    }
  }

  // ---------- מסך השגיאה: ייצוא גולמי ואיפוס (H1) ----------
  // מחרוזת JSON { "<מפתח>": "<הטקסט השמור, בדיוק כפי שהוא>" } לכל מפתחות learntune:*. לא מפרסר ולא מנרמל, ולכן עובד גם על נתונים פגומים.
  function exportRaw() {
    var raw = {};
    try { listKeys().forEach(function (k) { var v = be().getItem(k); if (v != null) raw[k] = v; }); }
    catch (e) { /* מחזיר מה שנקרא עד הכשל */ }
    return JSON.stringify(raw, null, 2);
  }

  // מוחק את כל מפתחות learntune:* (כולל :bak ו-debug). בלתי הפיך – ה-UI מוריד ייצוא גולמי קודם.
  function resetAll() {
    try { listKeys().forEach(function (k) { be().removeItem(k); }); }
    catch (e) { return fail(classify(e)); }
    return { ok: true };
  }

  // ---------- מצב debug (לא נכלל בייצוא) ----------
  function getDebug() {
    var off = { enabled: false, clockOffsetMs: 0 };
    try {
      var raw = be().getItem(KEYS.debug);
      if (!raw) return off;
      var d = JSON.parse(raw);
      return { enabled: !!(d && d.enabled), clockOffsetMs: Number(d && d.clockOffsetMs) || 0 };
    } catch (e) { return off; }
  }
  function setDebug(d) {
    try {
      if (!d || !d.enabled) be().removeItem(KEYS.debug);
      else be().setItem(KEYS.debug, JSON.stringify({ enabled: true, clockOffsetMs: Number(d.clockOffsetMs) || 0 }));
      return { ok: true };
    } catch (e) { return fail(classify(e)); }
  }

  LT.storage = {
    KEYS: KEYS, setBackend: setBackend, createMemoryBackend: createMemoryBackend, available: available,
    loadIndex: loadIndex, saveIndex: saveIndex,
    createChild: createChild, loadChild: loadChild, saveChild: saveChild, deleteChild: deleteChild,
    exportAll: exportAll, parseImport: parseImport, applyImport: applyImport, migrate: migrate,
    exportRaw: exportRaw, resetAll: resetAll, AVATARS: AVATARS,
    getDebug: getDebug, setDebug: setDebug
  };
})(typeof window !== 'undefined' ? window : globalThis);
