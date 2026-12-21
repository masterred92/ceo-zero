import { assertFinite, assertMoney, clamp, npv, paybackYears, round } from "./math";

export type CapitalUseCategory =
  | "rd"
  | "capacity"
  | "debt_paydown"
  | "consumer_price_cut"
  | "dividend"
  | "buyback"
  | "ma"
  | "maintenance";

export interface CapitalUse {
  id: string;
  name: string;
  category: CapitalUseCategory;
  investmentUsd: number;
  annualCashFlows: number[];
  riskScore: number;
  organicAlternativeNpvUsd?: number;
  ceoCompLinked?: boolean;
  strategicNote?: string;
  strategicInnovation?: boolean;
}

export interface AllocatorInput {
  wacc: number;
  availableCapitalUsd: number;
  minCashReserveUsd?: number;
  uses: CapitalUse[];
  volatility?: number;
  uncertaintySensitivity?: number;
  innovationSleeveShare?: number;
}

export type AllocationDecision = "fund" | "partial" | "defer" | "reject";

export interface ScoredCapitalUse {
  id: string;
  name: string;
  category: CapitalUseCategory;
  investmentUsd: number;
  npvUsd: number;
  roic: number;
  waccSpread: number;
  paybackYears: number | null;
  baseRateHaircut: number;
  riskHaircut: number;
  empirePenalty: number;
  consumerBonus: number;
  adjustedNpvUsd: number;
  score: number;
  uncertaintyDiscount: number;
  strategicInnovation: boolean;
  allocatedUsd: number;
  decision: AllocationDecision;
  justification: string[];
}

export interface AllocationPlan {
  wacc: number;
  availableCapitalUsd: number;
  deployableCapitalUsd: number;
  allocatedUsd: number;
  residualUsd: number;
  uncertaintyDiscount: number;
  innovationSleeveUsd: number;
  ranked: ScoredCapitalUse[];
  summary: string[];
}

const BASE_RATE_HAIRCUT: Record<CapitalUseCategory, number> = {
  rd: 0.15,
  capacity: 0.1,
  debt_paydown: 0.02,
  consumer_price_cut: 0.08,
  dividend: 0,
  buyback: 0.12,
  ma: 0.42,
  maintenance: 0.05,
};

export const CAPITAL_USE_CATEGORIES = [
  "rd",
  "capacity",
  "debt_paydown",
  "consumer_price_cut",
  "dividend",
  "buyback",
  "ma",
  "maintenance",
] as const satisfies readonly CapitalUseCategory[];

const CATEGORY_LABEL: Record<CapitalUseCategory, string> = {
  rd: "R&D",
  capacity: "capacity expansion",
  debt_paydown: "debt paydown",
  consumer_price_cut: "consumer price cut",
  dividend: "dividend",
  buyback: "share buyback",
  ma: "acquisition",
  maintenance: "maintenance / safety",
};

function investedCapital(use: CapitalUse): number {
  return Math.max(use.investmentUsd, 1);
}

function estimateRoic(use: CapitalUse): number {
  if (use.annualCashFlows.length === 0) return 0;
  const averageCash = use.annualCashFlows.reduce((a, b) => a + b, 0) / use.annualCashFlows.length;
  return averageCash / investedCapital(use);
}

function assertUse(use: CapitalUse): void {
  if (!use.id.trim() || !use.name.trim()) throw new Error("Each capital use needs an id and a name.");
  if (!CAPITAL_USE_CATEGORIES.includes(use.category)) {
    throw new Error(`Unknown capital use category "${String(use.category)}".`);
  }
  assertMoney(use.investmentUsd, `${use.name} investment`);
  assertFinite(use.riskScore, `${use.name} risk score`);
  if (!use.annualCashFlows.every((flow) => Number.isFinite(flow))) {
    throw new Error(`${use.name} cash flows must be finite.`);
  }
  if (use.organicAlternativeNpvUsd !== undefined) {
    assertFinite(use.organicAlternativeNpvUsd, `${use.name} organic alternative NPV`);
  }
}

