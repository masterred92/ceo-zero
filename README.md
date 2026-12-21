# CEO-Zero

CEO-Zero is an open-source governance spiderweb and working software suite. It decomposes CEO and C-suite work into atomic duties, maps capture and rent-seeking failure modes, and replaces routine executive overhead with deterministic, auditable engines.

The aim is lower prices for consumers and higher long-term free-cash-flow yield for owners, across S&P 500 public companies, mid-market enterprises, and venture or growth startups.

Built-in company profiles are **illustrative archetypes**. They are not extracts from any real issuer. Paste figures from a 10-K or DEF 14A when you want a live case.

## Quick start

```bash
npm install
npm run dev
```

Then open `http://127.0.0.1:5173`.

Double-click launchers:

- macOS: `start.command`
- Linux: `start.sh`
- Windows: `start.bat`

Production build:

```bash
npm run build
npm run preview
```

## What you get

1. **Corporate Governance Spiderweb** — 71 nodes and 173 typed edges across six layers: C-suite overhead, 34 CEO duties, failure modes, replacement software, legal hooks, and consumer/shareholder outcomes.
2. **Make Redundant simulation** — toggle duties or C-suite roles, sever capture edges, light replacement modules, and watch live counters for redundancy, overhead freed, consumer price relief, shareholder FCF lift, and decision latency saved.
3. **Governance sandbox** — drag and pin nodes, double-click to automate a duty, trace paths, run illustrative shock replays, tune company HUD sliders, take the guided tour, save snapshots, share URL state, and add custom duties.
4. **Redundancy matrix** — compare every duty across Startup, Mid-Market, and S&P 500 tiers; sort by redundancy, consumer impact, or shareholder impact.
5. **Workbench + CLI** — capital allocator with an uncertainty haircut and innovation sleeve, savings simulator with market structure, charter mechanisms, and an incentive contrast (naive cost-plus, exogenous yardstick, tapered shared-savings), Rule 14a-8 proxy forge, decision router, M&A red-flag scorer, ledger, pay-cap, filing paste, org waterfall, shareholder vote, mandate kernel, pay fairness, worker safeguards, a circulating-capital stress test, an integer-cent institutional ledger with a hash-chained approval log, and a Solow-Swan macro comparison of rebate, golden-rule, and status-quo regimes.
6. **Transition blueprint** — Markdown, HTML, and JSON packets for the current sandbox: 30/60/90/180-day sequence, lit software, draft proposals, and fiduciary guardrails.

Double-click `start.sh`, `start.command`, or `start.bat`. The launcher installs dependencies when `node_modules` is missing, picks the next free port if 5173 is busy, and opens the browser.

## Architecture

```
                 ┌─────────────────────────────┐
                 │  React + Vite workbench     │
                 │  spiderweb · matrix · tools │
                 └──────────────┬──────────────┘
                                │
          ┌─────────────────────┼─────────────────────┐
          ▼                     ▼                     ▼
   graph dataset          simulation            TypeScript engines
   6 layers               counters/paths        allocator, savings,
   typed edges            capture sever         proxy, router, M&A
                                │
                                ▼
                           CLI (npm run cli)
```

## CLI examples

```bash
npm run cli -- help
npm run cli -- capital-allocator --preset illustrative-sp500-retailer
npm run cli -- savings-simulator --preset illustrative-midmarket-manufacturer --json
npm run cli -- proxy-forge --template independent-chair --markdown
npm run cli -- decision-router --preset exception-week
npm run cli -- ma-scorer --preset empire-adjacent-banner --markdown
npm run cli -- graph-integrity --json
npm run cli -- ledger demo --json
npm run cli -- ledger stress-test --seed 4311 --trials 100
npm run cli -- macro --firms 100 --alpha 0.30 --markdown
npm run cli -- savings-simulator --mechanism tapered-shared-savings --theta 0.70
npm run cli -- proxy-forge --template yardstick-shared-savings --markdown
```

## Tests

```bash
npm test
npm run typecheck
npm run build
```

## Documentation

- [Redundancy matrix](docs/REDUNDANCY-MATRIX.md)
- [Legal and governance playbook](docs/LEGAL-GOVERNANCE-PLAYBOOK.md) — educational reference, not legal advice
- [Consumer and shareholder model](docs/CONSUMER-SHAREHOLDER-MODEL.md)
- [Architecture](docs/ARCHITECTURE.md)

## License

MIT. See [LICENSE](LICENSE).
