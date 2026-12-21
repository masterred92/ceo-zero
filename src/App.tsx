import { useEffect, useMemo, useRef, useState } from "react";
import { GRAPH } from "./data/graph";
import { LAYER_LABELS, LAYER_ORDER, TIER_LABELS, type AppView, type LayoutMode, type NodeLayer, type TierFilter, type WorkbenchToolId } from "./types";
import {
  PRESET_AUTOMATE_APPROVALS,
  PRESET_ELIMINATE_CAPTURE,
  applyPreset,
  computeCounters,
  fullCeoZero,
  type ReplacementMap,
} from "./graph/simulation";
import { applyCustomDuties, nextCustomDutyId, type CustomDutyRecord } from "./graph/custom-nodes";
import { shortestPath, type PathResult } from "./graph/pathfinder";
import { isEditableTarget } from "./graph/shortcuts";
import { decodeSandboxHash, DEFAULT_HUD, encodeSandboxHash, type HudTuning } from "./graph/url-state";
import { buildShockReplay, type ShockId, type ShockReplay } from "./engines/shock-simulator";
import { buildBlueprint } from "./engines/blueprint";
import { TIER_EXEC_EQUITY } from "./engines/agency-drag";
import { formatUsd } from "./engines/math";
import { downloadJson, downloadText } from "./lib/download";
import { useAnimatedNumber } from "./hooks/useAnimatedNumber";
import { CustomDutyModal } from "./components/CustomDutyModal";
import { HudBar } from "./components/HudBar";
import { Inspector } from "./components/Inspector";
import { MatrixView } from "./components/MatrixView";
import { ShockDrawer } from "./components/ShockDrawer";
import { SnapshotPanel, type Snapshot } from "./components/SnapshotPanel";
import { ShortcutOverlay, TOUR_STEPS, TourOverlay } from "./components/TourOverlay";
import { Spiderweb, LAYER_COLOR } from "./components/Spiderweb";
import { Workbench } from "./components/Workbench";

const DEFAULT_LAYERS = Object.fromEntries(LAYER_ORDER.map((layer) => [layer, true])) as Record<NodeLayer, boolean>;

function replacedFromList(ids: string[]): ReplacementMap {
  return Object.fromEntries(ids.map((id) => [id, true]));
}

