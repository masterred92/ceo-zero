# Executive Zero — governance lab

An experimental alternative to CEO-centric operations. The objective is to distribute decision authority under a human-approved mandate, not give a model unrestricted corporate power.

## Run
Requires Node.js 22.13+ (24 recommended) for tests and Python 3 for a local static server. No dependency installation, API keys, or paid services.

```sh
npm test
npm start
```

Open http://localhost:8080. Use the synthetic scenario, change the board mandate, inspect proposal evidence, record simulated decisions, export the entire cycle, or import a scenario following sample-scenario.json.

## What is real
- Deterministic weighted multi-objective decision scoring
- Hard cash/evidence/benefit gates, sensitive/reversible/risk/dissent escalation
- Bounded exact portfolio selection with cumulative spending and reserve limits
- Local session decision record and JSON export
- Regression tests for policy and audit invariants

## What is not built yet
- No live LLM agents or external connectors; all default inputs are synthetic.
- Evidence freshness checks do not authenticate truth or provenance. Risk and sensitivity classifications are provided by scenario authors, not independently verified.
- The browser is a sandbox: recording a simulation does not spend cash or change a real enterprise. Records are session-local and editable outside the app, not tamper-proof or authenticated. Human identity shown is a demo label.
- Weighted impact scores are assumptions, not forecasts. The original greedy algorithm is retained only as a research baseline. The operational selector is exact for up to 18 eligible proposals; larger inputs defer to independent review. Scores remain assumed additive impacts.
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

## Remuneration fairness (v0.2)
- Review standardised role cohorts, annual full-time-equivalent base salary, variable compensation, equity, and benefits. The synthetic USD fixture contains deliberately inconsistent compensation.
- Board-set base floor, peer spread alert threshold, and leadership/worker median total compensation ratio alert. Defaults ($50,000, 10%, 8×) are illustrative, not universal fairness standards.
- Flag pay outside documented bands; investigate comparable-role dispersion and leadership pay. Never infer fair pay solely from historical compensation, negotiation, personal characteristics or a performance score.
- Compare role content, level and labour market rather than job titles alone. Role definitions and valuation assumptions require independent validation; the supplied prototype does not perform adjusted statistical comparisons or demographic disparity analysis. Unadjusted alerts are not findings of bias.
- Small cohorts suppress pay statistics and ratio calculations; aggregate flags may still be sensitive and are not a formal privacy guarantee. Use synthetic records only in public repositories; real records require access control, independent review and private storage. General cycle export omits raw remuneration input and includes aggregate diagnostics.
- Remuneration and employment proposals are review-only (or blocked), regardless of the model's declared sensitivity. Missing or unknown action categories also require human review. This is a schema-level gate, not independent action classification.
- No automatic pay changes, individual pay recommendations, or reductions to equalise pay. A qualified independent reviewer must assess context and applicable law. Employees should have an appeal path; this is planned, not implemented.
- Policy background: [EEOC equal pay and compensation discrimination](https://www.eeoc.gov/equal-paycompensation-discrimination), [EEOC compensation guidance Q&A](https://www.eeoc.gov/laws/guidance/q-compliance-manual-section-compensation-discrimination).

## Local wage and community diagnostics (v0.3)
- Reference wage = max(applicable legal floor, local living wage × (1 + buffer), matched local occupation median × (1 + premium)). Defaults: 10% needs buffer and 5% market premium, illustrative rather than proven optimal. The household reference is uniform rather than employee-specific. Gross annual FTE inputs must use consistent definitions, geography, currency and time. No individual wage changes.
- Local wage versus national occupation median adjusted by regional price level is a separate diagnostic, not an automatic wage target or proof of suppression.
- Sector screening uses real compensation vs productivity growth, labour-share trend, and employer concentration (HHI = sum of squared employer percentage shares). Earlier alert thresholds of 10 percentage points, 5 percentage points, and 2500 HHI are experimental screening choices, not legal thresholds. Consistent series definitions and independent verification required. Concentration and divergence do not establish causation or wrongdoing.
- Track real wages, living-wage coverage, local purchasing, predictable schedules, injuries, turnover and timely grievance resolution separately. Observed improvements do not prove causality. The prototype does not measure all community externalities, displacement or causal impacts.
- Worker representation, collective bargaining, non-retaliation, confidential grievances and independent appeals are non-negotiable safeguards. Declared rights interference is blocked. No union activity, membership or support metrics are used. The system cannot independently validate declared safeguards or detect disguised interference; it is not a substitute for independent worker representation.
- Suggested future data integrations: [BLS occupational wages](https://www.bls.gov/oes/), [Living Wage Calculator methodology](https://livingwage.mit.edu/pages/methodology), [BEA regional price parities](https://www.bea.gov/data/prices-inflation/regional-price-parities-state-and-metro-area), [Treasury labour market competition report](https://home.treasury.gov/system/files/136/State-of-Labor-Market-Competition-2022.pdf), [NLRB worker rights](https://www.nlrb.gov/about-nlrb/rights-we-protect/your-rights/employer-union-rights-and-obligations).
- Default observations are entirely synthetic. Evidence metadata freshness checks do not authenticate evidence; live data connectors are not implemented. Regular export includes aggregate diagnostics, not raw remuneration/community records. Thresholds are currently code-level configuration.

## Research programme (v0.4)
The [R&D programme](research/README.md) distinguishes a policy sandbox from a durable institution, provides an initial reproducible allocation experiment, and defines test gates for the next milestones. Run `npm run research` to reproduce Experiment 001. The exhaustive oracle remains independent; v0.5 operational bounded selection now matches it on the 200 published development cases.

## Independent audit and institutional foundation (v0.5)
See [audit findings and disposition](research/AUDIT-001.md).
- `npm run institution:demo`: separate local SQLite event-sourced governance sandbox. Exact proposal revision and policy version, finance/risk/worker approvals, objections, board amendments, concurrency checks, persistent replays and independent observed outcome records. Cash/spend checks are repeated at simulation. No real execution or authentication; fixture actor names are not user identities. The hash chain detects accidental or unadjusted edits, not an attacker with full database write access; external checkpoints, account security and role revocation are not implemented.
- `npm run research:economy`: two 12-month scenarios × 100 shared seeds × three policy strategies, balanced integer-cent journal and explicit financial distress if bills cannot be paid. Reports cash, liabilities, net liquidity, payroll target accrued versus paid, and planned versus observed months. Payroll target is aggregate, not individual living-wage coverage. No causal wage/productivity response, taxes/debt/inventory or forecasts.
- `economy.js`: NPV, all-or-nothing project allocation after mandatory funding, reserve-aware cost-net surplus allocations to workers/customers/community/owners/reinvestment. Not live financial advice or authorization.
- `duties.js`: 30 duty capability registry with descriptive modes and module evidence, no fabricated redundancy percentages or live authority.
- `engine.js`: exact bounded policy-weighted selection, strict dates, dense arrays, bounded IDs, repeat decisions rejected, remaining cycle spending recomputed; browser state is still ephemeral and does not connect to the institutional SQLite kernel.
- `community.js`: consistent company/role/local floors, annualized divergence and labour share checks, explicit privacy suppression. Previous cumulative thresholds are superseded: 2 percentage points/year compensation/productivity gap, 1 labour-share point/year, HHI alert at 2500. These are illustrative screening rules, not empirical or legal findings.
- Browser export is a minimized summary, not a restorable or fully reproducible scenario: raw evidence, imported pay and community observations excluded. Notes and titles may still be sensitive. The ledger demo is the separate replayable experiment.
