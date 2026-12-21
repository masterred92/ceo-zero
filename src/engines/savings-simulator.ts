import { assertFinite, assertMoney, clamp, round } from "./math";
import type { CompanyTier } from "../types";
import { DEFAULT_AGENCY_PHI, TIER_EXEC_EQUITY, agencyOverheadDrag } from "./agency-drag";
import {
  lernerBenchmark,
  marketPassThroughCeiling,
  transitionTrajectory,
  CHARTER_MECHANISMS,
  type CharterMechanism,
  type LernerBenchmark,
  type MarketStructure,
  type PassThroughRegime,
  type TrajectoryYear,
} from "./market-structure";
import {
  compareIncentiveMechanisms,
  illustrativePeerCosts,
  type IncentiveComparison,
} from "./incentive-pricing";

export type { CharterMechanism, MarketStructure, PassThroughRegime };

export interface SavingsInput {
  label: string;
  tier: CompanyTier;
  illustrative: boolean;
  revenueUsd: number;
  ceoTotalCompUsd: number;
  otherNamedExecutiveCompUsd: number;
  perksUsd: number;
  consultingUsd: number;
  decisionDragUsd: number;
  redundancyRate: number;
  consultingReplaceRate: number;
  dragReplaceRate: number;
  consumerPassThrough: number;
  priceElasticity: number;
  unitsSold: number;
  currentPriceUsd: number;
  sharesOutstanding: number;
  marketStructure?: MarketStructure;
  passThroughRegime?: PassThroughRegime;
  charterMechanism?: CharterMechanism;
  execEquityShare?: number;
  agencyPhi?: number;
  operatingCashFlowUsd?: number;
  sharedSavingsTheta?: number;
}

export interface SavingsResult {
  label: string;
  tier: CompanyTier;
  illustrative: boolean;
  executiveOverheadUsd: number;
  freedExecutiveUsd: number;
  freedConsultingUsd: number;
  freedDragUsd: number;
  totalFreedUsd: number;
  consumerPoolUsd: number;
  shareholderPoolUsd: number;
  priceCutPerUnitUsd: number;
  newPriceUsd: number;
  priceChangePct: number;
  volumeChangePct: number;
  projectedUnits: number;
  directConsumerSavingsUsd: number;
  undeliverableConsumerUsd: number;
  fcfLiftUsd: number;
  dividendPerShareUsd: number;
  marketStructure: MarketStructure;
  passThroughRegime: PassThroughRegime;
  charterMechanism: CharterMechanism;
  marketPassThroughCeiling: number;
  effectivePassThrough: number;
  delivery: "price" | "rebate";
  rebatePerUnitUsd: number;
  agencyCostUsd: number;
  freedAgencyUsd: number;
  execEquityShare: number;
  lerner: LernerBenchmark;
  trajectory: TrajectoryYear[];
  incentives: IncentiveComparison;
  notes: string[];
}

