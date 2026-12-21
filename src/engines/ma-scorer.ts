import { clamp, round } from "./math";

export interface DealInput {
  targetName: string;
  purchasePriceUsd: number;
  acquirerEquityUsd: number;
  goodwillUsd: number;
  claimedSynergiesAnnualUsd: number;
  synergyEvidenceScore: number;
  organicAlternativeNpvUsd: number;
  dealNpvUsd: number;
  ceoBonusLinkedToDealSize: boolean;
  relatedParty: boolean;
  integrationComplexity: number;
  culturalDistance: number;
  sectorFailureRate: number;
}

export type DealVerdict = "Go" | "Pause" | "Reject";

export interface DealScore {
  targetName: string;
  riskScore: number;
  verdict: DealVerdict;
  goodwillToEquity: number;
  synergyToPrice: number;
  components: { id: string; label: string; points: number; note: string }[];
  memo: string;
}

export function scoreDeal(input: DealInput): DealScore {
  if (!Number.isFinite(input.purchasePriceUsd) || input.purchasePriceUsd <= 0) {
    throw new Error("Purchase price must be a finite positive amount.");
  }
  if (!Number.isFinite(input.acquirerEquityUsd) || input.acquirerEquityUsd <= 0) {
    throw new Error("Acquirer equity must be a finite positive amount.");
  }
  for (const [label, value] of [
    ["Goodwill", input.goodwillUsd],
    ["Claimed synergies", input.claimedSynergiesAnnualUsd],
    ["Synergy evidence", input.synergyEvidenceScore],
    ["Organic alternative NPV", input.organicAlternativeNpvUsd],
    ["Deal NPV", input.dealNpvUsd],
    ["Integration complexity", input.integrationComplexity],
    ["Cultural distance", input.culturalDistance],
    ["Sector failure rate", input.sectorFailureRate],
  ] as const) {
    if (!Number.isFinite(value)) throw new Error(`${label} must be finite.`);
  }

  const goodwillToEquity = input.goodwillUsd / input.acquirerEquityUsd;
  const synergyToPrice = input.claimedSynergiesAnnualUsd / input.purchasePriceUsd;
  const evidence = clamp(input.synergyEvidenceScore, 0, 1);
  const complexity = clamp(input.integrationComplexity, 0, 1);
  const culture = clamp(input.culturalDistance, 0, 1);
  const failureRate = clamp(input.sectorFailureRate, 0, 1);

  const components: DealScore["components"] = [];

  const baseRatePoints = round(failureRate * 28, 2);
  components.push({
    id: "base-rate",
    label: "Historical M&A base-rate penalty",
    points: baseRatePoints,
    note: `Illustrative sector failure-rate parameter ${round(failureRate * 100, 1)}%.`,
  });

  let synergyPoints = 0;
  if (synergyToPrice > 0.08 && evidence < 0.55) {
    synergyPoints = round(18 * (1 - evidence) + Math.min(10, synergyToPrice * 40), 2);
  } else if (synergyToPrice > 0.12) {
    synergyPoints = 8;
  }
  components.push({
    id: "synergy",
    label: "Synergy-inflation risk",
    points: synergyPoints,
    note: `Claimed annual synergies are ${round(synergyToPrice * 100, 1)}% of price with evidence score ${round(evidence, 2)}.`,
  });

  const goodwillPoints = round(clamp(goodwillToEquity, 0, 1.5) * 16, 2);
  components.push({
    id: "goodwill",
    label: "Goodwill-to-equity load",
    points: goodwillPoints,
    note: `Goodwill equals ${round(goodwillToEquity * 100, 1)}% of acquirer equity.`,
  });

  const compPoints = input.ceoBonusLinkedToDealSize ? 14 : 0;
  components.push({
    id: "comp-link",
    label: "CEO compensation-link conflict",
    points: compPoints,
    note: input.ceoBonusLinkedToDealSize
      ? "Deal size feeds the CEO bonus scorecard."
      : "No deal-size compensation link was declared.",
  });

  const organicPoints = input.organicAlternativeNpvUsd > input.dealNpvUsd ? 12 : 0;
  components.push({
    id: "organic",
    label: "Organic alternative dominates",
    points: organicPoints,
    note:
      organicPoints > 0
        ? "Modeled organic alternative NPV exceeds deal NPV."
        : "Deal NPV is at least as high as the organic alternative on the supplied figures.",
  });

  const relatedPoints = input.relatedParty ? 16 : 0;
  components.push({
    id: "related",
    label: "Related-party flag",
    points: relatedPoints,
    note: input.relatedParty ? "Related-party interest declared." : "No related-party interest declared.",
  });

  const integrationPoints = round((complexity * 0.6 + culture * 0.4) * 12, 2);
  components.push({
    id: "integration",
    label: "Integration and culture load",
    points: integrationPoints,
    note: `Complexity ${round(complexity, 2)}, cultural distance ${round(culture, 2)}.`,
  });

  const riskScore = round(
    clamp(
      components.reduce((acc, item) => acc + item.points, 0),
      0,
      100,
    ),
    2,
  );

  let verdict: DealVerdict = "Go";
  if (riskScore >= 62 || input.relatedParty) verdict = "Reject";
  else if (riskScore >= 38) verdict = "Pause";

  const memo = [
    `# M&A Governance Memo — ${input.targetName}`,
    "",
    `**Verdict:** ${verdict}`,
    `**Risk score:** ${riskScore} / 100`,
    "",
    "## Screen",
    ...components.map((item) => `- ${item.label}: ${item.points} pts. ${item.note}`),
    "",
    "## Governance note",
    "This memo is a deterministic red-flag screen using illustrative parameters. It is not a fairness opinion, valuation, or legal advice. A board may override with a written record.",
    "",
  ].join("\n");

  return {
    targetName: input.targetName,
    riskScore,
    verdict,
    goodwillToEquity: round(goodwillToEquity, 4),
    synergyToPrice: round(synergyToPrice, 4),
    components,
    memo,
  };
}

