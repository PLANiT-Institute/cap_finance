/* The "Method and data" page: the two paragraphs with stored numbers and the furnace chart. */
(function () {
  'use strict';
  var D = window.PFR_DATA, F = window.PFRFigure;
  var firms = Object.keys(D.firms);

  function el(id) { return document.getElementById(id); }
  function share(v) { return (Math.round(v * 1000) / 10) + '%'; }

  function draw() {
    var host = el('bt-chart'), W = Math.floor(host.clientWidth);
    if (W < 40) { return; }
    var units = D.backtest.filter(function (u) { return u.outcome !== 'in_reline_2020'; });
    host.innerHTML = F.backtestChart(units, firms, W);
  }

  function start() {
    var rb = D.expected.robustness, a = D.expected.backtest['17'], b = D.expected.backtest['20'];
    el('robust').textContent = 'The robustness run takes every combination, ' + rb.sets.toLocaleString('en-US') + ' sets per firm. The requirement is reached in ' +
      firms.map(function (f) { return share(rb.reach[f]) + ' of sets for ' + f; }).join(', ') + '. The condition that binds in the base case is the same in ' +
      firms.map(function (f) { return share(rb.same_binding[f]) + ' for ' + f; }).join(', ') + '. The four firms keep their base-case order in ' + share(rb.same_order) + ' of sets.';
    el('bt-text').textContent = 'If furnace life matters, furnaces past their campaign length should be the ones that get relined or closed. Of the ' + (a.due + a.young) +
      ' furnaces the four firms were running in January 2020, ' + a.due_event + ' of the ' + a.due + ' that had passed 17 years by the end of 2026 were relined, closed or had a decision taken, against ' +
      a.young_event + ' of the ' + a.young + ' younger ones (one-sided Fisher exact test, p = ' + a.p.toFixed(3) + '). With a 20-year rule the counts are ' +
      b.due_event + ' of ' + b.due + ' against ' + b.young_event + ' of ' + b.young + ' (p = ' + b.p.toFixed(3) + ').';
    draw();
    var pending = null;
    window.addEventListener('resize', function () { window.clearTimeout(pending); pending = window.setTimeout(draw, 120); });
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start); } else { start(); }
})();
