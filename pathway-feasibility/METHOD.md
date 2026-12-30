# Method

## The question

Of the blast-furnace capacity a sector pathway requires a company to convert by year T, how much can it convert without scrapping a furnace before its campaign ends, within the money it can raise, and while keeping its other announced investments?

## The requirement

A company produces Q tonnes of steel with emissions E. The pathway gives a benchmark intensity b(T), taken as the average of the primary and secondary benchmarks weighted by the company's 2020 process mix. Converting one tonne of blast-furnace capacity removes Δ tonnes of CO2. The conversion needed to meet the pathway in year T is

    R = max(0, (E − b(T)·Q) / Δ)

Production is held at its present level.

## The programme

Let d be conversion the company has already announced and financed, and y ≥ 0 new conversion. Total conversion is x = d + y. The company maximises y subject to three conditions.

    furnace life      d + y ≤ W
    financing         (k + n·g)·y ≤ M − n·g_d·d
    operating cash    g·y ≤ c − g_d·d

| Symbol | Meaning | Unit |
|---|---|---|
| W | capacity of furnaces whose campaign ends by T (last relining + campaign length ≤ T), or whose stop is announced for T or earlier | Mt |
| k | plant cost of new low-carbon capacity | USD per tonne |
| g | yearly running-cost gap of the new route against the blast furnace | USD per tonne per year |
| g_d | the same gap for conversion already announced (electric-arc route) | USD per tonne per year |
| n | years of running-cost gap funded up front, a share of the years to T | years |
| M | max(0, debt room) + years to T × free cash − other announced investment, floored at zero | USD |
| c | free cash per year | USD per year |

The problem has one variable, so its solution is the smallest of the three upper bounds:

    x* = min( W,  d + max(0, M − n·g_d·d)/(k + n·g),  d + max(0, c − g_d·d)/g )

The feasible conversion is min(x*, R) and the feasible share is min(1, x*/R). The condition that gives the smallest bound is the binding one.

Conversion already announced and financed is taken as delivered: its plant cost is not charged again, but its running-cost gap draws on the same cash as new conversion.

## Splitting the shortfall

The part of R that cannot be converted is split in a fixed order.

1. Furnace life: R − min(R, W).
2. Financial capacity: what is further lost when the two money conditions are applied with other announced investment set to zero.
3. Allocation: what is further lost when other announced investment is kept.

The three parts and the feasible conversion add up to R. The order is a convention; applying allocation before financial capacity would move tonnes between parts 2 and 3.

## Assumptions

| Assumption | Switch | Base | Alternatives in the robustness run |
|---|---|---|---|
| Furnace campaign length (years) | `--life` | 20 | 15, 17, 22, 25 |
| Horizon year T | `--horizon` | 2033 | 2030, 2035 |
| Pathway | `--pathway` | Below 2C | 1.5C |
| Debt ceiling | `--room` | company's own | common five times EBITDA |
| Free cash multiplier | `--cash` | 1 | 0.5, 1.5 |
| Share of other announced investment kept | `--commit` | 1 | 0.5, 0 |
| Plant cost (USD per tonne) | `--plant-cost` | 1,098 | 567, 789, 1,500, 2,000 |
| Running-cost gap | `--price` | hydrogen route at target prices | electric-arc route, hydrogen at current prices, country-specific |
| Share of years funded up front | `--upfront-share` | 0.5 | 0, 1 |

The robustness run takes every combination: 32,400 sets per firm. For firms in Korea the running-cost gap of the hydrogen route is reduced by an allowance credit.

## What the method does not do

- It does not turn cost risk into a cost of capital or an interest rate.
- It does not weight scenarios by probability. Each assumption set is reported as it is.
- It does not score or rank companies.
- It does not model changes in production, product mix, scrap availability or policy support.

## Validation

The furnace-life condition has a testable implication: furnaces past their campaign length should be the ones that get relined or closed. `python -m pfr backtest` compares furnaces that were running in January 2020 by whether their campaign length had passed by the end of 2026, with a one-sided Fisher exact test. The money conditions have no comparable test in this sample.

## Common rules for thirteen firms

`pfr/wide.py` solves the same programme for thirteen firms with inputs measured one way for all of them.

- Debt room is five times average earnings before interest, tax, depreciation and amortisation, less gross debt. A firm above that ceiling has none. The ceiling is a convention; it ignores cash holdings and differences in credit quality.
- Free cash is operating cash flow less depreciation, averaged over the two or three latest years.
- Other investment is capital spending above depreciation at its recent pace, continued to the target year. Where a firm reports conversion spending separately it is taken out; where it does not, other investment is overstated.
- The running-cost gap of new conversion is the hydrogen route at target prices, less the value of emission allowances saved where the firm faces a carbon price (`allowance_credit_usd_per_t` in the firm record). The gap itself was computed with one country's prices for power and hydrogen and is applied to all firms.
- An announced stop takes precedence over the campaign rule in both directions: a furnace with a stop announced for a year after the target year is not counted, even if its campaign would end earlier.
- A furnace whose campaign start is unknown is not counted as due (`unknown_due=True` counts it).
- Conversion that is already financed is taken as delivered, also where it exceeds the capacity of the furnaces that fall due.
- "Stops first" is furnace life when the furnaces due are no more than the funds would pay for; otherwise it is the larger of the two money parts of the shortfall.

The split of the shortfall is the same as for the four firms: furnace life first, then financial capacity with other investment set aside, then allocation.
