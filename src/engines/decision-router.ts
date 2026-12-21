import { clamp, round } from "./math";

export interface MetricReading {
  id: string;
  name: string;
  value: number;
  baseline: number;
  stdev: number;
}

export interface SpendRequest {
  id: string;
  title: string;
  amountUsd: number;
  category: string;
  requesterRole: string;
}

export interface RaciRow {
  decision: string;
  responsible: string;
  accountable: string;
  consulted: string[];
  informed: string[];
}

export interface RouterRules {
  autoApproveMaxUsd: number;
  councilMaxUsd: number;
  zScoreFlag: number;
  zScoreEscalate: number;
  raci: RaciRow[];
}

export type RouteAction = "auto_approve" | "flag_outlier" | "escalate_council" | "escalate_board";

export interface RoutedMetric {
  id: string;
  name: string;
  zScore: number;
  action: RouteAction;
  reason: string;
}

export interface RoutedSpend {
  id: string;
  title: string;
  amountUsd: number;
  action: RouteAction;
  raci: RaciRow | null;
  reason: string;
}

export interface RouterResult {
  metrics: RoutedMetric[];
  spend: RoutedSpend[];
  autoApprovedCount: number;
  flaggedCount: number;
  escalatedCount: number;
  summary: string[];
}

export const DEFAULT_ROUTER_RULES: RouterRules = {
  autoApproveMaxUsd: 25_000,
  councilMaxUsd: 250_000,
  zScoreFlag: 2,
  zScoreEscalate: 3,
  raci: [
    {
      decision: "operating_spend",
      responsible: "budget owner",
      accountable: "operating council",
      consulted: ["finance controller"],
      informed: ["board audit chair"],
    },
    {
      decision: "capital_project",
      responsible: "project sponsor",
      accountable: "capital allocator engine",
      consulted: ["treasury", "operations"],
      informed: ["board"],
    },
    {
      decision: "policy_exception",
      responsible: "compliance officer",
      accountable: "board",
      consulted: ["general counsel"],
      informed: ["internal audit"],
    },
  ],
};

function zScore(reading: MetricReading): number | null {
  if (!Number.isFinite(reading.value) || !Number.isFinite(reading.baseline) || !Number.isFinite(reading.stdev)) {
    return null;
  }
  if (reading.stdev <= 0) {
    return reading.value === reading.baseline ? 0 : 99;
  }
  return (reading.value - reading.baseline) / reading.stdev;
}

export function normalizeRouterRules(rules: RouterRules): RouterRules {
  const autoApproveMaxUsd = Number.isFinite(rules.autoApproveMaxUsd) ? Math.max(0, rules.autoApproveMaxUsd) : 0;
  const councilFloor = Number.isFinite(rules.councilMaxUsd) ? rules.councilMaxUsd : autoApproveMaxUsd;
  const zScoreFlag = clamp(Number.isFinite(rules.zScoreFlag) ? rules.zScoreFlag : 2, 0.5, 5);
  const escalateRaw = Number.isFinite(rules.zScoreEscalate) ? rules.zScoreEscalate : zScoreFlag;
  return {
    ...rules,
    autoApproveMaxUsd,
    councilMaxUsd: Math.max(autoApproveMaxUsd, councilFloor),
    zScoreFlag,
    zScoreEscalate: clamp(Math.max(escalateRaw, zScoreFlag), zScoreFlag, 8),
  };
}

function raciFor(category: string, rules: RouterRules): RaciRow | null {
  if (category === "capital") {
    return rules.raci.find((row) => row.decision === "capital_project") ?? null;
  }
  if (category === "policy") {
    return rules.raci.find((row) => row.decision === "policy_exception") ?? null;
  }
  return rules.raci.find((row) => row.decision === "operating_spend") ?? null;
}

