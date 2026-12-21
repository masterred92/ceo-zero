import type { HudTuning } from "../graph/url-state";
import { formatUsd } from "../engines/math";

interface HudBarProps {
  hud: HudTuning;
  open: boolean;
  onToggle: () => void;
  onChange: (hud: HudTuning) => void;
}

export function HudBar({ hud, open, onToggle, onChange }: HudBarProps) {
  return (
    <div className="hud">
      <button className="ghost" onClick={onToggle}>
        {open ? "Hide company HUD" : "Build your company"}
      </button>
      {open && (
        <div className="hud-grid">
          <label>
            Annual revenue {formatUsd(hud.revenueUsd)}
            <input
              type="range"
              min={5_000_000}
              max={80_000_000_000}
              step={1_000_000}
              value={hud.revenueUsd}
              onChange={(event) => onChange({ ...hud, revenueUsd: Number(event.target.value) })}
            />
          </label>
          <label>
            Executive overhead pool {formatUsd(hud.overheadPoolUsd)}
            <input
              type="range"
              min={500_000}
              max={120_000_000}
              step={250_000}
              value={hud.overheadPoolUsd}
              onChange={(event) => onChange({ ...hud, overheadPoolUsd: Number(event.target.value) })}
            />
          </label>
          <label>
            Board capture intensity {Math.round(hud.captureIntensity * 100)}%
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={hud.captureIntensity}
              onChange={(event) => onChange({ ...hud, captureIntensity: Number(event.target.value) })}
            />
          </label>
          <label>
            Consumer vs shareholder split {Math.round(hud.consumerSplit * 100)}% consumer
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={hud.consumerSplit}
              onChange={(event) => onChange({ ...hud, consumerSplit: Number(event.target.value) })}
            />
          </label>
          <p className="muted small">
            Sliders are illustrative sandbox controls. They are not figures from any named real company.
          </p>
        </div>
      )}
    </div>
  );
}
