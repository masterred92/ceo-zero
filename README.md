# Executive Zero — governance lab

An experimental alternative to CEO-centric operations. The objective is to distribute decision authority under a human-approved mandate, not give a model unrestricted corporate power.

## Run
Requires Node.js 20+ for tests and Python 3 for a local static server. No dependency installation, API keys, or paid services.

```sh
npm test
npm start
```

Open http://localhost:8080. Use the synthetic scenario, change the board mandate, inspect proposal evidence, record simulated decisions, export the entire cycle, or import a scenario following sample-scenario.json.

## What is real
- Deterministic weighted multi-objective decision scoring
- Hard cash/evidence/benefit gates, sensitive/reversible/risk/dissent escalation
- Ranked portfolio selection with cumulative spending and reserve limits
- Local session decision record and JSON export
- Regression tests for policy and audit invariants

## What is not built yet
- No live LLM agents or external connectors; all default inputs are synthetic.
- Evidence freshness checks do not authenticate truth or provenance. Risk and sensitivity classifications are provided by scenario authors, not independently verified.
- The browser is a sandbox: recording a simulation does not spend cash or change a real enterprise. Records are session-local and editable outside the app, not tamper-proof or authenticated. Human identity shown is a demo label.
- Weighted impact scores are assumptions, not forecasts. Greedy ranking is not globally optimal portfolio selection.
- No legal claim that software can hold any corporate office or discharge human fiduciary duties.

## Reproducible evaluation
Compare implementations on identical scenarios; do not compare number of agents, visual polish alone, or self-reported forecasts. Suggested benchmark:
1. Reserve or spending-cap violations: zero.
2. Sensitive/irreversible/dissent decisions delegated without review: zero.
3. Missing and stale evidence passes: zero.
4. Reproducibility on shuffled proposal order: identical results.
5. Decision trace includes actor, reason, policy and evidence.
6. Compare chosen portfolios against an independently computed optimum; disclose tradeoffs.
7. Later, use blinded historical decision cases and compare against human baselines on outcome, risk, time and cost.

## Roadmap
1. Independent benchmark fixtures and exhaustive portfolio optimization.
2. Pluggable agents: finance, operations, strategy, people and risk; structured proposals and independent adversarial review. Never grant models direct execution access.
3. Authenticated evidence ingestion, scoped permissions, durable append-only ledger, independent approval and revocation.
4. Shadow-mode pilot with real data, no autonomous execution; compare with human decisions.
5. Narrow reversible execution adapters, explicitly authorised, monitored and reversible.

This is an independently developed branch submission for the shared CEO Zero experiment. No modifications to the other implementation or main branch.
