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

## Capital allocator haircuts

Category haircuts, empire penalties, and consumer-welfare bonuses are illustrative governance parameters. They encode a preference for organic uses and price investment over deal-size growth. They are not estimated from a named study inside this repository.

## Honest limits

- No engine predicts a stock price
- No archetype should be cited as a real company
- Elasticity, drag, and pass-through are operator choices
- Legal capital, solvency, tax, and consumer-protection rules still bind
