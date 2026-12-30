# Pathway feasibility for blast-furnace steelmakers

A sector pathway tells a steelmaker how far its emission intensity should fall by a given year. This tool asks a narrower question: of the blast-furnace capacity the pathway requires the company to convert by that year, how much can it convert

1. without scrapping a furnace before its campaign ends,
2. within the money it can raise, and
3. while keeping its other announced investments?

The answer is a tonnage and a share of the requirement, together with the condition that stops the company first. All three conditions are measured in the same unit (million tonnes of steel capacity), so they can be compared directly.

This is research code that accompanies a working paper from PLANiT Institute, "What stops a steelmaker from following the pathway? Furnace life, finance and capital allocation in one unit" (2026, not yet peer reviewed).

## Quick start

Python 3.8 or later. Nothing to install.

    python -m pfr                                   # the four bundled firms
    python -m pfr evaluate data/template_firm.json  # one firm from a file
    python -m pfr.wide                              # thirteen firms on common rules
    python run_all.py                               # reproduce every number and compare with expected/
    python -m unittest discover -s tests            # tests

Run the commands from this folder.

## Evaluate a firm of your own

Copy `data/template_firm.json`, replace the values (`DATA.md` explains each field and where to find it), and run

    python -m pfr evaluate my_firm.json --sensitivity

The output gives the required conversion, the three limits, the feasible conversion, what stops the firm first, and how the result moves when one assumption at a time is changed. Every assumption has a command-line switch; `python -m pfr --help` lists them.

From Python:

    from pfr import load_inputs, decompose
    inputs = load_inputs()
    firm = {...}                      # the same fields as the template
    print(decompose(firm, inputs, life=18, T=2033))

## What it says about the four bundled firms

<!-- results:start -->
Base assumptions: below-2°C pathway, horizon 2033, 20-year furnace campaign. Tonnages are Mt of blast-furnace steel capacity; intensities are tCO2 per tonne of steel.

| Firm | Required | Can convert | Share | Not converted: furnace life | financial capacity | allocation | Intensity today → reachable (pathway asks) |
|---|---|---|---|---|---|---|---|
| P | 11.1 | 4.7 | 43% | 6.3 | 0.0 | 0.0 | 2.02 → 1.77 (1.43) |
| N | 11.7 | 2.9 | 25% | 0.0 | 0.0 | 8.8 | 1.85 → 1.71 (1.28) |
| Q | 5.2 | 1.3 | 26% | 0.0 | 3.8 | 0.0 | 1.58 → 1.43 (0.99) |
| R | 8.1 | 2.2 | 27% | 0.0 | 2.7 | 3.1 | 2.20 → 1.99 (1.43) |
| All | 36.0 | 11.2 | 31% | 6.3 | 6.6 | 12.0 | |

Together the four firms can convert 11.2 of the 36.0 Mt the pathway requires (31%). Of the 24.9 Mt they cannot, 48% is held back by allocation, 26% by financial capacity and 25% by furnace life.

Across 32,400 assumption sets per firm (`python -m pfr robustness`), the requirement is reached in 1.0% of sets for P, 19.6% for N, 0.0% for Q and 3.9% for R, and the four firms keep their base ordering in 0.3% of sets.

Backtest: 15 of 22 furnaces past a 17-year campaign were relined or closed between 2020 and 2026, against 2 of 12 younger ones (one-sided Fisher exact p = 0.005).
<!-- results:end -->

## Thirteen firms on common rules

The four bundled firms are measured with their own debt ceilings and announced investment plans. To set firms from different countries side by side, `pfr/wide.py` applies one set of rules to thirteen blast-furnace steelmakers (`data/inputs_wide.json`): debt room is five times average earnings less gross debt, other investment is capital spending above depreciation at its recent pace, and the value of emission allowances saved is taken off the running-cost gap where a carbon price applies. Firms P, N, Q and R are the four firms above with the same furnaces, output and emissions.

    python -m pfr.wide        # the table below, compared with expected/results_wide.json

<!-- wide:start -->
Base assumptions as above. A dagger marks a firm with at least one estimated input.

