/* Browser check of the page. Needs the playwright package and a Chromium build.
   Run: node tests/page.mjs [numbers|light|dark]   (no argument: all three)
        PW=/path/to/playwright node tests/page.mjs  if it is not resolvable */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)(process.env.PW || 'playwright');
const site = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const part = process.argv[2], want = p => !part || part === p;
const browser = await chromium.launch();
const problems = [];
let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) problems.push(msg); };

if (part && !['numbers', 'light', 'dark'].includes(part)) throw new Error('unknown part ' + part);
async function open(width, scheme = 'light') {
  const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
  const page = await context.newPage();
  page.on('pageerror', e => problems.push('page error: ' + e.message));
  await page.route(/^https?:/, r => { problems.push('the page asks another host: ' + r.request().url()); r.abort(); });
  await page.goto(pathToFileURL(path.join(site, 'index.html')).href);
  return page;
}
const set = (page, k, v) => page.evaluate(([k, v]) => {
  let e = document.getElementById('a-' + k);
  if (e) e.value = v; else { e = [...document.getElementsByName('a-' + k)].find(x => x.value === String(v)); e.checked = true; }
  e.dispatchEvent(new Event('input', { bubbles: true }));
  return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
}, [k, v]);

/* 1. What the page says equals the engine, over firms and assumptions, and no text is broken. */
if (want('numbers')) {
  const page = await open(1280);
  const cases = [{}, { life: 18 }, { life: 22 }, { life: 25 }, { T: 2030 }, { T: 2040, pathway: '1.5C' }, { commit: 0 }, { commit: 0.5, room: 'common' }, { cash: 0.5 }, { cash: 1.5, commit: 0, life: 15 }, { price: 'country' }, { price: 'eaf', nshare: 0, cost: 500, commit: 0, life: 15 }, { price: 'current', nshare: 1 }];
  for (const who of ['P', 'N', 'Q', 'R', 'own']) {
    await page.evaluate(w => document.getElementById('who-' + w).click(), who);
    for (const c of cases) {
      if (who === 'own' && c.price === 'country') continue;
      await page.evaluate(() => { const b = document.getElementById('reset'); if (!b.disabled) b.click(); });
      for (const k in c) await set(page, k, c[k]);
      const r = await page.evaluate(([who, c]) => {
        const I = PFR_DATA.inputs, own = who === 'own', firm = own ? PFR_DATA.template : I.firms[who];
        const d = PFR.decompose(firm, I, own ? null : who, c);
        document.querySelectorAll('#out details').forEach(x => { x.open = true; });
        return { can: d.can_convert, req: d.required, share: d.share, sum: d.can_convert + d.lost_furnace_life + d.lost_financial_capacity + d.lost_allocation, answer: document.querySelector('.answer').textContent.replace(/\u00a0/g, ' '), text: document.getElementById('out').innerText, relief: PFR.relief(firm, I, own ? null : who, c) };
      }, [who, c]);
      const at = who + ' ' + JSON.stringify(c);
      ok(Math.abs(r.sum - r.req) < 1e-9, at + ': parts do not add up');
      ok(r.answer.includes(r.req.toFixed(1) + ' Mt'), at + ': requirement missing: ' + r.answer);
      ok(r.share >= 1 || r.answer.includes(r.can > 0 ? r.can.toFixed(1) + " Mt" : "양이 없다"), at + ': result missing: ' + r.answer);
      ok(!/NaN|undefined|null|Infinity|\[object/.test(r.text), at + ': broken text');
      ok(Math.abs(r.relief.none.can_convert - r.can) < 1e-9, at + ': relief base differs');
      for (const k of ['life', 'gap', 'plant', 'commit']) ok(r.relief[k].share >= r.relief.none.share - 1e-12, at + ': relief ' + k + ' lowers the share');
    }
  }
  /* Lifting a condition must equal the ordinary calculation with inputs that lift it. */
  const same = await page.evaluate(() => {
    const I = PFR_DATA.inputs, out = [];
    for (const f of ['P', 'N', 'Q', 'R']) for (const a of [{}, { T: 2030, pathway: '1.5C' }, { room: 'common', cash: 1.5 }]) {
      const firm = I.firms[f], r = PFR.relief(firm, I, f, a);
      out.push([f + ' commit', r.commit.share, PFR.evaluate(firm, I, f, { ...a, commit: 0 }).share]);
      const early = { ...firm, furnaces: [{ unit: 'x', last_relining: 1900, announced_stop: null, share: 1 }] };
      const viaInput = PFR.evaluate(early, I, f, a);
      out.push([f + ' life', Math.min(1, r.life.can_convert / viaInput.required), Math.min(1, Math.min(viaInput.financing, viaInput.operating_cash) / viaInput.required)]);
      /* No running-cost gap at all: the same run with every gap at zero (a hair above, to avoid 0/0). */
      const free = { ...I, costs: { ...I.costs, gap_h2_target: (firm.country === 'KR' ? I.costs.allowance_credit_usd_per_t : 0) + 1e-9, gap_eaf: 0 } };
      out.push([f + ' gap', r.gap.share, PFR.evaluate(firm, free, f, a).share]);
      out.push([f + ' plant', r.plant.share, PFR.evaluate(firm, I, f, { ...a, cost: 0 }).share]);
    }
    return out;
  });
  for (const [n, x, y] of same) ok(Math.abs(x - y) < 1e-9, 'relief ' + n + ': ' + x + ' vs ' + y);
  /* Money missing for the whole requirement: with that much more, the ordinary calculation must reach it. */
  const gap = await page.evaluate(() => {
    const I = PFR_DATA.inputs, out = [];
    for (const f of ['P', 'N', 'Q', 'R']) {
      const firm = I.firms[f], s = PFR.shortfall(firm, I, f, {}), room = Math.max(0, firm.debt_room_own);
      const rich = { ...firm, debt_room_own: room + s.funds.short }, e = PFR.evaluate(rich, I, f, {});
      out.push([f, e.financing, e.required]);
    }
    /* The two thresholds written by hand in index.html. */
    const at = (f, x) => PFR.evaluate({ ...I.firms[f], other_announced_investment: x }, I, f, {}).share, b = f => PFR.evaluate(I.firms[f], I, f, {}).share;
    return { out, q: [at('Q', 1.55) === b('Q'), at('Q', 1.65) < b('Q')], p: [at('P', 8.1) === b('P'), at('P', 8.3) < b('P')], text: document.getElementById('data').textContent };
  });
  /* The lead sentence is also written out for readers without JavaScript. */
  const live = await page.evaluate(() => document.querySelector('.lead').textContent.replace(/\u00a0/g, ' '));
  const still = await page.evaluate(html => new DOMParser().parseFromString(html, 'text/html').querySelector('.lead').textContent, fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
  ok(live === still, 'the written lead differs from the computed one: ' + live);
  for (const [f, x, y] of gap.out) ok(Math.abs(x - y) < 1e-9, 'shortfall ' + f + ': ' + x + ' vs ' + y);
  ok(gap.q.every(Boolean) && gap.text.includes('16억 달러만 넘어도'), 'the Q threshold in the text is out of date');
  ok(gap.p.every(Boolean) && gap.text.includes('82억 달러를 넘어야'), 'the P threshold in the text is out of date');
  await page.context().close();
}

/* 2. Nothing spills sideways and chart labels do not collide, in every width and both colour schemes. */
const widths = [320, 360, 390, 768, 1024, 1280, 1600];
for (const scheme of ['light', 'dark'].filter(want)) await Promise.all([0, 1, 2].map(async lane => { for (const width of widths.filter((_, i) => i % 3 === lane)) {
  const page = await open(width, scheme);
  for (const who of ['P', 'N', 'Q', 'R', 'own']) {
    await page.evaluate(w => { document.getElementById('who-' + w).click(); document.querySelectorAll('details').forEach(x => { x.open = true; }); }, who);
    await page.waitForTimeout(60);
    const r = await page.evaluate(() => {
      const W = document.documentElement.clientWidth, out = [];
      if (document.documentElement.scrollWidth > W) out.push('page scrolls sideways ' + document.documentElement.scrollWidth);
      document.querySelectorAll('.draw svg').forEach(svg => {
        const t = [...svg.querySelectorAll('text')].map(e => ({ s: e.textContent, b: e.getBoundingClientRect() })).filter(x => x.s);
        t.forEach((x, i) => {
          const box = svg.getBoundingClientRect();
          if (x.b.right > box.right + 1 || x.b.left < box.left - 1) out.push(svg.parentNode.id + ': label outside: ' + x.s);
          for (let j = i + 1; j < t.length; j++) { const y = t[j].b, dx = Math.min(x.b.right, y.right) - Math.max(x.b.left, y.left), dy = Math.min(x.b.bottom, y.bottom) - Math.max(x.b.top, y.top); if (dx > 1 && dy > 5) out.push(svg.parentNode.id + ': labels overlap: ' + x.s + ' / ' + t[j].s); }
        });
      });
      return out;
    });
    checks++;
    r.forEach(x => problems.push(scheme + ' ' + width + ' ' + who + ': ' + x));
  }
  await page.context().close();
} }));
await browser.close();
if (problems.length) { console.log([...new Set(problems)].slice(0, 60).join('\n')); assert.fail(problems.length + ' problems in ' + checks + ' checks'); }
console.log(checks + ' page checks passed');
