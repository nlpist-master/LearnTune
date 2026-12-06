// LearnTune – ui/map: מפת המסע של הילד (#/child/:id/map) – תחנות 0–6 עם סטטוס, כוכב לתחנה שהושלמה, הדמות נוֹבִּי (02 §1.2).
// תחנה שהושלמה = כוכב; התחנה הבאה פועמת; נעולות אפורות. אין טיימר ואין ניקוד מספרי.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};
  LT.ui = LT.ui || {};
  LT.ui.screens = LT.ui.screens || {};

  var dom = LT.util.dom, h = dom.h;
  var IDS = ['0', '1', '2', '3', '4', '5', '6'];     // 7 תחנות (מזהים כפי שהם במודל הנתונים; בתצוגה מספרים 1–7)
  function C() { return LT.ui.components; }
  function K() { return LT.data.texts.kid; }

  function hashFor(id, tail) { return '#/child/' + encodeURIComponent(id) + '/' + tail; }

  function startStation(child, id) {
    var r = LT.ui.run.begin(child, id);
    if (!r.ok) { LT.app.reportSaveError(r); return; }
    LT.router.go(hashFor(child.id, 'run'));
  }

  function stationItem(child, id, isNext) {
    var c = C(), tx = K(), st = child.assessment.stations[id], info = tx.stations[id];
    var status = st.status, n = Number(id) + 1;
    var statusText = tx.stationStatus[status] || '';
    var aria = c.fmt(tx.stationAria, { n: n, name: info.name, status: statusText });
    var cls = 'station station-' + status + (isNext ? ' is-next' : '');
    var badge = h('span', { class: 'station-badge', 'aria-hidden': 'true' }, status === 'locked' ? '🔒' : info.icon);
    var body = h('span', { class: 'station-body' }, [
      h('span', { class: 'station-name' }, c.fmt(tx.run.stationOpenTitle, { n: n, name: info.name })),
      h('span', { class: 'station-blurb' }, info.blurb),
      h('span', { class: 'station-status' }, statusText)
    ]);
    var el;
    if (status === 'available' || status === 'in-progress') {
      el = h('button', { type: 'button', class: cls, 'data-station': id, 'data-status': status, 'aria-label': aria }, [
        badge, body,
        h('span', { class: 'station-go' }, status === 'in-progress' ? tx.stationContinueBtn : tx.stationStartBtn)
      ]);
      el.addEventListener('click', function () { startStation(child, id); });
    } else {
      var kids = [badge, body];
      if (status === 'done') kids.push(h('span', { class: 'star', role: 'img', 'aria-label': tx.starAria, 'data-role': 'star' }, '⭐'));
      el = h('div', { class: cls, 'data-station': id, 'data-status': status, role: 'group', 'aria-label': aria, 'aria-disabled': status === 'locked' ? 'true' : null }, kids);
    }
    return h('li', { class: 'station-li' }, el);
  }

  function render(container, params) {
    var c = C(), tx = K();
    var res = LT.storage.loadChild(params.id);
    dom.clear(container);
    var back = h('div', { class: 'back-bar' }, c.button({ textHe: tx.backToHome, href: '#/', kind: 'ghost', icon: '→', action: 'back-home' }));
    if (res.error) {
      container.appendChild(h('div', { class: 'page kid' }, [back, h('h1', { tabindex: '-1' }, tx.mapTitle), c.notice(tx.childMissing, 'error')]));
      return;
    }
    var child = res.child, stations = child.assessment.stations;
    var done = IDS.filter(function (id) { return stations[id] && stations[id].status === 'done'; }).length;
    var nextId = done === IDS.length ? null : LT.assessment.nextStation(child);
    // נתון לא עקבי (למשל תחנה קודמת הושלמה והבאה נעולה): התחנה הבאה לפי nextStation תמיד נפתחת, כדי שיהיה לאן להתקדם (ביקורת P2 L6).
    // השינוי בזיכרון בלבד; הוא נשמר כשהילד לוחץ על התחנה (LT.ui.run.begin → saveChild).
    if (nextId && stations[nextId] && stations[nextId].status === 'locked') stations[nextId].status = 'available';
    var name = child.profile.nickname;
    var bubble = done === IDS.length ? tx.mapAllDone : (done === 0 ? c.fmt(tx.mapHello, { name: name }) : tx.mapNext);

    var page = h('div', { class: 'page kid map-page', 'data-screen': 'map' }, [
      back,
      h('header', { class: 'map-header' }, [
        h('span', { class: 'avatar', 'aria-hidden': 'true' }, child.profile.avatar),
        h('h1', { tabindex: '-1' }, c.fmt(tx.mapHeading, { name: name }))
      ]),
      h('div', { class: 'nobi-row' }, [
        c.nobi(done === IDS.length ? 'cheer' : 'wave'),
        h('p', { class: 'nobi-bubble', 'data-role': 'nobi-text' }, bubble),
        c.speakButton(bubble, 'he')
      ]),
      h('div', { class: 'map-progress' }, [
        h('p', { class: 'map-progress-text', 'data-role': 'map-progress' }, c.fmt(tx.mapProgress, { done: done, total: IDS.length })),
        c.progress(done, IDS.length)
      ]),
      h('ol', { class: 'station-path', 'aria-label': tx.stationList }, IDS.map(function (id) { return stationItem(child, id, id === nextId); }))
    ]);
    if (!child.parentQ) {
      page.appendChild(h('p', { class: 'parent-link muted' }, c.button({ textHe: tx.parentLinkText, href: hashFor(child.id, 'parentq'), kind: 'ghost', action: 'parent-q' })));
    }
    container.appendChild(page);
  }

  LT.ui.screens.map = { render: render };
})(typeof window !== 'undefined' ? window : globalThis);
