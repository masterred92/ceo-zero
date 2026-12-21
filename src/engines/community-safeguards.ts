import { round } from "./math";

export const WORKER_SAFEGUARDS = [
  "independentWorkerRepresentation",
  "collectiveBargainingProtected",
  "nonRetaliation",
  "confidentialGrievanceChannel",
  "independentAppeal",
] as const;

export type WorkerSafeguard = (typeof WORKER_SAFEGUARDS)[number];

export interface RoleMarket {
  roleId: string;
  title: string;
  count: number;
  medianBaseUsd: number;
  localOccupationMedianUsd: number;
  nationalOccupationMedianUsd: number;
}

export interface LocalMarketInput {
  geography: string;
  illustrative: boolean;
  asOf: string;
  reviewDate: string;
  maxAgeDays: number;
  legalFloorAnnualUsd: number;
  livingWageAnnualUsd: number;
  needsBufferPct: number;
  marketPremiumPct: number;
  priceIndex: number;
  roles: RoleMarket[];
}

export interface CommunityOutcomeInput {
  scope: string;
  baseline: Record<string, number>;
  current: Record<string, number>;
  workerRights: Record<WorkerSafeguard, boolean>;
}

const OUTCOME_DIRECTION: Record<string, "higher" | "lower"> = {
  realMedianWageIndex: "higher",
  livingWageCoveragePct: "higher",
  predictableSchedulePct: "higher",
  voluntaryTurnoverPct: "lower",
  injuriesPer100Fte: "lower",
  grievancesResolvedOnTimePct: "higher",
};

function isoDay(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return Number.NaN;
  return Date.parse(`${value}T00:00:00Z`);
}

export function referenceWage(input: LocalMarketInput): {
  fresh: boolean;
  floorAnnualUsd: number | null;
  roles: { roleId: string; title: string; status: string; referenceAnnualUsd?: number; medianGapPct?: number; belowReference: boolean }[];
  reviewRequired: boolean;
  method: string;
} {
  const asOf = isoDay(input.asOf);
  const review = isoDay(input.reviewDate);
  const fresh = Number.isFinite(asOf) && Number.isFinite(review) && asOf <= review && review - asOf <= input.maxAgeDays * 86_400_000;
  if (!Number.isFinite(input.legalFloorAnnualUsd) || !Number.isFinite(input.livingWageAnnualUsd)) {
    throw new Error("Legal floor and living wage must be finite.");
  }
  if (input.needsBufferPct < 0 || input.marketPremiumPct < 0) throw new Error("Buffers cannot be negative.");
  const floorAnnualUsd = fresh
    ? Math.ceil(Math.max(input.legalFloorAnnualUsd, input.livingWageAnnualUsd * (1 + input.needsBufferPct / 100)))
    : null;
  const roles = input.roles.map((role) => {
    if (role.count < 5) return { roleId: role.roleId, title: role.title, status: "suppressed", belowReference: false };
    if (!fresh || floorAnnualUsd === null) return { roleId: role.roleId, title: role.title, status: "missing-or-stale-evidence", belowReference: false };
    const referenceAnnualUsd = Math.ceil(
      Math.max(floorAnnualUsd, role.localOccupationMedianUsd * (1 + input.marketPremiumPct / 100)),
    );
    return {
      roleId: role.roleId,
      title: role.title,
      status: "review",
      referenceAnnualUsd,
      medianGapPct: round((role.medianBaseUsd / referenceAnnualUsd - 1) * 100, 2),
      belowReference: role.medianBaseUsd < referenceAnnualUsd,
    };
  });
  return {
    fresh,
    floorAnnualUsd,
    roles,
    reviewRequired: !fresh || roles.some((role) => role.status !== "review" || role.belowReference),
    method: "max(legal floor, living wage plus buffer, local occupation median plus premium). A depressed local median cannot pull the reference down.",
  };
}

export function assessCommunityOutcomes(input: CommunityOutcomeInput): {
  results: { metric: string; baseline: number; current: number; status: "improved" | "worsened" | "unchanged" }[];
  missingSafeguards: WorkerSafeguard[];
  reviewRequired: boolean;
  conclusion: string;
} {
  const results = Object.entries(OUTCOME_DIRECTION).map(([metric, direction]) => {
    const baseline = input.baseline[metric];
    const current = input.current[metric];
    if (!Number.isFinite(baseline) || !Number.isFinite(current)) throw new Error(`Missing observation for ${metric}.`);
    const status = baseline === current ? "unchanged" : direction === "higher" ? (current > baseline ? "improved" : "worsened") : current < baseline ? "improved" : "worsened";
    return { metric, baseline, current, status: status as "improved" | "worsened" | "unchanged" };
  });
  const missingSafeguards = WORKER_SAFEGUARDS.filter((key) => input.workerRights[key] !== true);
  return {
    results,
    missingSafeguards,
    reviewRequired: missingSafeguards.length > 0 || results.some((item) => item.status === "worsened"),
    conclusion:
      "Observed changes are not causal. Worker representation, bargaining, non-retaliation, a confidential grievance channel, and an independent appeal are obligations. They are not weights that a better operating score can buy out.",
  };
}

export const COMMUNITY_PRESET: { market: LocalMarketInput; outcomes: CommunityOutcomeInput } = {
  market: {
    geography: "Illustrative metro labour market",
    illustrative: true,
    asOf: "2026-11-01",
    reviewDate: "2026-12-21",
    maxAgeDays: 730,
    legalFloorAnnualUsd: 31_200,
    livingWageAnnualUsd: 49_000,
    needsBufferPct: 10,
    marketPremiumPct: 5,
    priceIndex: 98,
    roles: [
      {
        roleId: "support",
        title: "Illustrative support role",
        count: 18,
        medianBaseUsd: 50_000,
        localOccupationMedianUsd: 47_000,
        nationalOccupationMedianUsd: 58_000,
      },
      {
        roleId: "operations",
        title: "Illustrative operations role",
        count: 11,
        medianBaseUsd: 70_000,
        localOccupationMedianUsd: 68_000,
        nationalOccupationMedianUsd: 71_000,
      },
    ],
  },
  outcomes: {
    scope: "Illustrative operator and its local suppliers",
    baseline: {
      realMedianWageIndex: 100,
      livingWageCoveragePct: 80,
      predictableSchedulePct: 62,
      voluntaryTurnoverPct: 19,
      injuriesPer100Fte: 2.4,
      grievancesResolvedOnTimePct: 70,
    },
    current: {
      realMedianWageIndex: 104,
      livingWageCoveragePct: 88,
      predictableSchedulePct: 75,
      voluntaryTurnoverPct: 16,
      injuriesPer100Fte: 1.8,
      grievancesResolvedOnTimePct: 84,
    },
    workerRights: {
      independentWorkerRepresentation: true,
      collectiveBargainingProtected: true,
      nonRetaliation: true,
      confidentialGrievanceChannel: true,
      independentAppeal: false,
    },
  },
};
