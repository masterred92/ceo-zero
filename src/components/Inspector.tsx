import type { GraphNode, TierFilter, WorkbenchToolId } from "../types";
import { LAYER_LABELS } from "../types";
import { ECONOMIC_CLASS_LABEL } from "../data/economic-class";
import { formatUsd } from "../engines/math";

interface InspectorProps {
  node: GraphNode | null;
  tier: TierFilter;
  replaced: boolean;
  pathHops: { explanation: string }[];
  pathNote: string;
  tracing: boolean;
  pinned: boolean;
  onToggleReplace: () => void;
  onUnpin: () => void;
  onOpenTool: (tool: WorkbenchToolId) => void;
  onTracePath: () => void;
}

export function Inspector({
  node,
  tier,
  replaced,
  pathHops,
  pathNote,
  tracing,
  pinned,
  onToggleReplace,
  onUnpin,
  onOpenTool,
  onTracePath,
}: InspectorProps) {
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
        {node.economicClass && (
          <div className="tag">{ECONOMIC_CLASS_LABEL[node.economicClass]}{node.economicClass === "knightian" ? " · kept human" : ""}</div>
        )}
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
        <button className={tracing ? "primary" : "ghost"} onClick={onTracePath}>
          {tracing ? "Click destination node" : "Trace path to..."}
        </button>
        {pinned && (
          <button className="ghost" onClick={onUnpin}>
            Unpin node
          </button>
        )}
      </div>
      {pathNote && <p className="small">{pathNote}</p>}
      {pathHops.length > 0 && (
        <section>
          <h3>Path hops</h3>
          {pathHops.map((hop) => (
            <p className="small" key={hop.explanation}>
              {hop.explanation}
            </p>
          ))}
        </section>
      )}
    </aside>
  );
}