export function scoreCapitalUse(
  use: CapitalUse,
  wacc: number,
  options?: { volatility?: number; uncertaintySensitivity?: number },
): Omit<ScoredCapitalUse, "allocatedUsd" | "decision"> {
  assertFinite(wacc, "WACC");
  if (wacc <= -1) throw new Error("WACC must be greater than -100%.");
  assertUse(use);
  const volatility = options?.volatility ?? 0;
  const mu = options?.uncertaintySensitivity ?? 0;
  if (!Number.isFinite(volatility) || volatility < 0) throw new Error("Volatility must be a non-negative finite number.");
  if (!Number.isFinite(mu) || mu < 0) throw new Error("Uncertainty sensitivity must be a non-negative finite number.");
  const riskScore = clamp(use.riskScore, 0, 1);
  const forecast = use.category !== "maintenance" && use.category !== "debt_paydown" && use.category !== "dividend";
  const uncertaintyDiscount = forecast ? Math.exp(-mu * volatility) : 1;
  const rawNpv = use.category === "dividend" ? 0 : npv(wacc, use.annualCashFlows, use.investmentUsd);
  const projectNpv =
    !forecast || uncertaintyDiscount === 1
      ? rawNpv
      : rawNpv >= 0
        ? rawNpv * uncertaintyDiscount
        : rawNpv / Math.max(uncertaintyDiscount, 1e-6);
  const roic = use.category === "dividend" ? wacc : estimateRoic(use);
  const waccSpread = roic - wacc;
  const payback = paybackYears(use.investmentUsd, use.annualCashFlows);
  const baseRateHaircut = BASE_RATE_HAIRCUT[use.category];
  const riskHaircut = riskScore * 0.25;

  let empirePenalty = 0;
  if (use.category === "ma") {
    empirePenalty += 0.18;
    if (use.ceoCompLinked) empirePenalty += 0.12;
    if (
      typeof use.organicAlternativeNpvUsd === "number" &&
      use.organicAlternativeNpvUsd > projectNpv
    ) {
      empirePenalty += 0.1;
    }
  }
  if (use.category === "buyback" && waccSpread < 0.02) {
    empirePenalty += 0.06;
  }

  const consumerBonus =
    use.category === "consumer_price_cut" ? Math.max(0, use.investmentUsd * 0.08) : 0;

  const totalHaircut = clamp(baseRateHaircut + riskHaircut + empirePenalty, 0, 0.9);
  const adjustedNpvUsd = projectNpv * (1 - totalHaircut) + consumerBonus;
  const paybackPenalty = payback === null ? 8 : payback;
  const score =
    adjustedNpvUsd / investedCapital(use) + waccSpread * 1.5 - paybackPenalty * 0.04 + (use.category === "consumer_price_cut" ? 0.08 : 0);

  const justification: string[] = [
    `${use.name} is scored as ${CATEGORY_LABEL[use.category]}.`,
    use.category === "dividend"
      ? "Dividend NPV is modeled as a residual owner transfer after productive uses, not as an operating project."
      : use.category === "debt_paydown"
        ? `Debt-paydown NPV subtracts the cash used to retire principal. Interest saved is not treated as free cash. NPV at WACC ${(wacc * 100).toFixed(1)}% is ${round(projectNpv, 0)} USD.`
        : `NPV at WACC ${(wacc * 100).toFixed(1)}% after the uncertainty factor ${uncertaintyDiscount.toFixed(3)} is ${round(projectNpv, 0)} USD. Higher volatility cannot make a forecast look better.`,
    `ROIC ${(roic * 100).toFixed(1)}% versus WACC spread ${(waccSpread * 100).toFixed(1)} pts.`,
    payback === null
      ? "Payback does not occur inside the modeled cash-flow window."
      : `Payback period is ${payback.toFixed(2)} years.`,
    `Illustrative base-rate haircut ${(baseRateHaircut * 100).toFixed(0)}% plus risk haircut ${(riskHaircut * 100).toFixed(0)}%.`,
  ];

  if (empirePenalty > 0) {
    justification.push(
      `Anti-empire / short-termism penalty ${(empirePenalty * 100).toFixed(0)}% applied.`,
    );
  }
  if (consumerBonus > 0) {
    justification.push(
      `Consumer-welfare bonus ${round(consumerBonus, 0)} USD added for a direct price reduction.`,
    );
  }
  if (use.strategicNote) justification.push(use.strategicNote);

  return {
    id: use.id,
    name: use.name,
    category: use.category,
    investmentUsd: use.investmentUsd,
    npvUsd: round(projectNpv, 2),
    roic: round(roic, 4),
    waccSpread: round(waccSpread, 4),
    paybackYears: payback,
    baseRateHaircut,
    riskHaircut: round(riskHaircut, 4),
    empirePenalty: round(empirePenalty, 4),
    consumerBonus: round(consumerBonus, 2),
    adjustedNpvUsd: round(adjustedNpvUsd, 2),
    score: round(score, 4),
    uncertaintyDiscount: round(uncertaintyDiscount, 6),
    strategicInnovation: Boolean(use.strategicInnovation),
    justification,
  };
}

