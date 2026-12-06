// LearnTune – router: ניווט לפי hash, בלי שרת (04 §5.3).
// מסלולים: '#/' · '#/voice' · '#/child/:id/map' · ... ; '#debug' מדליק מצב debug ומפנה ל-'#/'.
(function (root) {
  'use strict';
  var LT = root.LT = root.LT || {};

  var routes = [];
  var notFound = null;
  var started = false;
  var currentRoute = null;

  // '#/child/abc/map?x=1' → ['child','abc','map']
  function segments(hash) {
    var s = String(hash || '').replace(/^#/, '').split('?')[0];
    return s.split('/').filter(function (p) { return p.length > 0; });
  }

  function decode(s) { try { return decodeURIComponent(s); } catch (e) { return s; } }

  function on(pattern, handler) {
    routes.push({ pattern: pattern, parts: segments(pattern), handler: handler });
  }

  function match(route, parts) {
    if (route.parts.length !== parts.length) return null;
    var params = {};
    for (var i = 0; i < parts.length; i++) {
      var rp = route.parts[i];
      if (rp.charAt(0) === ':') params[rp.slice(1)] = decode(parts[i]);
      else if (rp !== parts[i]) return null;
    }
    return params;
  }

  // '#debug' → כותבים learntune:debug ומפנים לבית. אם כבר דלוק, ההיסט הקיים נשמר.
  function enableDebug() {
    var d = LT.storage.getDebug();
    LT.storage.setDebug({ enabled: true, clockOffsetMs: d.enabled ? d.clockOffsetMs : 0 });
    root.location.replace(root.location.pathname + root.location.search + '#/');
  }

  function dispatch() {
    var hash = root.location.hash || '';
    if (hash === '#debug') { enableDebug(); return; }
    var parts = segments(hash);
    for (var i = 0; i < routes.length; i++) {
      var params = match(routes[i], parts);
      if (params) {
        currentRoute = { pattern: routes[i].pattern, params: params, hash: hash || '#/' };
        routes[i].handler(params);
        return;
      }
    }
    currentRoute = null;
    if (notFound) notFound(parts); else go('#/');
  }

  function go(hash) {
    if (hash.charAt(0) !== '#') hash = '#' + hash;
    if ((root.location.hash || '#/') === hash) dispatch();    // אותו מסלול: מרעננים
    else root.location.hash = hash;
  }

  function start() {
    if (!started) { started = true; root.addEventListener('hashchange', dispatch); }
    dispatch();
  }

  LT.router = {
    on: on, go: go, start: start, refresh: dispatch,
    setNotFound: function (fn) { notFound = fn; },
    current: function () { return currentRoute; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
