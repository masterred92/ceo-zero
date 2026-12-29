# Consumer and shareholder model

This note documents the savings simulator and the spiderweb counters. All built-in company profiles are **illustrative archetypes**. They are not figures from any real 10-K, DEF 14A, or other filing. Users may paste their own public-filing numbers.

## Archetypes

| Preset key | Label |
| --- | --- |
| `illustrative-sp500-consumer-retailer` | Illustrative S&P 500 Consumer Retailer Archetype |
| `illustrative-midmarket-manufacturer` | Illustrative Mid-Market Manufacturer Archetype |
| `illustrative-growth-startup` | Illustrative Venture / Growth Startup Archetype |

The names describe a size and sector pattern only.

## Savings simulator formulas

[The simulator](../src/engines/savings-simulator.ts) first computes a pool of assumed annual savings. It clamps replacement rates to the interval from zero to one.

~~~text
E = CEO total pay + other named executive pay + perks
A = modelled agency cost before replacement
F = (E + A) × redundancy rate
    + consulting spend × consulting replacement rate
    + decision drag cost × drag replacement rate
~~~

The agency term uses operating cash flow, equity share and an assumed coefficient, described below. With no operating cash flow input, the agency term contributes zero. The simulator does not deduct the implementation costs handled in the separate ledger. Check for overlap between the assumed agency and decision costs before adding them.

For the **charter-mandated split with no extra mechanism**, the model uses the following equations.

~~~text
ConsumerPool = F × clamp(passThrough, 0, 1)
ShareholderPool = F - ConsumerPool
priceCutPerUnit = min(currentPrice, ConsumerPool / unitsSold)
newPrice = currentPrice - priceCutPerUnit
priceChangePct = 100 × (newPrice - currentPrice) / currentPrice
volumeChangePct = elasticity × priceChangePct
dividendPerShare = ShareholderPool / sharesOutstanding
~~~

The volume response is a linear approximation. At the price floor, part of the consumer pool can remain undelivered. The simulator reports this separately. Market-only and named mechanisms use their own allocation rules. Rebates leave list prices unchanged.

## Spiderweb counters

The [interactive graph](../src/graph/simulation.ts) uses a different calculation. It counts selected duties and C-suite roles.

- The redundancy percentage weights each visible duty and role by its score and profile weight.
- The graph adds score-weighted executive overhead to a flat amount per selected duty ($22,000, $165,000 or $1,150,000 by tier) and scales the sum by the overhead setting.
- Decision cost relief includes 35% of that overhead plus a tier amount scaled by the fraction of duties selected and the revenue setting. The consumer slider divides the combined pool. The shareholder amount is a projection before actual transition costs.
- Estimated days saved use 2.4 days per score-weighted duty, a 1.4 multiplier for approvals and 1.8 days per selected C-suite role.

These coefficients are modelling choices. They do not measure the feasibility of replacing an individual or the time a particular company would save.

## Fixed cost and market structure

The simulator treats executive pay as fixed and assigns a response to each market structure. The following values are assumptions built into the scenarios.

- **Market only, monopoly or tight oligopoly:** automatic consumer pass-through is 0%. Owners keep the saving as free cash flow.
- **Market only, perfect competition:** long-run entry drives price toward minimum average cost, so pass-through can reach 100% by year 10.
- **Market only, monopolistic competition:** pass-through is the residual after the Lerner markup, `(e − 1) / e`, and only when elasticity exceeds 1.
- **Charter mandated:** the chosen consumer share is committed by bylaw or charter, including in an oligopoly.
- **Customer patronage dividend:** the fixed-overhead saving is rebated at year end. The list price stays on the marginal clearing.
- The **average-cost ceiling** uses assumed costs. The scenario does not test how supply or unmet demand responds to a binding ceiling.
- **Yardstick disclosure:** per-unit executive overhead is published. The illustrated Bertrand response matches that gap and stops at marginal cost.
- **Naive cost-plus:** price equals this firm's own average total cost. Marginal cost-cutting retention is 0%. The simulator warns that this is an X-inefficiency.
- **Exogenous yardstick:** `P_i = mean(ATC of peers excluding firm i)`. This firm's own cost does not set its price, so marginal cost-cutting retention is 100%.
- **Tapered shared-savings:** `rebate = theta × (ATC_base − ATC_i)`, with default `theta = 0.70`. Customers receive theta of the incremental saving and the firm retains `1 − theta`.

Peer costs in the built-in contrast are illustrative synthetic figures. They are not observed prices of any named firm.

## Institutional ledger and macro split

The institutional ledger posts integer cents and rejects an unbalanced entry. After every posting it checks `assets === liabilities + equity`. Net savings deduct replacement software, transition cost, and the independent audit first, then split the remainder by basis points with no lost or created cents.

The approval log is append-only and SHA-256 hash-chained. The same actor cannot approve their own proposal, execute their own approval, or audit their own execution. A challenge wipes prior approvals and blocks execution until it is resolved. An approval older than 24 hours cannot authorize execution. A governance amendment needs at least two-thirds of seated board members.

The macro simulator compares three illustrative regimes across 1, 5, 10, and 25 years: 100% consumption and rebates, the Solow-Swan golden rule with savings rate equal to capital share alpha, and status-quo executive rent. Built-in firm and economy figures are synthetic.

The Lerner line `P = (e / (e − 1)) × MC` is a read-only reference. It is not a price the charter sets.

The 1 / 5 / 10 year card is an equilibrium story, not a forecast. Competition moves from a Marshallian quasi-rent to `P = min ATC`. Oligopoly keeps the first-year saving with owners, then shows partial undercutting or activist pressure, then only partial overhead compression.

## Smithian agency drag

`agency cost = phi × (1 − executive equity share) × operating cash flow`

Illustrative defaults: phi = 0.04. Executive equity is 45% in the startup archetype, 12% in mid-market, and 1.5% in the S&P archetype. Holding the coefficient and positive cash flow fixed, reducing the equity share increases the modelled cost. Operating cash flow at or below zero contributes no drag. The graph counter uses its own overhead and revenue calculations above.

## Knightian uncertainty in the capital allocator

Forecast NPVs, other than maintenance, debt paydown, and dividends, are multiplied by `exp(−mu × volatility)`. A higher volatility or a higher mu lowers the score. It does not raise it.

After maintenance is reserved, an innovation sleeve can fund a bounded share of the remaining capital for uses marked as strategic innovation even when static NPV is negative. The sleeve does not consume the maintenance reserve.

## Circulating capital and the wage buffer

Quantity is `min(physical capacity, floor((wage bill + materials) / alpha))`, in integer cents. The Ricardian gate is revenue after the demand drop, minus base wages, maintenance, and the capital charge. If that gate is negative, the two-tier contract pauses the surplus dividend and still pays the living-wage base. A rigid wage has no surplus to pause.

## Capital allocator haircuts

Category haircuts, empire penalties, and consumer-welfare bonuses are illustrative governance parameters. They encode a preference for organic uses and price investment over deal-size growth. They are not estimated from a named study inside this repository.

## Honest limits

- No engine predicts a stock price
- No archetype should be cited as a real company
- Elasticity, drag, and pass-through are operator choices
- Legal capital, solvency, tax, and consumer-protection rules still bind
