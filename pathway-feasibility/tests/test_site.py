"""The site computes in the browser. These tests keep it in step with the Python method.

Run from the folder that holds pfr/:   python -m unittest discover -s tests -v
The comparison with the JavaScript version needs Node.js and is skipped without it.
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

from pfr import GRID, decompose, evaluate, load_inputs  # noqa: E402

INP = load_inputs()
with open(os.path.join(ROOT, 'data', 'template_firm.json'), encoding='utf-8') as fh:
    TEMPLATE = json.load(fh)['firm']


class SiteData(unittest.TestCase):
    def test_data_js_is_built_from_the_current_inputs(self):
        run = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'build_site_data.py'), '--check'],
                             capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)

    def test_pages_load_nothing_from_other_hosts(self):
        site = os.path.join(ROOT, 'site')
        for name in sorted(os.listdir(site)):
            if not name.endswith(('.html', '.css', '.js')):
                continue
            with open(os.path.join(site, name), encoding='utf-8') as fh:
                text = fh.read()
            for needle in ('src="http', "src='http", 'url(http', '@import', 'googleapis', 'gstatic', 'cdn.'):
                self.assertNotIn(needle, text, name)


@unittest.skipUnless(shutil.which('node'), 'Node.js is not installed')
class SameNumbersInTheBrowser(unittest.TestCase):
    def test_javascript_matches_python_on_many_assumption_sets(self):
        rng = random.Random(20261229)
        combos = list(itertools.product(*GRID.values()))
        keys = list(GRID)
        cases = []
        for combo in rng.sample(combos, 400):
            kw = dict(zip(keys, combo))
            for label, firm in list(INP['firms'].items()) + [(None, TEMPLATE)]:
                cases.append(dict(label=label, assumptions=kw, evaluate=evaluate(firm, INP, label, **kw),
                                  decompose={k: v for k, v in decompose(firm, INP, label, **kw).items() if k != 'firm'}))
        with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as fh:
            json.dump(cases, fh)
            path = fh.name
        try:
            run = subprocess.run(['node', os.path.join(ROOT, 'site', 'selftest.js'), path],
                                 capture_output=True, text=True)
        finally:
            os.remove(path)
        self.assertEqual(run.returncode, 0, run.stdout[-2000:] + run.stderr[-2000:])


if __name__ == '__main__':
    unittest.main()
