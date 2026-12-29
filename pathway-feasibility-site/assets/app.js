(function () {
  'use strict';
  var P = window.PFR, C = window.CHARTS, D = window.PFR_DATA, IN = D.inputs, esc = C.esc;
  var $ = function (id) { return document.getElementById(id); };
  var f1 = function (v) { return v.toFixed(1); }, pct = function (v) { return v < 1 && v >= 0.995 ? '99%' : v > 0 && v < 0.005 ? '1% 미만' : Math.round(100 * v) + '%'; };
  var eok = function (bn) { var v = bn * 10; return (Math.abs(v) < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('ko-KR')) + '억 달러'; };
  var FIRMS = ['P', 'N', 'Q', 'R'];
  var BIND = { furnace_life: '고로 수명', financing: '투자 자금', operating_cash: '연간 현금' };

  /* The limit in words. The fund limit is what is left after the other investment, unless none is kept. */
  var bindName = function (key, firm, commit) { return key === 'financing' && commit > 0 && firm.other_announced_investment > 0 ? '다른 투자를 뺀 자금' : BIND[key]; };

  /* ---------- assumptions ---------- */
  var PRICE = { target: '수소환원, 수소 목표 가격', eaf: '전기로', current: '수소환원, 수소 현재 가격', country: '수소환원, 나라별 수소 가격' };
  var A = [
    { k: 'life', t: '고로 가동 기간', type: 'range', min: 15, max: 25, step: 1, show: function (v) { return v + '년'; }, h: '마지막 개수 뒤 이 햇수가 지나면 바꿀 수 있다고 본다.' },
    { k: 'T', t: '목표 연도', type: 'range', min: 2030, max: 2040, step: 1, show: function (v) { return v + '년'; }, h: '이 해의 경로에 맞춘다. 늦춰도 다른 투자 금액은 그대로 둔다.' },
    { k: 'pathway', t: '감축 경로', type: 'seg', opts: [['Below 2C', '2°C 미만'], ['1.5C', '1.5°C']] },
    { k: 'commit', t: '다른 투자 유지 비율', type: 'range', min: 0, max: 1, step: 0.1, show: pct, h: '이미 발표한 다른 투자 가운데 그대로 진행하는 몫.' },
    { k: 'room', t: '부채 여력 기준', type: 'seg', opts: [['own', '회사별 기준'], ['common', 'EBITDA 5배']] },
    { k: 'cash', t: '연간 여유 현금', type: 'range', min: 0.5, max: 1.5, step: 0.1, show: function (v) { return '평균의 ' + v.toFixed(1) + '배'; }, h: '최근 3년 평균에 곱하는 배율.' },
    { k: 'cost', t: '설비비', type: 'range', min: 500, max: 2000, step: 1, show: function (v) { return Math.round(v).toLocaleString('ko-KR') + '달러/t'; }, h: '연간 생산능력 1톤을 새로 짓는 비용.' },
    { k: 'price', t: '운영비 격차', type: 'select', opts: Object.keys(PRICE).map(function (k) { return [k, PRICE[k]]; }), h: '새 설비가 고로보다 더 드는 연간 비용.' },
    { k: 'nshare', t: '운영비 사전 확보 비율', type: 'range', min: 0, max: 1, step: 0.1, show: pct, h: '목표 연도까지 늘어나는 운영비 가운데 투자 자금에서 미리 떼어 둘 몫. 50%면 7년 중 3.5년분이다.' }
  ];
  var LABEL = {}; A.forEach(function (a) { LABEL[a.k] = a; });
  var showVal = function (k, v) { var a = LABEL[k]; if (a.opts) { var o = a.opts.filter(function (o) { return o[0] === v; })[0]; return o ? o[1] : v; } return a.show(v); };

  /* ---------- state ---------- */
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k) || sessionStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v, lasting) { try { (lasting ? localStorage : sessionStorage).setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };
  var state = { who: 'P', a: P.withBase({}), own: null };
  (function () {
    var s = store.get('pfr-view'), own = store.get('pfr-own');
    if (s && (FIRMS.indexOf(s.who) >= 0 || s.who === 'own')) { state.who = s.who; Object.keys(P.BASE).forEach(function (k) { if (typeof s.a[k] === typeof P.BASE[k]) state.a[k] = s.a[k]; }); }
    state.own = own && Array.isArray(own.furnaces) ? own : JSON.parse(JSON.stringify(D.template));
  })();
  var current = function () { return state.who === 'own' ? { firm: state.own, label: null, name: '입력한 회사', topic: '입력한 회사는' } : { firm: IN.firms[state.who], label: state.who, name: state.who + '사', topic: state.who + '사는' }; };

  /* ---------- overview ---------- */
  var base = {}; FIRMS.forEach(function (f) { base[f] = P.decompose(IN.firms[f], IN, f); });
  var sum = function (k) { return FIRMS.reduce(function (s, f) { return s + base[f][k]; }, 0); };
  $('h-req').textContent = f1(sum('required')); $('h-ton').textContent = (10 * Math.round(10 * sum('required'))).toLocaleString('ko-KR') + '만 톤'; $('h-can').textContent = f1(sum('can_convert')); $('h-share').textContent = pct(sum('can_convert') / sum('required'));
  var known1 = function (f) { return Math.min(IN.firms[f].already_financed_Mt, base[f].can_convert); }, known = FIRMS.reduce(function (s, f) { return s + known1(f); }, 0);
  $('h-known').textContent = f1(known);
  function lossMain(d) {
    var out = C.LOSS.filter(function (L) { return d[L.key] > 1e-6; }).map(function (L) { return L.short; });
    return out.length ? out.join(', ') : '없음';
  }
  $('overview-table').innerHTML = '<table class="num"><thead><tr><th scope="col">회사</th><th scope="col">요구량</th><th scope="col">전환 가능량</th><th scope="col">비율</th><th scope="col">그중 이미 발표</th><th scope="col">고로 수명</th><th scope="col">자금 부족</th><th scope="col">다른 투자</th></tr></thead><tbody>' +
    FIRMS.concat(['all']).map(function (f) {
      var d = f === 'all' ? { required: sum('required'), can_convert: sum('can_convert'), share: sum('can_convert') / sum('required'), lost_furnace_life: sum('lost_furnace_life'), lost_financial_capacity: sum('lost_financial_capacity'), lost_allocation: sum('lost_allocation') } : base[f];
      return '<tr' + (f === 'all' ? ' class="total"' : '') + '><th scope="row">' + (f === 'all' ? '합계' : f + '사') + '</th><td>' + f1(d.required) + '</td><td>' + f1(d.can_convert) + '</td><td>' + pct(d.share) + '</td><td>' + f1(f === 'all' ? known : known1(f)) + '</td><td>' + f1(d.lost_furnace_life) + '</td><td>' + f1(d.lost_financial_capacity) + '</td><td>' + f1(d.lost_allocation) + '</td></tr>';
    }).join('') + '</tbody></table><p class="note">단위 Mt. 뒤의 세 열은 전환하지 못하는 양을 이유별로 나눈 것이다. 0.0은 그 조건이 넉넉하다는 뜻이 아니라, 앞의 조건이 이미 같거나 더 많이 막았다는 뜻일 수 있다. 반올림 때문에 합이 0.1 다를 수 있다.</p>';

  /* One short reading per firm, numbers from the engine. */
  var ev = function (f, a) { return P.evaluate(IN.firms[f], IN, f, a); };
  var due20 = IN.firms.P.furnaces.filter(function (u) { return P.isDue(u, 20, 2033); }).length;
  var READ = {
    P: ['고로 수명이 막는다', '고로 ' + IN.firms.P.furnaces.length + '기 가운데 ' + due20 + '기만 2033년까지 가동 기간 20년을 마치고, 그것도 2033년에 꼭 맞춰 끝난다. 가동 기간을 21년으로 한 해만 늘려 잡아도 전환 가능 비율은 ' + pct(ev('P', { life: 21 }).share) + '가 되고(이미 발표한 ' + f1(IN.firms.P.already_financed_Mt) + ' Mt도 세지 않는다), 18년으로 줄이면 ' + pct(ev('P', { life: 18 }).share) + '가 된다.'],
    N: ['다른 투자가 막는다', '발표한 다른 투자의 약 ' + pct(P.shortfall(IN.firms.N, IN, 'N').funds.short / IN.firms.N.other_announced_investment) + '를 멈추면 요구량을 모두 전환할 수 있다. 모두 그대로 진행하면 이미 자금을 마련한 ' + f1(base.N.can_convert) + ' Mt만 남는다.'],
    Q: ['연간 현금이 막는다', '고로 ' + IN.firms.Q.furnaces.length + '기 모두 2033년까지 가동 기간이 끝난다. 그러나 한 해에 남는 현금으로 감당할 수 있는 운영비 증가는 ' + f1(base.Q.can_convert) + ' Mt를 바꿀 때까지다.'],
    R: ['다른 투자와 자금 부족이 함께 막는다', '다른 투자를 모두 멈춰도 자금으로는 ' + f1(base.R.freed.financing) + ' Mt가 한도다. 다른 투자를 그대로 진행하면 ' + f1(base.R.can_convert) + ' Mt로 줄어든다.']
  };
  $('reads').innerHTML = FIRMS.map(function (f) { return '<div><h3>' + f + '사: ' + READ[f][0] + '</h3><p>' + READ[f][1] + '</p><a href="#evaluate" data-go="' + f + '">' + f + '사 평가 보기</a></div>'; }).join('');
  $('reads').addEventListener('click', function (e) { var f = e.target.dataset.go; if (f) { state.who = f; state.a = P.withBase({}); render(); } });

  /* ---------- controls ---------- */
  $('subjects').innerHTML = FIRMS.concat(['own']).map(function (f) {
    return '<label><input type="radio" name="who" id="who-' + f + '" value="' + f + '"><span>' + (f === 'own' ? '직접 입력' : f + '사') + '</span></label>';
  }).join('');
  function groups(f) { return A.slice(0, 4).map(f).join('') + '<details class="more" id="more"><summary>비용과 자금 가정</summary>' + A.slice(4).map(f).join('') + '</details>'; }
  $('assume').innerHTML = '<div class="assume-head"><h3>가정</h3><button type="button" class="ghost" id="reset">기준값으로</button></div>' + groups(function (a) {
    var id = 'a-' + a.k, help = a.h ? '<small id="' + id + '-h">' + a.h + '</small>' : '';
    if (a.type === 'range') return '<div class="field"><div class="field-top"><label for="' + id + '">' + a.t + '</label><output id="' + id + '-v" for="' + id + '"></output></div><input type="range" id="' + id + '" min="' + a.min + '" max="' + a.max + '" step="' + a.step + '" aria-describedby="' + id + '-h">' + help + '</div>';
    if (a.type === 'select') return '<div class="field"><label for="' + id + '">' + a.t + '</label> <span class="was" id="' + id + '-b"></span><select id="' + id + '" aria-describedby="' + id + '-h">' + a.opts.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') + '</select>' + help + '</div>';
    return '<fieldset class="field"><legend>' + a.t + ' <span class="was" id="' + id + '-b"></span></legend><div class="seg">' + a.opts.map(function (o, i) { return '<label><input type="radio" name="' + id + '" id="' + id + '-' + i + '" value="' + o[0] + '"><span>' + o[1] + '</span></label>'; }).join('') + '</div></fieldset>';
  });
  function syncControls() {
    $('who-' + state.who).checked = true;
    A.forEach(function (a) {
      var v = state.a[a.k], id = 'a-' + a.k, changed = v !== P.BASE[a.k];
      if (a.type === 'range') { $(id).value = v; $(id + '-v').textContent = a.show(v) + (changed ? ' (기준 ' + a.show(P.BASE[a.k]) + ')' : ''); $(id).setAttribute('aria-valuetext', a.show(v)); }
      else if (a.type === 'select') { $(id).value = v; }
      else a.opts.forEach(function (o, i) { $(id + '-' + i).checked = o[0] === v; });
      if ($(id + '-b')) $(id + '-b').textContent = changed ? '(기준 ' + showVal(a.k, P.BASE[a.k]) + ')' : '';
      ($(id) || $(id + '-0')).closest('.field').classList.toggle('changed', changed);
    });
    var c = current(), has = P.hasCountryGap(c.firm, IN, c.label);
    $('a-price').querySelector('[value=country]').disabled = !has;
    $('reset').disabled = A.every(function (a) { return state.a[a.k] === P.BASE[a.k]; });
    $('own').hidden = state.who !== 'own';
    var yrs = state.a.T - IN.base_year; $('a-nshare-h').textContent = '운영비 격차를 미리 마련해 둘 햇수의 몫. 지금 설정으로는 ' + yrs + '년 가운데 ' + +(yrs * state.a.nshare).toFixed(1) + '년분이다.';
  }

  /* ---------- explanation in words ---------- */
  function dueUnits(firm, a) { return firm.furnaces.filter(function (u) { return P.isDue(u, a.life, a.T); }).length; }
  function reasons(c, d) {
    var a = state.a, k = d.kept, p = k.parts, out = [], inv = p.room + p.years * p.c / 1e3, A0 = a.commit * c.firm.other_announced_investment;
    var incl = p.d > 0 ? '(이미 발표한 ' + f1(p.d) + ' Mt 포함)' : '';
    if (d.lost_furnace_life > 1e-6) {
      var n = dueUnits(c.firm, a);
      out.push(['c-life', '고로 수명', d.lost_furnace_life, n
        ? '고로 ' + c.firm.furnaces.length + '기 가운데 ' + a.T + '년까지 가동 기간 ' + a.life + '년이 끝나거나 폐쇄가 예정된 것은 ' + n + '기, ' + f1(k.furnace_life) + ' Mt다.'
        : '고로 ' + c.firm.furnaces.length + '기 가운데 ' + a.T + '년까지 가동 기간 ' + a.life + '년이 끝나거나 폐쇄가 예정된 것이 없다.']);
    }
    if (d.lost_financial_capacity > 1e-6) {
      var opex = d.freed.operating_cash <= d.freed.financing;
      out.push(['c-fund', '자금 부족', d.lost_financial_capacity, opex
        ? '새 설비는 고로보다 운영비가 톤당 ' + Math.round(p.g) + '달러 더 든다. 한 해에 남는 현금 ' + eok(p.c / 1e3) + '로 이 비용을 낼 수 있는 양은 ' + f1(d.freed.operating_cash) + ' Mt' + incl + '까지다.'
        : '다른 투자를 모두 멈춰도 ' + a.T + '년까지 쓸 수 있는 돈은 ' + eok(inv) + '이고, 이 돈으로는 ' + f1(d.freed.financing) + ' Mt' + incl + '까지만 전환할 수 있다.']);
    }
    if (d.lost_allocation > 1e-6) {
      var none = Math.abs(k.financing - p.d) < 1e-9, t;
      if (A0 >= inv) t = '이미 발표한 다른 투자 ' + eok(A0) + '가 ' + a.T + '년까지 쓸 수 있는 돈 ' + eok(inv) + '보다 많아, 전환에 쓸 돈이 남지 않는다.';
      else {
        t = a.T + '년까지 쓸 수 있는 돈 ' + eok(inv) + ' 가운데 ' + eok(A0) + '가 이미 발표한 다른 투자에 들어간다. ';
        t += none ? '남는 ' + eok(p.M / 1e3) + '는 이미 발표한 전환의 운영비로 떼어 둘 ' + eok(p.n * p.gd * p.d / 1e3) + '에도 못 미쳐, 새로 전환할 수 있는 양은 없다.' : '남는 돈으로는 ' + f1(k.financing) + ' Mt' + incl + '까지 전환할 수 있다.';
      }
      out.push(['c-alloc', '다른 투자', d.lost_allocation, t]);
    }
    var m = Math.min(k.financing, k.operating_cash);
    if (out.length === 1 && d.lost_furnace_life > 1e-6 && m < d.required - 0.05) out[0][3] += ' 고로 수명 조건이 없더라도 ' + (k.operating_cash <= k.financing ? '연간 현금' : bindName('financing', c.firm, a.commit)) + '으로는 ' + f1(m) + ' Mt까지만 전환할 수 있어 요구량을 채우지 못한다.';
    return out;
  }
  function headline(c, d) {
    var a = state.a;
    if (d.required <= 0) return '이 가정에서 경로는 ' + c.name + '에 추가 전환을 요구하지 않는다.';
    if (d.can_convert <= 0) return c.topic + ' ' + a.T + '년까지 요구되는 ' + f1(d.required) + ' Mt 가운데 전환할 수 있는 양이 없다.';
    if (d.share >= 1 - 1e-12) return c.topic + ' ' + a.T + '년까지 요구되는 ' + f1(d.required) + ' Mt를 모두 전환할 수 있다.';
    return c.topic + ' ' + a.T + '년까지 요구되는 ' + f1(d.required) + ' Mt 가운데 ' + f1(d.can_convert) + ' Mt(' + pct(d.share) + ')를 전환할 수 있다.';
  }

  function already(c, d) {
    var a0 = d.kept.parts.d, can = d.can_convert, more = can - Math.min(a0, can);
    if (d.required <= 0 || a0 <= 0) return '';
    if (can <= 0) return '이미 발표한 ' + f1(a0) + ' Mt도 고로 수명 조건에 걸려 세지 않았다.';
    if (more < 0.05) return '전부 이미 발표하고 자금을 마련한 전환이다. 새로 전환할 수 있는 양은 없다.';
    return '이 가운데 ' + f1(can - more) + ' Mt는 이미 발표하고 자금을 마련한 전환이고, 새로 전환할 수 있는 양은 ' + f1(more) + ' Mt다.';
  }

  function shortHtml(c) {
    var s = P.shortfall(c.firm, IN, c.label, state.a);
    var v = function (x) { return eok(x).replace('억 달러', ''); }, row = function (n, x) { return '<tr><th scope="row">' + n + '</th><td>' + v(x.need) + '</td><td>' + v(x.have) + '</td><td>' + (x.short > 0 ? '<b>' + v(x.short) + '</b>' : '없음') + '</td></tr>'; };
    return '<div class="scroll"><table class="num gap-t"><thead><tr><th scope="col">자금</th><th scope="col">필요한 돈</th><th scope="col">확보할 수 있는 돈</th><th scope="col">모자라는 돈</th></tr></thead><tbody>' + row('투자 자금<small>' + state.a.T + '년까지 합계, 다른 투자를 뺀 뒤</small>', s.funds) + row('연간 현금<small>한 해마다</small>', s.cash) + '</tbody></table></div><p class="note">고로 수명은 따지지 않고, 요구량을 모두 전환한다고 볼 때의 돈이다. 두 줄에는 같은 운영비가 겹쳐 들어 있어 더하면 안 된다. 반올림 때문에 차이가 1 다를 수 있다.</p>';
  }

  /* ---------- result ---------- */
  var drawn = [];
  function draw(id, fn) { var el = $(id); if (!el) return; var go = function () { var w = Math.floor(el.clientWidth); if (w > 0 && el.dataset.w !== String(w)) { el.dataset.w = w; el.innerHTML = fn(w); } }; el.dataset.w = ''; go(); drawn = drawn.filter(function (x) { return x.id !== id; }); drawn.push({ id: id, go: go }); }
  var ro = new ResizeObserver(function () { drawn.forEach(function (x) { x.go(); }); });

  function limitsTable(c, d) {
    var k = d.kept, fr = d.freed, R = d.required;
    var rows = [
      ['고로 수명', state.a.T + '년까지 가동 기간이 끝나거나 폐쇄가 예정된 고로', k.furnace_life],
      ['연간 현금', '한 해에 남는 현금으로 운영비 격차를 낼 수 있는 양', k.operating_cash],
      ['투자 자금 (다른 투자 중단)', '설비비와 사전 확보할 운영비를 댈 수 있는 양', fr.financing],
      ['투자 자금 (다른 투자 유지)', '다른 투자를 먼저 빼고 남은 돈으로 댈 수 있는 양', k.financing]
    ], min = Math.min(k.furnace_life, k.operating_cash, k.financing);
    return '<div class="scroll"><table class="num limits-t"><thead><tr><th scope="col">상한</th><th scope="col">전환할 수 있는 양</th><th scope="col">요구량 ' + f1(R) + ' Mt와 비교</th></tr></thead><tbody>' + rows.map(function (r, i) {
      var bind = r[2] === min && i !== 2 && min < R;
      return '<tr' + (bind ? ' class="bind"' : '') + '><th scope="row">' + r[0] + '<small>' + r[1] + '</small></th><td>' + f1(r[2]) + ' Mt</td><td>' + (bind ? '가장 작은 상한' : r[2] >= R ? '충분하다' : f1(R - r[2]) + ' Mt 모자란다') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }

  var RELIEF = [
    ['life', '가동 기간이 남은 고로도 닫을 수 있다면', '조기 폐쇄 보상, 폐쇄 시한 규제'],
    ['gap', '운영비 격차를 외부에서 메워 준다면', '탄소차액계약, 탄소가격'],
    ['plant', '설비비를 외부에서 대 준다면', '투자 보조, 보증과 저리 자금'],
    ['commit', '다른 투자를 멈추고 그 돈을 전환에 쓴다면', '회사의 자본 배분, 주주와 대출자의 요구']
  ];
  function reliefHtml(c) {
    var r = P.relief(c.firm, IN, c.label, state.a), b = r.none.share;
    return '<div class="relief">' + RELIEF.map(function (x) {
      var v = r[x[0]], up = v.share - b;
      return '<div class="rrow"><p><b>' + x[1] + '</b><small>' + x[2] + '</small></p><div class="rbar"><i class="now" style="width:' + 100 * b + '%"></i><i class="add" style="left:' + 100 * b + '%;width:' + 100 * up + '%"></i></div><p class="rval"><b>' + pct(v.share) + '</b><small>' + (v.share >= 1 ? '요구량을 채운다' : up < 0.0005 ? '달라지지 않는다' : (v.binding === r.none.binding ? '여전히 ' : '이제 ') + bindName(v.binding, c.firm, x[0] === 'commit' ? 0 : state.a.commit) + '이 막는다') + '</small></p></div>';
    }).join('') + '</div>' + fullText(r);
  }
  var NAMES = { life: '고로 조기 폐쇄', gap: '운영비 격차 지원', plant: '설비비 지원', commit: '다른 투자 중단' };
  function fullText(r) {
    if (r.none.share >= 1 || !r.full.length) return '';
    var sets = r.full.map(function (s) { return s.map(function (k) { return NAMES[k]; }).join(' + '); }).join(', 또는 '), one = r.full[0].length === 1;
    var all = r.full.some(function (s) { return s.indexOf('gap') >= 0 && s.indexOf('plant') >= 0; });
    return '<p>' + (one ? '하나만 없애도 요구량을 모두 채울 수 있는 것: <b>' : '하나만 없애서는 요구량을 채우지 못한다. 요구량을 모두 채우는 가장 작은 조합: <b>') + sets + '</b>.' + (all ? ' 운영비 격차와 설비비를 모두 지원하면 추가 전환의 비용은 전부 회사 밖에서 낸다.' : '') + '</p>';
  }

  /* All values of one assumption that give the same extreme, e.g. 15년–22년. */
  function tied(a, all, share) {
    var order = all.map(function (r) { return r.value; });
    if (a.type === 'range') order.sort(function (x, y) { return x - y; }); else order = a.opts.map(function (o) { return o[0]; }).filter(function (v) { return order.indexOf(v) >= 0; });
    var hit = order.filter(function (v) { return all.some(function (r) { return r.value === v && Math.abs(r.share - share) < 0.0005; }); });
    var run = a.type === 'range' && hit.length > 2 && order.indexOf(hit[hit.length - 1]) - order.indexOf(hit[0]) === hit.length - 1;
    return run ? showVal(a.k, hit[0]) + '–' + showVal(a.k, hit[hit.length - 1]) : hit.map(function (v) { return showVal(a.k, v); }).join(a.type === 'range' ? ', ' : ' / ');
  }

  function sensHtml(c) {
    var rows = P.oneAtATime(c.firm, IN, c.label, state.a), now = P.evaluate(c.firm, IN, c.label, state.a).share;
    var by = A.map(function (a) { var l = rows.filter(function (r) { return r.assumption === a.k; }), v = l.map(function (r) { return r.share; }).concat([now]); return { a: a, l: l, lo: Math.min.apply(null, v), hi: Math.max.apply(null, v) }; }).sort(function (x, y) { return (y.hi - y.lo) - (x.hi - x.lo); });
    return '<div class="sens"><div class="srow shead" aria-hidden="true"><span></span><div class="strack"><span style="left:0">0%</span><span style="left:50%">50%</span><span style="left:100%">100%</span></div><span></span></div>' + by.map(function (g) {
      var flat = g.hi - g.lo < 0.0005;
      var all = g.l.concat([{ assumption: g.a.k, value: state.a[g.a.k], share: now }]).sort(function (x, y) { return x.share - y.share; });
      return '<div class="srow"><span>' + g.a.t + (flat ? '' : '<small>최저 ' + tied(g.a, all, g.lo) + '<br>최고 ' + tied(g.a, all, g.hi) + '</small>') + '</span><div class="strack"><i class="sbase" style="left:' + 100 * now + '%"></i><i class="srange" style="left:' + 100 * g.lo + '%;width:' + 100 * (g.hi - g.lo) + '%"></i>' + g.l.map(function (r) {
        var t = showVal(r.assumption, r.value) + ': ' + pct(r.share) + (r.share < 1 ? ', 막는 조건 ' + bindName(r.binding, c.firm, r.assumption === 'commit' ? r.value : state.a.commit) : '');
        return '<button type="button" class="sdot" style="left:' + 100 * r.share + '%" data-tip="' + esc(t) + '" aria-label="' + esc(g.a.t + ' ' + t) + '"></button>';
      }).join('') + '</div><span class="sval">' + (flat ? '변화 없음' : pct(g.lo) + '–' + pct(g.hi)) + '</span></div>';
    }).join('') + '</div>';
  }

  function worked(c, d) {
    var k = d.kept, p = k.parts, q = c.firm, a = state.a, n2 = function (v) { return v.toLocaleString('ko-KR', { maximumFractionDigits: 2, minimumFractionDigits: 2 }); }, n0 = function (v) { return Math.round(v).toLocaleString('ko-KR'); };
    var fund = Math.max(0, p.M - p.gd * p.n * p.d), cash = Math.max(0, p.c - p.gd * p.d), due = q.furnaces.filter(function (u) { return P.isDue(u, a.life, a.T); });
    var li = function (t, l) { return '<li><h4>' + t + '</h4>' + l.map(function (x) { return '<p>' + x + '</p>'; }).join('') + '</li>'; };
    return '<ol class="worked">' +
      li('요구량', ['벤치마크 b = ' + p.b.toFixed(3) + ' tCO₂/t', 'R = (' + n2(q.emissions_Mt) + ' − ' + p.b.toFixed(3) + ' × ' + n2(q.steel_Mt) + ') ÷ ' + n2(q.cut_t_per_t) + ' = <b>' + n2(k.required) + ' Mt</b>']) +
      li('고로 수명', ['끝나는 고로: ' + (due.length ? due.map(function (u) { return esc(u.unit || '이름 없음') + '(' + (u.announced_stop !== null ? u.announced_stop + '년 폐쇄 예정' : u.last_relining + '년 개수') + ', ' + (100 * u.share).toFixed(1) + '%)'; }).join(', ') : '없음'), 'W = ' + n2(q.bf_steel_Mt) + ' × ' + (q.bf_steel_Mt ? (100 * k.furnace_life / q.bf_steel_Mt).toFixed(1) : '0') + '% = <b>' + n2(k.furnace_life) + ' Mt</b>']) +
      li('연간 현금', ['연간 여유 현금 c = ' + n0(p.c) + '백만 달러, 이미 마련한 전환 d = ' + n2(p.d) + ' Mt', 'd + (c − g<sub>d</sub>·d) ÷ g = ' + n2(p.d) + ' + ' + n0(cash) + ' ÷ ' + n2(p.g) + ' = <b>' + n2(k.operating_cash) + ' Mt</b>']) +
      li('투자 자금', ['쓸 수 있는 돈 M = 부채 여력 ' + n0(p.room * 1e3) + ' + ' + p.years + '년 × ' + n0(p.c) + ' − 다른 투자 ' + n0(a.commit * q.other_announced_investment * 1e3) + ' = ' + n0(p.M) + '백만 달러' + (p.M === 0 ? ' (0보다 작으면 0으로 둔다)' : ''), '1톤에 드는 돈 = ' + n0(p.k) + ' + ' + p.n.toFixed(1) + '년 × ' + n2(p.g) + ' = ' + n0(p.k + p.n * p.g) + '달러', 'd + (M − n·g<sub>d</sub>·d) ÷ (k + n·g) = ' + n2(p.d) + ' + ' + n0(fund) + ' ÷ ' + n0(p.k + p.n * p.g) + ' = <b>' + n2(k.financing) + ' Mt</b>']) +
      li('전환 가능량', ['세 상한과 요구량 가운데 가장 작은 값 = <b>' + n2(k.can_convert) + ' Mt</b>, 요구량의 ' + (100 * k.share).toFixed(1) + '%']) + '</ol>';
  }

  /* The Python tool accepts these; for a real plant they can only be typing errors. */
  function pageCheck(q) {
    var bad = [];
    ['emissions_Mt', 'bf_steel_Mt', 'already_financed_Mt', 'other_announced_investment'].forEach(function (k) { if (q[k] < 0) bad.push({ field: k, code: 'negative' }); });
    q.furnaces.forEach(function (u, i) {
      if (u.last_relining < 1900 || u.last_relining > 2100) bad.push({ field: 'furnaces', code: 'relining', row: i });
      if (u.announced_stop !== null && (u.announced_stop < 1900 || u.announced_stop > 2100)) bad.push({ field: 'furnaces', code: 'stop', row: i });
    });
    return bad;
  }

  var robCache = {};
  function rob(c) { var key = c.label || JSON.stringify(c.firm); return robCache[key] || (robCache[key] = P.robustness(c.firm, IN, c.label)); }

  function render() {
    syncControls();
    store.set('pfr-view', { who: state.who, a: state.a });
    var c = current(), out = $('out'), bad = P.checkFirm(c.firm).concat(pageCheck(c.firm));
    if (state.who === 'own') { store.set('pfr-own', state.own, true); markErrors(bad); }
    if (bad.length) { out.innerHTML = '<div class="empty"><h3>계산할 수 없는 입력이 있다</h3><p>위 입력란에 표시된 ' + bad.map(function (e) { return e.field; }).filter(function (f, i, l) { return l.indexOf(f) === i; }).length + '곳을 고치면 결과가 나온다.</p></div>'; $('live').textContent = '입력을 고쳐야 계산할 수 있다.'; return; }
    if (state.a.price === 'country' && !P.hasCountryGap(c.firm, IN, c.label)) { state.a.price = P.BASE.price; syncControls(); }
    var d = P.decompose(c.firm, IN, c.label, state.a), it = P.intensity(c.firm, IN, c.label, state.a), why = reasons(c, d), open = {};
    out.querySelectorAll('details').forEach(function (x) { open[x.id] = x.open; });
    var stuck = d.kept.furnace_life < d.kept.parts.d;
    var b0 = P.decompose(c.firm, IN, c.label), moved = A.some(function (x) { return state.a[x.k] !== P.BASE[x.k]; });
    var note = [already(c, d), moved && b0.required > 0 ? '기준 가정에서는 ' + f1(b0.required) + ' Mt 가운데 ' + f1(b0.can_convert) + ' Mt(' + pct(b0.share) + ')였다.' : ''].filter(Boolean).join(' ');
    out.innerHTML =
      '<h3 class="answer">' + headline(c, d) + '</h3>' + (note ? '<p class="answer-sub">' + note + '</p>' : '') +
      (d.required <= 0 ? '' : '<div class="draw" id="flow" role="img" aria-label="' + esc(headline(c, d) + ' 이유: ' + lossMain(d)) + '"></div>') +
      (why.length ? '<h3>' + c.name + '가 전환하지 못하는 이유</h3><ul class="why">' + why.map(function (w) { return '<li class="' + w[0] + '"><b>' + w[1] + ' <span>' + f1(w[2]) + ' Mt</span></b><p>' + w[3] + '</p></li>'; }).join('') + '</ul>' : '') +
      (stuck ? '<p class="warn">이미 자금을 마련한 전환 ' + f1(d.kept.parts.d) + ' Mt보다 가동 기간이 끝나는 고로가 적다. 이 도구는 이때 고로 수명 상한을 그대로 적용하므로, 발표된 전환도 전환 가능량에 다 들어가지 않는다.</p>' : '') +
      (d.share >= 1 ? '' : '<h3>조건을 하나 없앴을 때의 전환 가능 비율</h3>' + reliefHtml(c) + '<p class="note">같은 식에서 조건 하나만 없애고 다시 계산한 값이다. 각 조건 아래에 적은 수단은 그 조건에 작용하는 정책의 예이고, 수단의 비용이나 효과를 계산한 것은 아니다.</p>') +
      '<h3>' + c.name + '의 조건별 상한</h3><p>자금 조건은 연간 현금과 투자 자금 두 가지로 계산한다. 가장 작은 상한이 전환 가능량을 정한다.</p>' + limitsTable(c, d) +
      '<div class="folds">' + (d.required > 0 && d.share < 1 ? '<details id="d-short"><summary>요구량을 채우는 데 모자라는 돈 (억 달러)</summary>' + shortHtml(c) + '</details>' : '') +
      '<details id="d-furn"><summary>고로별 가동 기간이 끝나는 해</summary><p class="legend"><span><svg width="22" height="12" aria-hidden="true"><rect class="f-due" width="22" height="12" rx="3"/></svg>전환 대상</span><span><svg width="22" height="12" aria-hidden="true"><rect class="f-not" x=".5" y=".5" width="21" height="11" rx="3"/></svg>' + state.a.T + '년 뒤에 끝나 대상이 아님</span></p><div class="draw" id="furn" role="img" aria-label="' + esc(c.firm.furnaces.map(function (u, i) { var y = P.freeYear(u, state.a.life); return (u.unit || '고로 ' + (i + 1)) + ' ' + y + '년'; }).join(', ')) + '"></div><p class="note">막대는 마지막 개수부터 가동 기간이 끝나는 해와 폐쇄 예정 연도 가운데 이른 쪽까지다. 괄호 안은 생산능력 비중이다.' + (c.firm.furnaces.some(function (u) { return u.last_relining > IN.base_year; }) ? ' ' + IN.base_year + '년 뒤에 시작하는 막대는 예정된 개수다.' : '') + (c.firm.furnaces.some(function (u) { return P.freeYear(u, state.a.life) < IN.base_year; }) ? ' ' + IN.base_year + '년 전에 끝나는 막대는 고른 가동 기간을 이미 넘긴 고로다.' : '') + '</p></details>' +
      '<details id="d-path"><summary>배출집약도와 감축 경로</summary><div class="draw" id="path" role="img" aria-label="' + esc('현재 ' + it.today.toFixed(2) + ', ' + state.a.T + '년 도달 ' + it.reach.toFixed(2) + ', 경로 요구 ' + it.pathway.toFixed(2) + ' tCO₂/t') + '"></div><p class="note">단위 tCO₂/t. 굵은 선은 고른 경로, 가는 선은 다른 경로다. 청록 선은 전환 가능량을 모두 전환했을 때의 변화다.</p></details>' +
      '<details id="d-sens"><summary>가정을 하나씩 바꿨을 때</summary><p>다른 가정은 지금 설정에 두고 하나만 바꿨다. 점 하나가 가정 값 하나, 세로선이 지금 설정의 전환 가능 비율이다. 가정 이름 아래의 최저와 최고는 전환 가능 비율이 가장 낮아지는 값과 높아지는 값이고, 비율이 같은 값은 모두 적었다. 목표 연도를 앞당기면 쓸 수 있는 돈과 함께 요구량도 줄어드므로 비율이 오를 수 있다.</p>' + sensHtml(c) + '</details>' +
      '<details id="d-rob"><summary>모든 가정 조합에서의 분포</summary><div id="rob-one"></div></details>' +
      '<details id="d-work"><summary>계산 과정</summary>' + worked(c, d) + '</details></div>';
    draw('flow', function (w) { return C.flow([{ name: '', d: d }], w, { height: w < 640 ? 84 : 120 }); });
    draw('furn', function (w) { return C.furnaces(c.firm.furnaces.map(function (u, i) { return { name: u.unit || String(i + 1), from: u.last_relining, to: P.freeYear(u, state.a.life), stop: u.announced_stop, share: u.share, due: P.isDue(u, state.a.life, state.a.T) }; }), state.a.T, w); });
    var years = []; for (var y = 2020; y <= state.a.T; y++) years.push(y);
    draw('path', function (w) { return C.pathway({ T: state.a.T, today: it.today, reach: it.reach, ask: it.pathway, lines: ['Below 2C', '1.5C'].map(function (p) { return { name: p === '1.5C' ? '1.5°C' : '2°C 미만', on: p === state.a.pathway, v: years.map(function (y) { return P.benchmark(c.firm, IN, p, y); }) }; }) }, w); });
    var fillRob = function () {
      if (!$('d-rob').open) return;
      var r = rob(c);
      $('rob-one').innerHTML = '<p>' + r.sets.toLocaleString('ko-KR') + '조합 가운데 요구량을 모두 채우는 조합은 ' + (100 * r.reach).toFixed(1) + '%, 하나도 전환하지 못하는 조합은 ' + (100 * r.zero).toFixed(1) + '%다' + (r.zero > 0 && c.firm.already_financed_Mt > 0 ? '(이미 발표한 전환도 세지 않은 경우다)' : '') + '. 상한이 가장 작은 조건은 ' + (100 * r.same_binding).toFixed(0) + '%의 조합에서 기준 가정과 같다.</p><div class="draw" id="hist" role="img" aria-label="가능 비율의 분포"></div><p class="note">가로축은 전환 가능 비율, 막대 높이는 조합 수다. 위에서 고른 가정과 무관하며 확률로 읽으면 안 된다.</p>';
      draw('hist', function (w) { return C.histogram(r, w); });
    };
    ['d-short', 'd-furn', 'd-path', 'd-sens', 'd-rob', 'd-work'].forEach(function (id) { if (open[id] && $(id)) $(id).open = true; });
    $('d-rob').addEventListener('toggle', fillRob); fillRob();
    glue(out);
    $('live').textContent = headline(c, d);
    $('mini').textContent = '전환 가능 비율 ' + pct(d.share) + (d.share < 1 ? ', ' + bindName(d.kept.binding, c.firm, state.a.commit) + '이 막는다' : '');
  }

  /* ---------- own firm ---------- */
  var F = [
    ['steel_Mt', '조강 생산량', 'Mt/년', 1, '고로와 전기로를 합친 양. 연차·지속가능경영 보고서.'], ['emissions_Mt', '배출량', 'MtCO₂/년', 1, '철강 생산의 직접 배출과 에너지 사용에 따른 배출.'], ['bf_steel_Mt', '고로 철강 생산량', 'Mt/년', 1, '조강 가운데 고로에서 나온 양.'], ['bf_share_2020', '2020년 고로 비중', '%', 100, '경로 벤치마크의 가중평균에 쓴다.'],
    ['cut_t_per_t', '고로 1톤 전환의 감축량', 'tCO₂/t', 1, '고로와 새 설비의 배출집약도 차이.'], ['already_financed_Mt', '이미 자금을 마련한 전환', 'Mt', 1, '발표하고 자금까지 정한 전환만. 없으면 0.'],
    ['debt_room_own', '부채 여력(회사 기준)', '억 달러', 10, '신용등급 하향 기준이나 회사 목표까지 더 빌릴 수 있는 돈. 넘었으면 음수.'], ['debt_room_common5', '부채 여력(EBITDA 5배)', '억 달러', 10, 'EBITDA의 5배를 공통 한도로 볼 때 더 빌릴 수 있는 돈.'], ['free_cash_per_year', '연간 여유 현금', '억 달러', 10, '영업활동 현금흐름에서 감가상각비를 뺀 값의 3년 평균.'], ['other_announced_investment', '이미 발표한 다른 투자', '억 달러', 10, '목표 연도까지 발표한 투자 가운데 전환이 아닌 것.'],
    ['country_gap_usd_per_t', '나라별 운영비 격차(선택)', '달러/t', 1, '운영비 격차를 나라별 가격으로 볼 때만 쓴다.']
  ];
  var tidy = function (v) { return typeof v === 'number' && isFinite(v) ? String(+v.toPrecision(10)) : ''; };
  function ownForm() {
    var o = state.own;
    $('own').innerHTML = '<div class="own-head"><h3>회사 값 입력</h3><p>처음 들어 있는 값은 지어낸 예시다. 네 회사 가운데 하나를 불러와 고쳐도 된다. 입력한 값은 이 브라우저에만 저장되고 어디에도 보내지 않는다.</p>' +
      '<div class="row"><label for="own-from">값 불러오기</label><select id="own-from"><option value="">선택</option><option value="template">예시 회사</option>' + FIRMS.map(function (f) { return '<option value="' + f + '">' + f + '사</option>'; }).join('') + '</select><label class="ghost file" for="own-file">JSON 파일 열기<input type="file" id="own-file" accept=".json,application/json"></label><button type="button" class="ghost" id="own-copy">JSON 복사</button></div><p class="msg" id="own-msg" role="status"></p></div>' +
      '<div class="grid-f"><div class="field"><label for="own-country">나라</label><select id="own-country"><option value="KR">한국 (배출권 절감액 반영)</option><option value="JP">일본 및 그 밖</option></select></div>' + F.map(function (x) {
        return '<div class="field"><label for="own-' + x[0] + '">' + x[1] + ' <span class="unit">' + x[2] + '</span></label><input type="number" step="any" inputmode="decimal" id="own-' + x[0] + '" data-k="' + x[0] + '" value="' + (x[0] in o ? tidy(o[x[0]] * x[3]) : '') + '" aria-describedby="own-' + x[0] + '-h own-' + x[0] + '-e"><small id="own-' + x[0] + '-h">' + x[4] + '</small><small class="err" id="own-' + x[0] + '-e"></small></div>';
      }).join('') + '</div><h4>고로</h4><div class="scroll"><table class="furn"><thead><tr><th scope="col">이름</th><th scope="col">마지막 개수</th><th scope="col">폐쇄 예정 연도</th><th scope="col">생산능력 비중(%)</th><th scope="col"><span class="sr">삭제</span></th></tr></thead><tbody>' + o.furnaces.map(function (u, i) {
        var t = '고로 ' + (i + 1) + ' ';
        return '<tr><td><input id="fu-' + i + '-unit" data-i="' + i + '" data-f="unit" aria-label="' + t + '이름" value="' + esc(u.unit || '') + '"></td><td><input type="number" id="fu-' + i + '-last" data-i="' + i + '" data-f="last_relining" aria-label="' + t + '마지막 개수 연도" value="' + tidy(u.last_relining) + '"></td><td><input type="number" id="fu-' + i + '-stop" data-i="' + i + '" data-f="announced_stop" placeholder="없음" aria-label="' + t + '폐쇄 예정 연도" value="' + tidy(u.announced_stop) + '"></td><td><input type="number" step="any" id="fu-' + i + '-share" data-i="' + i + '" data-f="share" aria-label="' + t + '생산능력 비중" value="' + tidy(u.share * 100) + '"></td><td><button type="button" class="ghost del" data-del="' + i + '" aria-label="' + t + '삭제">삭제</button></td></tr>';
      }).join('') + '</tbody></table></div><p class="err" id="own-furnaces-e" role="status"></p><div class="row"><button type="button" class="ghost" id="fu-add">고로 추가</button><button type="button" class="ghost" id="fu-norm">비중 합계를 100%로 맞추기</button></div>';
    $('own-country').value = o.country === 'KR' ? 'KR' : 'JP';
  }
  var ERR = { number: '숫자를 넣어야 한다.', range01: '0에서 100 사이여야 한다.', positive: '0보다 커야 한다.', negative: '0 이상이어야 한다.' };
  function markErrors(bad) {
    F.forEach(function (x) { var b = bad.filter(function (e) { return e.field === x[0]; })[0], el = $('own-' + x[0]); if (!el) return; $('own-' + x[0] + '-e').textContent = b ? ERR[b.code] || '' : ''; el.setAttribute('aria-invalid', b ? 'true' : 'false'); });
    var fb = bad.filter(function (e) { return e.field === 'furnaces'; })[0], e = $('own-furnaces-e');
    if (e) e.textContent = !fb ? '' : fb.code === 'sum' ? '비중 합계가 ' + (100 * fb.sum).toFixed(1) + '%다. 100%가 되어야 한다.' : fb.code === 'empty' ? '고로가 하나 이상 있어야 한다.' : '고로 ' + (fb.row + 1) + '의 ' + { relining: '마지막 개수 연도', stop: '폐쇄 예정 연도', share: '비중' }[fb.code] + '를 확인해야 한다.';
  }
  var num = function (s) { return s.trim() === '' ? NaN : Number(s); };
  function take(firm, msg) { state.own = JSON.parse(JSON.stringify(firm)); ownForm(); $('own-msg').textContent = msg || ''; render(); }

  $('own').addEventListener('input', function (e) {
    var t = e.target, k = t.dataset.k, i = t.dataset.i;
    if (k) {
      var s = F.filter(function (x) { return x[0] === k; })[0][3], v = num(t.value);
      if (k === 'country_gap_usd_per_t' && isNaN(v)) delete state.own[k]; else state.own[k] = v / s;
    } else if (i !== undefined) {
      var u = state.own.furnaces[i], f = t.dataset.f;
      if (f === 'unit') u.unit = t.value; else if (f === 'announced_stop') u.announced_stop = t.value.trim() === '' ? null : num(t.value); else u[f] = f === 'share' ? num(t.value) / 100 : num(t.value);
    } else return;
    render();
  });
  $('own').addEventListener('change', function (e) {
    if (e.target.id === 'own-country') { state.own.country = e.target.value; render(); }
    if (e.target.id === 'own-from' && e.target.value) {
      var f = e.target.value, q = JSON.parse(JSON.stringify(f === 'template' ? D.template : IN.firms[f]));
      if (f !== 'template') q.country_gap_usd_per_t = IN.costs.country_gap[f];
      take(q, (f === 'template' ? '예시 회사' : f + '사') + ' 값을 불러왔다.');
    }
    if (e.target.id === 'own-file' && e.target.files[0]) {
      e.target.files[0].text().then(function (s) { var r = JSON.parse(s), q = r.firm || r; if (!q || !Array.isArray(q.furnaces)) throw new Error('shape'); q.furnaces.forEach(function (u) { if (u.announced_stop === undefined) u.announced_stop = null; }); take(q, '파일을 불러왔다.'); })
        .catch(function () { $('own-msg').textContent = '읽을 수 없는 파일이다. data/template_firm.json과 같은 형식이어야 한다.'; });
    }
  });
  $('own').addEventListener('click', function (e) {
    var t = e.target;
    if (t.dataset.del !== undefined) { state.own.furnaces.splice(+t.dataset.del, 1); ownForm(); render(); $('fu-add').focus(); }
    if (t.id === 'fu-add') { state.own.furnaces.push({ unit: 'X' + (state.own.furnaces.length + 1), last_relining: 2015, announced_stop: null, share: 0 }); ownForm(); render(); $('fu-' + (state.own.furnaces.length - 1) + '-last').focus(); }
    if (t.id === 'fu-norm') { var s = state.own.furnaces.reduce(function (a, u) { return a + (u.share || 0); }, 0); if (s > 0) { state.own.furnaces.forEach(function (u) { u.share = (u.share || 0) / s; }); ownForm(); render(); $('fu-norm').focus(); } }
    if (t.id === 'own-copy') copy(JSON.stringify({ firm: state.own }, null, 1), t);
  });
  function copy(text, btn) {
    var old = btn.textContent, done = function (m) { btn.textContent = m; setTimeout(function () { btn.textContent = old; }, 1600); };
    try { navigator.clipboard.writeText(text).then(function () { done('복사했다'); }, function () { done('복사하지 못했다'); }); } catch (e) { done('복사하지 못했다'); }
  }

  /* ---------- events ---------- */
  $('subjects').addEventListener('change', function (e) { state.who = e.target.value; render(); });
  $('assume').addEventListener('submit', function (e) { e.preventDefault(); });
  var frame = 0, later = function () { if (!frame) frame = requestAnimationFrame(function () { frame = 0; render(); }); };
  $('assume').addEventListener('input', function (e) {
    var t = e.target, k = t.type === 'radio' ? t.name.slice(2) : t.id.slice(2);
    if (!LABEL[k]) return;
    state.a[k] = LABEL[k].type === 'range' ? +(+t.value).toFixed(4) : t.value;
    later();
  });
  $('reset').addEventListener('click', function () { state.a = P.withBase({}); render(); });
  document.addEventListener('click', function (e) { var id = e.target.dataset && e.target.dataset.copy; if (id) copy($(id).textContent, e.target); });

  /* ---------- current section in the navigation ---------- */
  var links = [].slice.call(document.querySelectorAll('nav a'));
  function mark() { var y = innerHeight * 0.3, on = links[0]; links.forEach(function (a) { if ($(a.hash.slice(1)).getBoundingClientRect().top <= y) on = a; }); links.forEach(function (a) { if (a === on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); }
  addEventListener('scroll', function () { requestAnimationFrame(mark); }, { passive: true }); mark();

  /* Keep a number and its unit on one line. */
  function glue(el) { var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n; while ((n = w.nextNode())) if (/\d (Mt|tCO)/.test(n.data)) n.data = n.data.replace(/(\d) (Mt|tCO)/g, '$1\u00a0$2'); }

  /* ---------- tooltip ---------- */
  var tip = $('tip');
  function showTip(el, x, y) { tip.textContent = el.getAttribute('data-tip'); tip.hidden = false; var w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px'; tip.style.top = (y - h - 14 < 4 ? y + 18 : y - h - 14) + 'px'; }
  var tipFor = function (e) { return e.target.closest && e.target.closest('[data-tip]'); };
  document.addEventListener('pointermove', function (e) { var el = tipFor(e); if (el) showTip(el, e.clientX, e.clientY); else tip.hidden = true; });
  document.addEventListener('focusin', function (e) { var el = tipFor(e); if (el) { var r = el.getBoundingClientRect(); showTip(el, r.left + r.width / 2, r.top); } });
  document.addEventListener('focusout', function () { tip.hidden = true; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') tip.hidden = true; });
  addEventListener('scroll', function () { tip.hidden = true; }, { passive: true });

  /* ---------- validation ---------- */
  var OUT = { relined: '개수', closed: '폐쇄', closure_decided: '폐쇄 결정', replacement_decided: '교체 결정', running: '같은 가동을 이어 감' };
  var units = IN.backtest.filter(function (u) { return u.outcome !== 'in_reline_2020'; }).map(function (u) {
    var age = 2027 - u.start, ev = u.outcome !== 'running';
    return { firm: u.firm, unit: u.unit, start: u.start, age: age, event: ev, what: OUT[u.outcome], when: ev ? Math.floor(u.outcome_year) : null, tip: u.unit + ': ' + age.toFixed(1) + '년, ' + (ev ? Math.floor(u.outcome_year) + '년 ' : '') + OUT[u.outcome] };
  });
  var b17 = P.backtest(IN, 17), b20 = P.backtest(IN, 20);
  var done = IN.backtest.filter(function (u) { return u.outcome !== 'in_reline_2020' && u.outcome !== 'running'; }), early = done.filter(function (u) { return u.outcome_year - u.start < 20; }).length;
  var decided = units.filter(function (u) { return u.what === OUT.replacement_decided; }).length;
  $('bt-main').innerHTML = '<b>오래된 고로일수록 개수되거나 폐쇄된 비율이 높았다.</b> 2020년 1월에 가동 중이던 네 회사의 고로 ' + units.length + '기를 2026년 말까지 살폈다. 가동 17년을 넘기는 ' + b17.due + '기 가운데 ' + b17.due_event + '기, 그보다 젊은 ' + b17.young + '기 가운데 ' + b17.young_event + '기가 개수되거나 폐쇄됐다(결정된 것 포함). 17년은 세계 고로의 가동 기간 중앙값으로 보고된 값이다.';
  $('bt-early').textContent = '다만 개수·폐쇄가 이뤄지거나 결정된 ' + done.length + '건 가운데 ' + early + '건은 가동 20년이 되기 전이었다. 평가에서 쓰는 20년은 넘을 수 없는 선이 아니라 가정이므로, 값을 바꿔 가며 읽어야 한다.';
  $('bt-note').textContent = '피셔 정확검정(단측) p = ' + b17.p.toFixed(3) + '. 기준을 20년으로 하면 ' + b20.due + '기 중 ' + b20.due_event + '기와 ' + b20.young + '기 중 ' + b20.young_event + '기, p = ' + b20.p.toFixed(3) + '.';
  $('bt-first').innerHTML = '<b>실제 기록과 대조한 것은 고로 수명 조건뿐이다.</b> 네 회사가 전환하지 못하는 양의 ' + pct((sum('lost_financial_capacity') + sum('lost_allocation')) / (sum('required') - sum('can_convert'))) + '를 차지하는 자금과 다른 투자 조건은 대조하지 못했다. 저탄소 설비로 교체를 결정한 고로는 ' + decided + '기 있지만, 2026년 말까지 실제로 바뀐 고로가 없기 때문이다.';
  $('bt-table').innerHTML = '<table class="num"><thead><tr><th scope="col">고로</th><th scope="col">가동 시작</th><th scope="col">2027년 초 햇수</th><th scope="col">2026년 말까지의 결과</th></tr></thead><tbody>' + units.map(function (u) { return '<tr><th scope="row">' + u.unit + '</th><td>' + u.start.toFixed(1) + '</td><td>' + u.age.toFixed(1) + '</td><td>' + (u.when ? u.when + '년 ' : '') + u.what + '</td></tr>'; }).join('') + '</tbody></table><p class="note">고로 기호는 회사 평가에 나오는 기호와 따로 붙였다.</p>';

  function robTable() {
    var r = {}; FIRMS.forEach(function (f) { r[f] = rob({ firm: IN.firms[f], label: f }); });
    $('rob-table').innerHTML = '<table class="num"><thead><tr><th scope="col">회사</th><th scope="col">기준 가정의 전환 가능 비율</th><th scope="col">조합의 가운데 절반</th><th scope="col">요구량을 모두 채우는 조합</th><th scope="col">가장 작은 상한이 기준과 같은 조합</th></tr></thead><tbody>' + FIRMS.map(function (f) { return '<tr><th scope="row">' + f + '사</th><td>' + pct(base[f].share) + '</td><td>' + pct(r[f].low) + '–' + pct(r[f].high) + '</td><td>' + (100 * r[f].reach).toFixed(1) + '%</td><td>' + (100 * r[f].same_binding).toFixed(0) + '%</td></tr>'; }).join('') + '</tbody></table>';
    var all = FIRMS.map(function (f) { var l = []; P.allSets(IN.firms[f], IN, f, function (x) { l.push(x.share); }); return l; });
    var order = function (s) { return [0, 1, 2, 3].sort(function (x, y) { return s[y] - s[x] || x - y; }).join(''); }, b0 = order(FIRMS.map(function (f) { return base[f].share; })), n = 0;
    for (var i = 0; i < all[0].length; i++) if (order(all.map(function (l) { return l[i]; })) === b0) n++;
    var off = FIRMS.filter(function (f) { return base[f].share < r[f].low || base[f].share > r[f].high; });
    $('order-note').textContent = (off.length ? off.map(function (f) { return f + '사'; }).join('와 ') + '의 기준 결과는 가운데 절반의 밖에 있다. 기준 가정이 조합의 중간은 아니라는 뜻이다. ' : '') + '전환 가능 비율로 네 회사를 줄 세우면 기준 가정의 순서가 유지되는 조합은 ' + (100 * n / all[0].length).toFixed(1) + '%뿐이다. 그래서 순위를 매기지 않는다. 무엇이 막는지도 가정에 따라 바뀐다. 가장 많이 바뀌는 Q사는 기준 가정에서도 연간 현금(' + base.Q.kept.operating_cash.toFixed(2) + ' Mt)과 투자 자금(' + base.Q.kept.financing.toFixed(2) + ' Mt)의 상한이 거의 같다.';
  }

  /* ---------- limits and order, in numbers ---------- */
  (function () {
    var a = { price: 'current' }, c = 0, r = 0; FIRMS.forEach(function (f) { var e = ev(f, a); c += e.can_convert; r += e.required; });
    $('lim-price').textContent = '수소가 목표 가격까지 내려간다고 보고 운영비 격차를 계산했다. 현재 가격으로 바꾸면 네 회사 합계는 ' + pct(sum('can_convert') / sum('required')) + '에서 ' + pct(c / r) + '로, Q사는 ' + pct(base.Q.share) + '에서 ' + pct(ev('Q', a).share) + '로 낮아진다.';
    var q = IN.firms.Q, r0 = IN.firms.R, small = Math.min.apply(null, r0.furnaces.map(function (u) { return u.share * r0.bf_steel_Mt; }));
    $('lim-part').textContent = '실제로는 고로를 한 기씩 바꾼다. Q사의 전환 가능량 ' + f1(base.Q.can_convert) + ' Mt는 고로 한 기(' + f1(q.furnaces[0].share * q.bf_steel_Mt) + ' Mt)의 3분의 1이고, R사가 새로 전환할 수 있는 ' + f1(base.R.can_convert - known1('R')) + ' Mt는 가장 작은 고로(' + f1(small) + ' Mt)의 10분의 1에 못 미친다.';
    /* TPI note v5, table 2.1: combined below-2C intensity 1.33 (2030) and 0.77 (2040), read off for 2033. */
    var comb = 1.33 + (0.77 - 1.33) * 0.3, need = {}, can = {}; FIRMS.forEach(function (f) { var x = IN.firms[f]; need[f] = (x.emissions_Mt - comb * x.steel_Mt) / x.cut_t_per_t; can[f] = Math.min(need[f], base[f].kept.furnace_life, base[f].kept.financing, base[f].kept.operating_cash); });
    var add = function (o) { return FIRMS.reduce(function (t, f) { return t + o[f]; }, 0); };
    $('lim-bench').textContent = '합친 벤치마크로 계산하면 네 회사의 요구량은 ' + f1(sum('required')) + '에서 ' + f1(add(need)) + ' Mt로 늘고 전환 가능 비율은 ' + pct(sum('can_convert') / sum('required')) + '에서 ' + pct(add(can) / add(need)) + '로 낮아진다. 고로 비중이 큰 P사는 ' + pct(base.P.share) + '에서 ' + pct(can.P / need.P) + '로 낮아지고, 전기로가 많은 Q사는 ' + pct(base.Q.share) + '에서 ' + pct(can.Q / need.Q) + '로 높아진다.';
    var p = base.P, money = Math.min(p.freed.financing, p.freed.operating_cash);
    $('order-ex').textContent = '순서는 약속이므로 바꾸면 몫이 달라진다. 자금을 먼저 적용하면 P사의 고로 수명 몫은 ' + f1(p.lost_furnace_life) + '에서 ' + f1(money - p.can_convert) + ' Mt로 줄고, 자금 부족이 ' + f1(p.required - money) + ' Mt가 된다. 전환 가능량은 순서와 관계없이 같다.';
  })();

  /* ---------- method and data ---------- */
  var co = IN.costs;
  $('symbols').innerHTML = [
    ['T', '목표 연도', '2033년', '2026년부터 7년. 분석에서 정한 값이며 2030년과 2035년도 계산했다.'],
    ['W', '목표 연도까지 가동 기간이 끝나거나 폐쇄를 발표한 고로의 생산능력', '회사별, 가동 기간 20년', '20년은 통상적인 가동 기간으로 둔 가정이다. 회사 고로의 개수 연도는 회사 보고서와 요약 자료에서 가져왔다.'],
    ['k', '새 저탄소 설비의 설비비', P.BASE.cost.toLocaleString('ko-KR') + '달러/t', '표본 안에서 발표된 사업 한 건의 수준. 567–2,000달러로 바꿔 계산했다.'],
    ['g', '새 설비의 연간 운영비 격차', Math.round(co.gap_h2_target) + '달러/t (한국은 배출권 절감액 ' + Math.round(co.allowance_credit_usd_per_t) + '달러를 뺀다)', '수소와 전력이 목표 가격일 때 수소환원과 고로의 비용 차이. 저자 계산이다.'],
    ['g<sub>d</sub>', '이미 발표한 전환(전기로)의 운영비 격차', Math.round(co.gap_eaf) + '달러/t', '전기로와 고로의 비용 차이. 저자 계산이다.'],
    ['n', '운영비 격차를 미리 마련해 두는 햇수', '3.5년 (7년의 절반)', '분석에서 정한 값. 0년과 7년도 계산했다.'],
    ['d', '이미 발표하고 자금을 마련한 전환량', '회사별', '회사 발표 자료.'],
    ['M', '부채 여력 + 목표 연도까지의 여유 현금 − 다른 투자. 0보다 작으면 0', '회사별', '신용평가사 자료, 회사 목표, 재무제표, 투자계획.'],
    ['c', '연간 여유 현금', '회사별, 3년 평균', '현금흐름표.']
  ].map(function (r) { return '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td><td>' + r[2] + '</td><td>' + r[3] + '</td></tr>'; }).join('');
  $('inputs-table').innerHTML = '<table class="num"><thead><tr><th scope="col">입력</th>' + FIRMS.map(function (f) { return '<th scope="col">' + f + '사</th>'; }).join('') + '</tr></thead><tbody>' + F.slice(0, 10).map(function (x) {
    return '<tr><th scope="row">' + x[1] + '<small>' + x[2] + '</small></th>' + FIRMS.map(function (f) { var v = IN.firms[f][x[0]] * x[3]; return '<td>' + (x[3] === 10 ? (Math.abs(v) < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('ko-KR')) : x[3] === 100 ? Math.round(v) : v.toFixed(x[0] === 'cut_t_per_t' ? 2 : 1)) + '</td>'; }).join('') + '</tr>';
  }).join('') + '<tr><th scope="row">고로<small>기</small></th>' + FIRMS.map(function (f) { return '<td>' + IN.firms[f].furnaces.length + '</td>'; }).join('') + '</tr></tbody></table><p class="note">부채 여력이 음수면 이미 한도를 넘은 회사이고, 계산에서는 0으로 둔다.</p>';

  /* ---------- start ---------- */
  if (matchMedia('(max-width:940px)').matches) $('assume-box').open = false;
  matchMedia('(max-width:940px)').addEventListener('change', function (e) { $('assume-box').open = !e.matches; });
  ownForm();
  draw('overview', function (w) { return C.flow(FIRMS.map(function (f) { return { name: f + '사', d: base[f] }; }), w, { scale: 6.4 }); });
  draw('backtest', function (w) { return C.backtest(units, w); });
  render();
  robTable();
  glue(document.querySelector('main'));
  ro.observe(document.querySelector('main'));
})();
