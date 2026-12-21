import { useMemo, useState } from "react";
import { ILLUSTRATIVE_ECONOMY, simulateMacro, type MacroRegimeResult } from "../engines/macro-simulator";

const COLORS: Record<string, string> = {
  "full-rebate": "#4fd2ff",
  "golden-rule": "#3dffb0",
  "status-quo-rent": "#ffb020",
};

function TrajectoryChart({ regimes }: { regimes: MacroRegimeResult[] }) {
  const width = 640;
  const height = 260;
  const pad = 36;
  const series = regimes.map((regime) => ({
    id: regime.id,
    label: regime.label,
    color: COLORS[regime.id] ?? "#e8eef6",
    points: regime.path.map((point) => point.consumptionPerWorker),
  }));
  const values = series.flatMap((item) => item.points);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const count = series[0]?.points.length ?? 1;
  const x = (index: number) => pad + (index / Math.max(1, count - 1)) * (width - pad * 2);
  const y = (value: number) => height - pad - ((value - min) / span) * (height - pad * 2);

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Consumption per worker over 25 years">
      <title>Consumption per worker over 25 years</title>
      <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#2b3b4d" />
      <line x1={pad} y1={pad} x2={pad} y2={height - pad} stroke="#2b3b4d" />
      {series.map((item) => (
        <polyline
          key={item.id}
          fill="none"
          stroke={item.color}
          strokeWidth="2"
          points={item.points.map((value, index) => `${x(index)},${y(value)}`).join(" ")}
        />
      ))}
    </svg>
  );
}

export function MacroPanel() {
  const [firms, setFirms] = useState(ILLUSTRATIVE_ECONOMY.firmCount);
  const [alpha, setAlpha] = useState(ILLUSTRATIVE_ECONOMY.alpha);
  const [mpc, setMpc] = useState(ILLUSTRATIVE_ECONOMY.consumerMpc);
  const [retained, setRetained] = useState(ILLUSTRATIVE_ECONOMY.retainedInvestmentShare);
  const [friction, setFriction] = useState(ILLUSTRATIVE_ECONOMY.transitionFriction);

  const result = useMemo(() => {
    try {
      return simulateMacro({
        ...ILLUSTRATIVE_ECONOMY,
        firmCount: firms,
        alpha,
        consumerMpc: mpc,
        retainedInvestmentShare: retained,
        transitionFriction: friction,
      });
    } catch {
      return null;
    }
  }, [firms, alpha, mpc, retained, friction]);

  const error = useMemo(() => {
    try {
      simulateMacro({
        ...ILLUSTRATIVE_ECONOMY,
        firmCount: firms,
        alpha,
        consumerMpc: mpc,
        retainedInvestmentShare: retained,
        transitionFriction: friction,
      });
      return "";
    } catch (cause) {
      return cause instanceof Error ? cause.message : "The macro model could not run.";
    }
  }, [firms, alpha, mpc, retained, friction]);

  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Macro and golden rule</h3>
        <div className="banner">Illustrative synthetic economy. Not a calibration to any country or named firm.</div>
        <label className="field">
          <span>Adopting firms: {firms}</span>
          <input type="range" min={1} max={500} step={1} value={firms} onChange={(event) => setFirms(Number(event.target.value))} />
        </label>
        <label className="field">
          <span>Capital share alpha: {alpha.toFixed(2)}</span>
          <input type="range" min={0.2} max={0.45} step={0.01} value={alpha} onChange={(event) => setAlpha(Number(event.target.value))} />
        </label>
        <label className="field">
          <span>Consumer MPC: {mpc.toFixed(2)}</span>
          <input type="range" min={0} max={1} step={0.01} value={mpc} onChange={(event) => setMpc(Number(event.target.value))} />
        </label>
        <label className="field">
          <span>Retained investment share s: {retained.toFixed(2)}</span>
          <input type="range" min={0} max={1} step={0.01} value={retained} onChange={(event) => setRetained(Number(event.target.value))} />
        </label>
        <label className="field">
          <span>Transition friction: {friction.toFixed(2)}</span>
          <input type="range" min={0} max={1} step={0.01} value={friction} onChange={(event) => setFriction(Number(event.target.value))} />
        </label>
        {result && (
          <p className="small">
            Golden-rule savings rate is alpha = {result.goldenRuleSavingsRate.toFixed(2)}. Operator steady consumption {result.operatorSteadyConsumption}. Golden-rule steady consumption {result.goldenSteadyConsumption}.
          </p>
        )}
        {error && <p className="error small">{error}</p>}
      </div>
      <div className="stack">
        {result && (
          <>
            <div className="card">
              <h3>Consumption per worker</h3>
              <p className="small muted">Consumption per worker, year 0 through year 25.</p>
              <TrajectoryChart regimes={result.regimes} />
              <div className="row">
                {result.regimes.map((regime) => (
                  <span className="small" key={regime.id} style={{ color: COLORS[regime.id] }}>{regime.label}</span>
                ))}
              </div>
            </div>
            <div className="card table-scroll">
              <h3>1 / 5 / 10 / 25 year comparison</h3>
              <table className="matrix">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>Regime</th>
                    <th>k</th>
                    <th>c</th>
                    <th>w</th>
                    <th>Demand impulse</th>
                    <th>Net circulating</th>
                    <th>Displaced income</th>
                  </tr>
                </thead>
                <tbody>
                  {result.regimes.flatMap((regime) =>
                    regime.snapshots.map((snapshot) => (
                      <tr key={`${regime.id}-${snapshot.year}`}>
                        <td>{snapshot.year}</td>
                        <td>{regime.label}</td>
                        <td>{snapshot.capitalPerWorker}</td>
                        <td>{snapshot.consumptionPerWorker}</td>
                        <td>{snapshot.realWage}</td>
                        <td>{snapshot.dollars.demandImpulseUsd.toLocaleString()}</td>
                        <td>{snapshot.dollars.netCirculatingLiftUsd.toLocaleString()}</td>
                        <td>{snapshot.dollars.displacedIncomeUsd.toLocaleString()}</td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
            <div className="compare-3">
              {result.regimes.map((regime) => (
                <div className="card" key={regime.id}>
                  <h3>{regime.label}</h3>
                  <p className="small">Savings rate {regime.savingsRate}</p>
                  <p className="small">Steady k* {regime.steadyState.capitalPerWorker}</p>
                  <p className="small">Steady c* {regime.steadyState.consumptionPerWorker}</p>
                  <p className="small">Steady w* {regime.steadyState.realWage}</p>
                  {regime.notes.map((note) => (
                    <p className="small muted" key={note}>{note}</p>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