export function App() {
  const initial = typeof window !== "undefined" ? decodeSandboxHash(window.location.hash) : null;
  const [view, setView] = useState<AppView>("spiderweb");
  const [tier, setTier] = useState<TierFilter>(initial?.tier ?? "all");
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(initial?.layout ?? "force");
  const [layers, setLayers] = useState(DEFAULT_LAYERS);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>("ceo");
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [replaced, setReplaced] = useState<ReplacementMap>(replacedFromList(initial?.replaced ?? []));
  const [makeRedundant, setMakeRedundant] = useState(false);
  const [tool, setTool] = useState<WorkbenchToolId>("capital-allocator");
  const [exportNonce, setExportNonce] = useState(0);
  const [hud, setHud] = useState<HudTuning>(initial?.hud ?? DEFAULT_HUD);
  const [hudOpen, setHudOpen] = useState(false);
  const [customDuties, setCustomDuties] = useState<CustomDutyRecord[]>(initial?.customDuties ?? []);
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [relayoutNonce, setRelayoutNonce] = useState(0);
  const [cameraResetNonce, setCameraResetNonce] = useState(0);
  const [pathStart, setPathStart] = useState<string | null>(null);
  const [path, setPath] = useState<PathResult | null>(null);
  const [shockOpen, setShockOpen] = useState(false);
  const [replay, setReplay] = useState<ShockReplay | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [leftSnap, setLeftSnap] = useState<string | null>(null);
  const [rightSnap, setRightSnap] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  const graph = useMemo(() => applyCustomDuties(GRAPH, customDuties), [customDuties]);
  const counters = useMemo(() => computeCounters(graph, replaced, tier, hud), [graph, replaced, tier, hud]);
  const selected = selectedId ? graph.nodes.find((node) => node.id === selectedId) ?? null : null;
  const shockStep = replay?.steps[stepIndex];

  const redundancy = useAnimatedNumber(counters.redundancyPct);
  const overhead = useAnimatedNumber(counters.annualOverheadFreedUsd);
  const consumer = useAnimatedNumber(counters.consumerPriceSavingsUsd);
  const fcf = useAnimatedNumber(counters.shareholderFcfLiftUsd);
  const latency = useAnimatedNumber(counters.decisionLatencyDaysSaved);

  const toggleReplace = (id: string) => {
    setReplaced((current) => ({ ...current, [id]: !current[id] }));
  };

  useEffect(() => {
    const hash = encodeSandboxHash({
      tier,
      layout: layoutMode,
      replaced: Object.entries(replaced)
        .filter(([, on]) => on)
        .map(([id]) => id),
      hud,
      customDuties,
    });
    window.history.replaceState(null, "", hash);
  }, [tier, layoutMode, replaced, hud, customDuties]);

  useEffect(() => {
    if (!playing || !replay) return;
    const timer = window.setInterval(() => {
      setStepIndex((current) => (current >= replay.steps.length - 1 ? current : current + 1));
    }, 1800);
    return () => window.clearInterval(timer);
  }, [playing, replay]);

  useEffect(() => {
    if (!replay) return;
    if (stepIndex >= replay.steps.length - 1) setPlaying(false);
  }, [replay, stepIndex]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = isEditableTarget(target?.tagName, Boolean(target?.isContentEditable));
      if (typing) {
        if (event.key === "Escape") target?.blur();
        return;
      }
      if (event.key === "?" || (event.key === "/" && event.shiftKey)) {
        event.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (event.key === "Escape") {
        setSelectedId(null);
        setPath(null);
        setPathStart(null);
        setShortcutsOpen(false);
        setCustomOpen(false);
        setTourStep(null);
        setSearch("");
        setShockOpen(false);
        setReplay(null);
        setPlaying(false);
        return;
      }
      if (event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === " " && selectedId) {
        event.preventDefault();
        toggleReplace(selectedId);
      }
      if (event.key === "1") setLayoutMode("force");
      if (event.key === "2") setLayoutMode("radial");
      if (event.key === "3") setLayoutMode("layered");
      if (event.key === "r" || event.key === "R") setCameraResetNonce((value) => value + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  const completePath = (endId: string) => {
    if (!pathStart) {
      setPathStart(endId);
      setSelectedId(endId);
      setPath(null);
      return;
    }
    setPath(shortestPath(graph, pathStart, endId));
    setPathStart(null);
    setSelectedId(endId);
  };

  const blueprint = () =>
    buildBlueprint({
      tier,
      hud,
      counters,
      companyName: "Operator company",
      proponentName: "Illustrative shareholder",
      replaced: graph.nodes
        .filter((node) => replaced[node.id])
        .map((node) => ({
          id: node.id,
          label: node.label,
          layer: node.layer,
          tags: node.tags,
          tool: node.workbenchToolId,
          guardrail: node.fiduciaryGuardrail,
          legalPath: node.legalPath,
        })),
      remainingDuties: graph.nodes
        .filter((node) => node.layer === "duty" && !replaced[node.id])
        .map((node) => ({
          id: node.id,
          label: node.label,
          layer: node.layer,
          tags: node.tags,
          tool: node.workbenchToolId,
          guardrail: node.fiduciaryGuardrail,
          legalPath: node.legalPath,
        })),
      software: graph.nodes
        .filter((node) => node.layer === "software" && graph.nodes.some((duty) => replaced[duty.id] && duty.replacementModuleId === node.id))
        .map((node) => ({ id: node.id, label: node.label })),
    });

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
          <button
            key={key}
            className={tier === key ? "chip active" : "chip"}
            onClick={() => {
              setTier(key);
              if (key !== "all") setHud((current) => ({ ...current, execEquityShare: TIER_EXEC_EQUITY[key] }));
            }}
          >
            {TIER_LABELS[key]}
          </button>
        ))}
        {view === "spiderweb" && (
          <input
            ref={searchRef}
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
        <button className="danger" onClick={() => setReplaced(fullCeoZero(graph))}>
          Full CEO-Zero mode
        </button>
        <button className="ghost" onClick={() => setReplaced({})}>
          Reset simulation
        </button>
        <button className="ghost" onClick={() => setTourStep(0)}>
          Guided tour
        </button>
        <button className="ghost" onClick={() => setShortcutsOpen(true)}>
          ?
        </button>
        <button className="ghost" onClick={() => setCustomOpen(true)}>
          + Add custom duty
        </button>
      </div>

      {view === "spiderweb" && (
        <>
          <HudBar hud={hud} open={hudOpen} onToggle={() => setHudOpen((value) => !value)} onChange={setHud} />
          <div className="workspace">
            <aside className="rail">
              <h3>Layout</h3>
              <div className="stack" style={{ marginBottom: 16 }}>
                {(["force", "radial", "layered"] as LayoutMode[]).map((mode) => (
                  <button key={mode} className={layoutMode === mode ? "chip active" : "chip"} onClick={() => setLayoutMode(mode)}>
                    {mode === "force" ? "Force-directed spiderweb" : mode === "radial" ? "Concentric radial web" : "Layered flow"}
                  </button>
                ))}
                <button
                  className="ghost"
                  onClick={() => {
                    setPinnedIds([]);
                    setRelayoutNonce((value) => value + 1);
                  }}
                >
                  Unpin / Re-layout
                </button>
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
              <SnapshotPanel
                snapshots={snapshots}
                leftId={leftSnap}
                rightId={rightSnap}
                onSave={(name) => {
                  const snap: Snapshot = {
                    id: `${Date.now()}`,
                    name: `${name} · ${counters.redundancyPct.toFixed(0)}%`,
                    replaced: Object.keys(replaced).filter((id) => replaced[id]),
                    counters,
                  };
                  setSnapshots((current) => [...current, snap]);
                }}
                onSelectLeft={setLeftSnap}
                onSelectRight={setRightSnap}
                shareNote={shareNote}
                onShare={() => {
                  void navigator.clipboard.writeText(window.location.href);
                  setShareNote("Share URL copied.");
                }}
                onRestore={(id) => {
                  const snap = snapshots.find((item) => item.id === id);
                  if (!snap) return;
                  setReplaced(replacedFromList(snap.replaced));
                }}
              />
              <h3>Export</h3>
              <div className="stack">
                <button className="ghost" onClick={() => setExportNonce((value) => value + 1)}>
                  Export SVG
                </button>
                <button
                  className="ghost"
                  onClick={() => {
                    const packet = blueprint();
                    downloadText("ceo-zero-blueprint.md", packet.markdown, "text/markdown");
                  }}
                >
                  Blueprint Markdown
                </button>
                <button
                  className="ghost"
                  onClick={() => {
                    const packet = blueprint();
                    downloadText("ceo-zero-blueprint.html", packet.html, "text/html");
                  }}
                >
                  Blueprint HTML
                </button>
                <button
                  className="ghost"
                  onClick={() => {
                    const packet = blueprint();
                    downloadText("ceo-zero-blueprint.json", packet.json, "application/json");
                  }}
                >
                  Blueprint JSON
                </button>
                <button
                  className="ghost"
                  onClick={() =>
                    downloadJson("ceo-zero-web-state.json", {
                      tier,
                      layoutMode,
                      selectedId,
                      replaced,
                      hud,
                      customDuties,
                      counters,
                      illustrative: true,
                    })
                  }
                >
                  Export JSON state
                </button>
              </div>
              <p className="muted small" style={{ marginTop: 16 }}>
                Drag a node to pin it. Alt-click or use the inspector to unpin one node. Double-click a duty or C-suite node to toggle redundant. With Make Redundant on, a single click toggles it. Shift-click a start node, then the destination, to trace a path. Counters use illustrative sandbox controls, not real-company filings.
              </p>
              <p className="muted small">Severed capture edges: {counters.severedCaptureEdges}</p>
            </aside>
            <div className="stage-wrap">
              <Spiderweb
                graph={graph}
                tier={tier}
                layoutMode={layoutMode}
                layerFilter={layers}
                search={search}
                selectedId={selectedId}
                hoverId={hoverId}
                replaced={replaced}
                pinnedIds={pinnedIds}
                pathNodeIds={path?.nodeIds ?? []}
                pathEdgeIds={path?.hops.map((hop) => hop.edgeId) ?? []}
                shockNodeIds={shockOpen ? shockStep?.highlightNodes ?? [] : []}
                shockEdgeIds={shockOpen ? shockStep?.highlightEdges ?? [] : []}
                tourFocusId={tourStep !== null ? TOUR_STEPS[tourStep]?.focusId ?? null : null}
                captureIntensity={hud.captureIntensity}
                nodeScale={0.85 + Math.min(0.4, hud.overheadPoolUsd / DEFAULT_HUD.overheadPoolUsd / 4)}
                relayoutNonce={relayoutNonce}
                cameraResetNonce={cameraResetNonce}
                focusNodeId={null}
                replaceOnClick={makeRedundant}
                onSelect={(id) => {
                  if (pathStart && id) completePath(id);
                  else setSelectedId(id);
                }}
                onHover={setHoverId}
                onToggleReplace={toggleReplace}
                onPin={(id) => setPinnedIds((current) => (current.includes(id) ? current : [...current, id]))}
                onUnpin={(id) => setPinnedIds((current) => current.filter((item) => item !== id))}
                onPathPick={completePath}
                exportNonce={exportNonce}
                onExportedSvg={(svg) => downloadText("ceo-zero-spiderweb.svg", svg, "image/svg+xml")}
              />
              {tourStep !== null && (
                <TourOverlay
                  step={tourStep}
                  onNext={() => setTourStep((current) => (current === null || current >= TOUR_STEPS.length - 1 ? null : current + 1))}
                  onClose={() => setTourStep(null)}
                />
              )}
              <ShockDrawer
                open={shockOpen}
                replay={replay}
                stepIndex={stepIndex}
                playing={playing}
                onToggle={() =>
                  setShockOpen((value) => {
                    if (value) {
                      setReplay(null);
                      setPlaying(false);
                    }
                    return !value;
                  })
                }
                onSelect={(id: ShockId) => {
                  setReplay(buildShockReplay(id, hud));
                  setStepIndex(0);
                  setPlaying(false);
                  setShockOpen(true);
                }}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onStep={() => {
                  setPlaying(false);
                  setStepIndex((current) => (replay ? Math.min(replay.steps.length - 1, current + 1) : 0));
                }}
                onReset={() => {
                  setStepIndex(0);
                  setPlaying(false);
                  setReplay(null);
                  setCameraResetNonce((value) => value + 1);
                }}
              />
            </div>
            <Inspector
              node={selected}
              tier={tier}
              replaced={Boolean(selectedId && replaced[selectedId])}
              pathHops={path?.found ? path.hops : []}
              pathNote={pathStart ? "Shift-click or click the destination node." : path?.note ?? ""}
              tracing={Boolean(pathStart)}
              pinned={Boolean(selectedId && pinnedIds.includes(selectedId))}
              onToggleReplace={() => selectedId && toggleReplace(selectedId)}
              onUnpin={() => selectedId && setPinnedIds((current) => current.filter((id) => id !== selectedId))}
              onOpenTool={(next) => {
                setTool(next);
                setView("workbench");
              }}
              onTracePath={() => selectedId && setPathStart(selectedId)}
            />
          </div>
        </>
      )}

      {view === "matrix" && (
        <MatrixView
          graph={graph}
          onSelectDuty={(id) => {
            setSelectedId(id);
            setView("spiderweb");
          }}
        />
      )}

      {view === "workbench" && <Workbench tool={tool} onTool={setTool} graph={graph} replaced={replaced} tier={tier} hud={hud} />}
      {shortcutsOpen && <ShortcutOverlay onClose={() => setShortcutsOpen(false)} />}
      {customOpen && (
        <CustomDutyModal
          onClose={() => setCustomOpen(false)}
          onAdd={(label, replacementModuleId, redundancyScore) => {
            const id = nextCustomDutyId(
              label,
              graph.nodes.map((node) => node.id),
            );
            setCustomDuties((current) => [...current, { id, label, replacementModuleId, redundancyScore }]);
            setSelectedId(id);
            setCustomOpen(false);
          }}
        />
      )}
    </div>
  );
}
