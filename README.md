# CEO-Zero

What would change if a company reassigned an executive duty? This interactive model lets you change a duty, trace its dependencies and inspect the assumptions behind the projected costs, prices and decision times.

**All presets describe fictional companies.** Checking a box assumes the duty can be reassigned. The model supplies no evidence that a replacement works in practice, that the company saves the projected amount or that customers receive the savings.

## Try a scenario

~~~sh
npm install
npm run dev
~~~

Open [the local workbench](http://127.0.0.1:5173). The launchers `start.sh`, `start.command` and `start.bat` can also install dependencies, select a free port and open a browser.

Choose one company size. Toggle one duty and inspect the [graph calculations](src/graph/simulation.ts). The model assigns a process cost per duty by company size. Two duties can therefore show the same overhead reduction even when their actual costs would differ.

In the separate [savings simulator](src/engines/savings-simulator.ts), choose the charter-mandated split with no additional mechanism and vary the share allocated to customers. At zero pass-through the model allocates no price relief from that pool. See the [equations and assumptions](docs/CONSUMER-SHAREHOLDER-MODEL.md).

## Command line and checks

~~~sh
npm run cli -- help
npm run cli -- graph-integrity --json
npm run cli -- savings-simulator --preset illustrative-midmarket-manufacturer --json
npm test
npm run typecheck
npm run build
npm run preview
~~~

The [CLI](src/cli/index.ts) also covers capital allocation, voting and ledger examples. Tests check software behaviour. Evaluating a real change would require measured transition costs, service quality and outcomes against a comparable baseline.

[Duty matrix](docs/REDUNDANCY-MATRIX.md) · [Architecture](docs/ARCHITECTURE.md) · [Governance notes](docs/LEGAL-GOVERNANCE-PLAYBOOK.md) · [MIT licence](LICENSE)

The governance notes and generated proposals are educational examples. Seek qualified advice before using them in a filing.
