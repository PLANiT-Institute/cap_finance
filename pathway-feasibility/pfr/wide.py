"""Thirteen blast-furnace steelmakers on common rules.

The question and the linear programme are those of pfr/core.py. What differs is how
the inputs are measured, so that firms from different countries can be set side by side:

    debt room         five times average EBITDA less gross debt, for every firm
    other investment  capital spending above depreciation at its recent pace
    allowance credit  the value of emission allowances saved per tonne converted,
                      taken from each firm record (zero where no carbon price applies)
    furnaces          a furnace whose campaign start is unknown is not counted as due
                      (it can be counted with unknown_due=True)
    financed          conversion that is already financed is taken as delivered, also
                      where it exceeds the furnaces that fall due

    python -m pfr.wide            print the table and compare with expected/results_wide.json
    python -m pfr.wide --write    also write results_wide.json next to this folder

Standard library only.
"""
import json
import os
import sys

from .core import benchmark, load_inputs, required

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DEFAULT_WIDE = os.path.join(ROOT, 'data', 'inputs_wide.json')

#: Base assumptions; every one can be changed in evaluate() and decompose().
BASE = dict(life=20, T=2033, pathway='Below 2C', cash=1.0, commit=1.0, cost=1098.0,
            nshare=0.5, credit=1.0, unknown_due=False, financed=1.0)

#: Named cases reported next to the base case.
CASES = (
    ('base', {}),
    ('unknown campaign start counted as due', dict(unknown_due=True)),
    ('no other investment', dict(commit=0.0)),
    ('no allowance credit', dict(credit=0.0)),
    ('1.5C benchmark', dict(pathway='1.5C')),
    ('target year 2030', dict(T=2030)),
    ('target year 2035', dict(T=2035)),
    ('furnace campaign 15 years', dict(life=15)),
    ('furnace campaign 25 years', dict(life=25)),
    ('no conversion counted as already financed', dict(financed=0.0)),
)

FIRM_FIELDS = ('region', 'steel_Mt', 'emissions_Mt', 'bf_share_2020', 'bf_steel_Mt', 'cut_t_per_t',
               'debt_room', 'free_cash_per_year', 'other_investment', 'already_financed_Mt',
               'allowance_credit_usd_per_t', 'furnaces')


def load_wide(path=None, base_path=None):
    """Benchmarks and costs of data/inputs.json with the thirteen firms of data/inputs_wide.json."""
    base = load_inputs(base_path)
    with open(path or DEFAULT_WIDE, encoding='utf-8') as fh:
        wide = json.load(fh)
    return dict(base_year=base['base_year'], benchmarks=base['benchmarks'], costs=base['costs'],
                firms=wide['firms'], rules=wide.get('rules', {}))


def check_firm(firm):
    """Raise ValueError with a plain message if a firm record cannot be evaluated."""
    for key in FIRM_FIELDS:
        if key not in firm:
            raise ValueError('firm record lacks "%s"' % key)
    if not firm['furnaces']:
        raise ValueError('"furnaces" is empty')
    for unit in firm['furnaces']:
        for key in ('campaign_start', 'announced_stop', 'share'):
            if key not in unit:
                raise ValueError('a furnace lacks "%s"' % key)
    total = sum(unit['share'] for unit in firm['furnaces'])
    if abs(total - 1.0) > 1e-6:
        raise ValueError('furnace shares add up to %.4f, not 1' % total)
    if firm['cut_t_per_t'] <= 0 or firm['steel_Mt'] <= 0:
        raise ValueError('"cut_t_per_t" and "steel_Mt" must be positive')
    return firm


def furnace_limit(firm, life=20, T=2033, unknown_due=False):
    """Capacity (Mt) whose campaign ends by T, or whose stop is announced for T or earlier.

    An announced stop takes precedence over the campaign rule in both directions.
    """
    due = 0.0
    for unit in firm['furnaces']:
        stop, start = unit['announced_stop'], unit['campaign_start']
        if stop is not None:
            counted = stop <= T
        elif start is not None:
            counted = start + life <= T
        else:
            counted = bool(unknown_due)
        if counted:
            due += unit['share']
    return firm['bf_steel_Mt']*due


