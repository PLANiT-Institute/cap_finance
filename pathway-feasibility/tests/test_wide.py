"""Thirteen firms on common rules. Run from the folder that holds pfr/:

    python -m unittest discover -s tests -v
"""
import itertools
import json
import os
import random
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from pfr import load_inputs, wide  # noqa: E402

INP = wide.load_wide()
FIRMS = INP['firms']
with open(os.path.join(ROOT, 'expected', 'results_wide.json'), encoding='utf-8') as fh:
    EXPECTED = json.load(fh)
GRID = dict(life=(15, 17, 20, 22, 25), T=(2030, 2033, 2035), pathway=('Below 2C', '1.5C'), commit=(1.0, 0.5, 0.0),
            cash=(0.75, 1.0, 1.25), cost=(567.334, 1098.0, 1647.0), nshare=(0.25, 0.5, 0.75), credit=(0.0, 1.0),
            unknown_due=(False, True), financed=(0.0, 1.0))


class Reproduction(unittest.TestCase):
    def test_results_match_expected(self):
        got = wide.everything(INP)
        self.assertEqual(wide.differences(EXPECTED, got) + wide.differences(got, EXPECTED), [])

    def test_command_line_agrees(self):
        run = subprocess.run([sys.executable, '-m', 'pfr.wide'], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)


class Inputs(unittest.TestCase):
    def test_thirteen_firms_with_valid_records(self):
        self.assertEqual(len(FIRMS), 13)
        for label, firm in FIRMS.items():
            self.assertRegex(label, r'^[A-Z]$')
            wide.check_firm(firm)
            self.assertIn(firm['weakest_grade'], 'ABCD')
            for unit in firm['furnaces']:
                self.assertRegex(unit['unit'], r'^%s-\d\d$' % label)

    def test_four_firms_keep_the_physical_data_of_the_first_dataset(self):
        base = load_inputs()['firms']
        for label, firm in base.items():
            w = FIRMS[label]
            for key in ('steel_Mt', 'emissions_Mt', 'bf_share_2020', 'bf_steel_Mt', 'cut_t_per_t', 'already_financed_Mt'):
                self.assertEqual(w[key], firm[key], (label, key))
            self.assertEqual(w['debt_room'], firm['debt_room_common5'], label)
            self.assertEqual([(u['campaign_start'], u['announced_stop'], u['share']) for u in w['furnaces']],
                             [(u['last_relining'], u['announced_stop'], u['share']) for u in firm['furnaces']], label)


class Arithmetic(unittest.TestCase):
    def test_parts_add_up_to_the_requirement(self):
        rng = random.Random(20261230)
        keys = list(GRID)
        for combo in rng.sample(list(itertools.product(*GRID.values())), 300):
            kw = dict(zip(keys, combo))
            for label, firm in FIRMS.items():
                r = wide.evaluate(firm, INP, **kw)
                parts = r['can_convert'] + r['lost_furnace_life'] + r['lost_financial_capacity'] + r['lost_allocation']
                self.assertAlmostEqual(parts, r['required'], places=9, msg=(label, kw))
                for key in ('can_convert', 'lost_furnace_life', 'lost_financial_capacity', 'lost_allocation'):
                    self.assertGreaterEqual(r[key], -1e-12, (label, key, kw))
                self.assertLessEqual(r['share'], 1.0 + 1e-12)

    def test_financed_conversion_counts_as_delivered(self):
        for label, firm in FIRMS.items():
            r = wide.evaluate(firm, INP)
            self.assertGreaterEqual(r['limit_furnace_life'] + 1e-12, min(firm['already_financed_Mt'], firm['bf_steel_Mt']), label)

    def test_an_announced_stop_overrides_the_campaign_rule(self):
        firm = dict(FIRMS['P'], furnaces=[dict(unit='X-01', campaign_start=2000, announced_stop=2040, share=0.5),
                                         dict(unit='X-02', campaign_start=2024, announced_stop=2030, share=0.5)])
        self.assertAlmostEqual(wide.furnace_limit(firm, 20, 2033), 0.5*firm['bf_steel_Mt'])

    def test_unknown_campaign_start_is_counted_only_on_request(self):
        firm = dict(FIRMS['P'], furnaces=[dict(unit='X-01', campaign_start=None, announced_stop=None, share=1.0)])
        self.assertEqual(wide.furnace_limit(firm, 20, 2033), 0.0)
        self.assertAlmostEqual(wide.furnace_limit(firm, 20, 2033, unknown_due=True), firm['bf_steel_Mt'])

    def test_less_other_investment_never_lowers_the_result(self):
        for label, firm in FIRMS.items():
            self.assertGreaterEqual(wide.evaluate(firm, INP, commit=0.0)['can_convert'] + 1e-12,
                                    wide.evaluate(firm, INP, commit=1.0)['can_convert'], label)


class Site(unittest.TestCase):
    def test_data_wide_js_is_built_from_the_current_inputs(self):
        run = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'build_site_data_wide.py'), '--check'],
                             capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)

    @unittest.skipUnless(shutil.which('node'), 'Node.js is not installed')
    def test_javascript_matches_python_on_many_assumption_sets(self):
        rng = random.Random(20261230)
        keys = list(GRID)
        cases = []
        for combo in rng.sample(list(itertools.product(*GRID.values())), 300):
            kw = dict(zip(keys, combo))
            for label, firm in FIRMS.items():
                cases.append(dict(label=label, assumptions=kw, evaluate=wide.evaluate(firm, INP, **kw)))
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as fh:
            json.dump(cases, fh)
            path = fh.name
        try:
            run = subprocess.run(['node', os.path.join(ROOT, 'site', 'selftest_wide.js'), path], capture_output=True, text=True)
        finally:
            os.remove(path)
        self.assertEqual(run.returncode, 0, run.stdout[-2000:] + run.stderr[-2000:])


if __name__ == '__main__':
    unittest.main()
