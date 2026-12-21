import { useMemo, useState } from "react";
import { GRAPH, nodeById } from "./data/graph";
import { LAYER_LABELS, LAYER_ORDER, TIER_LABELS, type AppView, type LayoutMode, type NodeLayer, type TierFilter, type WorkbenchToolId } from "./types";
import {
  PRESET_AUTOMATE_APPROVALS,
  PRESET_ELIMINATE_CAPTURE,
  applyPreset,
  computeCounters,
  fullCeoZero,
  type ReplacementMap,
} from "./graph/simulation";
import { formatUsd } from "./engines/math";
import { downloadJson, downloadText } from "./lib/download";
import { useAnimatedNumber } from "./hooks/useAnimatedNumber";
import { Inspector } from "./components/Inspector";
import { MatrixView } from "./components/MatrixView";
import { Spiderweb, LAYER_COLOR } from "./components/Spiderweb";
import { Workbench } from "./components/Workbench";

const DEFAULT_LAYERS = Object.fromEntries(LAYER_ORDER.map((layer) => [layer, true])) as Record<NodeLayer, boolean>;

export function App() {
  const [view, setView] = useState<AppView>("spiderweb");
  const [tier, setTier] = useState<TierFilter>("all");
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("force");
  const [layers, setLayers] = useState(DEFAULT_LAYERS);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>("ceo");
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [replaced, setReplaced] = useState<ReplacementMap>({});
  const [makeRedundant, setMakeRedundant] = useState(false);
  const [tool, setTool] = useState<WorkbenchToolId>("capital-allocator");
  const [exportNonce, setExportNonce] = useState(0);

  const counters = useMemo(() => computeCounters(GRAPH, replaced, tier), [replaced, tier]);
  const selected = selectedId ? nodeById(selectedId) ?? null : null;

  const redundancy = useAnimatedNumber(counters.redundancyPct);
  const overhead = useAnimatedNumber(counters.annualOverheadFreedUsd);
  const consumer = useAnimatedNumber(counters.consumerPriceSavingsUsd);
  const fcf = useAnimatedNumber(counters.shareholderFcfLiftUsd);
  const latency = useAnimatedNumber(counters.decisionLatencyDaysSaved);

  const toggleReplace = (id: string) => {
    setReplaced((current) => ({ ...current, [id]: !current[id] }));
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <strong>CEO-ZERO</strong>
          <span>Governance spiderweb and executive-replacement workbench</span>
        </div>
        <div className="kpis">
          <div className="kpi emerald">
            <label>Redundancy</label>
            <b>{redundancy.toFixed(1)}%</b>
          </div>
          <div className="kpi amber">
            <label>Overhead freed</label>
            <b>{formatUsd(overhead)}</b>
          </div>
          <div className="kpi cyan">
            <label>Consumer price relief</label>
            <b>{formatUsd(consumer)}</b>
          </div>
          <div className="kpi emerald">
            <label>Shareholder FCF lift</label>
            <b>{formatUsd(fcf)}</b>
          </div>
          <div className="kpi crimson">
            <label>Latency saved</label>
            <b>{latency.toFixed(1)} days</b>
          </div>
        </div>
      </header>

      <div className="toolbar">
        <button className={view === "spiderweb" ? "seg active" : "seg"} onClick={() => setView("spiderweb")}>
          Spiderweb
        </button>
        <button className={view === "matrix" ? "seg active" : "seg"} onClick={() => setView("matrix")}>
          Redundancy matrix
        </button>
        <button className={view === "workbench" ? "seg active" : "seg"} onClick={() => setView("workbench")}>
          Workbench
        </button>
        {(Object.keys(TIER_LABELS) as TierFilter[]).map((key) => (
          <button key={key} className={tier === key ? "chip active" : "chip"} onClick={() => setTier(key)}>
            {TIER_LABELS[key]}
          </button>
        ))}
        {view === "spiderweb" && (
          <input
            className="search"
            placeholder="Search nodes and jump"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        )}
        <button className={makeRedundant ? "primary" : "ghost"} onClick={() => setMakeRedundant((value) => !value)}>
          Make Redundant {makeRedundant ? "on" : "off"}
        </button>
        <button className="ghost" onClick={() => setReplaced((current) => applyPreset(PRESET_AUTOMATE_APPROVALS, current, true))}>
          Automate routine approvals
        </button>
        <button className="ghost" onClick={() => setReplaced((current) => applyPreset(PRESET_ELIMINATE_CAPTURE, current, true))}>
          Eliminate board capture
        </button>
        <button className="danger" onClick={() => setReplaced(fullCeoZero(GRAPH))}>
          Full CEO-Zero mode
        </button>
        <button className="ghost" onClick={() => setReplaced({})}>
          Reset simulation
        </button>
      </div>

      {view === "spiderweb" && (
        <div className="workspace">
          <aside className="rail">
            <h3>Layout</h3>
            <div className="stack" style={{ marginBottom: 16 }}>
              {(["force", "radial", "layered"] as LayoutMode[]).map((mode) => (
                <button key={mode} className={layoutMode === mode ? "chip active" : "chip"} onClick={() => setLayoutMode(mode)}>
                  {mode === "force" ? "Force-directed spiderweb" : mode === "radial" ? "Concentric radial web" : "Layered flow"}
                </button>
              ))}
            </div>
            <h3>Layers</h3>
            <div className="legend">
              {LAYER_ORDER.map((layer) => (
                <button
                  key={layer}
                  onClick={() => setLayers((current) => ({ ...current, [layer]: !current[layer] }))}
                  style={{ opacity: layers[layer] ? 1 : 0.4 }}
                >
                  <i className="swatch" style={{ background: LAYER_COLOR[layer] }} />
                  {LAYER_LABELS[layer]}
                </button>
              ))}
            </div>
            <h3>Export</h3>
            <div className="stack">
              <button className="ghost" onClick={() => setExportNonce((value) => value + 1)}>
                Export SVG
              </button>
              <button
                className="ghost"
                onClick={() =>
                  downloadJson("ceo-zero-web-state.json", {
                    tier,
                    layoutMode,
                    selectedId,
                    replaced,
                    counters,
                    illustrative: true,
                  })
                }
              >
                Export JSON state
              </button>
            </div>
            <p className="muted small" style={{ marginTop: 16 }}>
              Capture edges sever when a linked node is marked redundant. Replacement modules light emerald.
              Counters use illustrative tier overhead, not real-company filings.
            </p>
            <p className="muted small">Severed capture edges: {counters.severedCaptureEdges}</p>
          </aside>
          <Spiderweb
            graph={GRAPH}
            tier={tier}
            layoutMode={layoutMode}
            layerFilter={layers}
            search={search}
            selectedId={selectedId}
            hoverId={hoverId}
            replaced={replaced}
            makeRedundant={makeRedundant}
            onSelect={setSelectedId}
            onHover={setHoverId}
            onToggleReplace={toggleReplace}
            exportNonce={exportNonce}
            onExportedSvg={(svg) => downloadText("ceo-zero-spiderweb.svg", svg, "image/svg+xml")}
          />
          <Inspector
            node={selected}
            tier={tier}
            replaced={Boolean(selectedId && replaced[selectedId])}
            onToggleReplace={() => selectedId && toggleReplace(selectedId)}
            onOpenTool={(next) => {
              setTool(next);
              setView("workbench");
            }}
          />
        </div>
      )}

      {view === "matrix" && (
        <MatrixView
          onSelectDuty={(id) => {
            setSelectedId(id);
            setView("spiderweb");
          }}
        />
      )}

      {view === "workbench" && <Workbench tool={tool} onTool={setTool} />}
    </div>
  );
}
