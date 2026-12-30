# Inputs

Everything is in `data/inputs.json`. Money is in billion USD, steel in Mt of crude steel per year, emissions in MtCO2 per year, intensities in tCO2 per tonne, unit costs in USD per tonne.

## A firm record

| Field | Meaning | Where it comes from |
|---|---|---|
| `country` | `KR` or `JP`; decides whether the allowance credit applies | |
| `steel_Mt` | crude steel production | annual or sustainability report |
| `emissions_Mt` | direct and energy-related emissions of steelmaking | sustainability report |
| `bf_share_2020` | share of production from the blast-furnace route in 2020 | annual report, industry statistics |
| `bf_steel_Mt` | blast-furnace steel production today | same |
| `cut_t_per_t` | tCO2 removed per tonne of blast-furnace capacity converted | company intensity by route |
| `debt_room_own` | borrowing still available under the company's own ceiling (a rating-agency downgrade trigger or a stated target); negative if the ceiling is already passed | rating-agency commentary, company targets, financial statements |
| `debt_room_common5` | the same under a common ceiling of five times EBITDA | financial statements |
| `free_cash_per_year` | operating cash flow less depreciation, three-year average | cash-flow statements |
| `other_announced_investment` | announced investment to the horizon that is not conversion | medium-term plans, press releases |
| `already_financed_Mt` | conversion already announced and financed | press releases |
| `country_gap_usd_per_t` | optional: a country-specific running-cost gap, used with `--price country` | own estimate |
| `furnaces` | one entry per blast furnace: `last_relining` (year), `announced_stop` (year or null), `share` of blast-furnace capacity; shares add up to 1 | company reports, industry registers |

`data/template_firm.json` shows a complete record for an invented firm.

## Common inputs

- `base_year`: the year from which years to the horizon are counted (2026).
- `benchmarks`: sector intensities by pathway for 2020, 2030, 2040 and 2050, separately for primary and secondary steel, from the Transition Pathway Initiative's steel methodology (version 5.0). Values between those years are interpolated.
- `costs`: plant cost per tonne (base and low), the running-cost gap for the hydrogen route at target and at current prices, the gap for the electric-arc route, the allowance credit for Korea, and country-specific gaps for the bundled firms.

## Furnaces for the backtest

`backtest` lists the blast furnaces of the four firms that existed in January 2020 with the year their campaign started and what happened by the end of 2026: `running`, `relined`, `closed`, `closure_decided`, `replacement_decided`. Furnaces that were being relined in January 2020 (`in_reline_2020`) are left out of the test.

## Labels

Firms are P, N, Q and R; furnaces carry codes. Nothing in this folder names a company or a plant. The figures are taken from public reports and are not blurred, so the labels do not hide identities from someone who knows the industry.

## Known weak points

- `other_announced_investment` is the whole multi-year plan for N and R and one overseas project for P and Q.
- Relining dates for Q and R are partly from secondary summaries.
- The earnings figure behind the debt room of P is a single year on a rating-agency basis; for the others it is a three-year average.
- Benchmarks were transcribed by hand from the methodology note.

## Not included

Raw source documents, the facility-level cost model, and the simulated cost paths used in the paper's cost-risk appendix.

## data/inputs_wide.json

Thirteen firms on common rules. Firms P, N, Q and R repeat the physical data and furnaces of `data/inputs.json`. The other nine were compiled from the plant pages of a public steel-plant tracker (furnaces: capacity, latest relining, announced stop) and from the firms' annual, financial and sustainability reports (output, emissions, earnings, debt, cash flow, capital spending), converted to US dollars at 2025 average exchange rates.

| Field | Meaning |
|---|---|
| `region` | Broad region of the firm's blast furnaces |
| `steel_Mt`, `emissions_Mt` | Crude steel and scope 1 and 2 emissions, latest year |
| `bf_share_2020`, `bf_steel_Mt` | Share of the blast-furnace route in 2020 (the current mix where 2020 is not reported) and blast-furnace steel now |
| `cut_t_per_t` | Emissions cut per tonne converted: blast-furnace-route intensity less 0.20 t, kept between 1.40 and 2.04; firm-specific for P, N, Q and R |
| `debt_room` | Five times average EBITDA less gross debt, billion USD (negative means above the ceiling) |
| `free_cash_per_year` | Operating cash flow less depreciation, billion USD a year |
| `other_investment` | Capital spending above depreciation over the seven years to 2033, billion USD |
| `already_financed_Mt` | Low-carbon capacity under construction or approved by the board |
| `allowance_credit_usd_per_t` | Value of emission allowances saved per tonne converted |
| `weakest_grade` | Lowest quality grade among the firm's inputs: A company report or official statistic, B public tracker, C secondary source or different basis, D estimate |
| `furnaces[].campaign_start` | Year of the latest relining, or of first start if after 2000; `null` where neither is known |
| `furnaces[].announced_stop` | Announced year of closure, or `null` |
| `furnaces[].share` | The furnace's share of the firm's blast-furnace capacity |

Known weaknesses: emissions of four firms and output of two were built from partial information; two firms report as diversified groups; the tracker records only the latest relining and may record partial repairs; announced stops are plans.