| Firm | Region | Required | Can convert | Share | Not converted: furnace life | financial capacity | allocation | Stops first |
|---|---|---|---|---|---|---|---|---|
| P | East Asia | 11.1 | 4.7 | 43% | 6.3 | 0.0 | 0.0 | furnace life |
| N | East Asia | 11.7 | 10.3 | 87% | 0.0 | 0.0 | 1.5 | allocation |
| Q | East Asia | 5.2 | 1.3 | 26% | 0.0 | 3.8 | 0.0 | financial capacity |
| R | East Asia | 8.1 | 4.5 | 56% | 0.0 | 2.3 | 1.2 | financial capacity |
| A † | East Asia | 4.5 | 2.1 | 46% | 0.0 | 2.4 | 0.0 | financial capacity |
| B | East Asia | 3.2 | 2.0 | 63% | 0.1 | 1.1 | 0.0 | financial capacity |
| C | Europe | 2.2 | 2.2 | 100% | 0.0 | 0.0 | 0.0 | nothing |
| D † | North America | 1.9 | 0.0 | 0% | 0.0 | 1.9 | 0.0 | financial capacity |
| E | Several regions | 16.5 | 12.7 | 77% | 3.8 | 0.0 | 0.0 | furnace life |
| F † | Europe | 1.4 | 1.4 | 100% | 0.0 | 0.0 | 0.0 | nothing |
| G † | Oceania | 1.7 | 0.0 | 0% | 1.7 | 0.0 | 0.0 | furnace life |
| H † | Europe | 1.6 | 1.6 | 100% | 0.0 | 0.0 | 0.0 | nothing |
| I | Europe | 1.3 | 1.3 | 100% | 0.0 | 0.0 | 0.0 | nothing |
| All | | 70.4 | 44.3 | 63% | 12.0 | 11.5 | 2.7 | |

Together the thirteen firms can convert 44.3 of the 70.4 Mt the pathway requires (63%). Of the 26.2 Mt they cannot, 46% is held back by furnace life, 44% by financial capacity and 10% by allocation. Across the named cases in `pfr/wide.py` (campaign length, target year, allowance credit, other investment, plants already being built, undated furnaces) the share lies between 54% and 72% for the below-2°C pathway; against the 1.5°C pathway it is 39%.
<!-- wide:end -->

Three cautions. The firms that convert everything required are firms with low-carbon plants already under construction; with those left out the share is 54%. The result for N and R differs sharply from the four-firm table above, because announced plans are much larger than recent spending and both firms exceed their own debt ceilings; which measure is used should always be stated. And several inputs of the nine added firms are estimates (grade D in the data file), so a single firm's share can move a long way when an estimate is replaced; the total is steadier.

## How to read the result

- The share is not a score and the firms are not ranked. Across the assumption sets the ordering of the four firms almost never stays the same, and each of them is stopped by a different condition. What carries information is which condition binds and by how much.
- The split of the shortfall follows a fixed order: furnace life first, then financial capacity, then allocation. A different order would move tonnes between the last two columns.
- Conversion that a company has already announced and financed is counted as delivered.

## What has been checked, and what has not

- The furnace-life condition was tested on past decisions. Of the furnaces running in January 2020, those past a 17-year campaign were relined or closed by the end of 2026 far more often than younger ones (`python -m pfr backtest`).
- The two money conditions could not be tested this way: no furnace in the sample was replaced by a low-carbon plant in that period.
- `run_all.py` reproduces the stored results exactly, and the tests check that every assumption moves the result in the direction it should.

## Limits

- Four firms. The method is general; the evidence is not.
- "Other announced investment" is measured on different bases: the whole multi-year plan for N and R, one overseas project for P and Q. The weight of allocation in the total rests on this.
- Debt ceilings are company-specific (a rating-agency downgrade trigger or the company's own target). `--room common` applies one common ceiling instead and changes the picture for three of the four firms.
- The requirement counts the whole distance to the pathway as blast-furnace conversion. Efficiency gains and scrap charging would lower it.
- Some furnace relining dates for Q and R come from secondary summaries.
- Benchmark intensities were transcribed from the Transition Pathway Initiative's methodology note for the sector (version 5.0). Check them against the source before reusing them.
- The cost-risk appendix of the paper uses simulated cost paths from a separate model run. They are not in this folder.

## Names

Firms carry labels (P, N, Q, R) and furnaces carry codes. The inputs come from public reports, so a reader who knows the industry can work out which firm is which. The labels are there because the tool is about a method, not a rating of named companies. `tools/check_names.py` checks that no company or plant name enters the folder.

## Files

| Path | What |
|---|---|
| `pfr/core.py` | the method: requirement, three limits, the programme, the split |
| `pfr/report.py` | Table 1, robustness shares, furnace backtest |
| `pfr/__main__.py` | command line |
| `data/inputs.json` | benchmarks, costs, four labelled firms, furnaces for the backtest |
| `data/template_firm.json` | an invented firm to copy and fill in |
| `expected/` | stored results that `run_all.py` and the tests compare against |
| `tests/` | reproduction, arithmetic, direction of every assumption, own-firm input, name check |
| `tools/check_names.py` | name check |
| `site/` | the same method as a static web page (see `site/README.md`) |
| `tools/build_site_data.py` | writes `site/data.js` from the data files |
| `METHOD.md`, `DATA.md` | the method and the inputs in full |

## Licence

GNU General Public License v3.0, the licence of this repository (see `LICENSE`).

## Questions and corrections

Please open an issue in this repository.
