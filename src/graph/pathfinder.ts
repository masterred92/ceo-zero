import type { EdgeKind, GraphDataset, GraphEdge } from "../types";

export interface PathHop {
  from: string;
  to: string;
  edgeId: string;
  kind: EdgeKind;
  reversed: boolean;
  explanation: string;
}

export interface PathResult {
  found: boolean;
  directed: boolean;
  startId: string;
  endId: string;
  nodeIds: string[];
  hops: PathHop[];
  note: string;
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

function labelOf(graph: GraphDataset, id: string): string {
  return graph.nodes.find((node) => node.id === id)?.label ?? id;
}

export function explainEdge(edge: GraphEdge, graph: GraphDataset): string {
  return `${labelOf(graph, edge.source)} → ${labelOf(graph, edge.target)}: ${KIND_EXPLAIN[edge.kind]}`;
}

function explainHop(edge: GraphEdge, graph: GraphDataset, from: string, to: string, reversed: boolean): string {
  const walked = `${labelOf(graph, from)} → ${labelOf(graph, to)}`;
  const direction = reversed ? " Walked against the drawn arrow." : "";
  return `${walked}: ${KIND_EXPLAIN[edge.kind]}${direction}`;
}

interface Step {
  edge: GraphEdge;
  next: string;
}

function adjacency(graph: GraphDataset, directed: boolean): Map<string, Step[]> {
  const map = new Map<string, Step[]>();
  const add = (from: string, to: string, edge: GraphEdge) => {
    if (from === to) return;
    const list = map.get(from) ?? [];
    list.push({ edge, next: to });
    map.set(from, list);
  };
  for (const edge of graph.edges) {
    add(edge.source, edge.target, edge);
    if (!directed) add(edge.target, edge.source, edge);
  }
  return map;
}

function bfs(graph: GraphDataset, startId: string, endId: string, directed: boolean): PathHop[] | null {
  const map = adjacency(graph, directed);
  const prev = new Map<string, { node: string; edge: GraphEdge }>();
  const queue = [startId];
  const seen = new Set<string>([startId]);
  let hit = false;
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    for (const step of map.get(current) ?? []) {
      if (seen.has(step.next)) continue;
      seen.add(step.next);
      prev.set(step.next, { node: current, edge: step.edge });
      if (step.next === endId) {
        hit = true;
        queue.length = 0;
        break;
      }
      queue.push(step.next);
    }
  }
  if (!hit) return null;
  const hops: PathHop[] = [];
  let cursor = endId;
  while (cursor !== startId) {
    const step = prev.get(cursor);
    if (!step) return null;
    const reversed = !(step.edge.source === step.node && step.edge.target === cursor);
    hops.push({
      from: step.node,
      to: cursor,
      edgeId: step.edge.id,
      kind: step.edge.kind,
      reversed,
      explanation: explainHop(step.edge, graph, step.node, cursor, reversed),
    });
    cursor = step.node;
  }
  hops.reverse();
  return hops;
}

export function shortestPath(graph: GraphDataset, startId: string, endId: string): PathResult {
  if (startId === endId) {
    const known = graph.nodes.some((node) => node.id === startId);
    return {
      found: known,
      directed: true,
      startId,
      endId,
      nodeIds: known ? [startId] : [],
      hops: [],
      note: known ? "Start and destination are the same node." : "That node is not on the graph.",
    };
  }

  const forward = bfs(graph, startId, endId, true);
  if (forward) {
    return {
      found: true,
      directed: true,
      startId,
      endId,
      nodeIds: [startId, ...forward.map((hop) => hop.to)],
      hops: forward,
      note: "Forward chain along drawn arrows.",
    };
  }

  const undirected = bfs(graph, startId, endId, false);
  if (undirected) {
    return {
      found: true,
      directed: false,
      startId,
      endId,
      nodeIds: [startId, ...undirected.map((hop) => hop.to)],
      hops: undirected,
      note: "No forward chain. This path uses at least one edge against its drawn direction.",
    };
  }

  return {
    found: false,
    directed: false,
    startId,
    endId,
    nodeIds: [],
    hops: [],
    note: "No connecting path. The nodes are in different components, or one id is not on the graph.",
  };
}
