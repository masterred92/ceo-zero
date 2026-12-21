import type { EdgeKind, GraphDataset, GraphEdge } from "../types";

export interface PathHop {
  from: string;
  to: string;
  edgeId: string;
  kind: EdgeKind;
  explanation: string;
}

export interface PathResult {
  found: boolean;
  startId: string;
  endId: string;
  nodeIds: string[];
  hops: PathHop[];
}

const KIND_EXPLAIN: Record<EdgeKind, string> = {
  owns: "An executive office currently owns this duty and concentrates the decision.",
  enables: "The duty, as practiced, creates or feeds this governance failure mode.",
  captures: "This is a capture path: information, agenda, or pay control flows through the executive layer.",
  replaces: "A replacement software module can take the routine core of this duty.",
  mitigates: "This hook or module reduces the named failure mode.",
  requires: "Adoption of the later node depends on this earlier condition.",
  produces: "The source produces or lifts this consumer or shareholder outcome.",
  distorts: "The failure mode distorts or suppresses this outcome.",
  adopts: "This legal or governance hook is an adoption path for the software module.",
  reports: "This is a reporting or span-of-control relationship.",
};

export function explainEdge(edge: GraphEdge, graph: GraphDataset): string {
  const source = graph.nodes.find((node) => node.id === edge.source);
  const target = graph.nodes.find((node) => node.id === edge.target);
  const from = source?.label ?? edge.source;
  const to = target?.label ?? edge.target;
  return `${from} → ${to}: ${KIND_EXPLAIN[edge.kind]}`;
}

export function shortestPath(graph: GraphDataset, startId: string, endId: string): PathResult {
  if (startId === endId) {
    return { found: true, startId, endId, nodeIds: [startId], hops: [] };
  }

  const adjacency = new Map<string, GraphEdge[]>();
  for (const edge of graph.edges) {
    const forward = adjacency.get(edge.source) ?? [];
    forward.push(edge);
    adjacency.set(edge.source, forward);
    const reverse = adjacency.get(edge.target) ?? [];
    reverse.push(edge);
    adjacency.set(edge.target, reverse);
  }

  const prev = new Map<string, { node: string; edge: GraphEdge }>();
  const queue = [startId];
  const seen = new Set<string>([startId]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    for (const edge of adjacency.get(current) ?? []) {
      const next = edge.source === current ? edge.target : edge.source;
      if (seen.has(next)) continue;
      seen.add(next);
      prev.set(next, { node: current, edge });
      if (next === endId) {
        queue.length = 0;
        break;
      }
      queue.push(next);
    }
  }

  if (!prev.has(endId)) {
    return { found: false, startId, endId, nodeIds: [], hops: [] };
  }

  const hops: PathHop[] = [];
  const nodeIds = [endId];
  let cursor = endId;
  while (cursor !== startId) {
    const step = prev.get(cursor);
    if (!step) break;
    hops.push({
      from: step.node,
      to: cursor,
      edgeId: step.edge.id,
      kind: step.edge.kind,
      explanation: explainEdge(step.edge, graph),
    });
    nodeIds.push(step.node);
    cursor = step.node;
  }
  hops.reverse();
  nodeIds.reverse();
  return { found: true, startId, endId, nodeIds, hops };
}
