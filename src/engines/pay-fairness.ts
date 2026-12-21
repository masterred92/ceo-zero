import { round } from "./math";

export interface PayCohort {
  id: string;
  title: string;
  leadership: boolean;
  count: number;
  minBaseUsd: number;
  maxBaseUsd: number;
  medianBaseUsd: number;
  medianTotalUsd: number;
  bandMinUsd: number;
  bandMaxUsd: number;
}

export interface PayFairnessPolicy {
  annualBaseFloorUsd: number;
  peerSpreadThreshold: number;
  leadershipRatioThreshold: number;
  minimumCohortSize: number;
}

export interface PayFairnessResult {
  mode: "diagnostic-only";
  illustrative: boolean;
  reviewRequired: boolean;
  cohorts: {
    id: string;
    title: string;
    count: number;
    suppressed: boolean;
    medianBaseUsd?: number;
    medianTotalUsd?: number;
    baseSpreadPct?: number;
  }[];
  leadershipRatio: number | null;
  flagCounts: Record<string, number>;
  limitations: string[];
}

export const PAY_FAIRNESS_POLICY: PayFairnessPolicy = {
  annualBaseFloorUsd: 52_000,
  peerSpreadThreshold: 0.12,
  leadershipRatioThreshold: 8,
  minimumCohortSize: 5,
};

export function auditPayFairness(
  cohorts: PayCohort[],
  policy: PayFairnessPolicy = PAY_FAIRNESS_POLICY,
  illustrative = true,
): PayFairnessResult {
  if (!Number.isFinite(policy.annualBaseFloorUsd) || policy.annualBaseFloorUsd <= 0) {
    throw new Error("Base floor must be a positive amount.");
  }
  if (!Number.isFinite(policy.peerSpreadThreshold) || policy.peerSpreadThreshold < 0 || policy.peerSpreadThreshold > 1) {
    throw new Error("Peer spread threshold must be between 0 and 1.");
  }
  if (!Number.isFinite(policy.leadershipRatioThreshold) || policy.leadershipRatioThreshold < 1) {
    throw new Error("Leadership ratio threshold must be at least 1.");
  }
  if (!Number.isInteger(policy.minimumCohortSize) || policy.minimumCohortSize < 5) {
    throw new Error("Minimum cohort size must be an integer of at least 5 so published medians are not a small cell.");
  }
  const ids = new Set<string>();
  const flags: string[] = [];
  const published = cohorts.map((cohort) => {
    if (!cohort.id.trim() || ids.has(cohort.id)) throw new Error("Each cohort needs a unique id.");
    ids.add(cohort.id);
    if (!Number.isInteger(cohort.count) || cohort.count < 1) throw new Error(`${cohort.title} needs a positive integer count.`);
    for (const value of [cohort.minBaseUsd, cohort.maxBaseUsd, cohort.medianBaseUsd, cohort.medianTotalUsd, cohort.bandMinUsd, cohort.bandMaxUsd]) {
      if (!Number.isFinite(value) || value < 0) throw new Error(`${cohort.title} has a non-finite pay figure.`);
    }
    if (cohort.maxBaseUsd < cohort.minBaseUsd || cohort.bandMaxUsd < cohort.bandMinUsd) {
      throw new Error(`${cohort.title} has a reversed pay band.`);
    }
    if (cohort.count < policy.minimumCohortSize) {
      return { id: cohort.id, title: cohort.title, count: cohort.count, suppressed: true };
    }
    if (cohort.minBaseUsd < policy.annualBaseFloorUsd) flags.push("base-floor");
    if (cohort.minBaseUsd < cohort.bandMinUsd || cohort.maxBaseUsd > cohort.bandMaxUsd) flags.push("outside-band");
    const spread = cohort.medianBaseUsd === 0 ? 0 : (cohort.maxBaseUsd - cohort.minBaseUsd) / cohort.medianBaseUsd;
    if (spread > policy.peerSpreadThreshold) flags.push("peer-spread");
    return {
      id: cohort.id,
      title: cohort.title,
      count: cohort.count,
      suppressed: false,
      medianBaseUsd: round(cohort.medianBaseUsd, 2),
      medianTotalUsd: round(cohort.medianTotalUsd, 2),
      baseSpreadPct: round(spread * 100, 2),
    };
  });
  const leaders = cohorts.filter((cohort) => cohort.leadership && cohort.count >= policy.minimumCohortSize);
  const workers = cohorts.filter((cohort) => !cohort.leadership && cohort.count >= policy.minimumCohortSize);
  const leaderWeight = leaders.reduce((sum, cohort) => sum + cohort.count, 0);
  const workerWeight = workers.reduce((sum, cohort) => sum + cohort.count, 0);
  const leaderAvg = leaderWeight === 0 ? 0 : leaders.reduce((sum, cohort) => sum + cohort.medianTotalUsd * cohort.count, 0) / leaderWeight;
  const workerAvg = workerWeight === 0 ? 0 : workers.reduce((sum, cohort) => sum + cohort.medianTotalUsd * cohort.count, 0) / workerWeight;
  const leadershipRatio = leaders.length > 0 && workers.length > 0 && workerAvg > 0 ? round(leaderAvg / workerAvg, 2) : null;
  if (leadershipRatio !== null && leadershipRatio > policy.leadershipRatioThreshold) flags.push("leadership-ratio");
  const flagCounts: Record<string, number> = {};
  for (const flag of flags) flagCounts[flag] = (flagCounts[flag] ?? 0) + 1;
  return {
    mode: "diagnostic-only",
    illustrative,
    reviewRequired: flags.length > 0 || published.some((cohort) => cohort.suppressed) || leadershipRatio === null,
    cohorts: published,
    leadershipRatio,
    flagCounts,
    limitations: [
      "Cohorts are pre-aggregated. This diagnostic does not accept or return individual pay records.",
      "Unadjusted spreads are review signals, not findings of discrimination or a recommendation to cut pay.",
      "Small cohorts are suppressed. A missing ratio is incomplete coverage, not a clean bill of health.",
      illustrative ? "The built-in cohorts are synthetic." : "Operator-supplied aggregates still need an independent reviewer.",
    ],
  };
}

export const PAY_FAIRNESS_PRESET: PayCohort[] = [
  {
    id: "support",
    title: "Illustrative customer support cohort",
    leadership: false,
    count: 18,
    minBaseUsd: 46_000,
    maxBaseUsd: 61_000,
    medianBaseUsd: 54_000,
    medianTotalUsd: 62_000,
    bandMinUsd: 50_000,
    bandMaxUsd: 66_000,
  },
  {
    id: "operations",
    title: "Illustrative operations cohort",
    leadership: false,
    count: 11,
    minBaseUsd: 58_000,
    maxBaseUsd: 74_000,
    medianBaseUsd: 66_000,
    medianTotalUsd: 76_000,
    bandMinUsd: 58_000,
    bandMaxUsd: 78_000,
  },
  {
    id: "leadership",
    title: "Illustrative leadership cohort",
    leadership: true,
    count: 6,
    minBaseUsd: 280_000,
    maxBaseUsd: 460_000,
    medianBaseUsd: 340_000,
    medianTotalUsd: 720_000,
    bandMinUsd: 180_000,
    bandMaxUsd: 500_000,
  },
];
