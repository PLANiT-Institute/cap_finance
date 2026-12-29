/* Drawing: the flow band of one firm and the small pathway chart. Pure functions that
   return SVG text sized in real pixels, so labels never shrink with the page. */
(function (root) {
  'use strict';

  var COLOUR = { can: '#0174BE', furnace: '#0C356A', money: '#EC8305', plans: '#8D8D8D',
                 ink: '#333333', caption: '#666666', grid: '#EEF1F4', line: '#D3D3D3' };
  var PARTS = [
    { key: 'lost_furnace_life', at: 0.30, colour: COLOUR.furnace, words: 'furnaces not due', cls: 'furnace' },
    { key: 'lost_financial_capacity', at: 0.52, colour: COLOUR.money, words: 'beyond its funds', cls: 'money' },
    { key: 'lost_allocation', at: 0.74, colour: COLOUR.plans, words: 'promised elsewhere', cls: 'plans' }
  ];
  var uid = 0;

  function mt(v) { return (Math.round(v * 10) / 10).toFixed(1); }
  function pct(v) { return Math.round(v * 100) + '%'; }
  function n1(v) { return Math.round(v * 10) / 10; }

  /* v: required and the three lost parts, in Mt. o: scale (px per Mt), labels, reveal 0..1 */
  function band(v, W, o) {
    var y0 = 8, drop = 18, labels = o.labels !== false;
    var H = Math.ceil(y0 + Math.max(22, v.required * o.scale) + drop + (labels ? 24 : 6));
    var dx1 = Math.min(46, W * 0.055), dx2 = Math.min(104, W * 0.125), tip = Math.min(14, W * 0.02);
    var t = v.required * o.scale, x0 = 0, body = '', branches = '', text = '';
    PARTS.forEach(function (p) {
      var lost = v[p.key] * o.scale;
      if (lost <= 0.4) { return; }
      var xs = Math.round(W * p.at), tn = Math.max(0, t - lost);
      body += '<rect x="' + x0 + '" y="' + y0 + '" width="' + (xs - x0) + '" height="' + n1(t) + '" fill="' + COLOUR.can + '"></rect>';
      branches += '<polygon points="' + [xs, n1(y0 + tn), xs + dx1, n1(y0 + tn), xs + dx2, n1(y0 + tn + drop),
        xs + dx2, n1(y0 + t + drop), xs + dx1, n1(y0 + t), xs, n1(y0 + t)].join(' ') + '" fill="' + p.colour + '"></polygon>';
      if (labels) {
        text += '<text x="' + (xs + 2) + '" y="' + n1(y0 + t + drop + 16) + '" font-size="13" fill="' + COLOUR.ink + '">' + mt(v[p.key]) + ' Mt ' + p.words + '</text>';
      }
      x0 = xs; t = tn;
    });
    var end = W - tip;
    if (t > 0.4) {
      body += '<rect x="' + x0 + '" y="' + y0 + '" width="' + Math.max(0, end - x0) + '" height="' + n1(t) + '" fill="' + COLOUR.can + '"></rect>';
      body += '<polygon points="' + [end, y0, W, n1(y0 + t / 2), end, n1(y0 + t)].join(' ') + '" fill="' + COLOUR.can + '"></polygon>';
    }
    var t0 = v.required * o.scale;
    var req = t0 >= 20
      ? '<text x="12" y="' + n1(y0 + t0 / 2 + 5) + '" font-size="15" font-weight="700" fill="#FFFFFF">' + mt(v.required) + ' Mt</text>'
      : '<text x="2" y="' + n1(y0 + t0 + 16) + '" font-size="13" font-weight="700" fill="' + COLOUR.ink + '">' + mt(v.required) + ' Mt required</text>';
    var id = 'pfr-clip-' + (uid += 1), reveal = o.reveal === undefined ? 1 : o.reveal;
    var can = v.required - v.lost_furnace_life - v.lost_financial_capacity - v.lost_allocation;
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="Required ' + mt(v.required) + ' Mt, can convert ' + mt(can) + ' Mt">' +
      '<clipPath id="' + id + '"><rect x="0" y="0" width="' + n1(W * reveal) + '" height="' + H + '"></rect></clipPath>' +
      '<g clip-path="url(#' + id + ')">' + branches + body + req + text + '</g></svg>';
  }

  /* i: today, reach, pathway, pathway_now. o: baseYear, T */
  function pathChart(i, W, o) {
    var H = W < 420 ? 210 : 250, left = 40, right = W < 420 ? 124 : 150, top = 26, bottom = 30;
    var lo = Math.floor((Math.min(i.pathway, i.reach) - 0.1) * 5) / 5, hi = Math.ceil((Math.max(i.today, i.pathway_now) + 0.05) * 5) / 5;
    var X = function (yr) { return left + (yr - o.baseYear) / (o.T - o.baseYear) * (W - left - right); };
    var Y = function (v) { return top + (hi - v) / (hi - lo) * (H - top - bottom); };
    var s = '', v, step = (hi - lo) > 1.3 ? 0.4 : 0.2;
    for (v = lo; v <= hi + 1e-9; v += step) {
      s += '<line x1="' + left + '" x2="' + (W - right) + '" y1="' + n1(Y(v)) + '" y2="' + n1(Y(v)) + '" stroke="' + COLOUR.grid + '"></line>' +
        '<text x="' + (left - 8) + '" y="' + n1(Y(v) + 4) + '" text-anchor="end" font-size="12" fill="' + COLOUR.caption + '">' + v.toFixed(1) + '</text>';
    }
    [o.baseYear, o.T].forEach(function (yr) {
      s += '<text x="' + n1(X(yr)) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="12" fill="' + COLOUR.caption + '">' + yr + '</text>';
    });
    var yr = Y(i.reach), ya = Y(i.pathway);
    var lr = yr + 4, la = ya + 4;
    if (Math.abs(la - lr) < 16) { if (la >= lr) { la = lr + 16; } else { lr = la + 16; } }
    var xe = X(o.T);
    s += '<line x1="' + n1(X(o.baseYear)) + '" y1="' + n1(Y(i.pathway_now)) + '" x2="' + n1(xe) + '" y2="' + n1(ya) + '" stroke="' + COLOUR.plans + '" stroke-width="2" stroke-dasharray="5 4"></line>' +
      '<line x1="' + n1(X(o.baseYear)) + '" y1="' + n1(Y(i.today)) + '" x2="' + n1(xe) + '" y2="' + n1(yr) + '" stroke="' + COLOUR.can + '" stroke-width="3"></line>' +
      '<circle cx="' + n1(X(o.baseYear)) + '" cy="' + n1(Y(i.today)) + '" r="5" fill="' + COLOUR.can + '"></circle>' +
      '<circle cx="' + n1(xe) + '" cy="' + n1(yr) + '" r="5" fill="' + COLOUR.can + '"></circle>' +
      '<circle cx="' + n1(xe) + '" cy="' + n1(ya) + '" r="5" fill="#FFFFFF" stroke="' + COLOUR.plans + '" stroke-width="2"></circle>' +
      '<text x="' + n1(X(o.baseYear) + 2) + '" y="' + n1(Y(i.today) - 12) + '" font-size="13" fill="' + COLOUR.ink + '">today ' + i.today.toFixed(2) + '</text>' +
      '<text x="' + n1(xe + 10) + '" y="' + n1(lr) + '" font-size="13" font-weight="700" fill="' + COLOUR.can + '">can reach ' + i.reach.toFixed(2) + '</text>' +
      '<text x="' + n1(xe + 10) + '" y="' + n1(la) + '" font-size="13" fill="' + COLOUR.ink + '">pathway asks ' + i.pathway.toFixed(2) + '</text>';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="Emission intensity: ' + i.today.toFixed(2) +
      ' today, ' + i.reach.toFixed(2) + ' reachable in ' + o.T + ', ' + i.pathway.toFixed(2) + ' asked by the pathway">' + s + '</svg>';
  }

  /* Furnaces that were running in January 2020, by years since the campaign began at the start
     of 2027. Filled: relined, closed or a decision taken by the end of 2026. Open: still running. */
  function backtestChart(units, firms, W) {
    var left = W < 520 ? 52 : 70, right = 16, top = 30, rowH = W < 520 ? 46 : 54, bottom = 34;
    var H = top + rowH * firms.length + bottom, maxAge = 36;
    var X = function (a) { return left + a / maxAge * (W - left - right); };
    var s = '', a;
    for (a = 0; a <= maxAge; a += (W < 520 ? 10 : 5)) {
      s += '<line x1="' + n1(X(a)) + '" x2="' + n1(X(a)) + '" y1="' + top + '" y2="' + (H - bottom) + '" stroke="' + COLOUR.grid + '"></line>' +
        '<text x="' + n1(X(a)) + '" y="' + (H - bottom + 16) + '" text-anchor="middle" font-size="12" fill="' + COLOUR.caption + '">' + a + '</text>';
    }
    [17, 20].forEach(function (life) {
      s += '<line x1="' + n1(X(life)) + '" x2="' + n1(X(life)) + '" y1="' + (top - 6) + '" y2="' + (H - bottom) + '" stroke="' + COLOUR.money + '" stroke-width="1.5" stroke-dasharray="4 3"></line>' +
        '<text x="' + n1(X(life) + (life === 17 ? -4 : 4)) + '" y="' + (top - 10) + '" text-anchor="' + (life === 17 ? 'end' : 'start') + '" font-size="12" fill="' + COLOUR.ink + '">' + life + ' years</text>';
    });
    firms.forEach(function (f, r) {
      var cy = top + rowH * r + rowH / 2, placed = [];
      s += '<text x="0" y="' + n1(cy + 4) + '" font-size="13" font-weight="700" fill="' + COLOUR.furnace + '">Firm ' + f + '</text>';
      units.filter(function (u) { return u.firm === f; }).map(function (u) { return { age: 2027 - u.start, event: u.outcome !== 'running' }; })
        .sort(function (p, q) { return p.age - q.age; }).forEach(function (u) {
          var x = X(u.age), level = 0;
          while (placed.some(function (p) { return p.level === level && Math.abs(p.x - x) < 13; })) { level += 1; }
          placed.push({ x: x, level: level });
          var y = cy + (level % 2 ? 1 : -1) * Math.ceil(level / 2) * 13;
          s += u.event ? '<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="5.5" fill="' + COLOUR.furnace + '"></circle>'
            : '<circle cx="' + n1(x) + '" cy="' + n1(y) + '" r="4.5" fill="#FFFFFF" stroke="' + COLOUR.furnace + '" stroke-width="2"></circle>';
        });
    });
    s += '<text x="' + n1((left + W - right) / 2) + '" y="' + (H - 2) + '" text-anchor="middle" font-size="12" fill="' + COLOUR.caption + '">years since the campaign began, at the start of 2027</text>';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" height="' + H + '" role="img" aria-label="Blast furnaces by years since their campaign began; filled marks were relined, closed or decided on between 2020 and 2026">' + s + '</svg>';
  }

  root.PFRFigure = { band: band, pathChart: pathChart, backtestChart: backtestChart, PARTS: PARTS, COLOUR: COLOUR, mt: mt, pct: pct };
})(typeof window !== 'undefined' ? window : globalThis);
