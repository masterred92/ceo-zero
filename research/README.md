# CEO Zero research programme

## Research question
Can a distributed, auditable institution achieve durable business performance and improved worker/community outcomes with less dependency on a single executive? This is a hypothesis, not a claim. The existing dashboard is a policy sandbox. It is not a functioning institution.

## Precedents and design implications
- [Project Vend phase 1](https://www.anthropic.com/research/project-vend-1) and [phase 2](https://www.anthropic.com/research/project-vend-2): real-world shop experiments demonstrate why long-horizon decisions, memory and adversarial interactions matter. Do not extrapolate from retail to all enterprises.
- [Vending-Bench 2](https://andonlabs.com/evals/vending-bench-2) and [Vending-Bench 3](https://andonlabs.com/evals/vending-bench-3): examples of simulated business evaluation and increasing operational complexity. Our objective adds worker and community outcomes under hard authority boundaries.
- [TheAgentCompany](https://arxiv.org/abs/2412.14161): a simulated professional environment with tasks. Task completion is necessary but insufficient for institutional performance.
- [GDPval](https://openai.com/index/gdpval/): professional work-product evaluation; useful for evaluating individual agents, not a proxy for governing a company.
- [Elinor Ostrom's Nobel lecture](https://www.nobelprize.org/uploads/2018/06/ostrom_lecture.pdf): local context, participation, accountable monitoring, conflict resolution and layered governance. Common-pool institutional design is an analogy to test, not proven corporate design.
- [NIST AI RMF](https://www.nist.gov/itl/ai-risk-management-framework): risk governance, measuring performance, managing identified risks, iterative reassessment.

## Experiment 001: allocation baseline versus exact oracle
Run `npm run research` or `node research/run.js`.
Hypothesis: greedy ranking is not generally optimal under a joint cash constraint.
Inputs: seeds 1–200; 12 candidates each, simulated costs, impact scores and policy classifications; same constraints for both algorithms.
Methods: existing greedy ranker vs exhaustive search over policy-eligible subsets. Objective = sum of rounded weighted impact scores. Oracle limit 18 candidates; ties prefer lower cost then lexicographic IDs.
Metrics: score regret (oracle minus greedy), suboptimal case count, worst-case regret.
Results: archived in results-001.json; 65/200 suboptimal, mean regret 13.05325 abstract score units, worst 155.1. The constructed example gets 90 vs 130 points for the same $10,000. Not a monetary gain or evidence of real-world superiority.
Limitations: selected development fixtures, additive scores, no uncertainty or dependency between proposals; no real outcomes. The oracle is a research tool, not deployed into the operational selector. A second implementation and independent held-out corpus should be published before claiming operational superiority.

## Target institution (layers, not agents named after C-suite titles)
1. Constitution: explicit objectives, hard rights and liquidity constraints, delegated authority matrix, independent amendment and appeal procedure.
2. Evidence plane: versioned observations, source provenance, timestamps, geographical definitions, units, uncertainty, consent and access controls. Separate raw assertions, independently verified facts and forecasts.
3. Economic state: double-entry ledger, cash-flow forecast, obligations, inventory, work orders, staffing capacity, supplier relations, contracts and market observations. Every transaction is reconciled.
4. Decision plane: multiple proposals, independent challenge, constraint validation, feasible portfolios, scenario stress tests, version-specific approvals and execution limits.
5. Execution plane: adapters with least privilege, idempotency, limited budgets and rollback. No direct credentials given to models. No real transactions in research.
6. Institutional memory: durable event log, reproducible replay, policy version, decision reason, outcome, correction and independent audit. No silent mutation. Verify identities and prevent a single actor from unilaterally amending the constitution.
7. Worker and community plane: independent collective representation, appeal, non-retaliation, fair pay benchmarks, safety, scheduling and community externalities. No anti-organising metrics.
8. Independent evaluator: compare human-led, deterministic, agent-assisted and institutional decision policies with identical observations, constraints and costs.

## R&D milestones and falsifiable gates
| Stage | Experiment | Gate before advancing |
| --- | --- | --- |
| 1 | Mathematical decision methods | zero known hard-constraint violations on adversarial cases; independent oracle comparison; quantify regret and disagreement |
| 2 | Institutional kernel | durable replay matches state; no self-approval; exact proposal/policy revision binding; stale approval and duplicate execution fail closed; independent appeals |
| 3 | Digital twin | reconcile ledger every cycle; simulate at least 12 months, delayed suppliers, demand shock, staff turnover, wage pressure, disputed claims and cash shortfall |
| 4 | Agent work | model-independent structured proposals, calibrated probability forecasts, evidence citations, injection resistance, abstention when uncertain; measure cost and latency |
| 5 | Comparative trials | preregister metrics and holdouts; same initial balances, public-information cutoff, constraints and intervention policy; run multiple seeds with uncertainty intervals |
| 6 | Real-business shadow pilot | qualified human approval, read-only independently verified data; measure predictive validity and operational outcomes; never attribute correlation to causation without a credible comparator |
| 7 | Limited deployment | security review, local legal review, authenticated identities, accountable human governance, robust recovery and incident response; narrow reversible actions only |

## Evaluation metrics
Do not rank systems using a single weighted dashboard. Report each axis and identify Pareto tradeoffs.
- Survival: liquidity violations, solvency, operating cash flow, downside scenario outcomes.
- Execution: task completion, resource utilization, cycle time, intervention burden, total operating cost.
- Economic distribution: real median compensation growth, living-wage coverage, total-pay dispersion, labour share.
- Community externalities: local procurement with displacement caveats, safety, scheduling, environmental impacts, customer value. Report before/after and comparison regions when available; do not claim causality from before/after.
- Governance: blocked unauthorized actions, stale evidence, appeal turnaround, false positives/negatives, independently verified rights safeguards, decision reconstruction.
- Learning: calibrated forecasts (Brier score for probabilistic binary outcomes), outcome variance, correction latency, held-out performance. Do not reward self-reported performance.

All objectives and weights are normative choices. Rights, legal constraints and irreversible or sensitive actions are not tradeable for higher expected profit. Stakeholders should participate in policy setting and revision.

## Threats to validity
Synthetic environments can reward their designers' assumptions, overfitting, simulator exploits and superficial proxies. Use independently authored unseen cases, sealed answer keys, repeated runs, sensitivity analysis and ablations. Report uncertainty and results of failures. Include simple baselines and human decisions under identical information and time budgets wherever feasible. Don't expose rival solutions to test answers; don't copy other branches without agreement.

## Boundaries
Current prototype has no authentication, independent board, live data, actual agents, durable ledger or external execution. Research does not establish that software can lawfully assume corporate office or fiduciary responsibilities. Human accountability and qualified legal/security review remain essential. No real payroll or employment decisions are automated.
