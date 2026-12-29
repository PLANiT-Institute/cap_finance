// node tests/parity.mjs : the browser engine against the Python tool, number by number.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url)), site = dirname(here);
const box = { window: {} };
vm.createContext(box);
for (const f of ['data.js', 'engine.js']) vm.runInContext(readFileSync(join(site, 'assets', f), 'utf8'), box);
const { PFR, PFR_DATA } = box.window, { inputs, template } = PFR_DATA;
const py = JSON.parse(execFileSync('python3', [join(here, 'reference.py')], { maxBuffer: 1 << 29 }));

let n = 0; const bad = [];
const same = (a, b, where) => {
  n++;
  const ok = typeof a === 'number' ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a)) : a === b;
  if (!ok && bad.length < 20) bad.push(`${where}: python ${a}, page ${b}`);
  if (!ok) bad.total = (bad.total || 0) + 1;
};
const PARTS = ['required', 'can_convert', 'share', 'lost_furnace_life', 'lost_financial_capacity', 'lost_allocation'];
const order = Object.fromEntries(Object.keys(py.sets).map(f => [f, []]));
for (const f in py.sets) {
  const firm = inputs.firms[f];
  PFR.allSets(firm, inputs, f, (e, a, i) => {
    const d = PFR.decompose(firm, inputs, f, a), r = py.sets[f][i];
    [e.required, e.furnace_life, e.financing, e.operating_cash, e.binding, e.share, d.can_convert, d.lost_furnace_life,
      d.lost_financial_capacity, d.lost_allocation].forEach((v, j) => same(r[j], v, `${f} set ${i} column ${j}`));
    order[f].push(e.share);
  });
  const d = PFR.decompose(firm, inputs, f), rob = PFR.robustness(firm, inputs, f), it = PFR.intensity(firm, inputs, f);
  PARTS.forEach(k => same(py.table1[f][k], d[k], `${f} table ${k}`));
  same(py.robustness.reach[f], rob.reach, `${f} reach`);
  same(py.robustness.same_binding[f], rob.same_binding, `${f} same binding`);
  same(py.robustness.sets, rob.sets, `${f} sets`);
  for (const k in it) same(py.intensity[f][k], it[k], `${f} intensity ${k}`);
}
const oneSame = (rows, mine, who) => {
  same(rows.length, mine.length, `${who} one-at-a-time length`);
  rows.forEach((r, i) => ['assumption', 'value', 'share', 'binding'].forEach(k => same(r[k], mine[i]?.[k], `${who} one ${i} ${k}`)));
};
for (const f in py.sets) oneSame(py.one[f], PFR.oneAtATime(inputs.firms[f], inputs, f), f);
oneSame(py.one.template, PFR.oneAtATime(template, inputs), 'template');
for (const [k, v] of Object.entries(PFR.evaluate(template, inputs))) if (k !== 'parts') same(py.template.evaluate[k], v, `template ${k}`);
PARTS.forEach(k => same(py.template.decompose[k], PFR.decompose(template, inputs)[k], `template ${k}`));
for (const life in py.backtest) { const b = PFR.backtest(inputs, +life); for (const k in b) same(py.backtest[life][k], b[k], `backtest ${life} ${k}`); }

if (bad.length) { console.error(bad.join('\n')); console.error(`${bad.total} of ${n} values differ`); process.exit(1); }
console.log(`${n} values compared with Python, all equal (relative tolerance 1e-9)`);
