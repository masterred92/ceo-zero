import { round } from "./math";

export interface LedgerInput {
  periodLabel: string;
  revenueUsd: number;
  cogsUsd: number;
  opexUsd: number;
  depreciationUsd: number;
  interestUsd: number;
  taxUsd: number;
  operatingCashFlowUsd: number;
  capexUsd: number;
  shareBasedCompUsd: number;
  restructuringUsd: number;
  oneTimeGainsUsd: number;
  sharesOutstanding: number;
  consumerPriceIndexChangePct: number;
}

export interface LedgerResult {
  grossProfitUsd: number;
  operatingIncomeUsd: number;
  gaapNetIncomeUsd: number;
  freeCashFlowUsd: number;
  gaapEps: number;
  fcfPerShare: number;
  nonGaapAdjustmentsUsd: number;
  theaterFlags: string[];
  narrative: string;
  markdown: string;
}

export function synthesizeLedger(input: LedgerInput): LedgerResult {
  if (!Number.isFinite(input.sharesOutstanding) || input.sharesOutstanding <= 0) {
    throw new Error("Shares outstanding must be a finite positive number.");
  }
  const moneyFields: [string, number][] = [
    ["Revenue", input.revenueUsd],
    ["COGS", input.cogsUsd],
    ["Opex", input.opexUsd],
    ["Depreciation", input.depreciationUsd],
    ["Interest", input.interestUsd],
    ["Tax", input.taxUsd],
    ["Operating cash flow", input.operatingCashFlowUsd],
    ["Capex", input.capexUsd],
    ["Share-based compensation", input.shareBasedCompUsd],
    ["Restructuring", input.restructuringUsd],
    ["One-time gains", input.oneTimeGainsUsd],
    ["Consumer price change", input.consumerPriceIndexChangePct],
  ];
  for (const [label, value] of moneyFields) {
    if (!Number.isFinite(value)) throw new Error(`${label} must be finite.`);
  }

  const grossProfitUsd = input.revenueUsd - input.cogsUsd;
  const operatingIncomeUsd = grossProfitUsd - input.opexUsd - input.depreciationUsd;
  const gaapNetIncomeUsd = operatingIncomeUsd - input.interestUsd - input.taxUsd;
  const freeCashFlowUsd = input.operatingCashFlowUsd - input.capexUsd;
  const gaapEps = gaapNetIncomeUsd / input.sharesOutstanding;
  const fcfPerShare = freeCashFlowUsd / input.sharesOutstanding;
  const nonGaapAdjustmentsUsd = input.shareBasedCompUsd + input.restructuringUsd;

  const theaterFlags: string[] = [];
  if (input.restructuringUsd > 0 && input.restructuringUsd > Math.abs(gaapNetIncomeUsd) * 0.15) {
    theaterFlags.push("Restructuring add-back is large relative to GAAP net income.");
  }
  if (input.oneTimeGainsUsd > 0) {
    theaterFlags.push("One-time gains are present; owners should read GAAP first.");
  }
  if (freeCashFlowUsd < gaapNetIncomeUsd * 0.6 && gaapNetIncomeUsd > 0) {
    theaterFlags.push("Free cash flow trails GAAP earnings; cash conversion needs explanation.");
  }
  if (input.consumerPriceIndexChangePct > 3 && input.revenueUsd > 0 && grossProfitUsd / input.revenueUsd > 0.4) {
    theaterFlags.push("Price realization rose faster than a 3% consumer-price marker while gross margin stayed high.");
  }
  if (theaterFlags.length === 0) {
    theaterFlags.push("No automatic theater flags fired on the supplied figures.");
  }

  const narrative = [
    `${input.periodLabel}: revenue ${round(input.revenueUsd, 0)} USD, GAAP operating income ${round(operatingIncomeUsd, 0)} USD, GAAP net income ${round(gaapNetIncomeUsd, 0)} USD.`,
    `Free cash flow ${round(freeCashFlowUsd, 0)} USD after capex. GAAP EPS ${round(gaapEps, 3)}; FCF per share ${round(fcfPerShare, 3)}.`,
    `Non-GAAP add-backs (share-based pay and restructuring) total ${round(nonGaapAdjustmentsUsd, 0)} USD. One-time gains of ${round(input.oneTimeGainsUsd, 0)} USD are disclosed beside GAAP and are not added back.`,
  ].join(" ");

  const markdown = [
    `# Transparent Ledger — ${input.periodLabel}`,
    "",
    narrative,
    "",
    "## Flags",
    ...theaterFlags.map((flag) => `- ${flag}`),
    "",
    "_Illustrative synthesis. Not an audit opinion._",
    "",
  ].join("\n");

  return {
    grossProfitUsd: round(grossProfitUsd, 2),
    operatingIncomeUsd: round(operatingIncomeUsd, 2),
    gaapNetIncomeUsd: round(gaapNetIncomeUsd, 2),
    freeCashFlowUsd: round(freeCashFlowUsd, 2),
    gaapEps: round(gaapEps, 4),
    fcfPerShare: round(fcfPerShare, 4),
    nonGaapAdjustmentsUsd: round(nonGaapAdjustmentsUsd, 2),
    theaterFlags,
    narrative,
    markdown,
  };
}

export const LEDGER_PRESETS: Record<string, LedgerInput> = {
  "illustrative-quarter": {
    periodLabel: "Illustrative quarter (archetype, not a filing)",
    revenueUsd: 10_400_000_000,
    cogsUsd: 6_900_000_000,
    opexUsd: 2_150_000_000,
    depreciationUsd: 310_000_000,
    interestUsd: 85_000_000,
    taxUsd: 190_000_000,
    operatingCashFlowUsd: 980_000_000,
    capexUsd: 420_000_000,
    shareBasedCompUsd: 70_000_000,
    restructuringUsd: 40_000_000,
    oneTimeGainsUsd: 15_000_000,
    sharesOutstanding: 980_000_000,
    consumerPriceIndexChangePct: 2.4,
  },
};
