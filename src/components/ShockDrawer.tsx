import type { ShockId, ShockReplay } from "../engines/shock-simulator";
import { SHOCK_CATALOG } from "../engines/shock-simulator";
import { formatUsd } from "../engines/math";

interface ShockDrawerProps {
  open: boolean;
  replay: ShockReplay | null;
  stepIndex: number;
  playing: boolean;
  onToggle: () => void;
  onSelect: (id: ShockId) => void;
  onPlay: () => void;
  onPause: () => void;
  onStep: () => void;
  onReset: () => void;
}

export function ShockDrawer({
  open,
  replay,
  stepIndex,
  playing,
  onToggle,
  onSelect,
  onPlay,
  onPause,
  onStep,
  onReset,
}: ShockDrawerProps) {
  const step = replay?.steps[stepIndex];
  return (
    <div className="shock overlay">
      <div className="row">
        <button className={open ? "primary" : "ghost"} onClick={onToggle}>
          Shock simulator
        </button>
        {open &&
          SHOCK_CATALOG.map((item) => (
            <button key={item.id} className={replay?.id === item.id ? "chip active" : "chip"} onClick={() => onSelect(item.id)}>
              {item.title}
            </button>
          ))}
      </div>
      {open && replay && step && (
        <div className="shock-body">
          <p className="muted small">
            {replay.summary} Illustrative stress replay, not a forecast for any real issuer.
          </p>
          <div className="row">
            <button className="primary" onClick={playing ? onPause : onPlay}>
              {playing ? "Pause" : "Play"}
            </button>
            <button className="ghost" onClick={onStep}>
              Step
            </button>
            <button className="ghost" onClick={onReset}>
              Reset replay
            </button>
            <span className="muted small">
              Step {stepIndex + 1} / {replay.steps.length}: {step.title}
            </span>
          </div>
          <div className="compare">
            <div className="card">
              <h3>Legacy CEO-centric corp</h3>
              <p>Decision delay: {step.legacy.delayDays} days</p>
              <p>Defensive buybacks: {formatUsd(step.legacy.defensiveBuybacksUsd)}</p>
              <p>Consumer price pass-through: {step.legacy.consumerPricePassThroughPct}%</p>
              <p>Consulting spend: {formatUsd(step.legacy.consultingSpendUsd)}</p>
              <p>Golden parachute risk: {step.legacy.goldenParachuteRisk}</p>
              <p className="small">{step.legacy.narrative}</p>
            </div>
            <div className="card">
              <h3>CEO-Zero automated corp</h3>
              <p>Decision delay: {step.automated.delayDays} days</p>
              <p>Defensive buybacks: {formatUsd(step.automated.defensiveBuybacksUsd)}</p>
              <p>Consumer price pass-through: {step.automated.consumerPricePassThroughPct}%</p>
              <p>Consulting spend: {formatUsd(step.automated.consultingSpendUsd)}</p>
              <p>Golden parachute risk: {step.automated.goldenParachuteRisk}</p>
              <p className="small">{step.automated.narrative}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