export function simulateSavings(input: SavingsInput): SavingsResult {
  assertMoney(input.unitsSold, "Units sold", false);
  assertMoney(input.currentPriceUsd, "Current price", false);
  assertMoney(input.sharesOutstanding, "Shares outstanding", false);
  assertMoney(input.revenueUsd, "Revenue");
  assertMoney(input.ceoTotalCompUsd, "CEO total compensation");
  assertMoney(input.otherNamedExecutiveCompUsd, "Other named-executive compensation");
  assertMoney(input.perksUsd, "Perks");
  assertMoney(input.consultingUsd, "Consulting");
  assertMoney(input.decisionDragUsd, "Decision-drag cost");
  assertFinite(input.priceElasticity, "Price elasticity");
  assertFinite(input.redundancyRate, "Redundancy rate");
  assertFinite(input.consultingReplaceRate, "Consulting replace rate");
  assertFinite(input.dragReplaceRate, "Drag replace rate");
  assertFinite(input.consumerPassThrough, "Consumer pass-through");

  const redundancyRate = clamp(input.redundancyRate, 0, 1);
  const consultingReplaceRate = clamp(input.consultingReplaceRate, 0, 1);
  const dragReplaceRate = clamp(input.dragReplaceRate, 0, 1);
  const consumerPassThrough = clamp(input.consumerPassThrough, 0, 1);

  const executiveOverheadUsd = input.ceoTotalCompUsd + input.otherNamedExecutiveCompUsd + input.perksUsd;
  const freedExecutiveUsd = executiveOverheadUsd * redundancyRate;
  const freedConsultingUsd = input.consultingUsd * consultingReplaceRate;
  const freedDragUsd = input.decisionDragUsd * dragReplaceRate;
  const equity = input.execEquityShare ?? TIER_EXEC_EQUITY[input.tier];
  const agency = agencyOverheadDrag({
    phi: input.agencyPhi ?? DEFAULT_AGENCY_PHI,
    execEquityShare: equity,
    operatingCashFlowUsd: input.operatingCashFlowUsd ?? 0,
  });
  const freedAgencyUsd = agency.agencyCostUsd * redundancyRate;
  const totalFreedUsd = freedExecutiveUsd + freedConsultingUsd + freedDragUsd + freedAgencyUsd;

  const marketStructure = input.marketStructure ?? "oligopoly";
  const passThroughRegime = input.passThroughRegime ?? "charter-mandated";
  const charterMechanism = input.charterMechanism ?? "none";
  if (!["competitive", "monopolistic-competition", "oligopoly", "monopoly"].includes(marketStructure)) {
    throw new Error(`Unknown market structure: ${marketStructure}`);
  }
  if (!["market-only", "charter-mandated"].includes(passThroughRegime)) {
    throw new Error(`Unknown pass-through regime: ${passThroughRegime}`);
  }
  if (!CHARTER_MECHANISMS.includes(charterMechanism)) {
    throw new Error(`Unknown charter mechanism: ${charterMechanism}`);
  }
  const ceiling = marketPassThroughCeiling(marketStructure, input.priceElasticity);
  const lerner = lernerBenchmark(input.currentPriceUsd, input.priceElasticity);
  const marginalCost = lerner.impliedMarginalCostUsd ?? input.currentPriceUsd * 0.7;
  const atcBaseUsd = marginalCost + executiveOverheadUsd / input.unitsSold;
  const atcAfterUsd = marginalCost + Math.max(0, executiveOverheadUsd - freedExecutiveUsd) / input.unitsSold;
  const incentives = compareIncentiveMechanisms({
    firmId: "illustrative-firm",
    atcUsd: atcAfterUsd,
    atcBaseUsd,
    peers: illustrativePeerCosts(atcBaseUsd, "illustrative-firm"),
    theta: input.sharedSavingsTheta,
    illustrative: input.illustrative,
  });
  let consumerPoolUsd = 0;
  let delivery: "price" | "rebate" = "price";
  let forcedPrice: number | null = null;
  let mechanismNote = "";

  if (charterMechanism === "patronage-dividend") {
    consumerPoolUsd = freedExecutiveUsd;
    delivery = "rebate";
    forcedPrice = input.currentPriceUsd;
    mechanismNote =
      "Customer patronage dividend remits fixed executive-overhead savings as a year-end rebate. The list price stays on the MR = MC clearing.";
  } else if (charterMechanism === "atc-ceiling") {
    const fixedAfter = Math.max(0, executiveOverheadUsd - freedExecutiveUsd) / input.unitsSold;
    const averageCost = marginalCost + fixedAfter;
    const ceilingPrice = Math.max(marginalCost, averageCost);
    forcedPrice = Math.min(input.currentPriceUsd, ceilingPrice);
    consumerPoolUsd = (input.currentPriceUsd - forcedPrice) * input.unitsSold;
    mechanismNote = lerner.identified
      ? "Average-cost ceiling sets price at the new ATC, which falls by the fixed overhead removed. Price stays at or above marginal cost, so the ceiling does not create a shortage or leave the remaining fixed cost unrecovered when it binds."
      : "Elasticity does not identify marginal cost. The ceiling uses an illustrative variable-cost share of 70% of the current price. It is labeled as such and is not a measured cost.";
  } else if (charterMechanism === "yardstick-disclosure") {
    const gap = freedExecutiveUsd / input.unitsSold;
    const room = Math.max(0, input.currentPriceUsd - marginalCost);
    const cut = Math.min(gap, room);
    forcedPrice = input.currentPriceUsd - cut;
    consumerPoolUsd = cut * input.unitsSold;
    mechanismNote =
      "Yardstick disclosure publishes per-unit executive overhead. The illustrated Bertrand response matches the disclosed gap and stops at marginal cost.";
  } else if (charterMechanism === "naive-cost-plus") {
    const row = incentives.mechanisms.find((item) => item.id === "naive-cost-plus")!;
    forcedPrice = row.priceUsd;
    consumerPoolUsd = Math.max(0, (input.currentPriceUsd - (forcedPrice ?? input.currentPriceUsd)) * input.unitsSold);
    mechanismNote = row.xInefficiencyWarning ?? row.summary;
  } else if (charterMechanism === "exogenous-yardstick") {
    const row = incentives.mechanisms.find((item) => item.id === "exogenous-yardstick")!;
    forcedPrice = row.priceUsd;
    consumerPoolUsd = Math.max(0, (input.currentPriceUsd - (forcedPrice ?? input.currentPriceUsd)) * input.unitsSold);
    mechanismNote = row.summary;
  } else if (charterMechanism === "tapered-shared-savings") {
    const row = incentives.mechanisms.find((item) => item.id === "tapered-shared-savings")!;
    consumerPoolUsd = row.rebatePerUnitUsd * input.unitsSold;
    delivery = "rebate";
    forcedPrice = input.currentPriceUsd;
    mechanismNote = row.summary;
  } else if (passThroughRegime === "market-only") {
    consumerPoolUsd = totalFreedUsd * ceiling;
    mechanismNote =
      ceiling === 0
        ? "Market-only pass-through is zero in a monopoly or tight oligopoly. A fixed-cost cut does not move MR = MC. Consumer relief requires a charter rule."
        : "Market-only pass-through is capped by market structure. Competitive long-run entry can carry a fixed-cost cut through to price; monopolistic competition keeps a residual markup.";
  } else {
    consumerPoolUsd = totalFreedUsd * consumerPassThrough;
    mechanismNote = "Charter-mandated split commits the selected share of net savings to price relief or a customer rebate.";
  }

  consumerPoolUsd = Math.min(totalFreedUsd, Math.max(0, consumerPoolUsd));
  const shareholderPoolUsd = totalFreedUsd - consumerPoolUsd;
  const uncappedCut = delivery === "rebate" ? 0 : consumerPoolUsd / input.unitsSold;
  const priceCutPerUnitUsd =
    forcedPrice === null ? Math.min(uncappedCut, input.currentPriceUsd) : input.currentPriceUsd - forcedPrice;
  const undeliverableConsumerUsd =
    delivery === "rebate" ? 0 : Math.max(0, consumerPoolUsd - priceCutPerUnitUsd * input.unitsSold);
  const newPriceUsd = input.currentPriceUsd - priceCutPerUnitUsd;
  const priceChangePct = ((newPriceUsd - input.currentPriceUsd) / input.currentPriceUsd) * 100;
  const volumeChangePct = delivery === "rebate" ? 0 : input.priceElasticity * priceChangePct;
  const projectedUnits = Math.max(0, input.unitsSold * (1 + volumeChangePct / 100));
  const directConsumerSavingsUsd = delivery === "rebate" ? consumerPoolUsd : priceCutPerUnitUsd * input.unitsSold;
  const rebatePerUnitUsd = delivery === "rebate" ? consumerPoolUsd / input.unitsSold : 0;
  const dividendPerShareUsd = shareholderPoolUsd / input.sharesOutstanding;
  const trajectory = transitionTrajectory(
    marketStructure,
    passThroughRegime,
    charterMechanism,
    totalFreedUsd === 0 ? 0 : consumerPoolUsd / totalFreedUsd,
  );

  const notes = [
    input.illustrative
      ? `${input.label} is an illustrative archetype, not a real-company extract.`
      : `${input.label} uses figures supplied by the operator.`,
    "Freed capital equals replaced executive overhead, consulting layers, decision-drag cost, and the recoverable share of Smithian agency drag.",
    mechanismNote,
    agency.note,
    "Volume response uses a constant-elasticity approximation and is floored at zero units. A patronage rebate does not move the list price, so it does not move volume.",
    "A list-price cut cannot exceed the current price. Any consumer pool above that is undeliverable rather than pushed onto owners.",
    "This model is educational. It is not investment, tax, or legal advice.",
  ];
  if (input.revenueUsd > 0) {
    const implied = input.currentPriceUsd * input.unitsSold;
    if (Math.abs(implied - input.revenueUsd) / input.revenueUsd > 0.25) {
      notes.push(
        `Price times units (${round(implied, 0)} USD) differs from stated revenue by more than 25%. The price cut uses price and units.`,
      );
    }
  }
  if (undeliverableConsumerUsd > 0) {
    notes.push(
      `${round(undeliverableConsumerUsd, 0)} USD of the consumer pool cannot be delivered because the price would fall below zero.`,
    );
  }

  return {
    label: input.label,
    tier: input.tier,
    illustrative: input.illustrative,
    executiveOverheadUsd: round(executiveOverheadUsd, 2),
    freedExecutiveUsd: round(freedExecutiveUsd, 2),
    freedConsultingUsd: round(freedConsultingUsd, 2),
    freedDragUsd: round(freedDragUsd, 2),
    totalFreedUsd: round(totalFreedUsd, 2),
    consumerPoolUsd: round(consumerPoolUsd, 2),
    shareholderPoolUsd: round(shareholderPoolUsd, 2),
    priceCutPerUnitUsd: round(priceCutPerUnitUsd, 4),
    newPriceUsd: round(newPriceUsd, 4),
    priceChangePct: round(priceChangePct, 3),
    volumeChangePct: round(volumeChangePct, 3),
    projectedUnits: round(projectedUnits, 2),
    directConsumerSavingsUsd: round(directConsumerSavingsUsd, 2),
    undeliverableConsumerUsd: round(undeliverableConsumerUsd, 2),
    fcfLiftUsd: round(shareholderPoolUsd, 2),
    dividendPerShareUsd: round(dividendPerShareUsd, 4),
    marketStructure,
    passThroughRegime,
    charterMechanism,
    marketPassThroughCeiling: round(ceiling, 4),
    effectivePassThrough: totalFreedUsd === 0 ? 0 : round(consumerPoolUsd / totalFreedUsd, 4),
    delivery,
    rebatePerUnitUsd: round(rebatePerUnitUsd, 4),
    agencyCostUsd: agency.agencyCostUsd,
    freedAgencyUsd: round(freedAgencyUsd, 2),
    execEquityShare: equity,
    lerner,
    trajectory,
    incentives,
    notes,
  };
}

