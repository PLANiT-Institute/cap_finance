"""Command line.

    python -m pfr                         the four bundled firms
    python -m pfr evaluate my_firm.json   one firm from a file you fill in
    python -m pfr robustness              shares over 32,400 assumption sets
    python -m pfr backtest                furnace-campaign rule against 2020-2026 outcomes
"""
import argparse
import json
import sys

from .core import BASE, check_firm, decompose, evaluate, intensity_reach, load_inputs, one_at_a_time
from .report import backtest, robustness, table1

REASON = dict(furnace_life='furnace life', financing='financing', operating_cash='operating cash')


def _assumptions(args):
    return dict(life=args.life, T=args.horizon, pathway=args.pathway, room=args.room,
                cash=args.cash, commit=args.commit, cost=args.plant_cost, price=args.price,
                nshare=args.upfront_share)


def _print_table(inputs):
    rows, total = table1(inputs)
    head = ('firm', 'required', 'can convert', 'share', 'furnace life', 'financial capacity', 'allocation')
    print('Mt of blast-furnace steel capacity; base assumptions')
    print('%-6s %9s %12s %7s %13s %19s %11s' % head)
    for f, r in rows.items():
        print('%-6s %9.2f %12.2f %6.1f%% %13.2f %19.2f %11.2f' % (
            f, r['required'], r['can_convert'], 100*r['share'], r['lost_furnace_life'],
            r['lost_financial_capacity'], r['lost_allocation']))
    print('%-6s %9.2f %12.2f %6.1f%% %13.2f %19.2f %11.2f' % (
        'all', total['required'], total['can_convert'], 100*total['share'],
        total['lost_furnace_life'], total['lost_financial_capacity'], total['lost_allocation']))
    print('The last three columns are the capacity that cannot be converted, by reason.')
    print('The shares are not a score: the ordering of firms changes with the assumptions.')


def _print_firm(firm, inputs, label, kw, sensitivity):
    r = evaluate(firm, inputs, label, **kw)
    d = decompose(firm, inputs, label, **kw)
    i = intensity_reach(firm, inputs, label, **kw)
    print('Horizon %d, pathway %s, furnace campaign %d years' % (kw['T'], kw['pathway'], kw['life']))
    print('Required conversion      %7.2f Mt' % r['required'])
    print('Limit: furnace life      %7.2f Mt' % r['furnace_life'])
    print('Limit: financing         %7.2f Mt' % r['financing'])
    print('Limit: operating cash    %7.2f Mt' % r['operating_cash'])
    print('Can convert              %7.2f Mt  (%.1f%% of the requirement)' % (d['can_convert'], 100*d['share']))
    if d['share'] < 1:
        print('What stops it first      %s' % REASON[r['binding']])
        print('Not converted, by reason: furnace life %.2f, financial capacity %.2f, allocation %.2f Mt' % (
            d['lost_furnace_life'], d['lost_financial_capacity'], d['lost_allocation']))
    print('Emission intensity       today %.2f, reachable %.2f, pathway asks %.2f tCO2/t' % (
        i['today'], i['reach'], i['pathway']))
    if sensitivity:
        print('\nOne assumption changed at a time (others at their base value)')
        for row in one_at_a_time(firm, inputs, label):
            print('  %-8s %-10s share %5.1f%%  stops at %s' % (
                row['assumption'], row['value'], 100*row['share'], REASON[row['binding']]))


def main(argv=None):
    p = argparse.ArgumentParser(prog='python -m pfr', description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('command', nargs='?', default='table',
                   choices=('table', 'evaluate', 'robustness', 'backtest'))
    p.add_argument('firm_file', nargs='?', help='firm record (JSON), for "evaluate"')
    p.add_argument('--inputs', help='benchmarks, costs and bundled firms (default data/inputs.json)')
    p.add_argument('--life', type=int, default=BASE['life'], help='furnace campaign length in years')
    p.add_argument('--horizon', type=int, default=BASE['T'], help='year by which the pathway is to be met')
    p.add_argument('--pathway', default=BASE['pathway'], choices=('Below 2C', '1.5C'))
    p.add_argument('--room', default=BASE['room'], choices=('own', 'common'),
                   help="debt ceiling: the company's own, or a common five times EBITDA")
    p.add_argument('--cash', type=float, default=BASE['cash'], help='multiplier on free cash per year')
    p.add_argument('--commit', type=float, default=BASE['commit'],
                   help='share of other announced investment that is kept (1 = all, 0 = none)')
    p.add_argument('--plant-cost', type=float, default=BASE['cost'], help='USD per tonne of new capacity')
    p.add_argument('--price', default=BASE['price'], choices=('target', 'eaf', 'current', 'country'),
                   help='which running-cost gap to use')
    p.add_argument('--upfront-share', type=float, default=BASE['nshare'],
                   help='share of the horizon years whose running-cost gap is funded up front')
    p.add_argument('--sensitivity', action='store_true', help='with "evaluate": one assumption at a time')
    p.add_argument('--json', action='store_true', help='print the result as JSON')
    args = p.parse_args(argv)
    inputs = load_inputs(args.inputs)

    if args.command == 'table':
        if args.json:
            rows, total = table1(inputs)
            print(json.dumps(dict(table1=rows, total=total), indent=1))
        else:
            _print_table(inputs)
    elif args.command == 'evaluate':
        if not args.firm_file:
            p.error('evaluate needs a firm file, for example data/template_firm.json')
        with open(args.firm_file, encoding='utf-8') as fh:
            record = json.load(fh)
        firm = record.get('firm', record)
        try:
            check_firm(firm)
            kw = _assumptions(args)
            if args.json:
                print(json.dumps(dict(evaluate=evaluate(firm, inputs, None, **kw),
                                      decompose=decompose(firm, inputs, None, **kw),
                                      intensity=intensity_reach(firm, inputs, None, **kw)), indent=1))
            else:
                _print_firm(firm, inputs, None, kw, args.sensitivity)
        except ValueError as err:
            print('Cannot evaluate this firm: %s' % err, file=sys.stderr)
            return 2
    elif args.command == 'robustness':
        r = robustness(inputs)
        if args.json:
            print(json.dumps(r, indent=1))
        else:
            print('%d assumption sets per firm' % r['sets'])
            for f in r['reach']:
                print('%-4s reaches the requirement in %5.1f%%, same binding condition as base in %5.1f%%' % (
                    f, 100*r['reach'][f], 100*r['same_binding'][f]))
            print('The base ordering of the firms holds in %.1f%% of the sets.' % (100*r['same_order']))
    elif args.command == 'backtest':
        b = backtest(inputs)
        if args.json:
            print(json.dumps(b, indent=1))
        else:
            for life, r in b.items():
                print('%s-year rule: %d of %d furnaces past that age were relined or closed, '
                      'against %d of %d younger ones (one-sided Fisher p = %.3f)' % (
                          life, r['due_event'], r['due'], r['young_event'], r['young'], r['p']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
