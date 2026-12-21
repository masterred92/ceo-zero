import type { CompanyTier, GraphDataset, GraphNode, SimulationCounters, TierFilter } from "../types";
import { DEFAULT_HUD, type HudTuning } from "./url-state";

export type ReplacementMap = Record<string, boolean>;

export const PRESET_AUTOMATE_APPROVALS = [
  "budget-approval",
  "vendor-procurement",
  "pricing-exceptions",
  "supply-chain-signoff",
  "okr-cascading",
  "product-portfolio",
];

export const PRESET_ELIMINATE_CAPTURE = [
  "board-agenda-setting",
  "succession-planning",
  "board-reporting",
  "exec-comp-benchmarking",
  "hiring-senior-execs",
  "ceo",
  "chief-of-staff",
];

export function resolveTier(filter: TierFilter): CompanyTier {
  return filter === "all" ? "sp500" : filter;
}

export function nodeVisible(node: GraphNode, filter: TierFilter): boolean {
  if (filter === "all") return true;
  return node.tiers[filter].applicable;
}

export function dutyNodes(graph: GraphDataset): GraphNode[] {
  return graph.nodes.filter((node) => node.layer === "duty");
}

export function computeCounters(
  graph: GraphDataset,
  replaced: ReplacementMap,
  filter: TierFilter,
  hud: HudTuning = DEFAULT_HUD,
): SimulationCounters {
  const tier = resolveTier(filter);
  const duties = dutyNodes(graph).filter((node) => nodeVisible(node, filter));
  const replacedDuties = duties.filter((node) => replaced[node.id]);
  const csuite = graph.nodes.filter((node) => node.layer === "csuite" && nodeVisible(node, filter));

  const weighted = [...duties, ...csuite].reduce(
    (acc, node) => {
      const profile = node.tiers[tier];
      acc.total += profile.redundancyScore * profile.weight;
      if (replaced[node.id]) acc.hit += profile.redundancyScore * profile.weight;
      return acc;
    },
    { hit: 0, total: 0 },
  );
  const csuiteOverheadFreedUsd = csuite.reduce((acc, node) => {
    if (!replaced[node.id]) return acc;
    const profile = node.tiers[tier];
    return acc + profile.overheadUsd * (profile.redundancyScore / 100);
  }, 0);
  const dutyProcessOverheadUsd =
    replacedDuties.length * (tier === "sp500" ? 1_150_000 : tier === "midmarket" ? 165_000 : 22_000);
  const overheadScale = hud.overheadPoolUsd / Math.max(DEFAULT_HUD.overheadPoolUsd, 1);
  const revenueScale = hud.revenueUsd / Math.max(DEFAULT_HUD.revenueUsd, 1);
  const annualOverheadFreedUsd = (csuiteOverheadFreedUsd + dutyProcessOverheadUsd) * overheadScale;

  const dutyLift = replacedDuties.length / Math.max(duties.length, 1);
  const dragFreed =
    annualOverheadFreedUsd * 0.35 +
    dutyLift * (tier === "sp500" ? 80_000_000 : tier === "midmarket" ? 8_000_000 : 600_000) * revenueScale;
  const totalFreed = annualOverheadFreedUsd + dragFreed * (replacedDuties.length > 0 || csuite.some((n) => replaced[n.id]) ? 1 : 0);
  const consumerShare = Math.min(1, Math.max(0, hud.consumerSplit));
  const consumerPriceSavingsUsd = totalFreed * consumerShare;
  const shareholderFcfLiftUsd = totalFreed * (1 - consumerShare);

  const latencyWeight = replacedDuties.reduce((acc, node) => {
    const profile = node.tiers[tier];
    return acc + (profile.redundancyScore / 100) * (node.tags.includes("approvals") ? 1.4 : 1);
  }, 0);
  const csuiteLatency = csuite.filter((node) => replaced[node.id]).length * 1.8;
  const decisionLatencyDaysSaved = latencyWeight * 2.4 + csuiteLatency;

  const severedCaptureEdges = graph.edges.filter((edge) => {
    if (!edge.capture) return false;
    return Boolean(replaced[edge.source] || replaced[edge.target]);
  }).length;

  return {
    redundancyPct: weighted.total === 0 ? 0 : (weighted.hit / weighted.total) * 100,
    annualOverheadFreedUsd,
    consumerPriceSavingsUsd,
    shareholderFcfLiftUsd,
    decisionLatencyDaysSaved,
    replacedDutyCount: replacedDuties.length,
    totalDutyCount: duties.length,
    severedCaptureEdges,
  };
}

export function softwareLit(graph: GraphDataset, replaced: ReplacementMap): Set<string> {
  const lit = new Set<string>();
  for (const node of graph.nodes) {
    if ((node.layer === "duty" || node.layer === "csuite") && replaced[node.id] && node.replacementModuleId) {
      lit.add(node.replacementModuleId);
    }
  }
  return lit;
}

export function applyPreset(ids: string[], current: ReplacementMap, on: boolean): ReplacementMap {
  const next = { ...current };
  for (const id of ids) next[id] = on;
  return next;
}

export function fullCeoZero(graph: GraphDataset): ReplacementMap {
  const next: ReplacementMap = {};
  for (const node of graph.nodes) {
    if (node.economicClass === "knightian") continue;
    if (node.layer === "duty" || node.layer === "csuite" || node.layer === "failure") {
      next[node.id] = true;
    }
  }
  return next;
}

export function tracePath(graph: GraphDataset, startId: string): Set<string> {
  const seen = new Set<string>([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    for (const edge of graph.edges) {
      const next = edge.source === current ? edge.target : edge.target === current ? edge.source : null;
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

export function directedChain(graph: GraphDataset, startId: string): { upstream: Set<string>; downstream: Set<string> } {
  const walk = (direction: "up" | "down") => {
    const seen = new Set<string>();
    const queue = [startId];
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current) break;
      for (const edge of graph.edges) {
        const next =
          direction === "down" && edge.source === current
            ? edge.target
            : direction === "up" && edge.target === current
              ? edge.source
              : null;
        if (next && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return seen;
  };
  return { upstream: walk("up"), downstream: walk("down") };
}