export const SAVINGS_PRESETS: Record<string, SavingsInput> = {
  "illustrative-sp500-consumer-retailer": {
    label: "Illustrative S&P 500 Consumer Retailer Archetype",
    tier: "sp500",
    illustrative: true,
    revenueUsd: 42_000_000_000,
    ceoTotalCompUsd: 18_500_000,
    otherNamedExecutiveCompUsd: 46_000_000,
    perksUsd: 4_200_000,
    consultingUsd: 85_000_000,
    decisionDragUsd: 120_000_000,
    redundancyRate: 0.62,
    consultingReplaceRate: 0.45,
    dragReplaceRate: 0.35,
    consumerPassThrough: 0.55,
    priceElasticity: -1.15,
    unitsSold: 1_850_000_000,
    currentPriceUsd: 22.7,
    sharesOutstanding: 980_000_000,
  },
  "illustrative-midmarket-manufacturer": {
    label: "Illustrative Mid-Market Manufacturer Archetype",
    tier: "midmarket",
    illustrative: true,
    revenueUsd: 860_000_000,
    ceoTotalCompUsd: 3_400_000,
    otherNamedExecutiveCompUsd: 7_800_000,
    perksUsd: 620_000,
    consultingUsd: 9_500_000,
    decisionDragUsd: 14_000_000,
    redundancyRate: 0.58,
    consultingReplaceRate: 0.4,
    dragReplaceRate: 0.38,
    consumerPassThrough: 0.5,
    priceElasticity: -0.95,
    unitsSold: 12_400_000,
    currentPriceUsd: 69.35,
    sharesOutstanding: 28_000_000,
  },
  "illustrative-growth-startup": {
    label: "Illustrative Venture / Growth Startup Archetype",
    tier: "startup",
    illustrative: true,
    revenueUsd: 28_000_000,
    ceoTotalCompUsd: 420_000,
    otherNamedExecutiveCompUsd: 1_150_000,
    perksUsd: 80_000,
    consultingUsd: 640_000,
    decisionDragUsd: 1_100_000,
    redundancyRate: 0.48,
    consultingReplaceRate: 0.35,
    dragReplaceRate: 0.42,
    consumerPassThrough: 0.6,
    priceElasticity: -1.4,
    unitsSold: 410_000,
    currentPriceUsd: 68.29,
    sharesOutstanding: 12_000_000,
  },
};