export function allocateCapital(input: AllocatorInput): AllocationPlan {
  assertFinite(input.wacc, "WACC");
  if (input.wacc <= -1) {
    throw new Error("WACC must be greater than -100%.");
  }
  assertMoney(input.availableCapitalUsd, "Available capital");
  if (input.minCashReserveUsd !== undefined) assertMoney(input.minCashReserveUsd, "Cash reserve");
  const sleeveShare = input.innovationSleeveShare ?? 0;
  const volatility = input.volatility ?? 0;
  const mu = input.uncertaintySensitivity ?? 0;
  if (!Number.isFinite(volatility) || volatility < 0) throw new Error("Volatility must be a non-negative finite number.");
  if (!Number.isFinite(mu) || mu < 0) throw new Error("Uncertainty sensitivity must be a non-negative finite number.");
  if (!Number.isFinite(sleeveShare) || sleeveShare < 0 || sleeveShare > 1) {
    throw new Error("Innovation sleeve share must be between 0 and 1.");
  }
  if (input.uses.length === 0) {
    throw new Error("At least one capital use is required.");
  }

  const reserve = Math.max(0, input.minCashReserveUsd ?? 0);
  const deployable = Math.max(0, input.availableCapitalUsd - reserve);
  const scoreOptions = { volatility, uncertaintySensitivity: mu };
  const scored = input.uses
    .map((use) => scoreCapitalUse(use, input.wacc, scoreOptions))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const maintenance = scored.filter((item) => item.category === "maintenance" && item.investmentUsd > 0);

  let remaining = deployable;
  const decisions = new Map<string, Pick<ScoredCapitalUse, "allocatedUsd" | "decision" | "justification">>();
  const assign = (
    item: (typeof scored)[number],
    allocatedUsd: number,
    decision: AllocationDecision,
    extra: string,
  ) => {
    decisions.set(item.id, {
      allocatedUsd: round(allocatedUsd, 2),
      decision,
      justification: [...item.justification, extra].filter((line) => line.length > 0),
    });
  };

  for (const item of maintenance) {
    if (remaining <= 0) {
      assign(item, 0, "defer", "Deferred: deployable capital is exhausted.");
      continue;
    }
    const allocatedUsd = Math.min(item.investmentUsd, remaining);
    remaining -= allocatedUsd;
    const decision: AllocationDecision = allocatedUsd >= item.investmentUsd - 0.01 ? "fund" : "partial";
    assign(
      item,
      allocatedUsd,
      decision,
      decision === "fund"
        ? `Maintenance reserved in full at ${round(allocatedUsd, 0)} USD before discretionary ranking.`
        : `Maintenance partially reserved at ${round(allocatedUsd, 0)} USD.`,
    );
  }

  const sleeveBudget = remaining * sleeveShare;
  let sleeveLeft = sleeveBudget;
  let sleeveSpent = 0;
  for (const item of scored.filter((candidate) => candidate.strategicInnovation && candidate.adjustedNpvUsd < 0)) {
    if (decisions.has(item.id) || sleeveLeft <= 0) continue;
    const allocatedUsd = Math.min(item.investmentUsd, sleeveLeft);
    sleeveLeft -= allocatedUsd;
    sleeveSpent += allocatedUsd;
    remaining -= allocatedUsd;
    const decision: AllocationDecision = allocatedUsd >= item.investmentUsd - 0.01 ? "fund" : "partial";
    assign(
      item,
      allocatedUsd,
      decision,
      "Funded from the bounded human-governed strategic innovation sleeve. Static NPV is negative; the sleeve keeps a Schumpeterian bet from being starved.",
    );
  }

  const discretionary = scored.filter((item) => !decisions.has(item.id));
  for (const item of discretionary) {
    const reject = item.adjustedNpvUsd < 0 || (item.category === "ma" && item.score < 0);
    if (reject) {
      assign(item, 0, "reject", "Rejected: risk-adjusted NPV is negative or the acquisition fails the empire-building screen.");
      continue;
    }
    if (remaining <= 0) {
      assign(item, 0, "defer", "Deferred: deployable capital is exhausted.");
      continue;
    }
    const allocatedUsd = Math.min(item.investmentUsd, remaining);
    remaining -= allocatedUsd;
    const decision: AllocationDecision = allocatedUsd >= item.investmentUsd - 0.01 ? "fund" : "partial";
    assign(
      item,
      allocatedUsd,
      decision,
      decision === "fund"
        ? `Funded in full at ${round(allocatedUsd, 0)} USD.`
        : `Partially funded at ${round(allocatedUsd, 0)} USD of ${round(item.investmentUsd, 0)} USD requested.`,
    );
  }

  const ranked: ScoredCapitalUse[] = scored.map((item) => {
    const decision = decisions.get(item.id);
    if (!decision) throw new Error(`Missing allocation for ${item.id}.`);
    return { ...item, ...decision };
  });

  const allocatedUsd = round(
    ranked.reduce((acc, item) => acc + item.allocatedUsd, 0),
    2,
  );

  return {
    wacc: input.wacc,
    availableCapitalUsd: input.availableCapitalUsd,
    deployableCapitalUsd: round(deployable, 2),
    allocatedUsd,
    residualUsd: round(deployable - allocatedUsd, 2),
    uncertaintyDiscount: round(Math.exp(-mu * volatility), 6),
    innovationSleeveUsd: round(sleeveSpent, 2),
    ranked,
    summary: [
      `Deployable capital ${round(deployable, 0)} USD after reserve ${round(reserve, 0)} USD.`,
      `Allocated ${round(allocatedUsd, 0)} USD across ${ranked.filter((item) => item.allocatedUsd > 0).length} uses.`,
      `Top-ranked use: ${ranked[0]?.name ?? "n/a"}.`,
      "Haircuts, the Knightian uncertainty factor exp(−mu × volatility), and the innovation sleeve are illustrative governance parameters, not forecasts.",
    ],
  };
}

