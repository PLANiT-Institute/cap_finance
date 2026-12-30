/* The method of pfr/wide.py, line for line, for the browser. tests/test_wide.py checks
   that both give the same numbers. Money in billion USD, tonnes in Mt, intensities in tCO2/t. */
(function (root) {
  'use strict';

  var BASE = { life: 20, T: 2033, pathway: 'Below 2C', cash: 1.0, commit: 1.0, cost: 1098.0,
               nshare: 0.5, credit: 1.0, unknown_due: false, financed: 1.0 };

  function withBase(a) {
    var out = {}, k;
    for (k in BASE) { out[k] = BASE[k]; }
    for (k in (a || {})) { out[k] = a[k]; }
    return out;
  }

  function interp(x, xs, ys) {
    for (var i = 0; i < xs.length - 1; i++) {
      if (xs[i] <= x && x <= xs[i + 1]) {
        return ys[i] + (ys[i + 1] - ys[i]) * (x - xs[i]) / (xs[i + 1] - xs[i]);
      }
    }
    throw new Error('year ' + x + ' lies outside the benchmark years');
  }

  function benchmark(firm, inputs, pathway, T) {
    var b = inputs.benchmarks[pathway], m = firm.bf_share_2020;
    return m * interp(T, b.years, b.primary) + (1 - m) * interp(T, b.years, b.secondary);
  }

  function required(firm, inputs, pathway, T) {
    var excess = firm.emissions_Mt - benchmark(firm, inputs, pathway, T) * firm.steel_Mt;
    return Math.max(0, excess / firm.cut_t_per_t);
  }

  function known(v) { return v !== null && v !== undefined; }

  function furnaceLimit(firm, life, T, unknownDue) {
    var due = 0;
    firm.furnaces.forEach(function (u) {
      var counted;
      if (known(u.announced_stop)) { counted = u.announced_stop <= T; }
      else if (known(u.campaign_start)) { counted = u.campaign_start + life <= T; }
      else { counted = !!unknownDue; }
      if (counted) { due += u.share; }
    });
    return firm.bf_steel_Mt * due;
  }

  function evaluate(firm, inputs, assumptions) {
    var a = withBase(assumptions), costs = inputs.costs;
    var years = a.T - inputs.base_year, n = a.nshare * years;
    var d = a.financed * firm.already_financed_Mt;
    var c = Math.max(0, a.cash * firm.free_cash_per_year) * 1e3;
    var g = costs.gap_h2_target - a.credit * firm.allowance_credit_usd_per_t, gd = costs.gap_eaf;
    function money(commit) {
      var M = Math.max(0, Math.max(0, firm.debt_room) + years * c / 1e3 - commit * firm.other_investment) * 1e3;
      return Math.min(d + Math.max(0, M - gd * n * d) / (a.cost + g * n), d + Math.max(0, c - gd * d) / g);
    }
    var R = required(firm, inputs, a.pathway, a.T);
    var W = Math.max(furnaceLimit(firm, a.life, a.T, a.unknown_due), Math.min(d, firm.bf_steel_Mt));
    var kept = money(a.commit), freed = money(0);
    var x1 = Math.min(R, W), x2 = Math.min(x1, freed), x3 = Math.min(x2, kept);
    var lostLife = R - x1, lostFunds = x1 - x2, lostAlloc = x2 - x3, binding;
    if (x3 >= R) { binding = 'none'; }
    else if (W <= kept) { binding = 'furnace life'; }
    else if (lostFunds >= lostAlloc) { binding = 'financial capacity'; }
    else { binding = 'allocation'; }
    return { required: R, limit_furnace_life: W, limit_funds_all: freed, limit_funds_kept: kept,
             can_convert: x3, share: R > 0 ? x3 / R : 1, binding: binding,
             lost_furnace_life: lostLife, lost_financial_capacity: lostFunds, lost_allocation: lostAlloc };
  }

  root.PFRWide = { BASE: BASE, benchmark: benchmark, required: required, furnaceLimit: furnaceLimit, evaluate: evaluate };
})(typeof window !== 'undefined' ? window : globalThis);
