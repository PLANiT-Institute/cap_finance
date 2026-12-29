"""Run from the folder that holds pfr/:   python -m unittest discover -s tests -v"""
import json
import os
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from pfr import BASE, GRID, check_firm, decompose, evaluate, intensity_reach, load_inputs  # noqa: E402
from pfr.core import running_cost_gap  # noqa: E402
from pfr.report import backtest, differences, robustness, table1  # noqa: E402

INP = load_inputs()
FIRMS = INP['firms']
with open(os.path.join(ROOT, 'expected', 'results.json'), encoding='utf-8') as fh:
    EXPECTED = json.load(fh)
with open(os.path.join(ROOT, 'data', 'template_firm.json'), encoding='utf-8') as fh:
    TEMPLATE = json.load(fh)['firm']


class Reproduction(unittest.TestCase):
    def test_table1_matches_expected(self):
        rows, total = table1(INP)
        got = dict(table1=rows, total=total)
        want = {k: EXPECTED[k] for k in got}
        self.assertEqual(differences(want, got) + differences(got, want), [])

    def test_backtest_matches_expected(self):
        got = backtest(INP)
        self.assertEqual(differences(EXPECTED['backtest'], got), [])

    def test_robustness_matches_expected(self):
        got = robustness(INP)
        self.assertEqual(got['sets'], 32400)
        self.assertEqual(differences(EXPECTED['robustness'], got), [])


class Arithmetic(unittest.TestCase):
    def test_parts_add_up_to_the_requirement(self):
        for f, q in FIRMS.items():
            d = decompose(q, INP, f)
            parts = d['can_convert'] + d['lost_furnace_life'] + d['lost_financial_capacity'] + d['lost_allocation']
            self.assertAlmostEqual(parts, d['required'], places=9)
            for key in ('can_convert', 'lost_furnace_life', 'lost_financial_capacity', 'lost_allocation'):
                self.assertGreaterEqual(d[key], -1e-12)

    def test_solution_meets_every_constraint_and_cannot_be_raised(self):
        gd = INP['costs']['gap_eaf']
        years = BASE['T'] - INP['base_year']
        n = BASE['nshare']*years
        for f, q in FIRMS.items():
            r = evaluate(q, INP, f)
            g = running_cost_gap(q, INP, BASE['price'], f)
            c = q['free_cash_per_year']*1e3
            M = max(0.0, max(0.0, q['debt_room_own']) + years*c/1e3 - q['other_announced_investment'])*1e3
            d = q['already_financed_Mt']

            def feasible(x):
                y = x - d
                if y < -1e-9:
                    return False
                return (x <= r['furnace_life'] + 1e-9
                        and (BASE['cost'] + n*g)*y <= max(0.0, M - n*gd*d) + 1e-6
                        and g*y <= max(0.0, c - gd*d) + 1e-6)

            x_star = min(r['furnace_life'], r['financing'], r['operating_cash'])
            if x_star >= d:
                self.assertTrue(feasible(x_star), f)
            self.assertFalse(feasible(max(x_star, d) + 1e-3), f)

    def test_announced_conversion_counts_as_delivered(self):
        for f, q in FIRMS.items():
            r = evaluate(q, INP, f)
            self.assertGreaterEqual(r['financing'], q['already_financed_Mt'])
            self.assertGreaterEqual(r['operating_cash'], q['already_financed_Mt'])


class Direction(unittest.TestCase):
    """Each assumption moves the feasible share the way it should, for every firm."""

    def shares(self, q, f, key, values):
        return [evaluate(q, INP, f, **{key: v})['share'] for v in values]

    def assert_monotone(self, key, values, rising):
        for f, q in FIRMS.items():
            s = self.shares(q, f, key, values)
            for a, b in zip(s, s[1:]):
                if rising:
                    self.assertLessEqual(a, b + 1e-12, (f, key, s))
                else:
                    self.assertGreaterEqual(a, b - 1e-12, (f, key, s))

    def test_more_free_cash_never_lowers_the_share(self):
        self.assert_monotone('cash', GRID['cash'], rising=True)

    def test_dearer_plant_never_raises_the_share(self):
        self.assert_monotone('cost', GRID['cost'], rising=False)

    def test_longer_campaign_never_raises_the_share(self):
        self.assert_monotone('life', GRID['life'], rising=False)

    def test_keeping_more_other_investment_never_raises_the_share(self):
        self.assert_monotone('commit', (0.0, 0.5, 1.0), rising=False)

    def test_funding_more_years_up_front_never_raises_the_share(self):
        self.assert_monotone('nshare', GRID['nshare'], rising=False)

    def test_tighter_pathway_asks_for_more(self):
        for f, q in FIRMS.items():
            self.assertGreaterEqual(evaluate(q, INP, f, pathway='1.5C')['required'],
                                    evaluate(q, INP, f, pathway='Below 2C')['required'])


class OwnFirm(unittest.TestCase):
    def test_template_evaluates(self):
        check_firm(TEMPLATE)
        r = decompose(TEMPLATE, INP)
        self.assertTrue(0.0 <= r['share'] <= 1.0)
        i = intensity_reach(TEMPLATE, INP)
        self.assertLessEqual(i['reach'], i['today'] + 1e-12)

    def test_bad_records_are_refused_with_a_reason(self):
        missing = {k: v for k, v in TEMPLATE.items() if k != 'steel_Mt'}
        with self.assertRaises(ValueError):
            check_firm(missing)
        shares = dict(TEMPLATE, furnaces=[dict(u, share=0.2) for u in TEMPLATE['furnaces']])
        with self.assertRaises(ValueError):
            check_firm(shares)

    def test_command_line(self):
        env = dict(os.environ, PYTHONPATH=ROOT)
        run = subprocess.run([sys.executable, '-m', 'pfr', 'evaluate',
                              os.path.join(ROOT, 'data', 'template_firm.json'), '--json'],
                             cwd=ROOT, env=env, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertIn('share', json.loads(run.stdout)['decompose'])


class NoNames(unittest.TestCase):
    def test_folder_passes_the_name_check(self):
        run = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'check_names.py'), ROOT],
                             capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)

    def test_name_check_catches_a_planted_name(self):
        import tempfile
        with tempfile.TemporaryDirectory() as folder:
            with open(os.path.join(folder, 'note.md'), 'w', encoding='utf-8') as fh:
                fh.write('Capacity figures were taken from Acme ' + 'Steel.\n')
            with open(os.path.join(folder, 'list.txt'), 'w', encoding='utf-8') as fh:
                fh.write('a works at ' + 'seaside' + 'town\n')
            names = os.path.join(tempfile.gettempdir(), 'pfr_names_for_test.txt')
            with open(names, 'w', encoding='utf-8') as fh:
                fh.write('seasidetown\n')
            try:
                run = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'check_names.py'),
                                      folder, '--names', names], capture_output=True, text=True)
            finally:
                os.remove(names)
            self.assertEqual(run.returncode, 1)
            self.assertIn('company-like ending', run.stdout)
            self.assertIn('listed name', run.stdout)


if __name__ == '__main__':
    unittest.main()
