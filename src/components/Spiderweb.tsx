import { useEffect, useMemo, useRef, useState } from "react";
import type { GraphDataset, GraphEdge, GraphNode, LayoutMode, NodeLayer, TierFilter } from "../types";
import { LAYER_ORDER } from "../types";
import { fitCamera, layoutEnergy, seedLayout, stepForce, type LayoutNode } from "../graph/layout";
import { pickVisibleLabels, type LabelBox } from "../graph/labels";
import { explainEdge } from "../graph/pathfinder";
import { directedChain, nodeVisible, softwareLit, type ReplacementMap } from "../graph/simulation";

const LAYER_COLOR: Record<NodeLayer, string> = {
  csuite: "#ffb020",
  duty: "#e0b15a",
  failure: "#ff3b5c",
  software: "#3dffb0",
  legal: "#9b8cff",
  outcome: "#4fd2ff",
};

interface SpiderwebProps {
  graph: GraphDataset;
  tier: TierFilter;
  layoutMode: LayoutMode;
  layerFilter: Record<NodeLayer, boolean>;
  search: string;
  selectedId: string | null;
  hoverId: string | null;
  replaced: ReplacementMap;
  pinnedIds: string[];
  pathNodeIds: string[];
  pathEdgeIds: string[];
  shockNodeIds: string[];
  shockEdgeIds: string[];
  tourFocusId: string | null;
  captureIntensity: number;
  nodeScale: number;
  relayoutNonce: number;
  cameraResetNonce: number;
  focusNodeId: string | null;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onToggleReplace: (id: string) => void;
  onPin: (id: string) => void;
  onPathPick: (id: string) => void;
  exportNonce: number;
  onExportedSvg: (svg: string) => void;
}

interface Camera {
  x: number;
  y: number;
  k: number;
}

