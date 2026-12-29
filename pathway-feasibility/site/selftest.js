/* Compare the browser version of the method with stored results.

     node site/selftest.js                 Table 1 against expected values in data.js
     node site/selftest.js cases.json      also every case in the file, written by tests/test_site.py:
                                           [{"label": "P", "assumptions": {...}, "evaluate": {...}, "decompose": {...}}]
   Prints the largest difference and exits with 1 if it exceeds 1e-9. */
'use strict';
require('./data.js');
require('./pfr.js');
var fs = require('fs');
var D = globalThis.PFR_DATA, PFR = globalThis.PFR;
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
  compare(D.expected.table1[f], PFR.decompose(D.firms[f], D, f, {}), 'table1.' + f);
});
if (process.argv[2]) {
  JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).forEach(function (c, i) {
    var firm = c.label === null ? D.template : D.firms[c.label];
    compare(c.evaluate, PFR.evaluate(firm, D, c.label, c.assumptions), 'case' + i + '.evaluate');
    compare(c.decompose, PFR.decompose(firm, D, c.label, c.assumptions), 'case' + i + '.decompose');
  });
}
console.log(checked + ' values compared, largest relative difference ' + worst);
process.exit(worst <= 1e-9 ? 0 : 1);
