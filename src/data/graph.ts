import type { GraphDataset } from "../types";
import { withEconomicClasses } from "./economic-class";
import { EDGES } from "./edges";
import { NODES } from "./nodes";

export const GRAPH: GraphDataset = {
  nodes: withEconomicClasses(NODES),
  edges: EDGES,
};

export function nodeById(id: string) {
  return GRAPH.nodes.find((node) => node.id === id);
}

export function neighbors(id: string): { inbound: string[]; outbound: string[] } {
  const inbound = GRAPH.edges.filter((edge) => edge.target === id).map((edge) => edge.source);
  const outbound = GRAPH.edges.filter((edge) => edge.source === id).map((edge) => edge.target);
  return { inbound, outbound };
}
