/* Drawings. Every function returns an SVG string for a given pixel width. Colours come from CSS classes. */
(function (root) {
  'use strict';
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var f1 = function (v) { return v.toFixed(1); };
  var LOSS = [
    { key: 'lost_furnace_life', cls: 'c-life', head: ['고로 수명으로', '못 하는 양'], short: '고로 수명' },
    { key: 'lost_financial_capacity', cls: 'c-fund', head: ['자금 부족으로', '못 하는 양'], short: '자금 부족' },
    { key: 'lost_allocation', cls: 'c-alloc', head: ['다른 투자로', '못 하는 양'], short: '다른 투자' }
  ];

  /* rows: [{name, d (decomposition)}]; o.scale: px per Mt, or none for a fixed band height */
  function flow(rows, W, o) {
    var narrow = W < 640, x0 = narrow || rows.length === 1 ? 0 : 58, right = narrow ? 92 : 128, xe = W - right, tip = narrow ? 10 : 15;
    var gates = [0.27, 0.52, 0.77].map(function (t) { return x0 + (xe - x0) * t; });
    var fs = narrow ? 13 : 14, big = narrow ? 17 : 22, headH = narrow ? 40 : 50, drop = narrow ? 24 : 26;
    var y = headH, s = '';
    rows.forEach(function (row, i) {
      var d = row.d, R = d.required, named = narrow && rows.length > 1;
      if (named) { s += '<text class="t-name" x="0" y="' + (y + 13) + '" font-size="14">' + esc(row.name) + '</text>'; y += 21; }
      var hb = R > 0 ? (o.scale ? Math.max(12, R * o.scale * (narrow ? 0.85 : 1)) : o.height) : 12, top = y, cum = 0;
      var pts = [[x0, top + hb]], lostAny = false, g = '';
      if (!narrow && rows.length > 1) g += '<text class="t-name" x="0" y="' + (top + hb / 2 + 5) + '" font-size="16">' + esc(row.name) + '</text>';
      LOSS.forEach(function (L, j) {
        var loss = R > 0 ? d[L.key] / R : 0, x = gates[j], ld = narrow ? (xe - x0) * 0.13 : Math.min(84, (xe - x0) * 0.13);
        if (loss < 1e-6) return;
        lostAny = true;
        var yB = top + hb * (1 - cum), yT = yB - hb * loss, m = x + ld / 2, xr = x + ld, mid = (yT + yB) / 2 + drop;
        g += '<path class="branch ' + L.cls + '" data-tip="' + esc((row.name ? row.name + ': ' : '') + L.head.join(' ') + ' ' + f1(d[L.key]) + ' Mt') + '" d="M' + x + ' ' + yT + ' C' + m + ' ' + yT + ' ' + m + ' ' + (yT + drop) + ' ' + xr + ' ' + (yT + drop) +
          ' L' + xr + ' ' + (yB + drop) + ' C' + m + ' ' + (yB + drop) + ' ' + m + ' ' + yB + ' ' + x + ' ' + yB + ' Z"/>';
        g += '<text class="t-loss" x="' + (xr + 6) + '" y="' + (mid + 5) + '" font-size="' + fs + '">' + (narrow ? '' : L.short + ' ') + f1(d[L.key]) + (narrow ? '' : ' Mt') + '</text>';
        pts.push([x, yB], [x, yT]);
        cum += loss;
      });
      var yb = top + hb * (1 - cum), can = d.can_convert, mid2 = (top + yb) / 2, ytxt = Math.max(mid2, top + 6);
      var p = 'M' + x0 + ' ' + top + ' L' + xe + ' ' + top + ' L' + (xe + tip) + ' ' + mid2 + ' L' + xe + ' ' + yb;
      for (var k = pts.length - 1; k >= 0; k--) p += ' L' + pts[k][0] + ' ' + pts[k][1];
      g += '<path class="band" d="' + p + ' Z"/>';
      if (R > 0) g += '<text class="t-on" x="' + (x0 + 10) + '" y="' + (top + Math.min(hb, 60) / 2 + big * 0.36) + '" font-size="' + (hb < 24 ? 14 : big) + '">' + f1(R) + ' Mt</text>';
      g += '<text class="t-can" x="' + (xe + tip + 7) + '" y="' + (ytxt + 2) + '" font-size="' + big + '">' + f1(can) + ' Mt</text>';
      g += '<text class="t-pct" x="' + (xe + tip + 7) + '" y="' + (ytxt + 2 + fs * 1.35) + '" font-size="' + fs + '">' + (narrow ? '' : '요구량의 ') + Math.round(100 * d.share) + '%</text>';
      s += '<g>' + g + '</g>';
      y = top + hb + (lostAny ? drop : 6) + (i < rows.length - 1 ? (narrow ? 20 : 16) : 6);
    });
    var H = y, heads = '';
    var hx = function (x, a, b, c) { return '<text class="t-head ' + (c || '') + '" x="' + x + '" y="13" font-size="' + (narrow ? 11.5 : 14) + '">' + a + '</text><text class="t-head ' + (c || '') + '" x="' + x + '" y="' + (narrow ? 27 : 31) + '" font-size="' + (narrow ? 11.5 : 14) + '">' + b + '</text>'; };
    heads += narrow ? hx(x0, '요구량', '') : hx(x0, '경로가 요구하는', '전환량');
    LOSS.forEach(function (L, j) {
      heads += '<line class="gate" x1="' + gates[j] + '" x2="' + gates[j] + '" y1="' + (headH - 10) + '" y2="' + (H - 2) + '"/>';
      var n = narrow ? L.short.split(' ') : L.head;
      heads += hx(gates[j] + (narrow ? 0 : 2), n[0], n[1] || '');
    });
    heads += narrow ? hx(xe + 4, '전환', '가능량', 'h-can') : hx(xe + tip + 7, '전환', '가능량', 'h-can');
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + heads + s + '</svg>';
  }

  /* Emission intensity: benchmark lines, today, reachable, asked */
  function pathway(o, W) {
    var H = 250, L = 34, narrow = W < 520, Rr = narrow ? 112 : 150, y0 = 2020, y1 = o.T;
    var all = o.lines.map(function (p) { return p.v; }).reduce(function (a, b) { return a.concat(b); }, []).concat([o.today, o.reach, o.ask]);
    var hi = Math.ceil((Math.max.apply(null, all) + 0.1) * 2) / 2, lo = Math.max(0, Math.floor((Math.min.apply(null, all) - 0.1) * 2) / 2);
    var x = function (yr) { return L + (yr - y0) * (W - L - Rr) / (y1 - y0); }, y = function (v) { return 14 + (hi - v) * (H - 44) / (hi - lo); };
    var s = '';
    for (var v = lo; v <= hi + 1e-9; v += 0.5) s += '<line class="grid" x1="' + L + '" x2="' + x(y1) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="t-ax" x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v.toFixed(1) + '</text>';
    [2020, 2026, y1].forEach(function (yr) { s += '<text class="t-ax" x="' + x(yr) + '" y="' + (H - 8) + '" text-anchor="middle">' + yr + '</text>'; });
    o.lines.forEach(function (p) {
      s += '<path class="' + (p.on ? 'path-on' : 'path-off') + '" d="' + p.v.map(function (v, i) { return (i ? 'L' : 'M') + x(y0 + i) + ' ' + y(v); }).join(' ') + '"/>';
    });
    o.lines.forEach(function (p) { if (!p.on) s += '<text class="t-ax" x="' + (x(y1) + 12) + '" y="' + (y(p.v[p.v.length - 1]) + (Math.abs(y(p.v[p.v.length - 1]) - y(o.ask)) < 22 ? (y(p.v[p.v.length - 1]) > y(o.ask) ? 22 : -14) : 4)) + '">' + p.name + ' 경로 ' + p.v[p.v.length - 1].toFixed(2) + '</text>'; });
    s += '<line class="reach" x1="' + x(2026) + '" y1="' + y(o.today) + '" x2="' + x(y1) + '" y2="' + y(o.reach) + '"/>';
    s += '<line class="gap" x1="' + x(y1) + '" x2="' + x(y1) + '" y1="' + y(o.reach) + '" y2="' + y(o.ask) + '"/>';
    s += '<circle class="dot-reach" cx="' + x(2026) + '" cy="' + y(o.today) + '" r="5.5"/><circle class="dot-reach" cx="' + x(y1) + '" cy="' + y(o.reach) + '" r="5.5"/><circle class="dot-ask" cx="' + x(y1) + '" cy="' + y(o.ask) + '" r="5.5"/>';
    var ya = y(o.ask), yr2 = y(o.reach);
    if (Math.abs(ya - yr2) < 19) { var c = (ya + yr2) / 2, up = yr2 <= ya ? -1 : 1; yr2 = c + up * 9.5; ya = c - up * 9.5; }
    s += '<text class="t-can" font-size="14" x="' + (x(2026)) + '" y="' + (y(o.today) - 12) + '" text-anchor="middle">현재 ' + o.today.toFixed(2) + '</text>';
    s += '<text class="t-can" font-size="14" x="' + (x(y1) + 12) + '" y="' + (yr2 + 5) + '">도달 ' + o.reach.toFixed(2) + '</text>';
    s += '<text class="t-ask" font-size="14" x="' + (x(y1) + 12) + '" y="' + (ya + 5) + '">경로 요구 ' + o.ask.toFixed(2) + '</text>';
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + s + '</svg>';
  }

  function furnaces(list, T, W) {
    var L = 128, rowH = 30, top = 28, H = top + rowH * list.length + 30, s = '';
    var ys = list.map(function (u) { return u.from; }).concat([T]), ye = list.map(function (u) { return u.to; }).concat([T]);
    var y0 = Math.floor(Math.min.apply(null, ys) / 10) * 10, y1 = Math.ceil((Math.max.apply(null, ye) + 1) / 10) * 10, x = function (y) { return L + (y - y0) * (W - L - 40) / (y1 - y0); };
    for (var y = y0, step = (W - L - 40) / (y1 - y0) * 10 < 38 ? 20 : 10; y <= y1; y += step) s += '<line class="grid" x1="' + x(y) + '" x2="' + x(y) + '" y1="' + top + '" y2="' + (H - 26) + '"/><text class="t-ax" x="' + x(y) + '" y="' + (H - 8) + '" text-anchor="middle">' + y + '</text>';
    s += '<line class="ref" x1="' + x(T) + '" x2="' + x(T) + '" y1="19" y2="' + (H - 26) + '"/><text class="t-ref" x="' + x(T) + '" y="13" text-anchor="middle">' + T + '년</text>';
    list.forEach(function (u, i) {
      var yy = top + rowH * i + 6, w = Math.max(3, x(u.to) - x(u.from));
      s += '<text class="t-name" font-size="14" x="0" y="' + (yy + 14) + '">' + esc(String(u.name).slice(0, 8)) + ' <tspan class="t-ax">(' + (100 * u.share).toFixed(0) + '%)</tspan></text>' +
        '<rect class="' + (u.due ? 'f-due' : 'f-not') + '" x="' + x(u.from) + '" y="' + yy + '" width="' + w + '" height="18" rx="3" data-tip="' + esc(u.name + ': ' + u.from + '년 개수, ' + (u.stop !== null && u.stop === u.to ? u.to + '년 폐쇄 예정' : u.to + '년에 가동 기간이 끝난다') + (u.due ? '. 전환 대상이다' : '. 목표 연도 뒤라 대상이 아니다')) + '"/>';
      s += '<text class="t-end" font-size="13" x="' + (x(u.to) + 6) + '" y="' + (yy + 13.5) + '">' + u.to + '</text>';
    });
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + s + '</svg>';
  }

  function backtest(units, W) {
    var firms = ['P', 'N', 'Q', 'R'], narrow = W < 560, L = narrow ? 34 : 64, rowH = narrow ? 58 : 62, top = 30, H = top + rowH * 4 + 30;
    var x = function (a) { return L + (a - 5) * (W - L - 14) / 31; }, s = '';
    [10, 15, 20, 25, 30, 35].forEach(function (v) { s += '<line class="grid" x1="' + x(v) + '" x2="' + x(v) + '" y1="' + top + '" y2="' + (H - 28) + '"/><text class="t-ax" x="' + x(v) + '" y="' + (H - 10) + '" text-anchor="middle">' + v + (v === 35 || narrow ? '' : '') + '년</text>'; });
    s += '<line class="ref" x1="' + x(17) + '" x2="' + x(17) + '" y1="20" y2="' + (H - 28) + '"/><text class="t-ref" x="' + x(17) + '" y="13" text-anchor="middle">17년 기준</text>';
    firms.forEach(function (f, j) {
      var y = top + rowH * j + rowH / 2, list = units.filter(function (u) { return u.firm === f; }).sort(function (a, b) { return a.age - b.age; }), last = [-99, -99, -99];
      s += '<text class="t-name" font-size="14" x="0" y="' + (y + 5) + '">' + f + '사</text>';
      list.forEach(function (u) {
        var cx = x(u.age), lane = [1, 0, 2].filter(function (l) { return cx - last[l] > 15; })[0];
        if (lane === undefined) lane = 1;
        last[lane] = cx;
        s += '<circle class="' + (u.event ? 'dot-yes' : 'dot-no') + '" cx="' + cx + '" cy="' + (y + (lane - 1) * 16) + '" r="6" data-tip="' + esc(u.tip) + '"/>';
      });
    });
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + s + '</svg>';
  }

  function histogram(r, W) {
    var H = 190, top = 24, bot = 30, vals = r.bins.concat([r.full]), n = vals.length, max = Math.max.apply(null, vals), pad = 10, slot = (W - 2 * pad) / n, bw = Math.min(40, slot - 3), s = '';
    vals.forEach(function (v, i) {
      var h = (H - top - bot) * v / max, x = pad + i * slot + (slot - bw) / 2, y = H - bot - h, last = i === n - 1;
      var label = last ? '100%' : (i * 10) + '–' + ((i + 1) * 10) + '%';
      if (v) s += '<path class="' + (last ? 'bar-full' : 'bar') + '" data-tip="' + esc('가능 비율 ' + label + (last ? '' : ' 미만') + ': ' + v.toLocaleString('ko-KR') + '조합 (' + (100 * v / r.sets).toFixed(1) + '%)') + '" d="M' + x + ' ' + (H - bot) + ' V' + (y + Math.min(4, h)) + ' Q' + x + ' ' + y + ' ' + (x + Math.min(4, h)) + ' ' + y + ' H' + (x + bw - Math.min(4, h)) + ' Q' + (x + bw) + ' ' + y + ' ' + (x + bw) + ' ' + (y + Math.min(4, h)) + ' V' + (H - bot) + ' Z"/>';
      if (v === max || (last && v)) s += '<text class="t-val" x="' + (x + bw / 2) + '" y="' + (y - 6) + '" text-anchor="middle">' + (100 * v / r.sets).toFixed(v / r.sets < 0.1 ? 1 : 0) + '%</text>';
      if (last || i % 2 === 0) s += '<text class="t-ax" x="' + (last ? x + bw / 2 : i ? pad + i * slot : pad) + '" y="' + (H - 10) + '" text-anchor="' + (last ? 'middle' : i ? 'middle' : 'start') + '">' + (last ? '100%' : i * 10 + '%') + '</text>';
    });
    s += '<line class="axis" x1="0" x2="' + W + '" y1="' + (H - bot + 0.5) + '" y2="' + (H - bot + 0.5) + '"/>';
    return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + s + '</svg>';
  }

  root.CHARTS = { flow: flow, pathway: pathway, furnaces: furnaces, backtest: backtest, histogram: histogram, LOSS: LOSS, esc: esc };
})(window);
