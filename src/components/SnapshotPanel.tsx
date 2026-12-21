import type { SimulationCounters } from "../types";
import { formatUsd } from "../engines/math";

export interface Snapshot {
  id: string;
  name: string;
  replaced: string[];
  counters: SimulationCounters;
}

interface SnapshotPanelProps {
  snapshots: Snapshot[];
  leftId: string | null;
  rightId: string | null;
  onSave: (name: string) => void;
  onSelectLeft: (id: string) => void;
  onSelectRight: (id: string) => void;
  onShare: () => void;
  onRestore: (id: string) => void;
  shareNote?: string;
}

export function SnapshotPanel({
  snapshots,
  leftId,
  rightId,
  onSave,
  onSelectLeft,
  onSelectRight,
  onShare,
  onRestore,
  shareNote,
}: SnapshotPanelProps) {
  const left = snapshots.find((item) => item.id === leftId) ?? null;
  const right = snapshots.find((item) => item.id === rightId) ?? null;
  return (
    <div className="stack">
      <h3>Snapshots</h3>
      <div className="row">
        <button className="ghost" onClick={() => onSave("Partial Automation")}>
          Save partial
        </button>
        <button className="ghost" onClick={() => onSave("Full CEO-Zero")}>
          Save current
        </button>
        <button className="primary" onClick={onShare}>
          Copy share URL
        </button>
      </div>
      {shareNote && <p className="muted small">{shareNote}</p>}
      {snapshots.length > 0 && (
        <div className="row">
          <select value={leftId ?? ""} onChange={(event) => onSelectLeft(event.target.value)}>
            <option value="">Left snapshot</option>
            {snapshots.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <select value={rightId ?? ""} onChange={(event) => onSelectRight(event.target.value)}>
            <option value="">Right snapshot</option>
            {snapshots.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {left && right && (
        <div className="compare">
          <div className="card">
            <h3>{left.name}</h3>
            <p>{left.counters.redundancyPct.toFixed(1)}% redundant</p>
            <p>{formatUsd(left.counters.annualOverheadFreedUsd)} overhead</p>
          </div>
          <div className="card">
            <h3>{right.name}</h3>
            <p>{right.counters.redundancyPct.toFixed(1)}% redundant</p>
            <p>{formatUsd(right.counters.annualOverheadFreedUsd)} overhead</p>
            <p className="small">
              Delta redundancy {(right.counters.redundancyPct - left.counters.redundancyPct).toFixed(1)} pts · overhead{" "}
              {formatUsd(right.counters.annualOverheadFreedUsd - left.counters.annualOverheadFreedUsd)} · consumer{" "}
              {formatUsd(right.counters.consumerPriceSavingsUsd - left.counters.consumerPriceSavingsUsd)} · FCF{" "}
              {formatUsd(right.counters.shareholderFcfLiftUsd - left.counters.shareholderFcfLiftUsd)} · latency{" "}
              {(right.counters.decisionLatencyDaysSaved - left.counters.decisionLatencyDaysSaved).toFixed(1)} days
            </p>
            <button className="ghost" onClick={() => onRestore(right.id)}>
              Restore right snapshot
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
