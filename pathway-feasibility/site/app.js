/* The home page: four firms, the controls under the figure, and the selected firm. */
(function () {
  'use strict';
  var D = window.PFR_DATA, PFR = window.PFR, F = window.PFRFigure;
  var LABELS = Object.keys(D.firms);
  var COUNTRY = { KR: 'Korea', JP: 'Japan' };
  var KEYS = ['required', 'lost_furnace_life', 'lost_financial_capacity', 'lost_allocation'];
  var THICKEST = 64;
  var state = { life: 20, pathway: 'Below 2C', T: 2033, commit: 1, selected: 'N' };
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var shown = {}, target = {}, rowEls = {}, reveal = calm ? 1 : 0, frame = null;

  /* The scale depends only on the pathway and the target year: the largest requirement
     fills the band height. Furnace life and investment settings leave it unchanged. */
  var scaleShown = null, scaleTarget = null;
  function scaleFor() {
    var most = 0;
    LABELS.forEach(function (f) { most = Math.max(most, PFR.required(D.firms[f], D, state.pathway, state.T)); });
    return most > 0 ? THICKEST / most : 1;
  }

  function assumptions() { return { life: state.life, pathway: state.pathway, T: state.T, commit: state.commit }; }
  function el(id) { return document.getElementById(id); }

  function buildRows() {
    var host = el('rows');
    LABELS.forEach(function (f) {
      var q = D.firms[f], row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = '<div class="who"><button type="button" aria-pressed="false">Firm ' + f + '</button><div>' +
        COUNTRY[q.country] + ', ' + q.furnaces.length + ' furnaces</div></div>' +
        '<div class="band"><div class="svg"></div><ul class="lost" hidden></ul></div>' +
        '<div class="out"><b></b><span></span></div>';
      row.querySelector('button').addEventListener('click', function () { state.selected = f; update(false); });
      host.appendChild(row);
      rowEls[f] = { row: row, button: row.querySelector('button'), svg: row.querySelector('.svg'),
                    lost: row.querySelector('.lost'), big: row.querySelector('.out b'), small: row.querySelector('.out span') };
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
    var need = 0, can = 0;
    LABELS.forEach(function (f) {
      var d = results[f], r = rowEls[f];
      need += d.required; can += d.can_convert;
      r.big.textContent = F.mt(d.can_convert) + ' Mt';
      r.small.textContent = F.pct(d.share) + ' of the requirement';
      r.row.classList.toggle('on', f === state.selected);
      r.button.setAttribute('aria-pressed', f === state.selected ? 'true' : 'false');
      r.lost.innerHTML = F.PARTS.filter(function (p) { return d[p.key] > 0.05; }).map(function (p) {
        return '<li><span class="sw ' + p.cls + '"></span>' + F.mt(d[p.key]) + ' Mt ' + p.words + '</li>';
      }).join('');
    });
    el('fig-title').textContent = 'Together the four firms can convert ' + F.mt(can) + ' of the ' + F.mt(need) +
      ' Mt the pathway requires by ' + state.T;
  }

  function joinWords(list) {
    if (list.length < 2) { return list.join(''); }
    return list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
  }

  function writeDetail(results) {
    var f = state.selected, q = D.firms[f], d = results[f], T = state.T;
    var names = { lost_furnace_life: 'furnace life', lost_financial_capacity: 'the money it can raise', lost_allocation: 'its other announced investment' };
    var title;
    if (d.share >= 0.999) {
      title = 'Firm ' + f + ' can convert the whole requirement under these assumptions';
    } else {
      var parts = F.PARTS.map(function (p) { return { key: p.key, lost: d[p.key] }; })
        .sort(function (a, b) { return b.lost - a.lost; });
      var main = parts.filter(function (p, i) { return i === 0 || p.lost >= 0.15 * d.required; });
      title = 'Firm ' + f + ' is held back by ' + joinWords(main.map(function (p) { return names[p.key]; }));
    }
    el('d-title').textContent = title;
    var W = d.limit_furnace_life, rows = [];
    rows.push(['Pathway requires', F.mt(d.required) + ' Mt of blast-furnace capacity converted by ' + T + '.']);
    rows.push(['Furnace life', F.mt(W) + ' Mt comes up for relining or closure by ' + T + '. ' +
      (W >= d.required ? 'That is enough for the whole requirement.' : 'The other ' + F.mt(d.required - W) + ' Mt sits on furnaces that are not due.')]);
    rows.push(['Money it can raise', 'Debt room and free cash to ' + T + ' would pay for ' + F.mt(d.limit_funds_all) + ' Mt if nothing else were financed.']);
    rows.push(['Other announced investment', state.commit === 0 ? 'Left out under this setting.'
      : 'Keeping ' + (state.commit === 1 ? 'all' : 'half') + ' of it leaves funds for ' + F.mt(d.limit_funds_kept) + ' Mt.']);
    rows.push(['Can convert', F.mt(d.can_convert) + ' Mt, ' + F.pct(d.share) + ' of the requirement.']);
    el('d-list').innerHTML = rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('');
    var host = el('d-chart'), cw = Math.floor(host.clientWidth);
    if (cw >= 40) {
      host.innerHTML = F.pathChart(PFR.intensityReach(q, D, f, assumptions()), cw, { baseYear: D.base_year, T: T });
    }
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
      results[f] = PFR.decompose(D.firms[f], D, f, assumptions());
      target[f] = {}; from[f] = {};
      KEYS.forEach(function (key) {
        target[f][key] = results[f][key];
        from[f][key] = shown[f] ? shown[f][key] : results[f][key];
      });
      if (!shown[f]) { shown[f] = {}; KEYS.forEach(function (key) { shown[f][key] = results[f][key]; }); }
    });
    writeNumbers(results);
    writeDetail(results);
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
    var rb = D.expected.robustness, bt = D.expected.backtest['17'];
    el('note').textContent = 'These shares are not a score and the firms are not ranked. Across ' + rb.sets.toLocaleString('en-US') +
      ' sets of assumptions the four firms keep their base-case order in ' + (Math.round(rb.same_order * 1000) / 10) +
      '% of them. What carries information is which condition stops each firm, and by how much.';
    el('backtest').textContent = bt.due_event + ' of ' + bt.due + ' furnaces past a 17-year campaign were relined or closed between 2020 and 2026, against ' +
      bt.young_event + ' of ' + bt.young + ' younger ones. The two money conditions could not be tested this way.';
    update(true);
    var pending = null;
    window.addEventListener('resize', function () {
      window.clearTimeout(pending);
      pending = window.setTimeout(function () { drawBands(); update(false); }, 120);
    });
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start); } else { start(); }
})();
