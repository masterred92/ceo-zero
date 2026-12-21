export type CompanyTier = "sp500" | "midmarket" | "startup";
export type TierFilter = CompanyTier | "all";

export type NodeLayer =
  | "csuite"
  | "duty"
  | "failure"
  | "software"
  | "legal"
  | "outcome";

export type EdgeKind =
  | "owns"
  | "enables"
  | "captures"
  | "replaces"
  | "mitigates"
  | "requires"
  | "produces"
  | "distorts"
  | "adopts"
  | "reports";

export type EconomicClass = "smithian" | "coasean" | "knightian";

export type LayoutMode = "force" | "radial" | "layered";

export type WorkbenchToolId =
  | "capital-allocator"
  | "savings-simulator"
  | "proxy-forge"
  | "decision-router"
  | "ma-scorer"
  | "ledger-synthesizer"
  | "raci-protocol"
  | "audit-pay-cap"
  | "filing-extract"
  | "waterfall"
  | "vote-simulator"
  | "mandate-kernel"
  | "pay-fairness"
  | "community-safeguards"
  | "economy-stress"
  | "institutional-ledger"
  | "macro-simulator";

export interface TierProfile {
  applicable: boolean;
  redundancyScore: number;
  overheadUsd: number;
  weight: number;
}

export interface GraphNode {
  id: string;
  label: string;
  shortLabel: string;
  layer: NodeLayer;
  summary: string;
  currentPractice: string;
  bloatReason: string;
  replacementModuleId?: string;
  workbenchToolId?: WorkbenchToolId;
  legalPath: string;
  fiduciaryGuardrail: string;
  tags: string[];
  economicClass?: EconomicClass;
  tiers: Record<CompanyTier, TierProfile>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  label: string;
  capture?: boolean;
}

export interface GraphDataset {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface SimulationCounters {
  redundancyPct: number;
  annualOverheadFreedUsd: number;
  consumerPriceSavingsUsd: number;
  shareholderFcfLiftUsd: number;
  decisionLatencyDaysSaved: number;
  replacedDutyCount: number;
  totalDutyCount: number;
  severedCaptureEdges: number;
}

export type AppView = "spiderweb" | "matrix" | "workbench";

export const LAYER_ORDER: NodeLayer[] = [
  "csuite",
  "duty",
  "failure",
  "software",
  "legal",
  "outcome",
];

export const LAYER_LABELS: Record<NodeLayer, string> = {
  csuite: "C-Suite & Executive Overhead",
  duty: "Decomposed CEO Duties",
  failure: "Governance Failure Modes",
  software: "Open-Source Replacement Software",
  legal: "Legal & Governance Hooks",
  outcome: "Consumer & Shareholder Outcomes",
};

export const TIER_LABELS: Record<TierFilter, string> = {
  all: "All Tiers",
  sp500: "S&P 500 Public",
  midmarket: "Mid-Market",
  startup: "Startup",
};
