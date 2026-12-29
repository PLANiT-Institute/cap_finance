/* The "Your firm" page: a form, checked as it is typed, and the result beside it. */
(function () {
  'use strict';
  var D = window.PFR_DATA, PFR = window.PFR, F = window.PFRFigure;
  var NUMBERS = ['steel_Mt', 'emissions_Mt', 'bf_steel_Mt', 'bf_share_2020', 'cut_t_per_t',
                 'debt_room_own', 'free_cash_per_year', 'other_announced_investment', 'already_financed_Mt'];
  var NAMES = { steel_Mt: 'Crude steel', emissions_Mt: 'Emissions', bf_steel_Mt: 'Blast-furnace steel',
                bf_share_2020: 'Blast-furnace share in 2020', cut_t_per_t: 'CO2 removed per tonne converted',
                debt_room_own: 'Debt room', free_cash_per_year: 'Free cash per year',
                other_announced_investment: 'Other announced investment', already_financed_Mt: 'Conversion already financed' };
  var WHY = { furnace_life: 'Furnace life', financing: 'Financing', operating_cash: 'Operating cash' };
  var state = { life: 20, pathway: 'Below 2C', T: 2033, commit: 1 };
  var extra = {};   // fields of a loaded record that the form does not show

  function el(id) { return document.getElementById(id); }
  function num(text) {
    var s = String(text).trim().replace(',', '.');
    return s === '' || isNaN(Number(s)) ? null : Number(s);
  }
  function trim(v) { return String(Math.round(v * 1000) / 1000); }

  function furnaceRow(u) {
    var tr = document.createElement('tr');
    tr.innerHTML = '<td><input aria-label="Furnace name" class="f-unit"></td>' +
      '<td><input aria-label="Last relining, year" class="f-start" inputmode="numeric"></td>' +
      '<td><input aria-label="Announced stop, year" class="f-stop" inputmode="numeric" placeholder="none"></td>' +
      '<td><input aria-label="Share of capacity, per cent" class="f-share" inputmode="decimal"></td>' +
      '<td><button type="button" class="ghost small">Remove</button></td>';
    tr.querySelector('.f-unit').value = u.unit || '';
    tr.querySelector('.f-start').value = u.last_relining === undefined ? '' : u.last_relining;
    tr.querySelector('.f-stop').value = u.announced_stop === null || u.announced_stop === undefined ? '' : u.announced_stop;
    tr.querySelector('.f-share').value = u.share === undefined ? '' : trim(u.share * 100);
    tr.querySelector('button').addEventListener('click', function () { tr.parentNode.removeChild(tr); refresh(); });
    return tr;
  }

  function fill(firm) {
    NUMBERS.forEach(function (k) {
      el(k).value = typeof firm[k] !== 'number' ? '' : k === 'bf_share_2020' ? trim(firm[k] * 100) : trim(firm[k]);
    });
    el('country').value = firm.country === 'KR' || firm.country === 'JP' ? firm.country : 'OTHER';
    var body = el('furnaces');
    body.innerHTML = '';
    firm.furnaces.forEach(function (u) { body.appendChild(furnaceRow(u)); });
    extra = {};
    ['debt_room_common5', 'country_gap_usd_per_t'].forEach(function (k) { if (k in firm) { extra[k] = firm[k]; } });
  }

  /* Returns {firm} or {problem}: the first thing that keeps the firm from being evaluated. */
  function read() {
    var firm = {}, i, k, v;
    for (i = 0; i < NUMBERS.length; i++) {
      k = NUMBERS[i]; v = num(el(k).value);
      if (v === null) { return { problem: NAMES[k] + ' needs a number.', at: el(k) }; }
      firm[k] = k === 'bf_share_2020' ? v / 100 : v;
    }
    if (firm.steel_Mt <= 0) { return { problem: 'Crude steel must be above zero.', at: el('steel_Mt') }; }
    if (firm.cut_t_per_t <= 0) { return { problem: 'CO2 removed per tonne converted must be above zero.', at: el('cut_t_per_t') }; }
    if (firm.bf_share_2020 < 0 || firm.bf_share_2020 > 1) { return { problem: 'The blast-furnace share in 2020 must lie between 0 and 100.', at: el('bf_share_2020') }; }
    if (firm.bf_steel_Mt < 0 || firm.emissions_Mt < 0 || firm.free_cash_per_year < 0 || firm.other_announced_investment < 0 || firm.already_financed_Mt < 0) {
      return { problem: 'Only the debt room can be negative.' };
    }
    firm.country = el('country').value;
    firm.furnaces = [];
    var rows = el('furnaces').querySelectorAll('tr'), total = 0;
    if (!rows.length) { return { problem: 'Add at least one furnace.', at: el('add') }; }
    for (i = 0; i < rows.length; i++) {
      var start = num(rows[i].querySelector('.f-start').value), stopText = rows[i].querySelector('.f-stop').value.trim();
      var stop = stopText === '' ? null : num(stopText), share = num(rows[i].querySelector('.f-share').value);
      if (start === null || start < 1950 || start > 2100) { return { problem: 'Furnace ' + (i + 1) + ': give the year of the last relining.', at: rows[i].querySelector('.f-start') }; }
      if (stopText !== '' && (stop === null || stop < 1950 || stop > 2100)) { return { problem: 'Furnace ' + (i + 1) + ': the announced stop must be a year, or empty.', at: rows[i].querySelector('.f-stop') }; }
      if (share === null || share < 0) { return { problem: 'Furnace ' + (i + 1) + ': give its share of capacity in per cent.', at: rows[i].querySelector('.f-share') }; }
      total += share;
      firm.furnaces.push({ unit: rows[i].querySelector('.f-unit').value.trim() || 'F' + (i + 1), last_relining: start, announced_stop: stop, share: share / 100 });
    }
    if (Math.abs(total - 100) > 0.05) { return { problem: 'The furnace shares add up to ' + trim(total) + '. They must add up to 100.' }; }
    firm.furnaces.forEach(function (u) { u.share = u.share / (total / 100); });
    firm.debt_room_common5 = 'debt_room_common5' in extra ? extra.debt_room_common5 : firm.debt_room_own;
    if ('country_gap_usd_per_t' in extra) { firm.country_gap_usd_per_t = extra.country_gap_usd_per_t; }
    return { firm: firm };
  }

  function refresh() {
    Array.prototype.forEach.call(document.querySelectorAll('[aria-invalid]'), function (n) { n.removeAttribute('aria-invalid'); });
    Array.prototype.forEach.call(document.querySelectorAll('#controls .seg'), function (seg) {
      Array.prototype.forEach.call(seg.querySelectorAll('button'), function (b) {
        b.setAttribute('aria-pressed', String(state[seg.getAttribute('data-key')]) === b.getAttribute('data-value') ? 'true' : 'false');
      });
    });
    var got = read();
    el('download').disabled = !got.firm;
    if (!got.firm) {
      el('problem').textContent = got.problem;
      el('answer').hidden = true;
      if (got.at && got.at.setAttribute) { got.at.setAttribute('aria-invalid', 'true'); }
      return null;
    }
    el('problem').textContent = '';
    el('answer').hidden = false;
    var firm = got.firm, e = PFR.evaluate(firm, D, null, state), d = PFR.decompose(firm, D, null, state);
    el('r-can').textContent = F.mt(d.can_convert) + ' Mt';
    el('r-of').textContent = d.required > 0 ? 'of the ' + F.mt(d.required) + ' Mt the pathway requires by ' + state.T + ', ' + F.pct(d.share)
      : 'The firm already meets the pathway in ' + state.T + '; nothing has to be converted.';
    var host = el('r-band'), W = Math.floor(host.clientWidth);
    host.innerHTML = W >= 40 && d.required > 0 ? F.band(d, W, { scale: 64 / d.required, labels: false }) : '';
    el('r-lost').innerHTML = F.PARTS.filter(function (p) { return d[p.key] > 0.05; }).map(function (p) {
      return '<li><span class="sw ' + p.cls + '"></span>' + F.mt(d[p.key]) + ' Mt ' + p.words + '</li>';
    }).join('');
    el('r-title').textContent = d.share >= 0.999 ? 'The three conditions leave room for the whole requirement' : WHY[e.binding] + ' stops this firm first';
    el('r-limits').innerHTML = [['furnace_life', 'Limit from furnace life'], ['financing', 'Limit from financing'], ['operating_cash', 'Limit from operating cash']]
      .map(function (r) { return '<div' + (r[0] === e.binding && d.share < 0.999 ? ' class="binds"' : '') + '><dt>' + r[1] + '</dt><dd>' + F.mt(e[r[0]]) + ' Mt</dd></div>'; }).join('');
    var chart = el('r-chart'), cw = Math.floor(chart.clientWidth);
    chart.innerHTML = cw >= 40 ? F.pathChart(PFR.intensityReach(firm, D, null, state), cw, { baseYear: D.base_year, T: state.T }) : '';
    return firm;
  }

  function start() {
    fill(D.template);
    el('form').addEventListener('input', refresh);
    el('add').addEventListener('click', function () {
      el('furnaces').appendChild(furnaceRow({ unit: '', share: 0 }));
      refresh();
    });
    Array.prototype.forEach.call(document.querySelectorAll('#controls .seg button'), function (b) {
      b.addEventListener('click', function () {
        var key = b.parentNode.getAttribute('data-key'), raw = b.getAttribute('data-value');
        state[key] = key === 'pathway' ? raw : Number(raw);
        refresh();
      });
    });
    el('reset').addEventListener('click', function () { fill(D.template); refresh(); });
    el('download').addEventListener('click', function () {
      var firm = refresh();
      if (!firm) { return; }
      var text = JSON.stringify({ note: 'Written by the pathway feasibility site. Money in billion USD, steel in Mt per year, emissions in MtCO2 per year.', firm: firm }, null, 1);
      var link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      link.download = 'my_firm.json';
      document.body.appendChild(link); link.click(); document.body.removeChild(link);
      window.setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
    });
    el('open').addEventListener('change', function () {
      var file = el('open').files[0];
      if (!file) { return; }
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var record = JSON.parse(reader.result), firm = record.firm || record;
          if (!firm || !Array.isArray(firm.furnaces)) { throw new Error('no furnaces'); }
          fill(firm); refresh();
        } catch (err) {
          el('problem').textContent = 'That file could not be read as a firm record. It should look like data/template_firm.json.';
        }
        el('open').value = '';
      };
      reader.readAsText(file);
    });
    var pending = null;
    window.addEventListener('resize', function () { window.clearTimeout(pending); pending = window.setTimeout(refresh, 120); });
    refresh();
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start); } else { start(); }
})();
