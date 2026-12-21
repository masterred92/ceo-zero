import type { GraphNode, TierFilter, WorkbenchToolId } from "../types";
import { LAYER_LABELS } from "../types";
import { formatUsd } from "../engines/math";

interface InspectorProps {
  node: GraphNode | null;
  tier: TierFilter;
  replaced: boolean;
  onToggleReplace: () => void;
  onOpenTool: (tool: WorkbenchToolId) => void;
}

export function Inspector({ node, tier, replaced, onToggleReplace, onOpenTool }: InspectorProps) {
  if (!node) {
    return (
      <aside className="inspector">
        <h3>Inspector</h3>
        <p className="muted small">
          Click a node to inspect redundancy, replacement software, legal path, and fiduciary guardrails.
          Hover traces neighbors. Search jumps the camera to a match.
        </p>
      </aside>
    );
  }

  const profile = node.tiers[tier === "all" ? "sp500" : tier];

  return (
    <aside className="inspector stack">
      <h3>{LAYER_LABELS[node.layer]}</h3>
      <div>
        <strong>{node.label}</strong>
        <div className="muted small">{node.summary}</div>
      </div>
      <div>
        <div className="muted small">Redundancy score</div>
        <div className="score">{profile.applicable ? `${profile.redundancyScore}%` : "n/a"}</div>
        <div className="muted small">
          Tier applicability: {profile.applicable ? "in force" : "limited / not typical"} · overhead{" "}
          {formatUsd(profile.overheadUsd)}
        </div>
      </div>
      <div>
        {node.tags.map((tag) => (
          <span className="tag" key={tag}>
            {tag}
          </span>
        ))}
      </div>
      <section>
        <h3>What the executive layer currently does</h3>
        <p className="small">{node.currentPractice}</p>
      </section>
      <section>
        <h3>Why it is bloated or captured</h3>
        <p className="small">{node.bloatReason}</p>
      </section>
      <section>
        <h3>Legal / governance adoption path</h3>
        <p className="small">{node.legalPath}</p>
      </section>
      <section>
        <h3>Human fiduciary guardrail</h3>
        <p className="small">{node.fiduciaryGuardrail}</p>
      </section>
      <div className="row">
        {(node.layer === "duty" || node.layer === "csuite" || node.layer === "failure") && (
          <button className={replaced ? "primary" : "ghost"} onClick={onToggleReplace}>
            {replaced ? "Restore legacy" : "Make redundant"}
          </button>
        )}
        {node.workbenchToolId && (
          <button className="primary" onClick={() => onOpenTool(node.workbenchToolId!)}>
            Open live tool
          </button>
        )}
      </div>
    </aside>
  );
}