export const MA_SCORER_PRESETS: Record<string, DealInput> = {
  "empire-adjacent-banner": {
    targetName: "Illustrative adjacent-banner target",
    purchasePriceUsd: 1_100_000_000,
    acquirerEquityUsd: 4_800_000_000,
    goodwillUsd: 620_000_000,
    claimedSynergiesAnnualUsd: 140_000_000,
    synergyEvidenceScore: 0.28,
    organicAlternativeNpvUsd: 180_000_000,
    dealNpvUsd: 40_000_000,
    ceoBonusLinkedToDealSize: true,
    relatedParty: false,
    integrationComplexity: 0.7,
    culturalDistance: 0.55,
    sectorFailureRate: 0.6,
  },
  "disciplined-capability-bolt-on": {
    targetName: "Illustrative capability bolt-on",
    purchasePriceUsd: 42_000_000,
    acquirerEquityUsd: 4_800_000_000,
    goodwillUsd: 9_000_000,
    claimedSynergiesAnnualUsd: 1_400_000,
    synergyEvidenceScore: 0.72,
    organicAlternativeNpvUsd: 6_000_000,
    dealNpvUsd: 11_500_000,
    ceoBonusLinkedToDealSize: false,
    relatedParty: false,
    integrationComplexity: 0.28,
    culturalDistance: 0.22,
    sectorFailureRate: 0.45,
  },
  "related-party-pause": {
    targetName: "Illustrative related-party target",
    purchasePriceUsd: 75_000_000,
    acquirerEquityUsd: 900_000_000,
    goodwillUsd: 30_000_000,
    claimedSynergiesAnnualUsd: 4_000_000,
    synergyEvidenceScore: 0.4,
    organicAlternativeNpvUsd: 8_000_000,
    dealNpvUsd: 5_000_000,
    ceoBonusLinkedToDealSize: false,
    relatedParty: true,
    integrationComplexity: 0.4,
    culturalDistance: 0.3,
    sectorFailureRate: 0.5,
  },
};