export function savingsToMarkdown(result: SavingsResult): string {
  return [
    `# Consumer & Shareholder Savings — ${result.label}`,
    "",
    result.illustrative
      ? "_Illustrative archetype. Not a real-company filing extract._"
      : "_Operator-supplied figures._",
    "",
    `- Executive overhead: $${result.executiveOverheadUsd.toLocaleString()}`,
    `- Total capital freed: $${result.totalFreedUsd.toLocaleString()}`,
    `- Consumer pool: $${result.consumerPoolUsd.toLocaleString()}`,
    `- Shareholder FCF lift: $${result.fcfLiftUsd.toLocaleString()}`,
    `- Price cut per unit: $${result.priceCutPerUnitUsd}`,
    `- New price: $${result.newPriceUsd} (${result.priceChangePct}%)`,
    `- Volume change: ${result.volumeChangePct}%`,
    `- Dividend / share equivalent: $${result.dividendPerShareUsd}`,
    `- Market structure: ${result.marketStructure}`,
    `- Pass-through regime: ${result.passThroughRegime}`,
    `- Charter mechanism: ${result.charterMechanism}`,
    `- Market ceiling: ${result.marketPassThroughCeiling}`,
    `- Agency drag: $${result.agencyCostUsd.toLocaleString()} at executive equity ${(result.execEquityShare * 100).toFixed(1)}%`,
    "",
    "## Incentive contrast",
    "",
    ...result.incentives.mechanisms.map(
      (row) =>
        `- ${row.label}: ${row.formula}. Marginal retention ${(row.marginalRetentionRate * 100).toFixed(0)}%. ${row.xInefficiencyWarning ?? row.summary}`,
    ),
    "",
    "## 1 / 5 / 10 year trajectory",
    "",
    ...result.trajectory.map((year) => `- Year ${year.year}: consumer ${(year.consumerPassThrough * 100).toFixed(1)}%. ${year.narrative}`),
    "",
    "## Lerner reference",
    "",
    result.lerner.note,
    "",
    "## Notes",
    ...result.notes.map((note) => `- ${note}`),
    "",
  ].join("\n");
}
