"""Pathway feasibility for a blast-furnace steelmaker.

Question: of the blast-furnace capacity a sector pathway requires a company to
convert by a horizon year, how much can it convert
  (i)   without scrapping a furnace before its campaign ends,
  (ii)  within the money it can raise, and
  (iii) while keeping its other announced investments?

The answer is the value of a small linear programme. Choose new conversion
y >= 0 (total x = d + y, where d is conversion already announced and financed):

    furnace life     d + y <= W
    financing        (k + n*g) * y <= M - n*g_d*d
    operating cash   g * y <= c - g_d*d

W   capacity whose furnace campaign ends by the horizon, or has an announced stop
k   plant cost per tonne of new low-carbon capacity (USD/t)
g   yearly running-cost gap of the new route against the blast furnace (USD/t)
g_d the same gap for the conversion already announced (electric-arc route)
n   years of running-cost gap that must be funded up front
M   debt room + horizon years * free cash - other announced investment
c   free cash per year

Units: money in billion USD in the inputs (million USD inside the arithmetic),
tonnes in Mt crude steel, intensities in tCO2 per tonne. Standard library only.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_INPUTS = os.path.join(os.path.dirname(HERE), 'data', 'inputs.json')

#: Base assumptions. Every one of them can be changed in evaluate() and decompose().
BASE = dict(life=20, T=2033, pathway='Below 2C', room='own', cash=1.0, commit=1.0,
            cost=1098.0, price='target', nshare=0.5)

#: Alternative values used by the robustness run (32,400 sets per firm).
GRID = dict(life=(15, 17, 20, 22, 25), T=(2030, 2033, 2035), pathway=('Below 2C', '1.5C'),
            room=('own', 'common'), cash=(0.5, 1.0, 1.5), commit=(1.0, 0.5, 0.0),
            cost=(567.334, 789.3, 1098.0, 1500.0, 2000.0),
            price=('target', 'eaf', 'current', 'country'), nshare=(0.0, 0.5, 1.0))

FIRM_FIELDS = {
    'country': str, 'steel_Mt': float, 'emissions_Mt': float, 'bf_share_2020': float,
    'bf_steel_Mt': float, 'cut_t_per_t': float, 'debt_room_own': float,
    'debt_room_common5': float, 'free_cash_per_year': float,
    'other_announced_investment': float, 'already_financed_Mt': float, 'furnaces': list,
}


def load_inputs(path=None):
    """Read benchmarks, costs and the bundled firms."""
    with open(path or DEFAULT_INPUTS, encoding='utf-8') as fh:
        return json.load(fh)


def check_firm(firm):
    """Raise ValueError with a plain message if a firm record cannot be evaluated."""
    for key, kind in FIRM_FIELDS.items():
        if key not in firm:
            raise ValueError('firm record lacks "%s"' % key)
        value = firm[key]
        if kind is float and (isinstance(value, bool) or not isinstance(value, (int, float))):
            raise ValueError('"%s" must be a number' % key)
        if kind is not float and not isinstance(value, kind):
            raise ValueError('"%s" must be a %s' % (key, kind.__name__))
    if not firm['furnaces']:
        raise ValueError('"furnaces" is empty')
    for unit in firm['furnaces']:
        for key in ('last_relining', 'announced_stop', 'share'):
            if key not in unit:
                raise ValueError('a furnace lacks "%s"' % key)
    total = sum(unit['share'] for unit in firm['furnaces'])
    if abs(total - 1.0) > 1e-6:
        raise ValueError('furnace shares add up to %.4f, not 1' % total)
    if not 0.0 <= firm['bf_share_2020'] <= 1.0:
        raise ValueError('"bf_share_2020" must lie between 0 and 1')
    if firm['cut_t_per_t'] <= 0 or firm['steel_Mt'] <= 0:
        raise ValueError('"cut_t_per_t" and "steel_Mt" must be positive')
    return firm


def _interp(x, xs, ys):
    for (x0, y0), (x1, y1) in zip(zip(xs, ys), zip(xs[1:], ys[1:])):
        if x0 <= x <= x1:
            return y0 + (y1 - y0)*(x - x0)/(x1 - x0)
    raise ValueError('year %s lies outside the benchmark years' % x)


def benchmark(firm, inputs, pathway='Below 2C', T=2033):
    """Pathway intensity for this firm in year T, weighted by its 2020 process mix."""
    b = inputs['benchmarks'][pathway]
    m = firm['bf_share_2020']
    return m*_interp(T, b['years'], b['primary']) + (1 - m)*_interp(T, b['years'], b['secondary'])


def required(firm, inputs, pathway='Below 2C', T=2033):
    """Blast-furnace capacity (Mt) that must be converted to meet the pathway in year T."""
    excess = firm['emissions_Mt'] - benchmark(firm, inputs, pathway, T)*firm['steel_Mt']
    return max(0.0, excess/firm['cut_t_per_t'])


def furnace_limit(firm, life=20, T=2033):
    """Capacity (Mt) whose campaign ends by T, or whose stop is announced for T or earlier."""
    due = 0.0
    for unit in firm['furnaces']:
        stop = unit['announced_stop']
        if (stop is not None and stop <= T) or (stop is None and unit['last_relining'] + life <= T):
            due += unit['share']
    return firm['bf_steel_Mt']*due


def running_cost_gap(firm, inputs, price='target', label=None):
    """Yearly running-cost gap of the new route against the blast furnace (USD/t)."""
    c = inputs['costs']
    credit = c['allowance_credit_usd_per_t'] if firm['country'] == 'KR' else 0.0
    if price == 'target':
        return c['gap_h2_target'] - credit
    if price == 'eaf':
        return c['gap_eaf']
    if price == 'current':
        return c['gap_h2_current'] - credit
    if price == 'country':
        if 'country_gap_usd_per_t' in firm:
            return firm['country_gap_usd_per_t'] - credit
        if label in c.get('country_gap', {}):
            return c['country_gap'][label] - credit
        raise ValueError('price="country" needs "country_gap_usd_per_t" in the firm record')
    raise ValueError('unknown price "%s"' % price)


def evaluate(firm, inputs, label=None, life=20, T=2033, pathway='Below 2C', room='own',
             cash=1.0, commit=1.0, cost=1098.0, price='target', nshare=0.5):
    """Solve the programme for one firm under one set of assumptions.

    Returns the requirement, the three limits (each in Mt of total conversion),
    the binding condition, the feasible conversion and its share of the requirement.
    """
    years = T - inputs['base_year']
    c = max(0.0, cash*firm['free_cash_per_year'])*1e3
    n = nshare*years
    d = firm['already_financed_Mt']
    debt_room = firm['debt_room_own'] if room == 'own' else firm['debt_room_common5']
    M = max(0.0, max(0.0, debt_room) + years*c/1e3 - commit*firm['other_announced_investment'])*1e3
    g = running_cost_gap(firm, inputs, price, label)
    gd = inputs['costs']['gap_eaf']
    limits = dict(furnace_life=furnace_limit(firm, life, T),
                  financing=d + max(0.0, M - gd*n*d)/(cost + g*n),
                  operating_cash=d + max(0.0, c - gd*d)/g)
    R = required(firm, inputs, pathway, T)
    binding = min(limits, key=limits.get)
    x = limits[binding]
    return dict(required=R, **limits, binding=binding, can_convert=min(x, R),
                share=min(1.0, x/R) if R > 0 else 1.0)


def decompose(firm, inputs, label=None, **assumptions):
    """Split the requirement into what can be converted and three reasons for the rest.

    The order is fixed: furnace life first, then financial capacity (with other
    announced investment set aside), then allocation (other announced investment kept).
    """
    kept = evaluate(firm, inputs, label, **assumptions)
    freed = evaluate(firm, inputs, label, **{**assumptions, 'commit': 0.0})
    R = kept['required']
    x1 = min(R, kept['furnace_life'])
    x2 = min(x1, freed['financing'], freed['operating_cash'])
    x3 = min(x2, kept['financing'], kept['operating_cash'])
    return dict(firm=label, required=R, can_convert=x3, share=x3/R if R > 0 else 1.0,
                lost_furnace_life=R - x1, lost_financial_capacity=x1 - x2, lost_allocation=x2 - x3)


def intensity_reach(firm, inputs, label=None, **assumptions):
    """Emission intensity today, reachable in year T, and asked by the pathway (tCO2/t)."""
    a = {**BASE, **assumptions}
    out = decompose(firm, inputs, label, **assumptions)
    today = firm['emissions_Mt']/firm['steel_Mt']
    reach = (firm['emissions_Mt'] - out['can_convert']*firm['cut_t_per_t'])/firm['steel_Mt']
    return dict(today=today, reach=reach, pathway=benchmark(firm, inputs, a['pathway'], a['T']))


def one_at_a_time(firm, inputs, label=None, grid=None):
    """Feasible share when one assumption at a time leaves its base value."""
    rows = []
    for key, values in (grid or GRID).items():
        for value in values:
            if value == BASE[key]:
                continue
            try:
                r = evaluate(firm, inputs, label, **{key: value})
            except ValueError:
                continue
            rows.append(dict(assumption=key, value=value, share=r['share'], binding=r['binding']))
    return rows
