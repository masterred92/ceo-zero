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

Let:

- `E = CEO total pay + other named-executive pay + perks`
- `r` = redundancy rate, clamped to `[0, 1]`
- `C` = consulting-layer spend
- `c` = consulting replace rate
- `D` = decision-drag cost
- `d` = drag replace rate

Freed capital:

```
F = E * r + C * c + D * d
```

Split:

```
ConsumerPool = F * passThrough
ShareholderPool = F - ConsumerPool
```

Price:

```
priceCutPerUnit = ConsumerPool / unitsSold
newPrice = currentPrice - priceCutPerUnit
priceChangePct = (newPrice - currentPrice) / currentPrice * 100
volumeChangePct = elasticity * priceChangePct
```

Elasticity is typically negative, so a price decline raises modeled volume. This is a constant-elasticity scenario, not a demand forecast.

Shareholder unit:

```
dividendPerShare = ShareholderPool / sharesOutstanding
```

Direct consumer savings equal the consumer pool. The model does not claim a guaranteed profit or a guaranteed price change in a real market.

## Spiderweb counters

When nodes are marked redundant:

- **Redundancy %** is the weighted share of visible duty redundancy scores that have been replaced
- **Overhead freed** sums C-suite overhead × redundancy score for replaced C-suite nodes at the active tier
- Decision-drag relief scales with replaced duties and tier
- Consumer relief and shareholder FCF lift follow the live HUD consumer split. The default split is 55% consumer and 45% owner. A 0% consumer split keeps the whole pool with owners.
- Of the owner pool, the org waterfall shows a separate frontline/R&D share. The default share is 35% of that owner pool. It is not a second source of cash.
- **Latency saved** adds 2.4 days per redundancy-weighted duty, with an extra weight for approval-tagged duties, plus 1.8 days per replaced C-suite node

These live counters are teaching instruments. Use the savings simulator when you want a case with explicit prices, units, and filing inputs.

## Fixed cost and market structure

Executive pay is a fixed cost. A neoclassical price that satisfies marginal revenue equals marginal cost does not fall just because that fixed cost falls.

- **Market only, monopoly or tight oligopoly:** automatic consumer pass-through is 0%. Owners keep the saving as free cash flow.
- **Market only, perfect competition:** long-run entry drives price toward minimum average cost, so pass-through can reach 100% by year 10.
- **Market only, monopolistic competition:** pass-through is the residual after the Lerner markup, `(e − 1) / e`, and only when elasticity exceeds 1.
- **Charter mandated:** the chosen consumer share is committed by bylaw or charter, including in an oligopoly.
- **Customer patronage dividend:** the fixed-overhead saving is rebated at year end. The list price stays on the marginal clearing.
- **Average-cost ceiling:** the ceiling falls with fixed overhead and stays at or above marginal cost, so remaining fixed cost is recovered and the ceiling does not ration output.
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

Illustrative defaults: phi = 0.04. Executive equity is 45% in the startup archetype, 12% in mid-market, and 1.5% in the S&P archetype. A public corporation with a tiny executive stake shows the largest drag. Operating cash flow at or below zero contributes no drag. The HUD uses 8% of the revenue slider as an illustrative cash-flow base.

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
