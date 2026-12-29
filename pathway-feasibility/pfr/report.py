"""Table 1, the robustness shares and the furnace backtest, built from the core functions."""
import itertools
from math import comb

from .core import BASE, GRID, decompose, evaluate

PARTS = ('required', 'can_convert', 'lost_furnace_life', 'lost_financial_capacity', 'lost_allocation')


def table1(inputs):
    """One row per bundled firm and the total."""
    rows = {f: decompose(q, inputs, f) for f, q in inputs['firms'].items()}
    total = {k: sum(rows[f][k] for f in rows) for k in PARTS}
    total['share'] = total['can_convert']/total['required']
    return rows, total


def robustness(inputs, grid=None):
    """Shares of assumption sets in which a firm reaches the requirement, keeps its
    binding condition, and in which the firms keep their base ordering."""
    grid = grid or GRID
    firms = inputs['firms']
    labels = list(firms)
    keys = list(grid)
    base = {f: evaluate(firms[f], inputs, f) for f in labels}
    base_order = sorted(labels, key=lambda f: -base[f]['share'])
    reach = dict.fromkeys(labels, 0)
    same = dict.fromkeys(labels, 0)
    order_same = 0
    n = 0
    for combo in itertools.product(*grid.values()):
        kw = dict(zip(keys, combo))
        r = {f: evaluate(firms[f], inputs, f, **kw) for f in labels}
        n += 1
        for f in labels:
            reach[f] += r[f]['share'] >= 1
            same[f] += r[f]['binding'] == base[f]['binding']
        # stable sort: ties keep the input order of the firms
        order_same += sorted(labels, key=lambda f: -r[f]['share']) == base_order
    return dict(sets=n, reach={f: reach[f]/n for f in labels},
                same_binding={f: same[f]/n for f in labels}, same_order=order_same/n)


def _fisher_one_sided(a, b, c, d):
    """P(at least a events among the first group) under the hypergeometric null."""
    n1, n2, k = a + b, c + d, a + c
    return sum(comb(n1, x)*comb(n2, k - x) for x in range(a, min(n1, k) + 1))/comb(n1 + n2, k)


def backtest(inputs, lives=(17, 20), observed_to=2027.0):
    """Did furnaces whose campaign length had passed get relined or closed more often?

    Each furnace is one that was running in January 2020; the outcome is what
    happened to it by the end of 2026.
    """
    units = [u for u in inputs['backtest'] if u['outcome'] != 'in_reline_2020']
    out = {}
    for life in lives:
        due = [u for u in units if u['start'] + life <= observed_to]
        young = [u for u in units if u['start'] + life > observed_to]
        a = sum(u['outcome'] != 'running' for u in due)
        c = sum(u['outcome'] != 'running' for u in young)
        out[str(life)] = dict(due=len(due), due_event=a, young=len(young), young_event=c,
                              p=_fisher_one_sided(a, len(due) - a, c, len(young) - c))
    return out


def everything(inputs):
    rows, total = table1(inputs)
    return dict(table1=rows, total=total, robustness=robustness(inputs), backtest=backtest(inputs))


def differences(expected, got, path=''):
    """Paths at which two nested results differ beyond rounding."""
    if isinstance(expected, dict):
        return [x for k in expected
                for x in differences(expected[k], got.get(k) if isinstance(got, dict) else None,
                                     path + '/' + str(k))]
    if isinstance(expected, float):
        ok = isinstance(got, (int, float)) and abs(expected - got) <= 1e-9*max(1, abs(expected))
        return [] if ok else [path]
    return [] if expected == got else [path]


__all__ = ['BASE', 'PARTS', 'backtest', 'differences', 'everything', 'robustness', 'table1']
