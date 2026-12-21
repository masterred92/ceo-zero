import type { GraphDataset, TierFilter } from "../types";
import { DEFAULT_HUD, type HudTuning } from "../graph/url-state";
import { computeCounters, nodeVisible, resolveTier, softwareLit, type ReplacementMap } from "../graph/simulation";
import { round } from "./math";

export const DEFAULT_REINVESTMENT_SHARE = 0.35;

export interface WaterfallBar {
  id: string;
  label: string;
  amountUsd: number;
}

export interface OrgOffice {
  id: string;
  label: string;
  overheadUsd: number;
  kept: boolean;
}

export interface OrgWaterfall {
  illustrative: true;
  officesBefore: OrgOffice[];
  officesAfter: OrgOffice[];
  softwareLabels: string[];
  bars: WaterfallBar[];
  leanOversightUsd: number;
  totalFreedUsd: number;
  consumerUsd: number;
  reinvestmentUsd: number;
  dividendUsd: number;
  notes: string[];
}

export function buildOrgWaterfall(
  graph: GraphDataset,
  replaced: ReplacementMap,
  filter: TierFilter,
  hud: HudTuning = DEFAULT_HUD,
  reinvestmentShare = DEFAULT_REINVESTMENT_SHARE,
): OrgWaterfall {
  const tier = resolveTier(filter);
  const share = Math.min(1, Math.max(0, reinvestmentShare));
  const overheadScale = hud.overheadPoolUsd / Math.max(DEFAULT_HUD.overheadPoolUsd, 1);
  const offices = graph.nodes
    .filter((node) => node.layer === "csuite" && nodeVisible(node, filter))
    .map((node) => ({
      id: node.id,
      label: node.label,
      overheadUsd: round(node.tiers[tier].overheadUsd * (node.tiers[tier].redundancyScore / 100) * overheadScale, 2),
      kept: !replaced[node.id],
    }));
  const counters = computeCounters(graph, replaced, filter, hud);
  const ownerPool = counters.shareholderFcfLiftUsd;
  const reinvestmentUsd = round(ownerPool * share, 2);
  const dividendUsd = round(ownerPool - reinvestmentUsd, 2);
  const leanOversightUsd = round(
    offices.filter((office) => office.kept).reduce((sum, office) => sum + office.overheadUsd, 0),
    2,
  );
  const softwareLabels = graph.nodes
    .filter((node) => softwareLit(graph, replaced).has(node.id))
    .map((node) => node.label);
  const legacy = round(
    offices.reduce((sum, office) => sum + office.overheadUsd, 0),
    2,
  );
  return {
    illustrative: true,
    officesBefore: offices,
    officesAfter: offices.filter((office) => office.kept),
    softwareLabels,
    leanOversightUsd,
    totalFreedUsd: round(counters.consumerPriceSavingsUsd + counters.shareholderFcfLiftUsd, 2),
    consumerUsd: round(counters.consumerPriceSavingsUsd, 2),
    reinvestmentUsd,
    dividendUsd,
    bars: [
      { id: "legacy", label: "Legacy modeled office overhead", amountUsd: legacy },
      { id: "lean", label: "Lean fiduciary oversight kept", amountUsd: leanOversightUsd },
      { id: "consumer", label: "Consumer price relief", amountUsd: round(counters.consumerPriceSavingsUsd, 2) },
      { id: "reinvest", label: "Frontline / R&D reinvestment", amountUsd: reinvestmentUsd },
      { id: "dividend", label: "Shareholder dividends", amountUsd: dividendUsd },
    ],
    notes: [
      "Office overhead is the tier profile times the redundancy score, scaled by the HUD overhead pool. It is an illustrative teaching figure.",
      `Of the owner pool, ${round(share * 100, 0)}% is shown as frontline or R&D reinvestment and the rest as dividends. That second split is a sandbox choice.`,
      "Decision-drag relief is included in the freed-cash uses and is not a second pile of cash.",
      "Nothing here is a forecast for a named company.",
    ],
  };
}
