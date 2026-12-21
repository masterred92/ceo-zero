# Architecture

CEO-Zero is a local-first TypeScript monorepo-style app: one Vite React client, one shared engine library, and one CLI.

## Graph model

`src/data/nodes.ts` and `src/data/edges.ts` define a directed multiset of governance facts.

Layers:

1. C-suite and executive overhead
2. Decomposed CEO duties
3. Governance failure modes and rent-seeking traps
4. Open-source replacement software
5. Legal and governance hooks
6. Consumer and shareholder outcomes

Each node carries tier profiles for S&P 500, mid-market, and startup: applicability, redundancy score, overhead, and visual weight. Edges are typed (`owns`, `replaces`, `enables`, `captures`, `mitigates`, `produces`, `distorts`, `adopts`, `reports`). Capture edges are marked so the simulator can sever them.

`src/graph/integrity.ts` rejects dangling edges, duplicate ids, invalid scores, and missing layers.

## Layout and interaction

`src/graph/layout.ts` seeds force, concentric radial, and layered-flow positions. Force mode continues a lightweight repulsion/attraction step in the browser. The spiderweb supports pan, zoom, fit-to-screen, search jump, hover dimming, path tracing, minimap, pulse particles on active replacement paths, drag-and-pin, double-click replacement, edge tooltips, zoom-dependent labels, shock highlighting, and SVG/JSON export.

Sandbox state is encoded in the URL hash. Custom duties are injected into the live graph. The shock simulator builds illustrative step replays that highlight the same nodes the canvas uses.

## Simulation

`src/graph/simulation.ts` computes:

- redundancy percentage from duty scores and weights
- annual executive overhead freed from replaced C-suite nodes
- consumer price relief and shareholder FCF lift from the HUD consumer split (default 55/45, and a 0% split is preserved)
- decision latency days saved
- severed capture-edge count

Presets automate routine approvals, attack board capture, or enter full CEO-Zero mode.

## Engines

All engines in `src/engines/` are deterministic and side-effect free:

| Engine | Role |
| --- | --- |
| `capital-allocator` | NPV, ROIC vs WACC, payback, base-rate haircuts, empire penalties |
| `savings-simulator` | Overhead replacement and consumer/owner split |
| `proxy-forge` | Rule 14a-8 drafts with a 500-word check |
| `decision-router` | KPI z-scores, spend thresholds, RACI-as-code |
| `ma-scorer` | Go / Pause / Reject governance memo |
| `ledger-synthesizer` | GAAP-first earnings narrative |
| `audit-pay-cap` | Pay ratio, clawback, chair, and interlock rules |
| `institutional-ledger` | Integer-cent double-entry books, penny-conserving savings split, seeded liquidity stress, and a hash-chained approval log |
| `macro-simulator` | Illustrative Solow-Swan paths for full rebates, the golden-rule split, and status-quo executive rent |
| `incentive-pricing` | Naive cost-plus, exogenous yardstick, and tapered shared-savings retention |

The workbench and CLI call the same functions. The institutional ledger uses `BigInt` cents and a synchronous SHA-256 so the same module runs in the browser and in Node.

## UI

- `Spiderweb` renders the graph
- `Inspector` shows duty anatomy and opens the matching live tool
- `MatrixView` is the board-capture heatmap and redundancy matrix
- `Workbench` hosts interactive tools with charts, scenario pins, JSON/CSV paste, and downloads

## CLI

`src/cli/index.ts` exposes `runCli` for tests and process entry. Commands support `--json` and `--markdown`.

## Testing

Vitest covers engines, graph integrity, simulation, matrix sorting, CSV parsing, CLI end-to-end output, path finding, URL state, custom duties, HUD counters, and shock replays.
