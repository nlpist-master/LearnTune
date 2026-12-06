// LearnTune – ui/home: מסך הבית (כרטיסי ילדים, הוספה/מחיקה, גיבוי וייבוא), הגדרות קול, "איך הכלי עובד"
// ומסכי ביניים לאזורים שיגיעו בשלבים הבאים (מפת הילד, אזור ההורים). 02 §1.1.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.ui = LT.ui || {};
  LT.ui.screens = LT.ui.screens || {};

  var dom = LT.util.dom, h = dom.h;
  var AVATARS = LT.storage.AVATARS;   // מקור יחיד ב-storage (שם גם מאומת אווטאר בקריאה)
  var STATIONS_TOTAL = 7;   // תחנות 0–6

  function C() { return LT.ui.components; }
  function TX() { return LT.data.texts; }

  // ---------- עזרים משותפים ----------
  function backBar() {
    return h('div', { class: 'back-bar' }, C().button({ textHe: TX().home.homeBack, href: '#/', kind: 'ghost', icon: '→', action: 'back-home' }));
  }

  // קבוצת רדיו: items = [{ value, label, hint, ariaLabel }]
  function radioGroup(name, legend, items, checked, cls) {
    var fs = h('fieldset', { class: 'field-group ' + (cls || '') }, h('legend', {}, legend));
    items.forEach(function (it) {
      fs.appendChild(h('label', { class: 'opt' }, [
        h('input', { type: 'radio', name: name, value: it.value, checked: it.value === checked, 'aria-label': it.ariaLabel }),
        h('span', { class: 'opt-text' }, [
          h('span', { class: 'opt-label' }, it.label),
          it.hint ? h('span', { class: 'opt-hint' }, it.hint) : null
        ])
      ]));
    });
    return fs;
  }
  function checkedValue(root_, name) {
    var el = root_.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : null;
  }
  function updateSettings(patch) {
    var idx = LT.storage.loadIndex();
    Object.keys(patch).forEach(function (k) { idx.settings[k] = patch[k]; });
    var r = LT.storage.saveIndex(idx);
    if (!r.ok) LT.app.reportSaveError(r);
    return r.ok;
  }

  // ---------- מסך הבית ----------
  function renderHome(container, flash, flashKind) {
    var T = TX().home, c = C();
    var index = LT.storage.loadIndex();
    dom.clear(container);

    var page = h('div', { class: 'page home' });
    page.appendChild(h('header', { class: 'home-header' }, [
      h('h1', { class: 'brand', tabindex: '-1' }, c.enWord(T.brand)),
      h('p', { class: 'tagline' }, T.tagline)
    ]));
    page.appendChild(h('section', { class: 'card info-card', 'aria-labelledby': 'explain-title' }, [
      h('h2', { id: 'explain-title' }, T.explainTitle),
      h('p', {}, T.explain),
      h('p', { class: 'strong' }, T.notDiagnosis),
      h('p', { class: 'muted' }, T.privacy)
    ]));
    if (flash) page.appendChild(c.notice(flash, flashKind || 'success'));
    if (index.rebuilt) page.appendChild(rebuiltNotice(container));
    var banner = null;
    try { banner = backupBanner(index, container); } catch (e) { banner = null; }   // נתונים פגומים לא יפילו את המסך
    if (banner) page.appendChild(banner);
    page.appendChild(childrenSection(index, container));
    page.appendChild(dataSection(index, container));
    page.appendChild(h('nav', { class: 'home-links' }, [
      c.button({ textHe: T.voiceLink, href: '#/voice', icon: '🔊', action: 'go-voice' }),
      c.button({ textHe: T.aboutLink, href: '#/about', action: 'go-about' })
    ]));
    container.appendChild(page);
  }

  // הודעה: רשימת הילדים נבנתה מחדש מהמפתחות השמורים (M4). מציעה ייצוא גיבוי.
  function rebuiltNotice(container) {
    var T = TX().home, c = C();
    return h('div', { class: 'notice notice-warn index-rebuilt', role: 'status' }, [
      h('span', {}, T.indexRebuilt),
      c.button({ textHe: T.backupNow, kind: 'primary', action: 'export-rebuilt', onClick: function () { doExport(container); } })
    ]);
  }

  // תזכורת גיבוי: ≥ backupReminderDays מהגיבוי האחרון, או מיצירת הילד הראשון אם מעולם לא גובה
  function backupBanner(index, container) {
    if (!index.children.length) return null;
    var T = TX().home, c = C(), now = LT.util.now();
    var never = !index.lastBackupAt;
    var ref = never ? Math.min.apply(null, index.children.map(function (x) { return (x && x.createdAt) || now; })) : index.lastBackupAt;
    if (now - ref < LT.config.backupReminderDays * LT.util.DAY) return null;
    var days = Math.floor((now - ref) / LT.util.DAY);
    return h('div', { class: 'notice notice-warn backup-banner', role: 'status' }, [
      h('span', {}, never ? T.backupNever : c.fmt(T.backupDue, { days: days })),
      c.button({ textHe: T.backupNow, kind: 'primary', action: 'export-banner', onClick: function () { doExport(container); } })
    ]);
  }

  function childrenSection(index, container) {
    var T = TX().home, c = C();
    var body;
    if (index.children.length) {
      body = h('div', { class: 'child-grid' }, index.children.map(function (e) { return safeChildCard(e, container); }));
    } else {
      body = h('p', { class: 'muted empty' }, T.noChildren);
    }
    return h('section', { 'aria-labelledby': 'children-title' }, [
      h('div', { class: 'section-head' }, [
        h('h2', { id: 'children-title' }, T.childrenTitle),
        c.button({ textHe: T.addChild, kind: 'primary', big: true, action: 'add-child', onClick: function () { openAddChild(container); } })
      ]),
      body
    ]);
  }

  // כרטיס אחד שנכשל ברינדור לא מפיל את המסך: במקומו כרטיס "פגום" שאפשר למחוק (H1)
  function safeChildCard(entry, container) {
    try { return childCard(entry, container); }
    catch (e) {
      try { root.console.warn('[LearnTune] child card failed', e); } catch (e2) { /* ignore */ }
      return brokenCard(entry, container);
    }
  }

  // כרטיס פגום: תלוי רק ב-entry.id. המחיקה תמיד דורשת הקלדת "מחיקה" (אין ביטחון בכינוי).
  function brokenCard(entry, container) {
    var T = TX().home, c = C();
    var id = entry && typeof entry.id === 'string' ? entry.id : null;
    var card = h('article', { class: 'card child-card child-card-broken', 'data-child-id': id }, [
      h('div', { class: 'child-head' }, [h('h3', { class: 'child-name' }, T.unnamedChild)]),
      c.notice(T.cardBroken, 'error')
    ]);
    if (id !== null) {
      card.appendChild(h('div', { class: 'btn-row' }, c.button({
        textHe: T.deleteChild, kind: 'danger-outline', action: 'delete-child',
        onClick: function () { openDelete({ id: id, nickname: T.unnamedChild, nickBad: true }, container); }
      })));
    }
    return card;
  }

  function childCard(entry, container) {
    var T = TX().home, c = C();
    var res = LT.storage.loadChild(entry.id);
    var track = res.child ? T.trackLabel[res.child.profile.track] : '';
    var meta = [T.gradeLabel[entry.grade] || entry.grade, track].filter(Boolean).join(' · ');
    var card = h('article', { class: 'card child-card', 'data-child-id': entry.id }, [
      h('div', { class: 'child-head' }, [
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, entry.avatar),
        h('div', {}, [h('h3', { class: 'child-name' }, entry.nickname), h('p', { class: 'muted child-meta' }, meta)])
      ])
    ]);
    var del = c.button({
      textHe: T.deleteChild, kind: 'danger-outline', action: 'delete-child',
      ariaLabel: c.fmt(T.ariaDelete, { name: entry.nickname }), onClick: function () { openDelete(entry, container); }
    });
    if (res.error) {
      card.appendChild(c.notice(T.cardBroken, 'error'));
      card.appendChild(h('div', { class: 'btn-row' }, del));
      return card;
    }
    var stations = (res.child.assessment && res.child.assessment.stations) || {};
    var done = Object.keys(stations).filter(function (k) { return stations[k].status === 'done'; }).length;
    card.appendChild(h('p', { class: 'child-progress-text' }, done ? c.fmt(T.stationsDone, { n: done, total: STATIONS_TOTAL }) : T.notStarted));
    card.appendChild(c.progress(done, STATIONS_TOTAL));
    if (res.recovered) card.appendChild(h('p', { class: 'muted' }, T.cardRecovered));
    var id = encodeURIComponent(entry.id);
    card.appendChild(h('div', { class: 'btn-row' }, [
      c.button({ textHe: T.continue, kind: 'primary', big: true, href: '#/child/' + id + '/map', action: 'continue', ariaLabel: c.fmt(T.ariaContinue, { name: entry.nickname }) }),
      c.button({ textHe: T.parentReport, href: '#/child/' + id + '/parents/summary', action: 'report', ariaLabel: c.fmt(T.ariaReport, { name: entry.nickname }) }),
      c.button({ textHe: res.child.parentQ ? T.parentQDone : T.parentQ, href: '#/child/' + id + '/parentq', action: 'parent-q', ariaLabel: c.fmt(T.ariaParentQ, { name: entry.nickname }) }),
      del
    ]));
    return card;
  }

  // ---------- הוספת ילד ----------
  function openAddChild(container) {
    var T = TX().home, c = C();
    var nick = h('input', { type: 'text', id: 'child-nickname', maxlength: '20', autocomplete: 'off', 'data-autofocus': 'true', 'aria-describedby': 'nick-hint' });
    var err = h('p', { class: 'form-error', role: 'alert' });
    var avatarGroup = h('fieldset', { class: 'field-group avatar-group' }, h('legend', {}, T.avatarLegend));
    AVATARS.forEach(function (a, i) {
      avatarGroup.appendChild(h('label', { class: 'avatar-opt' }, [
        h('input', { type: 'radio', name: 'avatar', value: a, checked: i === 0, 'aria-label': c.fmt(T.avatarAria, { emoji: a }) }),
        h('span', { class: 'avatar-tile', 'aria-hidden': 'true' }, a)
      ]));
    });
    var body = h('div', { class: 'form' }, [
      h('div', { class: 'field' }, [
        h('label', { for: 'child-nickname' }, T.nicknameLabel), nick,
        h('p', { id: 'nick-hint', class: 'hint' }, T.nicknameHint)
      ]),
      radioGroup('grade', T.gradeLegend, ['ד', 'ה', 'אחר'].map(function (g) { return { value: g, label: T.gradeOptions[g] }; }), null, 'inline'),
      avatarGroup,
      radioGroup('track', T.trackLegend, [
        { value: 'full', label: T.trackFull, hint: T.trackFullHint },
        { value: 'short', label: T.trackShort, hint: T.trackShortHint }
      ], 'full'),
      err
    ]);

    var ctrl;
    function save() {
      err.textContent = '';
      var nickname = nick.value.trim(), grade = checkedValue(body, 'grade');
      if (!nickname) { err.textContent = T.errNickname; nick.focus(); return false; }
      if (!grade) { err.textContent = T.errGrade; return false; }
      var res = LT.storage.createChild({ nickname: nickname, grade: grade, avatar: checkedValue(body, 'avatar'), track: checkedValue(body, 'track') });
      ctrl.close();
      if (res.error) { LT.app.reportSaveError({ ok: false, error: res.error }); return false; }
      renderHome(container, T.childAdded);
      return false;
    }
    nick.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); save(); } });
    ctrl = c.modal({
      titleHe: T.addTitle, bodyEl: body,
      actions: [{ id: 'save-child', textHe: T.save, kind: 'primary', onClick: save }, { id: 'cancel', textHe: T.cancel }]
    });
  }

  // ---------- מחיקת ילד: מחייבת הקלדת הכינוי (או המילה "מחיקה" כשהכינוי אינו אמין) ----------
  function openDelete(entry, container) {
    var T = TX().home, c = C();
    var byWord = !!entry.nickBad || typeof entry.nickname !== 'string' || !entry.nickname;
    var name = typeof entry.nickname === 'string' && entry.nickname ? entry.nickname : T.unnamedChild;
    var expected = byWord ? T.deleteWord : entry.nickname;
    var input = h('input', { type: 'text', id: 'delete-confirm', autocomplete: 'off', 'data-autofocus': 'true', 'aria-label': byWord ? T.deleteInputLabelWord : T.deleteInputLabel });
    var body = h('div', { class: 'form' }, [h('p', {}, c.fmt(byWord ? T.deleteExplainWord : T.deleteExplain, { name: name })), input]);
    function matches() { return input.value.trim() === expected; }
    var ctrl = c.modal({
      titleHe: c.fmt(T.deleteTitle, { name: name }), bodyEl: body,
      actions: [
        {
          id: 'delete-confirm-btn', textHe: T.deleteConfirm, kind: 'danger', disabled: true,
          onClick: function (cc) {
            if (!matches()) return false;
            cc.close();
            var r = LT.storage.deleteChild(entry.id);
            if (!r.ok) LT.app.reportSaveError(r);
            renderHome(container, r.ok ? T.childDeleted : null);
            return false;
          }
        },
        { id: 'cancel', textHe: T.cancel }
      ]
    });
    input.addEventListener('input', function () { ctrl.setDisabled('delete-confirm-btn', !matches()); });
  }

  // ---------- נתונים וגיבוי ----------
  function dataSection(index, container) {
    var T = TX().home, c = C();
    var fileInput = h('input', { type: 'file', accept: '.json,application/json', id: 'import-file', hidden: true, 'aria-label': T.importFileLabel });
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      var fr = new root.FileReader();
      fr.onload = function () { fileInput.value = ''; handleImportText(String(fr.result), container); };
      fr.onerror = function () { fileInput.value = ''; c.alert(TX().errors.importRead + ' ' + TX().errors.importNoChange); };
      fr.readAsText(f);
    });
    var last = index.lastBackupAt ? c.fmt(T.lastBackup, { date: LT.util.dateStamp(index.lastBackupAt) }) : T.noBackup;
    return h('section', { class: 'card data-card', 'aria-labelledby': 'data-title' }, [
      h('h2', { id: 'data-title' }, T.dataTitle),
      h('p', {}, T.dataExplain),
      h('p', { class: 'backup-status strong' }, last),
      h('div', { class: 'btn-row' }, [
        c.button({ textHe: T.exportBtn, action: 'export', onClick: function () { doExport(container); } }),
        c.button({ textHe: T.importBtn, action: 'import', onClick: function () { fileInput.click(); } }),
        fileInput
      ])
    ]);
  }

  function doExport(container) {
    var T = TX().home, info = {};
    C().downloadBackup('learntune-backup', info);
    var un = info.unreadable || [];
    if (un.length) renderHome(container, C().fmt(un.length === 1 ? T.exportedPartialOne : T.exportedPartial, { n: un.length, ids: un.join(', ') }), 'warn');   // לא מדלגים בשקט
    else renderHome(container, T.exported);
  }

  function handleImportText(text, container) {
    var T = TX().home, E = TX().errors, c = C();
    var res = LT.storage.parseImport(text);
    if (!res.ok) {
      var msg = { json: E.importJson, app: E.importApp, version: E.importVersion, shape: E.importShape }[res.error] || E.importShape;
      c.alert(msg + ' ' + E.importNoChange, E.importTitle);
      return;
    }
    var n = res.preview.children.length;
    var list = h('ul', { class: 'import-list' }, res.preview.children.map(function (ch) {
      return h('li', { 'data-id': ch.id }, [
        h('strong', {}, ch.nickname), ' – ',
        ch.conflict ? (ch.newer ? T.importConflictNewer : T.importConflictOlder) : T.importNew
      ]);
    }));
    var unreadable = res.preview.localUnreadable || [];   // ילדים מקומיים לא קריאים: החלפה מוחקת אותם, מיזוג עם אותו id דורס
    var body = h('div', { class: 'form' }, [
      unreadable.length ? c.notice(c.fmt(unreadable.length === 1 ? T.importUnreadableOne : T.importUnreadableMany, { n: unreadable.length }), 'warn') : null,
      h('p', { class: 'import-found' }, n === 0 ? T.importFoundNone : n === 1 ? T.importFoundOne : c.fmt(T.importFoundMany, { n: n })),
      list,
      radioGroup('import-mode', T.importModeLegend, [
        { value: 'merge', label: T.modeMerge, hint: T.modeMergeHint },
        { value: 'replace', label: T.modeReplace, hint: T.modeReplaceHint }
      ], 'merge')
    ]);
    c.modal({
      titleHe: T.importTitle, bodyEl: body,
      actions: [
        {
          id: 'import-do', textHe: T.importDo, kind: 'primary',
          onClick: function (ctrl) {
            var mode = checkedValue(body, 'import-mode');
            if (mode === 'replace' || unreadable.length) c.downloadBackup('learntune-before-import');   // 04 §0 I-8: קודם גיבוי המצב הנוכחי (כולל טקסט גולמי של ילדים לא קריאים)
            var r = LT.storage.applyImport(res.data, mode);
            ctrl.close();
            if (!r.ok) { LT.app.reportSaveError(r); renderHome(container); return false; }
            renderHome(container, mode === 'merge' ? c.fmt(T.importDoneMerge, r) : T.importDoneReplace);
            return false;
          }
        },
        { id: 'cancel', textHe: T.cancel }
      ]
    });
  }

  // ---------- הגדרות קול ----------
  var offVoices = null;

  function renderVoice(container) {
    var T = TX().home.voice, c = C();
    if (offVoices) { offVoices(); offVoices = null; }
    dom.clear(container);
    var langBox = h('div', { class: 'voice-langs' });
    container.appendChild(h('div', { class: 'page voice' }, [
      backBar(),
      h('h1', { tabindex: '-1' }, T.title),
      h('p', {}, T.intro),
      h('p', { class: 'muted' }, T.privacy),
      langBox,
      rateSection()
    ]));

    function draw() {
      if (!langBox.isConnected) return;
      dom.clear(langBox);
      if (!root.speechSynthesis) { langBox.appendChild(c.notice(T.noSpeechApi, 'warn')); return; }
      langBox.appendChild(langSection('he'));
      langBox.appendChild(langSection('en'));
    }
    langBox.appendChild(c.notice(T.searching));
    LT.speech.init().then(draw);
    offVoices = LT.speech.onVoicesChanged(draw);
  }

  function langSection(lang) {
    var T = TX().home.voice, c = C();
    var settings = LT.storage.loadIndex().settings;
    var voices = LT.speech.list(lang);
    var sec = h('section', { class: 'card voice-card', 'data-lang': lang, 'aria-labelledby': 'voice-h-' + lang }, [
      h('h2', { id: 'voice-h-' + lang }, lang === 'he' ? T.heTitle : T.enTitle)
    ]);
    if (!voices.length) {
      sec.appendChild(c.notice(c.fmt(T.none, { lang: lang === 'he' ? T.langHe : T.langEn }), 'warn'));
      sec.appendChild(h('div', { class: 'install' }, [
        h('h3', {}, T.installTitle),
        h('p', {}, lang === 'he' ? T.installHe : T.installEn),
        h('p', { class: 'muted' }, T.installAfter)
      ]));
      return sec;
    }
    sec.appendChild(h('p', {}, T.detected));
    sec.appendChild(h('ul', { class: 'voice-list' }, voices.map(function (v) {
      return h('li', { 'data-voice': v.voiceURI }, [c.enWord(v.name), ' ', h('span', { class: 'muted' }, ['(', c.enWord(v.lang), ')'])]);
    })));

    var sel = null;
    if (voices.length > 1) {
      sel = h('select', { id: 'voice-sel-' + lang }, [h('option', { value: '' }, T.autoVoice)].concat(
        voices.map(function (v) { return h('option', { value: v.voiceURI, lang: 'en', dir: 'ltr' }, v.name); })));
      sel.value = settings[lang + 'VoiceURI'] || '';
      if (sel.value !== (settings[lang + 'VoiceURI'] || '')) sel.value = '';
      sel.addEventListener('change', function () {
        var patch = {}; patch[lang + 'VoiceURI'] = sel.value || null;
        updateSettings(patch);
      });
      sec.appendChild(h('div', { class: 'field' }, [h('label', { for: 'voice-sel-' + lang }, T.chooseVoice), sel]));
    }

    var out = h('p', { class: 'test-result', role: 'status' });
    sec.appendChild(h('div', { class: 'btn-row' }, [
      c.button({
        textHe: T.test, icon: '🔊', action: 'test-' + lang,
        onClick: function () {
          out.textContent = T.testing;
          LT.speech.speak(lang === 'he' ? T.sampleHe : T.sampleEn, lang, { voiceURI: sel && sel.value ? sel.value : null }).then(function (r) {
            out.textContent = r.ok ? T.testOk : r.reason === 'no-voice' ? T.testNoVoice : r.reason === 'not-allowed' ? T.testNotAllowed : T.testError;
            out.setAttribute('data-result', r.ok ? 'ok' : (r.reason || 'error'));
          });
        }
      })
    ]));
    sec.appendChild(out);
    return sec;
  }

  function rateSection() {
    var T = TX().home.voice, c = C();
    var rate = LT.storage.loadIndex().settings.rate;
    var sel = h('select', { id: 'voice-rate' }, T.rateOptions.map(function (o) {
      return h('option', { value: String(o.v), selected: Math.abs(o.v - rate) < 0.001 }, o.t);
    }));
    var out = h('p', { class: 'test-result', role: 'status' });
    sel.addEventListener('change', function () {
      out.textContent = updateSettings({ rate: Number(sel.value) }) ? T.rateSaved : '';
    });
    return h('section', { class: 'card', 'aria-labelledby': 'rate-title' }, [
      h('h2', { id: 'rate-title' }, T.rateTitle),
      h('div', { class: 'field' }, [h('label', { for: 'voice-rate' }, T.rateLabel), sel]),
      out
    ]);
  }

  // ---------- מסכי ביניים ----------
  function renderAbout(container) {
    var T = TX().home.about;
    dom.clear(container);
    container.appendChild(h('div', { class: 'page about' }, [
      backBar(),
      h('h1', { tabindex: '-1' }, T.title),
      h('p', {}, T.soon),
      h('ul', { class: 'about-list' }, T.points.map(function (p) { return h('li', {}, p); }))
    ]));
  }

  function renderMapPlaceholder(container, params) {
    var K = TX().kid;
    var res = LT.storage.loadChild(params.id);
    dom.clear(container);
    var page = h('div', { class: 'page' }, [backBar(), h('h1', { tabindex: '-1' }, K.mapTitle)]);
    if (res.error) page.appendChild(C().notice(K.childMissing, 'error'));
    else {
      page.appendChild(h('p', { class: 'child-head' }, [
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, res.child.profile.avatar),
        h('strong', {}, res.child.profile.nickname)
      ]));
      page.appendChild(C().notice(K.mapSoon));
    }
    container.appendChild(page);
  }

  function renderParentsPlaceholder(container, params) {
    var P = TX().parents;
    var res = LT.storage.loadChild(params.id);
    dom.clear(container);
    var page = h('div', { class: 'page' }, [backBar(), h('h1', { tabindex: '-1' }, P.title)]);
    if (res.error) page.appendChild(C().notice(TX().kid.childMissing, 'error'));
    else {
      page.appendChild(h('p', { class: 'strong' }, res.child.profile.nickname));
      page.appendChild(h('p', { class: 'muted' }, C().fmt(P.tabLabel, { tab: P.tabs[params.tab] || params.tab })));
      page.appendChild(C().notice(P.soon));
    }
    container.appendChild(page);
  }

  function renderComingLater(container) {
    var K = TX().kid;
    dom.clear(container);
    container.appendChild(h('div', { class: 'page' }, [backBar(), h('h1', { tabindex: '-1' }, K.comingLaterTitle), C().notice(K.comingLater)]));
  }

  LT.ui.screens.home = { render: function (container) { renderHome(container); } };
  LT.ui.screens.voice = { render: renderVoice };
  LT.ui.screens.about = { render: renderAbout };
  // מסכי ביניים: מודולים מאוחרים (kid-map.js, parents.js...) יגדירו LT.ui.screens.map / .parents והם יגברו על אלה
  LT.ui.screens.mapPlaceholder = { render: renderMapPlaceholder };
  LT.ui.screens.parentsPlaceholder = { render: renderParentsPlaceholder };
  LT.ui.screens.comingLater = { render: renderComingLater };
})(typeof window !== 'undefined' ? window : globalThis);
