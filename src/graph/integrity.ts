import type { GraphDataset, NodeLayer } from "../types";
import { LAYER_ORDER } from "../types";

export interface IntegrityReport {
  ok: boolean;
  nodeCount: number;
  edgeCount: number;
  layers: Record<NodeLayer, number>;
  danglingEdges: string[];
  duplicateNodeIds: string[];
  duplicateEdgeIds: string[];
  invalidScores: string[];
  dutyCount: number;
}

export function checkGraphIntegrity(graph: GraphDataset): IntegrityReport {
  const ids = graph.nodes.map((node) => node.id);
  const idSet = new Set(ids);
  const duplicateNodeIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  const edgeIds = graph.edges.map((edge) => edge.id);
  const duplicateEdgeIds = edgeIds.filter((id, index) => edgeIds.indexOf(id) !== index);
  const danglingEdges = graph.edges
    .filter((edge) => !idSet.has(edge.source) || !idSet.has(edge.target))
    .map((edge) => edge.id);

  const invalidScores: string[] = [];
  for (const node of graph.nodes) {
    for (const tier of ["sp500", "midmarket", "startup"] as const) {
      const profile = node.tiers[tier];
      if (profile.redundancyScore < 0 || profile.redundancyScore > 100) {
        invalidScores.push(`${node.id}:${tier}:redundancy`);
      }
      if (profile.weight <= 0) invalidScores.push(`${node.id}:${tier}:weight`);
      if (profile.overheadUsd < 0) invalidScores.push(`${node.id}:${tier}:overhead`);
    }
  }

  const layers = Object.fromEntries(LAYER_ORDER.map((layer) => [layer, 0])) as Record<
    NodeLayer,
    number
  >;
  for (const node of graph.nodes) layers[node.layer] += 1;

  const dutyCount = layers.duty;
  const ok =
    graph.nodes.length >= 60 &&
    graph.edges.length >= 120 &&
    danglingEdges.length === 0 &&
    duplicateNodeIds.length === 0 &&
    duplicateEdgeIds.length === 0 &&
    invalidScores.length === 0 &&
    LAYER_ORDER.every((layer) => layers[layer] > 0) &&
    dutyCount >= 30;

  return {
    ok,
    nodeCount: graph.nodes.length,
    edgeCount: graph.edges.length,
    layers,
    danglingEdges,
    duplicateNodeIds,
    duplicateEdgeIds,
    invalidScores,
    dutyCount,
  };
}