export function Spiderweb({
  graph,
  tier,
  layoutMode,
  layerFilter,
  search,
  selectedId,
  hoverId,
  replaced,
  pinnedIds,
  pathNodeIds,
  pathEdgeIds,
  shockNodeIds,
  shockEdgeIds,
  tourFocusId,
  captureIntensity,
  nodeScale,
  relayoutNonce,
  cameraResetNonce,
  focusNodeId,
  onSelect,
  onHover,
  onToggleReplace,
  onPin,
  onPathPick,
  exportNonce,
  onExportedSvg,
}: SpiderwebProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 960, height: 720 });
  const [layout, setLayout] = useState<LayoutNode[]>([]);
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, k: 1 });
  const [tick, setTick] = useState(0);
  const [edgeTip, setEdgeTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const panRef = useRef<{ x: number; y: number; camX: number; camY: number } | null>(null);
  const nodeDragRef = useRef<{ id: string; moved: boolean; startX: number; startY: number } | null>(null);
  const layoutRef = useRef<LayoutNode[]>([]);
  const modeRef = useRef(layoutMode);
  const coolRef = useRef(1);
  const framesRef = useRef(0);
  const pinnedRef = useRef(new Set(pinnedIds));
  pinnedRef.current = new Set(pinnedIds);

  const visibleNodes = useMemo(
    () => graph.nodes.filter((node) => nodeVisible(node, tier) && layerFilter[node.layer]),
    [graph.nodes, tier, layerFilter],
  );
  const visibleIds = useMemo(() => new Set(visibleNodes.map((node) => node.id)), [visibleNodes]);
  const visibleEdges = useMemo(
    () => graph.edges.filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target)),
    [graph.edges, visibleIds],
  );
  const nodesById = useMemo(() => new Map(visibleNodes.map((node) => [node.id, node])), [visibleNodes]);
  const lit = useMemo(() => softwareLit(graph, replaced), [graph, replaced]);
  const chain = useMemo(() => (selectedId ? directedChain(graph, selectedId) : null), [graph, selectedId]);
  const pathNodes = useMemo(() => new Set(pathNodeIds), [pathNodeIds]);
  const pathEdges = useMemo(() => new Set(pathEdgeIds), [pathEdgeIds]);
  const shockNodes = useMemo(() => new Set(shockNodeIds), [shockNodeIds]);
  const shockEdges = useMemo(() => new Set(shockEdgeIds), [shockEdgeIds]);
  const neighborSet = useMemo(() => {
    const focus = hoverId;
    if (!focus) return null;
    const set = new Set<string>([focus]);
    for (const edge of visibleEdges) {
      if (edge.source === focus) set.add(edge.target);
      if (edge.target === focus) set.add(edge.source);
    }
    return set;
  }, [hoverId, visibleEdges]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      setSize({ width: el.clientWidth, height: el.clientHeight });
    });
    observer.observe(el);
    setSize({ width: el.clientWidth, height: el.clientHeight });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const seeded = seedLayout(visibleNodes, size.width, size.height, layoutMode);
    layoutRef.current = seeded;
    setLayout(seeded);
    modeRef.current = layoutMode;
    coolRef.current = 1;
    framesRef.current = 0;
    setCamera(fitCamera(seeded, size.width, size.height));
  }, [visibleNodes, size.width, size.height, layoutMode, relayoutNonce]);

  useEffect(() => {
    let frame = 0;
    let alive = true;
    const loop = () => {
      if (!alive) return;
      if (modeRef.current === "force" && layoutRef.current.length > 0 && coolRef.current > 0.04) {
        framesRef.current += 1;
        coolRef.current = Math.max(0.03, 1 - framesRef.current / 180);
        layoutRef.current = stepForce(
          layoutRef.current,
          visibleEdges,
          size.width,
          size.height,
          nodesById,
          coolRef.current,
          pinnedRef.current,
        );
        setLayout(layoutRef.current);
        if (layoutEnergy(layoutRef.current) < 0.35 || framesRef.current > 200) {
          coolRef.current = 0;
          setCamera(fitCamera(layoutRef.current, size.width, size.height));
        }
      }
      setTick((value) => value + 1);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [visibleEdges, size.width, size.height, nodesById]);

  const focusCamera = (id: string, zoom = 1.45) => {
    const point = layoutRef.current.find((item) => item.id === id);
    if (!point) return;
    setCamera({
      k: zoom,
      x: size.width / 2 - point.x * zoom,
      y: size.height / 2 - point.y * zoom,
    });
  };

  useEffect(() => {
    if (!search.trim()) return;
    const needle = search.trim().toLowerCase();
    const match = visibleNodes.find(
      (node) =>
        node.label.toLowerCase().includes(needle) ||
        node.shortLabel.toLowerCase().includes(needle) ||
        node.id.includes(needle),
    );
    if (!match) return;
    onSelect(match.id);
    focusCamera(match.id, 1.35);
  }, [search, visibleNodes, size.width, size.height, onSelect]);

  useEffect(() => {
    if (cameraResetNonce === 0) return;
    setCamera(fitCamera(layoutRef.current, size.width, size.height));
  }, [cameraResetNonce, size.width, size.height]);

  useEffect(() => {
    const target = tourFocusId ?? focusNodeId;
    if (!target) return;
    onSelect(target);
    focusCamera(target, 1.55);
  }, [tourFocusId, focusNodeId, size.width, size.height]);

  useEffect(() => {
    if (exportNonce === 0) return;
    const svg = svgRef.current;
    if (!svg) return;
    onExportedSvg(svg.outerHTML);
  }, [exportNonce, onExportedSvg]);

  const pos = useMemo(() => new Map(layout.map((node) => [node.id, node])), [layout]);
  const fit = () => setCamera(fitCamera(layoutRef.current, size.width, size.height));

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - camera.x) / camera.k,
      y: (clientY - rect.top - camera.y) / camera.k,
    };
  };

  const onWheel = (event: React.WheelEvent<SVGSVGElement>) => {
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
    const factor = event.deltaY < 0 ? 1.08 : 0.92;
    setCamera((cam) => {
      const k = Math.min(3.2, Math.max(0.35, cam.k * factor));
      const wx = (mx - cam.x) / cam.k;
      const wy = (my - cam.y) / cam.k;
      return { k, x: mx - wx * k, y: my - wy * k };
    });
  };

  const visibleLabels = useMemo(() => {
    const boxes: LabelBox[] = [];
    for (const node of visibleNodes) {
      const point = pos.get(node.id);
      if (!point) continue;
      const selected = selectedId === node.id || hoverId === node.id || tourFocusId === node.id;
      const priority =
        (selected ? 100 : 0) +
        (node.layer === "csuite" ? 40 : 0) +
        (shockNodes.has(node.id) || pathNodes.has(node.id) ? 30 : 0) +
        (node.layer === "software" || node.layer === "outcome" ? 20 : 0) +
        camera.k * 8;
      if (camera.k < 0.72 && !selected && node.layer !== "csuite") continue;
      if (layoutMode === "radial" && node.layer === "duty" && !selected && camera.k < 1.35) continue;
      boxes.push({
        id: node.id,
        x: point.x - 28,
        y: point.y + 8,
        w: Math.max(36, node.shortLabel.length * 5.4),
        h: 12,
        priority,
      });
    }
    return pickVisibleLabels(boxes);
  }, [visibleNodes, pos, selectedId, hoverId, tourFocusId, shockNodes, pathNodes, camera.k, layoutMode]);

  const activePathEdges = visibleEdges.filter((edge) => {
    if (pathEdges.has(edge.id) || shockEdges.has(edge.id)) return true;
    if (edge.kind === "replaces" && replaced[edge.source]) return true;
    if (edge.kind === "produces" && (lit.has(edge.source) || replaced[edge.source])) return true;
    if (selectedId && (edge.source === selectedId || edge.target === selectedId)) return true;
    return false;
  });

  return (
    <div className="stage" ref={wrapRef}>
      <svg
        ref={svgRef}
        className="web"
        viewBox={`0 0 ${size.width} ${size.height}`}
        onWheel={onWheel}
        onPointerDown={(event) => {
          if ((event.target as Element).closest("[data-node]")) return;
          panRef.current = { x: event.clientX, y: event.clientY, camX: camera.x, camY: camera.y };
        }}
        onPointerMove={(event) => {
          const nodeDrag = nodeDragRef.current;
          if (nodeDrag) {
            const world = screenToWorld(event.clientX, event.clientY);
            const dx = event.clientX - nodeDrag.startX;
            const dy = event.clientY - nodeDrag.startY;
            if (Math.hypot(dx, dy) > 4) nodeDrag.moved = true;
            layoutRef.current = layoutRef.current.map((item) =>
              item.id === nodeDrag.id ? { ...item, x: world.x, y: world.y, vx: 0, vy: 0 } : item,
            );
            setLayout(layoutRef.current);
            return;
          }
          const pan = panRef.current;
          if (!pan) return;
          setCamera((cam) => ({
            ...cam,
            x: pan.camX + (event.clientX - pan.x),
            y: pan.camY + (event.clientY - pan.y),
          }));
        }}
        onPointerUp={(event) => {
          const nodeDrag = nodeDragRef.current;
          if (nodeDrag) {
            if (nodeDrag.moved) onPin(nodeDrag.id);
            else if (event.shiftKey) onPathPick(nodeDrag.id);
            else onSelect(nodeDrag.id);
            nodeDragRef.current = null;
            return;
          }
          panRef.current = null;
        }}
        onPointerLeave={() => {
          panRef.current = null;
          nodeDragRef.current = null;
          setEdgeTip(null);
        }}
      >
        <defs>
          <filter id="glow">
            <feGaussianBlur stdDeviation="2.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g transform={`translate(${camera.x} ${camera.y}) scale(${camera.k})`}>
          {visibleEdges.map((edge) => {
            const a = pos.get(edge.source);
            const b = pos.get(edge.target);
            if (!a || !b) return null;
            const severed = Boolean(edge.capture && (replaced[edge.source] || replaced[edge.target]));
            const onPath = pathEdges.has(edge.id);
            const onShock = shockEdges.has(edge.id);
            const traced =
              selectedId &&
              (edge.source === selectedId ||
                edge.target === selectedId ||
                chain?.upstream.has(edge.source) ||
                chain?.downstream.has(edge.target));
            const dim =
              (neighborSet && !(neighborSet.has(edge.source) && neighborSet.has(edge.target))) ||
              ((pathNodes.size > 0 || shockNodes.size > 0) && !onPath && !onShock);
            const stroke = onPath || onShock
              ? "#3dffb0"
              : severed
                ? "#3a2028"
                : edge.capture
                  ? "#ff3b5c"
                  : edge.kind === "replaces"
                    ? "#3dffb0"
                    : edge.kind === "produces"
                      ? "#4fd2ff"
                      : "#314254";
            const captureBoost = edge.capture ? 0.45 + captureIntensity * 0.55 : 0.7;
            return (
              <line
                key={edge.id}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={stroke}
                strokeWidth={onPath || onShock || traced ? 2.6 : edge.capture ? 1.1 + captureIntensity : 1.1}
                strokeDasharray={severed ? "4 6" : undefined}
                opacity={dim ? 0.08 : severed ? 0.35 : captureBoost}
                onPointerEnter={(event) => {
                  const rect = wrapRef.current?.getBoundingClientRect();
                  setEdgeTip({
                    x: event.clientX - (rect?.left ?? 0) + 12,
                    y: event.clientY - (rect?.top ?? 0) + 12,
                    text: explainEdge(edge, graph),
                  });
                }}
                onPointerLeave={() => setEdgeTip(null)}
              />
            );
          })}
          {activePathEdges.map((edge, index) => {
            const a = pos.get(edge.source);
            const b = pos.get(edge.target);
            if (!a || !b) return null;
            const t = ((tick / 40 + index * 0.13) % 1 + 1) % 1;
            return (
              <circle
                key={`p-${edge.id}`}
                cx={a.x + (b.x - a.x) * t}
                cy={a.y + (b.y - a.y) * t}
                r={2.8}
                fill="#3dffb0"
                opacity={0.95}
              />
            );
          })}
          {visibleNodes.map((node) => {
            const point = pos.get(node.id);
            if (!point) return null;
            const profile = node.tiers[tier === "all" ? "sp500" : tier];
            const radius = (7 + profile.weight * 7) * nodeScale;
            const isReplaced = Boolean(replaced[node.id]);
            const isLit = lit.has(node.id);
            const onPath = pathNodes.has(node.id);
            const onShock = shockNodes.has(node.id);
            const dim =
              (neighborSet ? !neighborSet.has(node.id) && !isLit && !isReplaced : false) ||
              ((pathNodes.size > 0 || shockNodes.size > 0) && !onPath && !onShock && selectedId !== node.id);
            const selected = selectedId === node.id;
            const showLabel = visibleLabels.has(node.id);
            const labelBeside = layoutMode === "layered";
            const radialAngle = Math.atan2(point.y - size.height / 2, point.x - size.width / 2);
            const radialLabel = layoutMode === "radial";
            const fill = isReplaced ? "#3dffb0" : isLit ? "#9dffd4" : LAYER_COLOR[node.layer];
            const pinned = pinnedIds.includes(node.id);
            return (
              <g
                key={node.id}
                data-node={node.id}
                transform={`translate(${point.x} ${point.y})`}
                opacity={dim ? 0.16 : 1}
                onPointerEnter={() => onHover(node.id)}
                onPointerLeave={() => {
                  if (!nodeDragRef.current) onHover(null);
                }}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  nodeDragRef.current = {
                    id: node.id,
                    moved: false,
                    startX: event.clientX,
                    startY: event.clientY,
                  };
                }}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  if (node.layer === "duty" || node.layer === "csuite" || node.layer === "failure") {
                    onToggleReplace(node.id);
                  }
                }}
                style={{ cursor: "grab" }}
              >
                <circle
                  r={radius + (selected || onShock || onPath ? 4 : 0)}
                  fill={fill}
                  stroke={selected || onShock ? "#ffffff" : pinned ? "#ffb020" : isLit ? "#3dffb0" : "#0b1016"}
                  strokeWidth={selected || onShock ? 2.4 : 1.2}
                  filter={isLit || isReplaced || onShock ? "url(#glow)" : undefined}
                />
                {showLabel && (
                  <text
                    x={labelBeside ? radius + 6 : radialLabel ? Math.cos(radialAngle) * (radius + 11) : 0}
                    y={
                      labelBeside
                        ? 4
                        : radialLabel
                          ? Math.sin(radialAngle) * (radius + 11) + 3
                          : node.layer === "csuite"
                            ? -(radius + 6)
                            : radius + 11
                    }
                    textAnchor={labelBeside ? "start" : radialLabel ? (Math.cos(radialAngle) >= 0 ? "start" : "end") : "middle"}
                    fill="#d5deea"
                    fontSize={layoutMode === "force" ? 8 : 9}
                    style={{ pointerEvents: "none" }}
                  >
                    {node.shortLabel}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      {edgeTip && (
        <div className="edge-tip" style={{ left: edgeTip.x, top: edgeTip.y }}>
          {edgeTip.text}
        </div>
      )}
      <svg className="minimap" viewBox={`0 0 ${size.width} ${size.height}`}>
        {visibleEdges.map((edge) => {
          const a = pos.get(edge.source);
          const b = pos.get(edge.target);
          if (!a || !b) return null;
          return <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2a3948" strokeWidth={2} />;
        })}
        {visibleNodes.map((node) => {
          const point = pos.get(node.id);
          if (!point) return null;
          return <circle key={node.id} cx={point.x} cy={point.y} r={6} fill={LAYER_COLOR[node.layer]} />;
        })}
        <rect
          x={-camera.x / camera.k}
          y={-camera.y / camera.k}
          width={size.width / camera.k}
          height={size.height / camera.k}
          fill="none"
          stroke="#3dffb0"
          strokeWidth={4}
        />
      </svg>
      <button className="ghost" style={{ position: "absolute", left: 12, bottom: 12 }} onClick={fit}>
        Fit to screen
      </button>
    </div>
  );
}

export { LAYER_COLOR, LAYER_ORDER };
export type { GraphNode, GraphEdge };
