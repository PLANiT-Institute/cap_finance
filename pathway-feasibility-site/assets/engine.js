/* Pathway feasibility: browser port of ../pathway-feasibility/pfr/core.py and report.py.
   Same names, same order of operations. tests/parity.mjs compares every number with Python. */
(function (root) {
  'use strict';

  var BASE = { life: 20, T: 2033, pathway: 'Below 2C', room: 'own', cash: 1, commit: 1, cost: 1098, price: 'target', nshare: 0.5 };
  var GRID = {
    life: [15, 17, 20, 22, 25], T: [2030, 2033, 2035], pathway: ['Below 2C', '1.5C'], room: ['own', 'common'],
    cash: [0.5, 1, 1.5], commit: [1, 0.5, 0], cost: [567.334, 789.3, 1098, 1500, 2000],
    price: ['target', 'eaf', 'current', 'country'], nshare: [0, 0.5, 1]
  };
  var LIMITS = ['furnace_life', 'financing', 'operating_cash'];

  function interp(x, xs, ys) {
    for (var i = 0; i < xs.length - 1; i++) {
      if (xs[i] <= x && x <= xs[i + 1]) return ys[i] + (ys[i + 1] - ys[i]) * (x - xs[i]) / (xs[i + 1] - xs[i]);
    }
    throw new Error('year outside the benchmark years');
  }

  function benchmark(firm, inputs, pathway, T) {
    var b = inputs.benchmarks[pathway], m = firm.bf_share_2020;
    return m * interp(T, b.years, b.primary) + (1 - m) * interp(T, b.years, b.secondary);
  }

  function required(firm, inputs, pathway, T) {
    return Math.max(0, (firm.emissions_Mt - benchmark(firm, inputs, pathway, T) * firm.steel_Mt) / firm.cut_t_per_t);
  }

  function isDue(unit, life, T) {
    return unit.announced_stop !== null ? unit.announced_stop <= T : unit.last_relining + life <= T;
  }

  function furnaceLimit(firm, life, T) {
    var due = 0;
    firm.furnaces.forEach(function (u) { if (isDue(u, life, T)) due += u.share; });
    return firm.bf_steel_Mt * due;
  }

  function hasCountryGap(firm, inputs, label) {
    return 'country_gap_usd_per_t' in firm || !!(label && inputs.costs.country_gap && label in inputs.costs.country_gap);
  }

  function runningCostGap(firm, inputs, price, label) {
    var c = inputs.costs, credit = firm.country === 'KR' ? c.allowance_credit_usd_per_t : 0;
    if (price === 'target') return c.gap_h2_target - credit;
    if (price === 'eaf') return c.gap_eaf;
    if (price === 'current') return c.gap_h2_current - credit;
    if (price === 'country') {
      if ('country_gap_usd_per_t' in firm) return firm.country_gap_usd_per_t - credit;
      if (hasCountryGap(firm, inputs, label)) return c.country_gap[label] - credit;
      throw new Error('no country gap');
    }
    throw new Error('unknown price ' + price);
  }

  function withBase(a) {
    var out = {}, k;
    for (k in BASE) out[k] = a && a[k] !== undefined ? a[k] : BASE[k];
    return out;
  }

  /* The programme for one firm and one set of assumptions. `parts` holds the
     intermediate values the page prints in the worked calculation. */
  function evaluate(firm, inputs, label, assumptions) {
    var a = withBase(assumptions);
    var years = a.T - inputs.base_year;
    var c = Math.max(0, a.cash * firm.free_cash_per_year) * 1e3;
    var n = a.nshare * years;
    var d = firm.already_financed_Mt;
    var room = Math.max(0, a.room === 'own' ? firm.debt_room_own : firm.debt_room_common5);
    var M = Math.max(0, room + years * c / 1e3 - a.commit * firm.other_announced_investment) * 1e3;
    var g = runningCostGap(firm, inputs, a.price, label);
    var gd = inputs.costs.gap_eaf;
    var lim = {
      furnace_life: furnaceLimit(firm, a.life, a.T),
      financing: d + Math.max(0, M - gd * n * d) / (a.cost + g * n),
      operating_cash: d + Math.max(0, c - gd * d) / g
    };
    var R = required(firm, inputs, a.pathway, a.T);
    var binding = LIMITS.reduce(function (best, k) { return lim[k] < lim[best] ? k : best; }, LIMITS[0]);
    var x = lim[binding];
    return {
      required: R, furnace_life: lim.furnace_life, financing: lim.financing, operating_cash: lim.operating_cash,
      binding: binding, can_convert: Math.min(x, R), share: R > 0 ? Math.min(1, x / R) : 1,
      parts: { years: years, c: c, n: n, d: d, room: room, M: M, g: g, gd: gd, k: a.cost, b: benchmark(firm, inputs, a.pathway, a.T) }
    };
  }

  function decompose(firm, inputs, label, assumptions) {
    var a = withBase(assumptions), free = withBase(assumptions);
    free.commit = 0;
    var kept = evaluate(firm, inputs, label, a), freed = evaluate(firm, inputs, label, free);
    var R = kept.required;
    var x1 = Math.min(R, kept.furnace_life);
    var x2 = Math.min(x1, freed.financing, freed.operating_cash);
    var x3 = Math.min(x2, kept.financing, kept.operating_cash);
    return {
      required: R, can_convert: x3, share: R > 0 ? x3 / R : 1,
      lost_furnace_life: R - x1, lost_financial_capacity: x1 - x2, lost_allocation: x2 - x3, kept: kept, freed: freed
    };
  }

  function intensity(firm, inputs, label, assumptions) {
    var a = withBase(assumptions), out = decompose(firm, inputs, label, a);
    return {
      today: firm.emissions_Mt / firm.steel_Mt,
      reach: (firm.emissions_Mt - out.can_convert * firm.cut_t_per_t) / firm.steel_Mt,
      pathway: benchmark(firm, inputs, a.pathway, a.T)
    };
  }

  /* What the same programme gives when one obstacle is taken away and the others stay.
     'gap' takes away the running-cost gap of new and of already announced conversion.
     Not part of the Python tool: an addition of this page, checked in tests/page.mjs. */
  function relief(firm, inputs, label, assumptions) {
    var a = withBase(assumptions), e = evaluate(firm, inputs, label, a), p = e.parts, R = e.required;
    function solve(o) {
      var W = o.life ? Infinity : e.furnace_life, k = o.plant ? 0 : p.k, g = o.gap ? 0 : p.g, gd = o.gap ? 0 : p.gd;
      var M = o.commit ? evaluate(firm, inputs, label, Object.assign({}, a, { commit: 0 })).parts.M : p.M;
      var fund = Math.max(0, M - gd * p.n * p.d), cash = Math.max(0, p.c - gd * p.d);
      var unit = k + g * p.n;
      var lim = {
        furnace_life: W,
        financing: unit > 0 ? p.d + fund / unit : Infinity,
        operating_cash: g > 0 ? p.d + cash / g : Infinity
      };
      var binding = LIMITS.reduce(function (best, key) { return lim[key] < lim[best] ? key : best; }, LIMITS[0]);
      return { can_convert: Math.min(lim[binding], R), share: R > 0 ? Math.min(1, lim[binding] / R) : 1, binding: binding };
    }
    var KEYS = ['life', 'gap', 'plant', 'commit'], out = { none: solve({}) }, full = [];
    KEYS.forEach(function (key) { var o = {}; o[key] = 1; out[key] = solve(o); });
    /* Smallest combinations that reach the whole requirement. */
    for (var size = 1; size <= 4 && !full.length; size++) {
      for (var m = 1; m < 16; m++) {
        var set = KEYS.filter(function (key, i) { return m >> i & 1; });
        if (set.length !== size) continue;
        var o = {}; set.forEach(function (key) { o[key] = 1; });
        if (solve(o).share >= 1 - 1e-12) full.push(set);
      }
    }
    out.full = full;
    return out;
  }

  /* Money the whole requirement would take, set against what there is (furnace life left aside). Page only, like relief(). */
  function shortfall(firm, inputs, label, assumptions) {
    var e = evaluate(firm, inputs, label, assumptions), p = e.parts, more = Math.max(0, e.required - p.d);
    var funds = ((p.k + p.n * p.g) * more + p.n * p.gd * p.d) / 1e3, cash = (p.g * more + p.gd * p.d) / 1e3;
    return { funds: { need: funds, have: p.M / 1e3, short: Math.max(0, funds - p.M / 1e3) }, cash: { need: cash, have: p.c / 1e3, short: Math.max(0, cash - p.c / 1e3) } };
  }

  /* First year a furnace may be replaced: end of campaign or announced stop, whichever is earlier. */
  function freeYear(u, life) {
    var end = u.last_relining + life;
    return u.announced_stop !== null && u.announced_stop !== undefined ? Math.min(end, u.announced_stop) : end;
  }

  /* One assumption at a time around `from` (the page passes the current settings). */
  function oneAtATime(firm, inputs, label, from) {
    var a = withBase(from), rows = [];
    Object.keys(GRID).forEach(function (key) {
      GRID[key].forEach(function (value) {
        if (value === a[key]) return;
        if (key === 'price' && value === 'country' && !hasCountryGap(firm, inputs, label)) return;
        var b = withBase(a);
        b[key] = value;
        var r = evaluate(firm, inputs, label, b);
        rows.push({ assumption: key, value: value, share: r.share, binding: r.binding });
      });
    });
    return rows;
  }

  /* Every combination of GRID. Equal weights: a count of assumption sets, not a probability. */
  function allSets(firm, inputs, label, visit) {
    var prices = GRID.price.filter(function (p) { return p !== 'country' || hasCountryGap(firm, inputs, label); });
    var a = {}, n = 0;
    GRID.life.forEach(function (life) { a.life = life;
      GRID.T.forEach(function (T) { a.T = T;
        GRID.pathway.forEach(function (p) { a.pathway = p;
          GRID.room.forEach(function (room) { a.room = room;
            GRID.cash.forEach(function (cash) { a.cash = cash;
              GRID.commit.forEach(function (commit) { a.commit = commit;
                GRID.cost.forEach(function (cost) { a.cost = cost;
                  prices.forEach(function (price) { a.price = price;
                    GRID.nshare.forEach(function (ns) { a.nshare = ns;
                      visit(evaluate(firm, inputs, label, a), a, n++);
                    }); }); }); }); }); }); }); }); });
    return n;
  }

  function robustness(firm, inputs, label) {
    var base = evaluate(firm, inputs, label), bins = new Array(10).fill(0);
    var reach = 0, zero = 0, bind = { furnace_life: 0, financing: 0, operating_cash: 0 }, shares = [];
    var n = allSets(firm, inputs, label, function (r) {
      if (r.share >= 1) reach++; else bins[Math.floor(r.share * 10)]++;
      if (r.share <= 0) zero++;
      bind[r.binding]++;
      shares.push(r.share);
    });
    shares.sort(function (x, y) { return x - y; });
    return { sets: n, reach: reach / n, zero: zero / n, same_binding: bind[base.binding] / n, bins: bins, full: reach,
      binding: bind, median: shares[Math.floor(n / 2)], low: shares[Math.floor(n / 4)], high: shares[Math.floor(3 * n / 4)] };
  }

  function comb(n, k) {
    if (k < 0 || k > n) return 0;
    var r = 1;
    for (var i = 1; i <= k; i++) r = r * (n - k + i) / i;
    return Math.round(r);
  }

  function backtest(inputs, life) {
    var end = 2027, a = 0, b = 0, c = 0, d = 0, i, p = 0;
    inputs.backtest.forEach(function (u) {
      if (u.outcome === 'in_reline_2020') return;
      var due = u.start + life <= end, event = u.outcome !== 'running';
      if (due) { if (event) a++; else b++; } else if (event) c++; else d++;
    });
    for (i = a; i <= Math.min(a + b, a + c); i++) p += comb(a + b, i) * comb(c + d, a + c - i);
    return { due: a + b, due_event: a, young: c + d, young_event: c, p: p / comb(a + b + c + d, a + c) };
  }

  /* The same checks as check_firm in core.py. Returns a list of {field, code}. */
  function checkFirm(f) {
    var bad = [];
    ['steel_Mt', 'emissions_Mt', 'bf_share_2020', 'bf_steel_Mt', 'cut_t_per_t', 'debt_room_own', 'debt_room_common5',
      'free_cash_per_year', 'other_announced_investment', 'already_financed_Mt'].forEach(function (k) {
      if (typeof f[k] !== 'number' || !isFinite(f[k])) bad.push({ field: k, code: 'number' });
    });
    if (f.country !== 'KR' && f.country !== 'JP' && typeof f.country !== 'string') bad.push({ field: 'country', code: 'text' });
    if ('country_gap_usd_per_t' in f && (typeof f.country_gap_usd_per_t !== 'number' || !isFinite(f.country_gap_usd_per_t))) bad.push({ field: 'country_gap_usd_per_t', code: 'number' });
    if (!(f.bf_share_2020 >= 0 && f.bf_share_2020 <= 1)) bad.push({ field: 'bf_share_2020', code: 'range01' });
    if (!(f.cut_t_per_t > 0)) bad.push({ field: 'cut_t_per_t', code: 'positive' });
    if (!(f.steel_Mt > 0)) bad.push({ field: 'steel_Mt', code: 'positive' });
    if (!Array.isArray(f.furnaces) || !f.furnaces.length) bad.push({ field: 'furnaces', code: 'empty' });
    else {
      var sum = 0;
      f.furnaces.forEach(function (u, i) {
        if (typeof u.last_relining !== 'number' || !isFinite(u.last_relining)) bad.push({ field: 'furnaces', code: 'relining', row: i });
        if (!(u.announced_stop === null || (typeof u.announced_stop === 'number' && isFinite(u.announced_stop)))) bad.push({ field: 'furnaces', code: 'stop', row: i });
        if (typeof u.share !== 'number' || !isFinite(u.share) || u.share < 0) bad.push({ field: 'furnaces', code: 'share', row: i });
        sum += u.share;
      });
      if (!(Math.abs(sum - 1) <= 1e-6)) bad.push({ field: 'furnaces', code: 'sum', sum: sum });
    }
    return bad;
  }

  root.PFR = {
    BASE: BASE, GRID: GRID, evaluate: evaluate, decompose: decompose, intensity: intensity, benchmark: benchmark, required: required,
    isDue: isDue, shortfall: shortfall, freeYear: freeYear, runningCostGap: runningCostGap, hasCountryGap: hasCountryGap, relief: relief, oneAtATime: oneAtATime, allSets: allSets,
    robustness: robustness, backtest: backtest, checkFirm: checkFirm, withBase: withBase
  };
})(typeof window !== 'undefined' ? window : globalThis);
