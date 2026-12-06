// טוען קובצי js/ של האפליקציה ל-globalThis.LT ב-Node, בסדר שניתן (04 §10.1).
// שימוש: const LT = require('../helpers/load')(['js/core/util.js', 'js/data/config.js', 'js/engine/stats.js']);
'use strict';
const path = require('path');

module.exports = function load(files) {
  for (const f of files) require(path.join(__dirname, '..', '..', f));
  return globalThis.LT;
};
