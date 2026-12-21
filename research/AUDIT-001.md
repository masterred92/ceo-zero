# Independent architecture and implementation audit — 2026-12-21

Scope: our pre-audit branch e6b424ea1d2cf0523e4544d3a01642b0aa7a27a2; other implementation main b9249717d34adaed10a2ce7e11f01bf7da7dc088, merged from cursor/ceo-zero-governance-suite-4ebd. User refers to Grok; git history identifies a Cursor branch, not independent proof of model authorship. No other branch modified. Audit is a bounded engineering review, not a formal certification or exhaustive code/security audit.

## Independent self-audit
| Finding | Severity | Disposition |
|---|---|---|
| Greedy portfolio selection had demonstrated 32.5% development-case regret frequency | high | Operational bounded exact selector, independently compared to oracle across all 200 development cases; larger portfolios review-only |
| Decision record trusted caller-supplied eligibility; no consistent residual-cycle calculation | high | Recompute from cycle; reject repeated/unknown decisions; residual cash and budget checked. Browser itself remains untrusted |
| No durable institutional state, independent approval, objection or amendment | high | SQLite institutional sandbox with replay, role separation, policy/revision binding, concurrent-version check, objections, approvals, board quorum, outcome record |
| No genuine operating financial model | high | Balanced journal, exact cents, recurring expenses, liabilities, unpaid-obligation distress, paired 12-month benchmark |
| Unknown/malformed input, invalid dates and sparse arrays | high | Bounded schema checks; adversarial regressions. Not a comprehensive parser/security certification |
| Wages and company floor inconsistent, cumulative comparison horizon biased | medium | Company and role floors applied; annualized growth and labour-share change. Denominator and source assumptions documented |
| Tiny-group flag disclosure and export free-form fields | medium | Suppress counts for sparse cohorts; allowlist scenario summary; notes/titles still sensitive; formal privacy framework needed |
| No transparent accounting for executive savings or costs | high | Replacement/transition costs deducted, reserve shortfalls addressed, integer-cent allocation across five stakeholders, residual retained |
| No explicit duty ownership/coverage | medium | 30 duty registry, implementation reference and human-reserved class; no unvalidated automation scores |
| UI not end-to-end verified | medium | Syntax and module tests pass; runtime Chromium unavailable; separate institutional CLI verified, browser integration still pending |

## Other implementation review
README, architecture, redundancy matrix, consumer/shareholder model, graph counters, capital allocation, routing, ledger synthesizer, pay cap, savings, shock simulator, and engine tests reviewed. Four commits on main including pull request merge; no attempt to attribute work to a specific model beyond user context. The suite is more extensive in visualization and domain decomposition than our initial browser prototype. Useful ideas: modular responsibility catalog, RACI, NPV, capital prerequisites, CLI, explicit scenario archetypes, governance fail modes and shock narratives. It does not demonstrate an autonomous enterprise.

Reproduced directly from the pinned TypeScript source (isolated temporary copies; Node type stripping, local extension adjustment only):
- Router: an unknown-category amount of -$100 and two requests of $20,000 all return auto_approve. There is no shared spend cap or risk/rights qualification within the function.
- Savings simulator: forcing a one-unit, $1 selling-price case clamps price to zero but reports $67,564,200 in direct savings; pool and realized credit are inconsistent.
- Pay-cap: negative CEO compensation passes withinCap. Nonfinite inputs also lack systematic validation.
Static findings:
- Capital allocator ranks by score, partially funds a project without an explicit divisible-project assumption, and maintenance is not reserved ahead of ranking. Mandatory work can be deferred.
- Graph simulation counts modeled redundancies, assumes dollar amounts and adds fixed decision-drag/latency effects; full replacement toggles even reserved duties. Those are scenario assumptions, not measured effects.
- Shock replay has hardcoded legacy/automated metrics, explicitly labeled illustrative. Good for teaching, not a fair A/B experiment. Both implementations need externally authored scenarios.
- Savings model distributes freed capital to consumers and owners, excluding worker/community shares and replacement costs. The model does label archetypes illustrative.
- Legal playbooks and proxy drafts are educational; do not treat legal eligibility or filing validity as verified.
- No durable authorization or double-entry transaction lifecycle established in reviewed core. Ledger synthesizer summarizes reported results rather than maintaining books.
- Full application build and competitor test suite were not executed; dependencies not locally installed and registry not available under restricted network. No UI comparison or claims of superiority.

## Implemented changes
See v0.5 README and tests. New architecture intentionally separates a policy sandbox, durable institutional event workflow, and financial research model. Do not combine score units, entity/cash amounts, or synthetic benchmarks into a claimed performance number. No live funds, payroll, employment or corporate authority.
 
## Next unresolved high-priority work
1. Authenticated actors, revocation, secure permission scopes, external ledger checkpoints and backups, transaction/outcome idempotency across integrations.
2. Wire browser to local authenticated API and persisted events; accessible end-to-end tests, create/recover institutional decision packet, explicit nondelegated review/appeal workflow.
3. Independent action classifier, verified evidence, time-bounded signatures, source provenance and immutable policy approvals; current labels and fixture roles can be lied about.
4. Genuine digital twin with receivables, inventory, demand elasticity, productivity, capital/depreciation, taxes/debt, community counterfactuals and multiple interacting firms.
5. Independent holdout evaluator, comparison against human decisions, calibration, adverse selection, stress and sensitivity analysis, audit of all proxy assumptions, measured welfare and economic outcomes.
6. Real-source compensation benchmarking, independently reviewed cohort definitions, formal privacy safeguards and lawful independent worker governance.
7. Model-agnostic agent integrations with narrow read-only access first. No direct execution credentials; qualified oversight and deployment review.