export function routeDecisions(
  metrics: MetricReading[],
  spend: SpendRequest[],
  rules: RouterRules = DEFAULT_ROUTER_RULES,
): RouterResult {
  const activeRules = normalizeRouterRules(rules);
  const routedMetrics: RoutedMetric[] = metrics.map((reading) => {
    const z = zScore(reading);
    let action: RouteAction = "auto_approve";
    let reason = "Metric is inside the ordinary band; no executive review required.";
    if (z === null) {
      action = "escalate_board";
      reason = "Non-finite metric, baseline, or standard deviation cannot be auto-approved.";
    } else {
      const abs = Math.abs(z);
      if (abs >= activeRules.zScoreEscalate) {
        action = "escalate_board";
        reason = `Absolute z-score ${round(abs, 2)} meets the board-escalation threshold ${activeRules.zScoreEscalate}.`;
      } else if (abs >= activeRules.zScoreFlag) {
        action = "flag_outlier";
        reason = `Absolute z-score ${round(abs, 2)} meets the outlier flag threshold ${activeRules.zScoreFlag}.`;
      }
    }
    return {
      id: reading.id,
      name: reading.name,
      zScore: z === null ? Number.NaN : round(z, 3),
      action,
      reason,
    };
  });

  const routedSpend: RoutedSpend[] = spend.map((request) => {
    const raci = raciFor(request.category, activeRules);
    let action: RouteAction = "auto_approve";
    let reason = `Amount ${request.amountUsd} USD is within the routine auto-approval ceiling.`;
    if (!Number.isFinite(request.amountUsd) || request.amountUsd < 0) {
      action = "escalate_board";
      reason = "Negative or non-finite spend cannot be auto-approved.";
    } else if (request.category === "policy") {
      action = "escalate_board";
      reason = "Policy exceptions skip routine approval and go to the board under RACI.";
    } else if (request.amountUsd > activeRules.councilMaxUsd) {
      action = "escalate_board";
      reason = `Amount exceeds the council ceiling of ${activeRules.councilMaxUsd} USD.`;
    } else if (request.amountUsd > activeRules.autoApproveMaxUsd) {
      action = "escalate_council";
      reason = `Amount exceeds the routine ceiling of ${activeRules.autoApproveMaxUsd} USD and is routed to the operating council.`;
    }
    return {
      id: request.id,
      title: request.title,
      amountUsd: request.amountUsd,
      action,
      raci,
      reason,
    };
  });

  const actions = [...routedMetrics.map((item) => item.action), ...routedSpend.map((item) => item.action)];
  const autoApprovedCount = actions.filter((action) => action === "auto_approve").length;
  const flaggedCount = actions.filter((action) => action === "flag_outlier").length;
  const escalatedCount = actions.filter(
    (action) => action === "escalate_council" || action === "escalate_board",
  ).length;

  return {
    metrics: routedMetrics,
    spend: routedSpend,
    autoApprovedCount,
    flaggedCount,
    escalatedCount,
    summary: [
      `${autoApprovedCount} items auto-cleared under published thresholds.`,
      `${flaggedCount} statistical outliers flagged for operator review.`,
      `${escalatedCount} items escalated to council or board.`,
      "Thresholds are governance rules, not a substitute for fiduciary override.",
    ],
  };
}

export function applyThresholdOverrides(
  rules: RouterRules,
  autoApproveMaxUsd: number,
  councilMaxUsd: number,
): RouterRules {
  return normalizeRouterRules({
    ...rules,
    autoApproveMaxUsd,
    councilMaxUsd,
  });
}

export const DECISION_ROUTER_PRESETS: Record<
  string,
  { metrics: MetricReading[]; spend: SpendRequest[]; rules: RouterRules }
> = {
  "routine-week": {
    rules: DEFAULT_ROUTER_RULES,
    metrics: [
      { id: "otif", name: "On-time in-full", value: 96.2, baseline: 96.0, stdev: 0.8 },
      { id: "nps", name: "Customer complaint rate", value: 1.1, baseline: 1.0, stdev: 0.2 },
      { id: "cash", name: "Daily cash conversion", value: 41, baseline: 40, stdev: 3 },
    ],
    spend: [
      {
        id: "s1",
        title: "Replacement handheld scanners",
        amountUsd: 8_400,
        category: "operating",
        requesterRole: "warehouse lead",
      },
      {
        id: "s2",
        title: "Regional freight surcharge true-up",
        amountUsd: 18_200,
        category: "operating",
        requesterRole: "logistics manager",
      },
    ],
  },
  "exception-week": {
    rules: DEFAULT_ROUTER_RULES,
    metrics: [
      { id: "otif", name: "On-time in-full", value: 91.1, baseline: 96.0, stdev: 0.8 },
      { id: "safety", name: "Recordable incident rate", value: 2.8, baseline: 0.9, stdev: 0.4 },
      { id: "margin", name: "Gross margin", value: 31.4, baseline: 32.0, stdev: 0.7 },
    ],
    spend: [
      {
        id: "s1",
        title: "Emergency cold-storage repair",
        amountUsd: 74_000,
        category: "operating",
        requesterRole: "facilities",
      },
      {
        id: "s2",
        title: "Unbudgeted packaging line",
        amountUsd: 420_000,
        category: "capital",
        requesterRole: "operations",
      },
      {
        id: "s3",
        title: "Related-party vendor exception",
        amountUsd: 12_000,
        category: "policy",
        requesterRole: "procurement",
      },
    ],
  },
};
