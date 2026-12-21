import { assertFinite, assertMoney, clamp, round } from "./math";
import type { CompanyTier } from "../types";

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

  const executiveOverheadUsd =
    input.ceoTotalCompUsd + input.otherNamedExecutiveCompUsd + input.perksUsd;
  const freedExecutiveUsd = executiveOverheadUsd * redundancyRate;
  const freedConsultingUsd = input.consultingUsd * consultingReplaceRate;
  const freedDragUsd = input.decisionDragUsd * dragReplaceRate;
  const totalFreedUsd = freedExecutiveUsd + freedConsultingUsd + freedDragUsd;

  const consumerPoolUsd = totalFreedUsd * consumerPassThrough;
  const shareholderPoolUsd = totalFreedUsd - consumerPoolUsd;
  const uncappedCut = consumerPoolUsd / input.unitsSold;
  const priceCutPerUnitUsd = Math.min(uncappedCut, input.currentPriceUsd);
  const undeliverableConsumerUsd = Math.max(0, consumerPoolUsd - priceCutPerUnitUsd * input.unitsSold);
  const newPriceUsd = input.currentPriceUsd - priceCutPerUnitUsd;
  const priceChangePct = ((newPriceUsd - input.currentPriceUsd) / input.currentPriceUsd) * 100;
  const volumeChangePct = input.priceElasticity * priceChangePct;
  const projectedUnits = Math.max(0, input.unitsSold * (1 + volumeChangePct / 100));
  const directConsumerSavingsUsd = priceCutPerUnitUsd * input.unitsSold;
  const dividendPerShareUsd = shareholderPoolUsd / input.sharesOutstanding;

  const notes = [
    input.illustrative
      ? `${input.label} is an illustrative archetype, not a real-company extract.`
      : `${input.label} uses figures supplied by the operator.`,
    "Freed capital equals replaced executive overhead, consulting layers, and decision-drag cost.",
    "Consumer pass-through is split from shareholder FCF using the operator-selected ratio.",
    "Volume response uses a constant-elasticity approximation and is floored at zero units. It is not a demand forecast.",
    "A price cut cannot exceed the current price. Any consumer pool above that is reported as undeliverable rather than pushed onto owners.",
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
    "",
    "## Notes",
    ...result.notes.map((note) => `- ${note}`),
    "",
  ].join("\n");
}
