/* Compare the browser version of the thirteen-firm method with stored results.

     node site/selftest_wide.js                 the table in data_wide.js
     node site/selftest_wide.js cases.json      also every case in the file, written by tests/test_wide.py:
                                                [{"label": "P", "assumptions": {...}, "evaluate": {...}}]
   Prints the largest difference and exits with 1 if it exceeds 1e-9. */
'use strict';
require('./data_wide.js');
require('./wide.js');
var fs = require('fs');
var D = globalThis.PFR_WIDE_DATA, W = globalThis.PFRWide;
var worst = 0, checked = 0;

function compare(want, got, where) {
  Object.keys(want).forEach(function (k) {
    if (typeof want[k] === 'number') {
      var diff = Math.abs(want[k] - got[k]) / Math.max(1, Math.abs(want[k]));
      checked += 1;
      if (!(diff <= worst)) { worst = diff; }
      if (!(diff <= 1e-9)) { console.log('differs: ' + where + '.' + k + ' want ' + want[k] + ' got ' + got[k]); }
    } else if (typeof want[k] === 'string' && k !== 'firm' && want[k] !== got[k]) {
      worst = 1;
      console.log('differs: ' + where + '.' + k + ' want ' + want[k] + ' got ' + got[k]);
    }
  });
}

Object.keys(D.firms).forEach(function (f) {
  compare(D.expected.table[f], W.evaluate(D.firms[f], D, {}), 'table.' + f);
});
if (process.argv[2]) {
  JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).forEach(function (c, i) {
    compare(c.evaluate, W.evaluate(D.firms[c.label], D, c.assumptions), 'case' + i);
  });
}
console.log(checked + ' values compared, largest relative difference ' + worst);
process.exit(worst <= 1e-9 ? 0 : 1);
