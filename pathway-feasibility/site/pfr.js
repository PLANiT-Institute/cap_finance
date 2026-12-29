/* The method of pfr/core.py, line for line, for the browser. tests/test_site.py checks
   that both give the same numbers. Money in billion USD, tonnes in Mt, intensities in tCO2/t. */
(function (root) {
  'use strict';

  var BASE = { life: 20, T: 2033, pathway: 'Below 2C', room: 'own', cash: 1.0, commit: 1.0,
               cost: 1098.0, price: 'target', nshare: 0.5 };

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

  function furnaceLimit(firm, life, T) {
    var due = 0;
    firm.furnaces.forEach(function (u) {
      var stop = u.announced_stop;
      if ((stop !== null && stop !== undefined && stop <= T) ||
          ((stop === null || stop === undefined) && u.last_relining + life <= T)) {
        due += u.share;
      }
    });
    return firm.bf_steel_Mt * due;
  }

  function runningCostGap(firm, inputs, price, label) {
    var c = inputs.costs;
    var credit = firm.country === 'KR' ? c.allowance_credit_usd_per_t : 0;
    if (price === 'target') { return c.gap_h2_target - credit; }
    if (price === 'eaf') { return c.gap_eaf; }
    if (price === 'current') { return c.gap_h2_current - credit; }
    if (price === 'country') {
      if (typeof firm.country_gap_usd_per_t === 'number') { return firm.country_gap_usd_per_t - credit; }
      if (c.country_gap && label in c.country_gap) { return c.country_gap[label] - credit; }
      throw new Error('price "country" needs country_gap_usd_per_t in the firm record');
    }
    throw new Error('unknown price ' + price);
  }

  /* One firm under one set of assumptions: the requirement, the three limits, what binds. */
  function evaluate(firm, inputs, label, assumptions) {
    var a = withBase(assumptions);
    var years = a.T - inputs.base_year;
    var c = Math.max(0, a.cash * firm.free_cash_per_year) * 1e3;
    var n = a.nshare * years;
    var d = firm.already_financed_Mt;
    var debtRoom = a.room === 'own' ? firm.debt_room_own : firm.debt_room_common5;
    var M = Math.max(0, Math.max(0, debtRoom) + years * c / 1e3 - a.commit * firm.other_announced_investment) * 1e3;
    var g = runningCostGap(firm, inputs, a.price, label);
    var gd = inputs.costs.gap_eaf;
    var out = {
      required: required(firm, inputs, a.pathway, a.T),
      furnace_life: furnaceLimit(firm, a.life, a.T),
      financing: d + Math.max(0, M - gd * n * d) / (a.cost + g * n),
      operating_cash: d + Math.max(0, c - gd * d) / g
    };
    var binding = 'furnace_life';
    ['financing', 'operating_cash'].forEach(function (k) { if (out[k] < out[binding]) { binding = k; } });
    var x = out[binding];
    out.binding = binding;
    out.can_convert = Math.min(x, out.required);
    out.share = out.required > 0 ? Math.min(1, x / out.required) : 1;
    return out;
  }

  /* The requirement split into what can be converted and three reasons for the rest. */
  function decompose(firm, inputs, label, assumptions) {
    var a = withBase(assumptions), a0 = withBase(assumptions);
    a0.commit = 0;
    var kept = evaluate(firm, inputs, label, a), freed = evaluate(firm, inputs, label, a0);
    var R = kept.required;
    var x1 = Math.min(R, kept.furnace_life);
    var x2 = Math.min(x1, freed.financing, freed.operating_cash);
    var x3 = Math.min(x2, kept.financing, kept.operating_cash);
    return { firm: label, required: R, can_convert: x3, share: R > 0 ? x3 / R : 1,
             lost_furnace_life: R - x1, lost_financial_capacity: x1 - x2, lost_allocation: x2 - x3,
             limit_furnace_life: kept.furnace_life,
             limit_funds_all: Math.min(freed.financing, freed.operating_cash),
             limit_funds_kept: Math.min(kept.financing, kept.operating_cash) };
  }

  function intensityReach(firm, inputs, label, assumptions) {
    var a = withBase(assumptions), d = decompose(firm, inputs, label, assumptions);
    return { today: firm.emissions_Mt / firm.steel_Mt,
             reach: (firm.emissions_Mt - d.can_convert * firm.cut_t_per_t) / firm.steel_Mt,
             pathway: benchmark(firm, inputs, a.pathway, a.T),
             pathway_now: benchmark(firm, inputs, a.pathway, inputs.base_year) };
  }

  root.PFR = { BASE: BASE, benchmark: benchmark, required: required, furnaceLimit: furnaceLimit,
               runningCostGap: runningCostGap, evaluate: evaluate, decompose: decompose,
               intensityReach: intensityReach };
})(typeof window !== 'undefined' ? window : globalThis);
