import { useState } from "react";

const MODULES = [
  ["sw-capital-allocator", "Capital Allocator"],
  ["sw-kpi-router", "KPI Router"],
  ["sw-pricing-sim", "Savings Simulator"],
  ["sw-proxy-forge", "Proxy Forge"],
  ["sw-ma-scorer", "M&A Scorer"],
  ["sw-ledger", "Ledger"],
  ["sw-raci", "RACI"],
  ["sw-audit-pay", "Pay Cap"],
] as const;

interface CustomDutyModalProps {
  onClose: () => void;
  onAdd: (label: string, replacementModuleId: string, redundancyScore: number) => void;
}

export function CustomDutyModal({ onClose, onAdd }: CustomDutyModalProps) {
  const [label, setLabel] = useState("");
  const [moduleId, setModuleId] = useState("sw-kpi-router");
  const [score, setScore] = useState(75);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal stack" onClick={(event) => event.stopPropagation()}>
        <h3>Add custom duty</h3>
        <p className="muted small">The new duty joins the live spiderweb, counters, and replacement simulation.</p>
        <label className="field">
          <span>Duty name</span>
          <input value={label} onChange={(event) => setLabel(event.target.value)} />
        </label>
        <label className="field">
          <span>Replacement module</span>
          <select value={moduleId} onChange={(event) => setModuleId(event.target.value)}>
            {MODULES.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Redundancy score {score}</span>
          <input type="range" min={0} max={100} value={score} onChange={(event) => setScore(Number(event.target.value))} />
        </label>
        <div className="row">
          <button
            className="primary"
            onClick={() => {
              if (!label.trim()) return;
              onAdd(label.trim(), moduleId, score);
            }}
          >
            Add to spiderweb
          </button>
          <button className="ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
