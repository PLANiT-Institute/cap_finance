/* The thirteen-firm page: one band per firm, the controls under the figure, and the table. */
(function () {
  'use strict';
  var D = window.PFR_WIDE_DATA, M = window.PFRWide, F = window.PFRFigure;
  var LABELS = Object.keys(D.firms);
  var KEYS = ['required', 'lost_furnace_life', 'lost_financial_capacity', 'lost_allocation'];
  var THICKEST = 56;
  var state = { life: 20, pathway: 'Below 2C', T: 2033, commit: 1, unknown_due: 0, financed: 1 };
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var shown = {}, target = {}, rowEls = {}, reveal = calm ? 1 : 0, frame = null;
  var scaleShown = null, scaleTarget = null;

  function el(id) { return document.getElementById(id); }
  function estimated(f) { return D.firms[f].weakest_grade === 'D'; }
  function name(f) { return 'Firm ' + f + (estimated(f) ? ' \u2020' : ''); }
  function assumptions() {
    return { life: state.life, pathway: state.pathway, T: state.T, commit: state.commit,
             unknown_due: state.unknown_due === 1, financed: state.financed };
  }

  /* The scale depends only on the pathway and the target year, as on the first page. */
  function scaleFor() {
    var most = 0;
    LABELS.forEach(function (f) { most = Math.max(most, M.required(D.firms[f], D, state.pathway, state.T)); });
    return most > 0 ? THICKEST / most : 1;
  }

  function buildRows() {
    var host = el('rows');
    LABELS.forEach(function (f) {
      var q = D.firms[f], n = q.furnaces.length, row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = '<div class="who"><strong>' + name(f) + '</strong><div>' + q.region + ', ' + n +
        (n === 1 ? ' furnace' : ' furnaces') + '</div></div>' +
        '<div class="band"><div class="svg"></div><ul class="lost" hidden></ul></div>' +
        '<div class="out"><b></b><span></span></div>';
      host.appendChild(row);
      rowEls[f] = { svg: row.querySelector('.svg'), lost: row.querySelector('.lost'),
                    big: row.querySelector('.out b'), small: row.querySelector('.out span') };
    });
  }

  function drawBands() {
    LABELS.forEach(function (f) {
      var r = rowEls[f], W = Math.floor(r.svg.clientWidth);
      if (W < 40) { return; }
      var roomy = W >= 680;
      r.svg.innerHTML = F.band(shown[f], W, { scale: scaleShown, labels: roomy, reveal: reveal });
      r.lost.hidden = roomy;
    });
  }

  function writeNumbers(results) {
    var need = 0, can = 0, body = '';
    LABELS.forEach(function (f) {
      var d = results[f], r = rowEls[f], q = D.firms[f];
      need += d.required; can += d.can_convert;
      r.big.textContent = F.mt(d.can_convert) + ' Mt';
      r.small.textContent = F.pct(d.share) + ' of the requirement';
      r.lost.innerHTML = F.PARTS.filter(function (p) { return d[p.key] > 0.05; }).map(function (p) {
        return '<li><span class="sw ' + p.cls + '"></span>' + F.mt(d[p.key]) + ' Mt ' + p.words + '</li>';
      }).join('');
      body += '<tr><th scope="row">' + name(f) + '</th><td>' + q.region + '</td><td>' + F.mt(d.required) + '</td><td>' +
        F.mt(d.limit_furnace_life) + '</td><td>' + F.mt(d.limit_funds_all) + '</td><td>' + F.mt(d.limit_funds_kept) + '</td><td>' +
        F.mt(d.can_convert) + '</td><td>' + F.pct(d.share) + '</td><td>' + (d.binding === 'none' ? 'nothing' : d.binding) + '</td></tr>';
    });
    body += '<tr><th scope="row">All thirteen</th><td></td><td>' + F.mt(need) + '</td><td></td><td></td><td></td><td>' +
      F.mt(can) + '</td><td>' + F.pct(need > 0 ? can / need : 1) + '</td><td></td></tr>';
    el('t-body').innerHTML = body;
    el('fig-title').textContent = 'Together the thirteen firms can convert ' + F.mt(can) + ' of the ' + F.mt(need) +
      ' Mt the pathway requires by ' + state.T;
  }

  function step(from, started, duration, revealFrom, scaleFrom) {
    var now = (window.performance && performance.now()) || Date.now();
    var k = Math.min(1, (now - started) / duration);
    var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    LABELS.forEach(function (f) {
      KEYS.forEach(function (key) { shown[f][key] = from[f][key] + (target[f][key] - from[f][key]) * e; });
    });
    reveal = revealFrom + (1 - revealFrom) * e;
    scaleShown = scaleFrom + (scaleTarget - scaleFrom) * e;
    drawBands();
    frame = k < 1 ? window.requestAnimationFrame(function () { step(from, started, duration, revealFrom, scaleFrom); }) : null;
  }

  function update(first) {
    var results = {}, from = {};
    scaleTarget = scaleFor();
    if (scaleShown === null) { scaleShown = scaleTarget; }
    LABELS.forEach(function (f) {
      results[f] = M.evaluate(D.firms[f], D, assumptions());
      target[f] = {}; from[f] = {};
      KEYS.forEach(function (key) {
        target[f][key] = results[f][key];
        from[f][key] = shown[f] ? shown[f][key] : results[f][key];
      });
      if (!shown[f]) { shown[f] = {}; KEYS.forEach(function (key) { shown[f][key] = results[f][key]; }); }
    });
    writeNumbers(results);
    Array.prototype.forEach.call(document.querySelectorAll('#controls .seg'), function (seg) {
      Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', String(state[seg.getAttribute('data-key')]) === b.getAttribute('data-value') ? 'true' : 'false');
      });
    });
    if (frame) { window.cancelAnimationFrame(frame); frame = null; }
    if (calm) {
      LABELS.forEach(function (f) { KEYS.forEach(function (key) { shown[f][key] = target[f][key]; }); });
      reveal = 1; scaleShown = scaleTarget; drawBands();
    } else {
      var started = (window.performance && performance.now()) || Date.now();
      step(from, started, first ? 1000 : 420, reveal, scaleShown);
    }
  }

  function start() {
    buildRows();
    Array.prototype.forEach.call(document.querySelectorAll('#controls .seg button'), function (b) {
      b.addEventListener('click', function () {
        var key = b.parentNode.getAttribute('data-key'), raw = b.getAttribute('data-value');
        state[key] = key === 'pathway' ? raw : Number(raw);
        update(false);
      });
    });
    var cases = D.expected.cases, lo = 1, hi = 0;
    Object.keys(cases).forEach(function (k) {
      if (k === '1.5C benchmark') { return; }
      lo = Math.min(lo, cases[k].share); hi = Math.max(hi, cases[k].share);
    });
    el('note').textContent = 'These shares are not a score and the firms are not ranked. Across the settings above the thirteen firms can together convert between ' +
      F.pct(lo) + ' and ' + F.pct(hi) + ' of what the below-2\u00B0C pathway requires, and ' + F.pct(cases['1.5C benchmark'].share) +
      ' of what the 1.5\u00B0C pathway requires. A dagger marks a firm with at least one estimated input; the share of such a firm can move a long way when the estimate is replaced.';
    update(true);
    var pending = null;
    window.addEventListener('resize', function () {
      window.clearTimeout(pending);
      pending = window.setTimeout(function () { drawBands(); update(false); }, 120);
    });
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start); } else { start(); }
})();