def evaluate(firm, inputs, **assumptions):
    """Solve the programme for one firm under one set of assumptions (amounts in Mt)."""
    a = {**BASE, **assumptions}
    costs = inputs['costs']
    years = a['T'] - inputs['base_year']
    n = a['nshare']*years
    d = a['financed']*firm['already_financed_Mt']
    c = max(0.0, a['cash']*firm['free_cash_per_year'])*1e3
    g = costs['gap_h2_target'] - a['credit']*firm['allowance_credit_usd_per_t']
    gd = costs['gap_eaf']

    def money(commit):
        M = max(0.0, max(0.0, firm['debt_room']) + years*c/1e3 - commit*firm['other_investment'])*1e3
        return min(d + max(0.0, M - gd*n*d)/(a['cost'] + g*n), d + max(0.0, c - gd*d)/g)

    R = required(firm, inputs, a['pathway'], a['T'])
    W = max(furnace_limit(firm, a['life'], a['T'], a['unknown_due']), min(d, firm['bf_steel_Mt']))
    kept, freed = money(a['commit']), money(0.0)
    x1 = min(R, W)
    x2 = min(x1, freed)
    x3 = min(x2, kept)
    lost = dict(lost_furnace_life=R - x1, lost_financial_capacity=x1 - x2, lost_allocation=x2 - x3)
    if x3 >= R:
        binding = 'none'
    elif W <= kept:
        binding = 'furnace life'
    elif lost['lost_financial_capacity'] >= lost['lost_allocation']:
        binding = 'financial capacity'
    else:
        binding = 'allocation'
    return dict(required=R, limit_furnace_life=W, limit_funds_all=freed, limit_funds_kept=kept,
                can_convert=x3, share=x3/R if R > 0 else 1.0, binding=binding, **lost)


def decompose(firm, inputs, label=None, **assumptions):
    """evaluate() with the firm's label attached, in the shape the site and the table use."""
    return dict(firm=label, **evaluate(firm, inputs, **assumptions))


def intensity_reach(firm, inputs, **assumptions):
    """Emission intensity today, reachable in year T, and asked by the pathway (tCO2/t)."""
    a = {**BASE, **assumptions}
    out = evaluate(firm, inputs, **assumptions)
    return dict(today=firm['emissions_Mt']/firm['steel_Mt'],
                reach=(firm['emissions_Mt'] - out['can_convert']*firm['cut_t_per_t'])/firm['steel_Mt'],
                pathway=benchmark(firm, inputs, a['pathway'], a['T']))


def totals(rows):
    keys = ('required', 'can_convert', 'lost_furnace_life', 'lost_financial_capacity', 'lost_allocation')
    t = {k: sum(r[k] for r in rows.values()) for k in keys}
    t['share'] = t['can_convert']/t['required'] if t['required'] > 0 else 1.0
    return t


def table(inputs, **assumptions):
    """One row per firm, and the sum over firms."""
    rows = {label: decompose(firm, inputs, label, **assumptions) for label, firm in inputs['firms'].items()}
    return rows, totals(rows)


def everything(inputs):
    rows, total = table(inputs)
    return dict(table=rows, total=total, cases={name: table(inputs, **kw)[1] for name, kw in CASES})


def differences(want, got, path='', tol=1e-9):
    out = []
    if isinstance(want, dict):
        for k, v in want.items():
            if not isinstance(got, dict) or k not in got:
                out.append(path + '/' + str(k) + ' missing')
            else:
                out += differences(v, got[k], path + '/' + str(k), tol)
    elif isinstance(want, float) or isinstance(got, float):
        if abs(want - got) > tol*max(1.0, abs(want)):
            out.append('%s: %r != %r' % (path, want, got))
    elif want != got:
        out.append('%s: %r != %r' % (path, want, got))
    return out


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    inputs = load_wide()
    for firm in inputs['firms'].values():
        check_firm(firm)
    out = everything(inputs)
    print('%-5s %9s %12s %6s  %s' % ('firm', 'required', 'can convert', 'share', 'stops first'))
    for label, r in out['table'].items():
        print('%-5s %9.2f %12.2f %5.0f%%  %s' % (label, r['required'], r['can_convert'], 100*r['share'], r['binding']))
    t = out['total']
    print('%-5s %9.2f %12.2f %5.0f%%' % ('all', t['required'], t['can_convert'], 100*t['share']))
    for name, c in out['cases'].items():
        print('  %-45s %6.1f of %6.1f Mt (%2.0f%%)' % (name, c['can_convert'], c['required'], 100*c['share']))
    if '--write' in argv:
        with open(os.path.join(ROOT, 'results_wide.json'), 'w', encoding='utf-8') as fh:
            json.dump(out, fh, indent=1)
    path = os.path.join(ROOT, 'expected', 'results_wide.json')
    with open(path, encoding='utf-8') as fh:
        expected = json.load(fh)
    bad = differences(expected, out) + differences(out, expected)
    print('differences from expected:', sorted(set(bad)) or 'none')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
