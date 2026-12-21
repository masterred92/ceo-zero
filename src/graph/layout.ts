import type { GraphEdge, GraphNode, LayoutMode, NodeLayer } from "../types";
import { LAYER_ORDER } from "../types";

export interface Point {
  x: number;
  y: number;
}

export interface LayoutNode extends Point {
  id: string;
  vx: number;
  vy: number;
}

const LAYER_RADIUS_RATIO: Record<NodeLayer, number> = {
  csuite: 0.18,
  duty: 0.32,
  failure: 0.54,
  software: 0.66,
  legal: 0.78,
  outcome: 0.9,
};

export function relaxOverlaps(layout: LayoutNode[], minDist = 34, iterations = 10): LayoutNode[] {
  const next = layout.map((node) => ({ ...node }));
  for (let pass = 0; pass < iterations; pass += 1) {
    for (let i = 0; i < next.length; i += 1) {
      for (let j = i + 1; j < next.length; j += 1) {
        const a = next[i];
        const b = next[j];
        if (!a || !b) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);
        if (dist >= minDist) continue;
        if (dist < 0.01) {
          dx = 1;
          dy = 0;
          dist = 1;
        }
        const push = (minDist - Math.min(dist, minDist)) / 2;
        dx /= dist;
        dy /= dist;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
  return next;
}

export function seedLayout(nodes: GraphNode[], width: number, height: number, mode: LayoutMode): LayoutNode[] {
  const cx = width / 2;
  const cy = height / 2;
  const seeded = mode === "layered" ? layeredLayout(nodes, width, height) : radialLayout(nodes, cx, cy, width, height);
  const relaxed = relaxOverlaps(seeded, mode === "layered" ? 32 : 30, mode === "layered" ? 8 : 6);
  if (mode !== "layered") {
    const ceo = relaxed.find((node) => node.id === "ceo");
    if (ceo) {
      ceo.x = cx;
      ceo.y = cy;
    }
  }
  return relaxed;
}

function ellipse(width: number, height: number): { rx: number; ry: number } {
  return {
    rx: Math.max(160, width * 0.44),
    ry: Math.max(140, height * 0.42),
  };
}

function radialLayout(
  nodes: GraphNode[],
  cx: number,
  cy: number,
  width: number,
  height: number,
): LayoutNode[] {
  const grouped = groupByLayer(nodes);
  const placed: LayoutNode[] = [];
  const { rx, ry } = ellipse(width, height);
  for (const layer of LAYER_ORDER) {
    const list = grouped[layer];
    const ratio = LAYER_RADIUS_RATIO[layer];
    const rings = list.length > 24 ? 3 : list.length > 12 ? 2 : 1;
    list.forEach((node, index) => {
      if (node.id === "ceo") {
        placed.push({ id: node.id, x: cx, y: cy, vx: 0, vy: 0 });
        return;
      }
      const ring = index % rings;
      const ringIndex = Math.floor(index / rings);
      const ringCount = Math.ceil(list.length / rings);
      const ringRatio = ratio + ring * 0.06;
      const angle = (Math.PI * 2 * ringIndex) / Math.max(ringCount, 1) - Math.PI / 2 + ring * 0.14;
      placed.push({
        id: node.id,
        x: cx + Math.cos(angle) * rx * ringRatio,
        y: cy + Math.sin(angle) * ry * ringRatio,
        vx: 0,
        vy: 0,
      });
    });
  }
  return placed;
}

function layeredLayout(nodes: GraphNode[], width: number, height: number): LayoutNode[] {
  const grouped = groupByLayer(nodes);
  const placed: LayoutNode[] = [];
  const bandWidth: Record<NodeLayer, number> = {
    csuite: 92,
    duty: 250,
    failure: 108,
    software: 118,
    legal: 118,
    outcome: 128,
  };
  const total = LAYER_ORDER.reduce((sum, layer) => sum + bandWidth[layer], 0);
  const scale = Math.min(1, (width - 40) / total);
  let cursor = 24;
  for (const layer of LAYER_ORDER) {
    const list = grouped[layer];
    const columns = list.length > 12 ? 2 : 1;
    const rows = Math.ceil(list.length / columns);
    const contentHeight = Math.max(height - 84, rows * 36);
    list.forEach((node, index) => {
      const col = Math.floor(index / rows);
      const row = index % rows;
      const x = cursor + 18 + col * 112 * scale;
      const y = 42 + ((row + 1) * contentHeight) / (rows + 1);
      placed.push({ id: node.id, x, y, vx: 0, vy: 0 });
    });
    cursor += bandWidth[layer] * scale;
  }
  return placed;
}

function groupByLayer(nodes: GraphNode[]): Record<NodeLayer, GraphNode[]> {
  const grouped = {
    csuite: [],
    duty: [],
    failure: [],
    software: [],
    legal: [],
    outcome: [],
  } as Record<NodeLayer, GraphNode[]>;
  for (const node of nodes) grouped[node.layer].push(node);
  return grouped;
}

export function layoutEnergy(layout: LayoutNode[]): number {
  return layout.reduce((sum, node) => sum + node.vx * node.vx + node.vy * node.vy, 0);
}

export function stepForce(
  layout: LayoutNode[],
  edges: GraphEdge[],
  width: number,
  height: number,
  nodesById: Map<string, GraphNode>,
  cooling = 1,
  pinned: Set<string> = new Set(),
): LayoutNode[] {
  const next = layout.map((node) => ({ ...node }));
  const index = new Map(next.map((node, i) => [node.id, i]));
  const cx = width / 2;
  const cy = height / 2;
  const { rx, ry } = ellipse(width, height);

  for (let i = 0; i < next.length; i += 1) {
    for (let j = i + 1; j < next.length; j += 1) {
      const a = next[i];
      const b = next[j];
      if (!a || !b) continue;
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      let dist = Math.hypot(dx, dy) || 0.01;
      const minDist = 26;
      if (dist < minDist) dist = minDist;
      const force = (900 * cooling) / (dist * dist);
      dx /= dist;
      dy /= dist;
      a.vx += dx * force;
      a.vy += dy * force;
      b.vx -= dx * force;
      b.vy -= dy * force;
    }
  }

  for (const edge of edges) {
    const ai = index.get(edge.source);
    const bi = index.get(edge.target);
    if (ai === undefined || bi === undefined) continue;
    const a = next[ai];
    const b = next[bi];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 0.01;
    const rest = 96;
    const force = (dist - rest) * 0.01 * cooling;
    const fx = (dx / dist) * force;
    const fy = (dy / dist) * force;
    a.vx += fx;
    a.vy += fy;
    b.vx -= fx;
    b.vy -= fy;
  }

  for (const node of next) {
    const meta = nodesById.get(node.id);
    const layer = meta?.layer ?? "duty";
    const targetX = cx + ((node.x - cx) / (Math.hypot((node.x - cx) / rx, (node.y - cy) / ry) || 0.01)) * LAYER_RADIUS_RATIO[layer];
    const targetY = cy + ((node.y - cy) / (Math.hypot((node.x - cx) / rx, (node.y - cy) / ry) || 0.01)) * LAYER_RADIUS_RATIO[layer];
    node.vx += (targetX - node.x) * 0.012 * cooling;
    node.vy += (targetY - node.y) * 0.012 * cooling;
    node.vx *= 0.72;
    node.vy *= 0.72;
    if (pinned.has(node.id)) {
      node.vx = 0;
      node.vy = 0;
    } else if (node.id === "ceo" && pinned.size === 0) {
      node.x = cx;
      node.y = cy;
      node.vx = 0;
      node.vy = 0;
    } else {
      node.x = clamp(node.x + node.vx, 28, width - 28);
      node.y = clamp(node.y + node.vy, 28, height - 28);
    }
  }

  return next;
}

export function fitCamera(
  layout: LayoutNode[],
  width: number,
  height: number,
): { x: number; y: number; k: number } {
  if (layout.length === 0) return { x: 0, y: 0, k: 1 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const node of layout) {
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x);
    maxY = Math.max(maxY, node.y);
  }
  const pad = 110;
  const boxW = Math.max(1, maxX - minX + pad * 2);
  const boxH = Math.max(1, maxY - minY + pad * 2);
  const k = Math.min(1.4, Math.max(0.45, Math.min(width / boxW, height / boxH)));
  return {
    k,
    x: width / 2 - ((minX + maxX) / 2) * k,
    y: height / 2 - ((minY + maxY) / 2) * k,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
