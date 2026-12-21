import type { CompanyTier, GraphNode, NodeLayer, TierProfile, WorkbenchToolId } from "../types";

export function tier(
  applicable: boolean,
  redundancyScore: number,
  overheadUsd: number,
  weight: number,
): TierProfile {
  return { applicable, redundancyScore, overheadUsd, weight };
}

export function allTiers(
  redundancy: [number, number, number],
  overhead: [number, number, number],
  weight: [number, number, number] = [1, 1, 1],
): Record<CompanyTier, TierProfile> {
  return {
    sp500: tier(true, redundancy[0], overhead[0], weight[0]),
    midmarket: tier(true, redundancy[1], overhead[1], weight[1]),
    startup: tier(true, redundancy[2], overhead[2], weight[2]),
  };
}

export function node(partial: {
  id: string;
  label: string;
  shortLabel?: string;
  layer: NodeLayer;
  summary: string;
  currentPractice: string;
  bloatReason: string;
  replacementModuleId?: string;
  workbenchToolId?: WorkbenchToolId;
  legalPath: string;
  fiduciaryGuardrail: string;
  tags?: string[];
  tiers: Record<CompanyTier, TierProfile>;
}): GraphNode {
  return {
    shortLabel: partial.shortLabel ?? partial.label,
    tags: partial.tags ?? [],
    ...partial,
  };
}
