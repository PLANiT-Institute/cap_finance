"""Print the Python results that tests/parity.mjs compares the browser engine with."""
import itertools
import json
import os
import sys

sys.dont_write_bytecode = True
TOOL = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'pathway-feasibility')
sys.path.insert(0, TOOL)
from pfr import GRID, decompose, evaluate, intensity_reach, load_inputs  # noqa: E402
from pfr.core import one_at_a_time  # noqa: E402
from pfr.report import backtest, robustness, table1  # noqa: E402

inp = load_inputs()
with open(os.path.join(TOOL, 'data', 'template_firm.json'), encoding='utf-8') as fh:
    template = json.load(fh)['firm']
firms = dict(inp['firms'])
sets = {}
for f, q in firms.items():
    rows = []
    for combo in itertools.product(*GRID.values()):
        kw = dict(zip(GRID, combo))
        e, d = evaluate(q, inp, f, **kw), decompose(q, inp, f, **kw)
        rows.append([e['required'], e['furnace_life'], e['financing'], e['operating_cash'], e['binding'], e['share'],
                     d['can_convert'], d['lost_furnace_life'], d['lost_financial_capacity'], d['lost_allocation']])
    sets[f] = rows
rows, total = table1(inp)
json.dump(dict(sets=sets, table1=rows, total=total, robustness=robustness(inp), backtest=backtest(inp, lives=(15, 17, 18, 20, 22)),
               intensity={f: intensity_reach(q, inp, f) for f, q in firms.items()},
               one={f: one_at_a_time(q, inp, f) for f, q in list(firms.items())} | {'template': one_at_a_time(template, inp)},
               template=dict(evaluate=evaluate(template, inp), decompose=decompose(template, inp),
                             intensity=intensity_reach(template, inp))), sys.stdout)
