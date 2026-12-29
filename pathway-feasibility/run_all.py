"""Reproduce Table 1, the robustness shares and the furnace backtest, and compare
them with expected/results.json. Exit code 1 on any difference.

    python run_all.py            compare only
    python run_all.py --write    also write results.json and table1.csv next to this file
"""
import csv
import json
import os
import sys

from pfr import load_inputs
from pfr.report import differences, everything

HERE = os.path.dirname(os.path.abspath(__file__))


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    inputs = load_inputs()
    out = everything(inputs)
    for f, row in out['table1'].items():
        print(f, {k: (round(v, 2) if isinstance(v, float) else v) for k, v in row.items() if k != 'firm'})
    print('all four:', {k: round(v, 3) for k, v in out['total'].items()})
    print('robustness:', out['robustness'])
    print('backtest:', out['backtest'])
    if '--write' in argv:
        with open(os.path.join(HERE, 'results.json'), 'w', encoding='utf-8') as fh:
            json.dump(out, fh, indent=1)
        with open(os.path.join(HERE, 'table1.csv'), 'w', newline='', encoding='utf-8') as fh:
            rows = list(out['table1'].values())
            w = csv.DictWriter(fh, fieldnames=list(rows[0]))
            w.writeheader()
            w.writerows(rows)
    with open(os.path.join(HERE, 'expected', 'results.json'), encoding='utf-8') as fh:
        expected = json.load(fh)
    bad = differences(expected, out) + differences(out, expected)
    print('differences from expected:', sorted(set(bad)) or 'none')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