export const CAPITAL_ALLOCATOR_PRESETS: Record<string, AllocatorInput> = {
  "illustrative-sp500-retailer": {
    wacc: 0.085,
    availableCapitalUsd: 2_400_000_000,
    minCashReserveUsd: 400_000_000,
    uses: [
      {
        id: "price-cut",
        name: "Everyday price reduction program",
        category: "consumer_price_cut",
        investmentUsd: 350_000_000,
        annualCashFlows: [40_000_000, 70_000_000, 95_000_000, 110_000_000, 120_000_000],
        riskScore: 0.25,
        strategicNote: "Volume recovery is modeled conservatively; consumer surplus is the primary objective.",
      },
      {
        id: "maint",
        name: "Store safety and cold-chain maintenance",
        category: "maintenance",
        investmentUsd: 180_000_000,
        annualCashFlows: [50_000_000, 50_000_000, 50_000_000, 50_000_000],
        riskScore: 0.1,
      },
      {
        id: "rd",
        name: "Private-label quality R&D",
        category: "rd",
        investmentUsd: 220_000_000,
        annualCashFlows: [20_000_000, 55_000_000, 80_000_000, 90_000_000, 90_000_000],
        riskScore: 0.35,
        strategicInnovation: true,
      },
      {
        id: "capacity",
        name: "Regional distribution capacity",
        category: "capacity",
        investmentUsd: 410_000_000,
        annualCashFlows: [30_000_000, 70_000_000, 95_000_000, 110_000_000, 110_000_000],
        riskScore: 0.3,
      },
      {
        id: "debt",
        name: "Term-loan paydown",
        category: "debt_paydown",
        investmentUsd: 300_000_000,
        annualCashFlows: [24_000_000, 24_000_000, 24_000_000, 24_000_000, 24_000_000],
        riskScore: 0.05,
      },
      {
        id: "dividend",
        name: "Ordinary dividend",
        category: "dividend",
        investmentUsd: 280_000_000,
        annualCashFlows: [280_000_000],
        riskScore: 0.05,
      },
      {
        id: "buyback",
        name: "Opportunistic buyback",
        category: "buyback",
        investmentUsd: 500_000_000,
        annualCashFlows: [18_000_000, 18_000_000, 18_000_000, 18_000_000, 18_000_000],
        riskScore: 0.4,
      },
      {
        id: "ma",
        name: "Adjacent-banner acquisition",
        category: "ma",
        investmentUsd: 1_100_000_000,
        annualCashFlows: [40_000_000, 70_000_000, 90_000_000, 100_000_000, 110_000_000],
        riskScore: 0.7,
        organicAlternativeNpvUsd: 180_000_000,
        ceoCompLinked: true,
        strategicNote: "Deal size is linked to the CEO annual bonus scorecard in this illustrative case.",
      },
    ],
  },
  "illustrative-midmarket": {
    wacc: 0.11,
    availableCapitalUsd: 48_000_000,
    minCashReserveUsd: 8_000_000,
    uses: [
      {
        id: "price-cut",
        name: "List-price rollback on core SKUs",
        category: "consumer_price_cut",
        investmentUsd: 6_000_000,
        annualCashFlows: [1_200_000, 1_800_000, 2_100_000, 2_200_000],
        riskScore: 0.28,
      },
      {
        id: "rd",
        name: "Product reliability engineering",
        category: "rd",
        investmentUsd: 7_500_000,
        annualCashFlows: [800_000, 2_000_000, 2_800_000, 3_000_000],
        riskScore: 0.32,
        strategicInnovation: true,
      },
      {
        id: "capacity",
        name: "Second-shift line expansion",
        category: "capacity",
        investmentUsd: 9_000_000,
        annualCashFlows: [1_500_000, 2_800_000, 3_200_000, 3_200_000],
        riskScore: 0.3,
      },
      {
        id: "debt",
        name: "Revolver paydown",
        category: "debt_paydown",
        investmentUsd: 5_000_000,
        annualCashFlows: [550_000, 550_000, 550_000, 550_000],
        riskScore: 0.08,
      },
      {
        id: "dividend",
        name: "Owner dividend",
        category: "dividend",
        investmentUsd: 4_000_000,
        annualCashFlows: [4_000_000],
        riskScore: 0.05,
      },
      {
        id: "ma",
        name: "Bolt-on competitor purchase",
        category: "ma",
        investmentUsd: 22_000_000,
        annualCashFlows: [1_200_000, 2_000_000, 2_400_000, 2_600_000],
        riskScore: 0.62,
        organicAlternativeNpvUsd: 3_400_000,
        ceoCompLinked: false,
      },
    ],
  },
  "illustrative-startup": {
    wacc: 0.18,
    availableCapitalUsd: 6_500_000,
    minCashReserveUsd: 1_500_000,
    uses: [
      {
        id: "rd",
        name: "Core product iteration",
        category: "rd",
        investmentUsd: 2_200_000,
        annualCashFlows: [200_000, 900_000, 1_600_000, 1_800_000],
        riskScore: 0.45,
        strategicInnovation: true,
      },
      {
        id: "price-cut",
        name: "Onboarding price reduction for new cohorts",
        category: "consumer_price_cut",
        investmentUsd: 700_000,
        annualCashFlows: [180_000, 260_000, 310_000, 280_000],
        riskScore: 0.22,
      },
      {
        id: "capacity",
        name: "Support capacity for current demand",
        category: "capacity",
        investmentUsd: 900_000,
        annualCashFlows: [250_000, 400_000, 420_000],
        riskScore: 0.25,
      },
      {
        id: "maint",
        name: "Security and uptime maintenance",
        category: "maintenance",
        investmentUsd: 400_000,
        annualCashFlows: [120_000, 120_000, 120_000],
        riskScore: 0.1,
      },
      {
        id: "ma",
        name: "Acqui-hire of adjacent startup",
        category: "ma",
        investmentUsd: 3_800_000,
        annualCashFlows: [100_000, 300_000, 500_000],
        riskScore: 0.75,
        organicAlternativeNpvUsd: 600_000,
        ceoCompLinked: true,
      },
    ],
  },
};
