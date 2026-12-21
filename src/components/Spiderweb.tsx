import { useEffect, useMemo, useRef, useState } from "react";
import type { GraphDataset, GraphNode, LayoutMode, NodeLayer, TierFilter } from "../types";
import { LAYER_ORDER } from "../types";
import { fitCamera, layoutEnergy, seedLayout, stepForce, type LayoutNode } from "../graph/layout";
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
  makeRedundant: boolean;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null) => void;
  onToggleReplace: (id: string) => void;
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
  makeRedundant,
  onSelect,
  onHover,
  onToggleReplace,
  exportNonce,
  onExportedSvg,
}: SpiderwebProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 960, height: 720 });
  const [layout, setLayout] = useState<LayoutNode[]>([]);
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, k: 1 });
  const [tick, setTick] = useState(0);
  const dragRef = useRef<{ x: number; y: number; camX: number; camY: number } | null>(null);
  const layoutRef = useRef<LayoutNode[]>([]);
  const modeRef = useRef(layoutMode);
  const coolRef = useRef(1);
  const framesRef = useRef(0);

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
  const neighborSet = useMemo(() => {
    const focus = hoverId;
    if (!focus) return null;
    const set = new Set<string>([focus]);
    for (const edge of visibleEdges) {
      if (edge.source === focus) set.add(edge.target);
      if (edge.target === focus) set.add(edge.source);
    }
    return set;
  }, [hoverId, selectedId, visibleEdges]);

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
  }, [visibleNodes, size.width, size.height, layoutMode]);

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
    const point = layoutRef.current.find((item) => item.id === match.id);
    if (!point) return;
    onSelect(match.id);
    setCamera({
      k: 1.35,
      x: size.width / 2 - point.x * 1.35,
      y: size.height / 2 - point.y * 1.35,
    });
  }, [search, visibleNodes, size.width, size.height, onSelect]);

  useEffect(() => {
    if (exportNonce === 0) return;
    const svg = svgRef.current;
    if (!svg) return;
    onExportedSvg(svg.outerHTML);
  }, [exportNonce, onExportedSvg]);

  const pos = useMemo(() => new Map(layout.map((node) => [node.id, node])), [layout]);

  const fit = () => setCamera(fitCamera(layoutRef.current, size.width, size.height));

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

  const activePathEdges = visibleEdges.filter((edge) => {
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
          dragRef.current = { x: event.clientX, y: event.clientY, camX: camera.x, camY: camera.y };
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag) return;
          setCamera((cam) => ({
            ...cam,
            x: drag.camX + (event.clientX - drag.x),
            y: drag.camY + (event.clientY - drag.y),
          }));
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerLeave={() => {
          dragRef.current = null;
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
            const traced =
              selectedId &&
              (edge.source === selectedId ||
                edge.target === selectedId ||
                chain?.upstream.has(edge.source) ||
                chain?.downstream.has(edge.target));
            const dim = neighborSet && !(neighborSet.has(edge.source) && neighborSet.has(edge.target));
            const stroke = severed
              ? "#3a2028"
              : edge.capture
                ? "#ff3b5c"
                : edge.kind === "replaces"
                  ? "#3dffb0"
                  : edge.kind === "produces"
                    ? "#4fd2ff"
                    : "#314254";
            return (
              <line
                key={edge.id}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={stroke}
                strokeWidth={traced ? 2.2 : 1.1}
                strokeDasharray={severed ? "4 6" : undefined}
                opacity={dim ? 0.08 : severed ? 0.35 : 0.7}
              />
            );
          })}
          {activePathEdges.map((edge, index) => {
            const a = pos.get(edge.source);
            const b = pos.get(edge.target);
            if (!a || !b) return null;
            const t = ((tick / 40 + index * 0.13) % 1 + 1) % 1;
            const x = a.x + (b.x - a.x) * t;
            const y = a.y + (b.y - a.y) * t;
            return <circle key={`p-${edge.id}`} cx={x} cy={y} r={2.6} fill="#3dffb0" opacity={0.9} />;
          })}
          {visibleNodes.map((node) => {
            const point = pos.get(node.id);
            if (!point) return null;
            const profile = node.tiers[tier === "all" ? "sp500" : tier];
            const radius = 7 + profile.weight * 7;
            const isReplaced = Boolean(replaced[node.id]);
            const isLit = lit.has(node.id);
            const dim = neighborSet ? !neighborSet.has(node.id) && !isLit && !isReplaced : false;
            const selected = selectedId === node.id;
            const showLabel =
              layoutMode !== "radial" ||
              node.layer !== "duty" ||
              selected ||
              hoverId === node.id;
            const labelBeside = layoutMode === "layered";
            const radialAngle = Math.atan2(point.y - size.height / 2, point.x - size.width / 2);
            const radialLabel = layoutMode === "radial";
            const fill = isReplaced ? "#3dffb0" : isLit ? "#9dffd4" : LAYER_COLOR[node.layer];
            return (
              <g
                key={node.id}
                data-node={node.id}
                transform={`translate(${point.x} ${point.y})`}
                opacity={dim ? 0.16 : 1}
                onPointerEnter={() => onHover(node.id)}
                onPointerLeave={() => onHover(null)}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelect(node.id);
                  if (makeRedundant && (node.layer === "duty" || node.layer === "csuite" || node.layer === "failure")) {
                    onToggleReplace(node.id);
                  }
                }}
                style={{ cursor: "pointer" }}
              >
                <circle
                  r={radius + (selected ? 4 : 0)}
                  fill={fill}
                  stroke={selected ? "#ffffff" : isLit ? "#3dffb0" : "#0b1016"}
                  strokeWidth={selected ? 2.4 : 1.2}
                  filter={isLit || isReplaced ? "url(#glow)" : undefined}
                />
                {showLabel && (
                  <text
                    x={
                      labelBeside
                        ? radius + 6
                        : radialLabel
                          ? Math.cos(radialAngle) * (radius + 11)
                          : 0
                    }
                    y={
                      labelBeside
                        ? 4
                        : radialLabel
                          ? Math.sin(radialAngle) * (radius + 11) + 3
                          : node.layer === "csuite"
                            ? -(radius + 6)
                            : radius + 11
                    }
                    textAnchor={
                      labelBeside
                        ? "start"
                        : radialLabel
                          ? Math.cos(radialAngle) >= 0
                            ? "start"
                            : "end"
                          : "middle"
                    }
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
export type { GraphNode };
