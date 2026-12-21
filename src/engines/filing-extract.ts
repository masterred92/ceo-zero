import { SAVINGS_PRESETS, simulateSavings, type SavingsInput, type SavingsResult } from "./savings-simulator";
import { evaluatePayCap } from "./audit-pay-cap";
import { round } from "./math";

export type FilingField =
  | "ceoTotalCompUsd"
  | "medianWorkerCompUsd"
  | "otherNamedExecutiveCompUsd"
  | "revenueUsd"
  | "sgaUsd"
  | "netIncomeUsd"
  | "sharesOutstanding"
  | "unitsSold"
  | "customers"
  | "currentPriceUsd"
  | "consultingUsd";

const FIELD_LABELS: Record<FilingField, RegExp[]> = {
  ceoTotalCompUsd: [/ceo(?:'s)?\s+total\s+(?:compensation|pay|comp)/i, /chief executive officer total compensation/i],
  medianWorkerCompUsd: [/median\s+(?:worker|employee|employee's)\s+(?:total\s+)?(?:compensation|pay)/i, /median of the annual total compensation/i],
  otherNamedExecutiveCompUsd: [/other named[- ]executive/i, /named executive officers excluding the ceo/i],
  revenueUsd: [/\brevenue\b/i, /net sales/i, /total sales/i],
  sgaUsd: [/sg&a/i, /selling, general and administrative/i],
  netIncomeUsd: [/net income/i, /net earnings/i],
  sharesOutstanding: [/shares outstanding/i, /diluted shares/i, /basic shares/i],
  unitsSold: [/units sold/i, /unit volume/i],
  customers: [/\bcustomers\b/i, /active customers/i, /\bsubscribers\b/i],
  currentPriceUsd: [/average (?:selling )?price/i, /current price/i, /price per unit/i],
  consultingUsd: [/consulting/i, /professional fees/i],
};

export interface FilingExtract {
  fields: Partial<Record<FilingField, number>>;
  missing: string[];
  warnings: string[];
  unrecognizedLines: string[];
  payRatio: number | null;
  excessOver50xUsd: number | null;
  priceCutPerUnitUsd: number | null;
  dividendPerShareUsd: number | null;
  savings: SavingsResult | null;
  savingsInput: SavingsInput | null;
}

function parseAmount(raw: string): number | null {
  const match = raw
    .replaceAll(",", "")
    .match(/(-?\d+(?:\.\d+)?)(?:\s*(billion|million|thousand|bn|mm)|([bmk])(?![a-z]))?/i);
  if (!match) return null;
  let value = Number(match[1]);
  const word = (match[2] ?? match[3] ?? "").toLowerCase();
  if (word === "billion" || word === "bn" || word === "b") value *= 1_000_000_000;
  if (word === "million" || word === "mm" || word === "m") value *= 1_000_000;
  if (word === "thousand" || word === "k") value *= 1_000;
  return Number.isFinite(value) ? value : null;
}

function amountOnLine(line: string): number | null {
  const matches = [...line.matchAll(/\$?\s*-?\d[\d,]*(?:\.\d+)?(?:\s*(?:billion|million|thousand|bn|mm)|[bmk](?![a-z]))?/gi)];
  const last = matches[matches.length - 1]?.[0];
  if (!last) return null;
  return parseAmount(last);
}

export function extractFiling(text: string): FilingExtract {
  const fields: Partial<Record<FilingField, number>> = {};
  const unrecognizedLines: string[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    const field = (Object.keys(FIELD_LABELS) as FilingField[]).find((key) => FIELD_LABELS[key].some((pattern) => pattern.test(line)));
    if (!field) {
      if (/\d/.test(line)) unrecognizedLines.push(line);
      continue;
    }
    const amount = amountOnLine(line);
    if (amount === null || amount < 0) {
      unrecognizedLines.push(line);
      continue;
    }
    if (fields[field] === undefined) fields[field] = amount;
  }

  const warnings: string[] = [
    "Parsed figures are whatever the paste contained. This tool does not fetch a filing and does not check that the lines belong to one company or one year.",
  ];
  const missing: string[] = [];
  let units = fields.unitsSold;
  if (units === undefined && fields.customers !== undefined) {
    units = fields.customers;
    warnings.push("Per-customer relief uses the customer count as the unit base.");
  }
  let price = fields.currentPriceUsd;
  if ((price === undefined || price <= 0) && fields.revenueUsd && units && units > 0) {
    price = fields.revenueUsd / units;
    warnings.push("Average price was derived from revenue divided by units. It is not a quoted shelf price.");
  }
  if (fields.ceoTotalCompUsd === undefined) missing.push("CEO total compensation");
  if (fields.medianWorkerCompUsd === undefined) missing.push("median worker compensation");
  if (units === undefined) missing.push("units sold or customers");
  if (price === undefined) missing.push("average price or revenue with units");
  if (fields.sharesOutstanding === undefined) missing.push("shares outstanding");

  let payRatio: number | null = null;
  let excessOver50xUsd: number | null = null;
  if (fields.ceoTotalCompUsd !== undefined && fields.medianWorkerCompUsd !== undefined && fields.medianWorkerCompUsd > 0) {
    const pay = evaluatePayCap({
      ceoTotalCompUsd: fields.ceoTotalCompUsd,
      medianWorkerCompUsd: fields.medianWorkerCompUsd,
      capMultiple: 50,
      clawbackPolicyAdopted: false,
      restatementLastThreeYears: false,
      incentiveCompReceivedUsd: 0,
      independentChair: false,
      interlockingCompCommittee: false,
    });
    payRatio = pay.payRatio;
    excessOver50xUsd = pay.excessUsd;
  }

  const archetype = SAVINGS_PRESETS["illustrative-sp500-consumer-retailer"]!;
  let savings: SavingsResult | null = null;
  let savingsInput: SavingsInput | null = null;
  let priceCutPerUnitUsd: number | null = null;
  let dividendPerShareUsd: number | null = null;
  if (units && units > 0 && price && price > 0 && fields.sharesOutstanding && fields.sharesOutstanding > 0) {
    savingsInput = {
      label: "Operator-supplied filing extract",
      tier: "sp500",
      illustrative: false,
      revenueUsd: fields.revenueUsd ?? round(price * units, 2),
      ceoTotalCompUsd: fields.ceoTotalCompUsd ?? 0,
      otherNamedExecutiveCompUsd: fields.otherNamedExecutiveCompUsd ?? 0,
      perksUsd: 0,
      consultingUsd: fields.consultingUsd ?? 0,
      decisionDragUsd: 0,
      redundancyRate: 0.5,
      consultingReplaceRate: 0.4,
      dragReplaceRate: archetype.dragReplaceRate,
      consumerPassThrough: archetype.consumerPassThrough,
      priceElasticity: -1,
      unitsSold: units,
      currentPriceUsd: price,
      sharesOutstanding: fields.sharesOutstanding,
    };
    warnings.push(
      "Replacement rates, the 55% consumer split, and elasticity of -1 are operator defaults. They were not read from the paste.",
    );
    if ((fields.ceoTotalCompUsd ?? 0) + (fields.otherNamedExecutiveCompUsd ?? 0) + (fields.consultingUsd ?? 0) === 0) {
      warnings.push("No executive or consulting dollars were parsed, so freed capital is zero until those lines are added.");
    }
    savings = simulateSavings(savingsInput);
    priceCutPerUnitUsd = savings.priceCutPerUnitUsd;
    dividendPerShareUsd = savings.dividendPerShareUsd;
  }

  return {
    fields,
    missing,
    warnings,
    unrecognizedLines,
    payRatio,
    excessOver50xUsd,
    priceCutPerUnitUsd,
    dividendPerShareUsd,
    savings,
    savingsInput,
  };
}

export const FILING_SAMPLE = [
  "CEO total compensation: $4,200,000",
  "Median worker compensation: $48,000",
  "Other named-executive compensation: $6,500,000",
  "Revenue: $2.4 billion",
  "SG&A: $410 million",
  "Net income: $96 million",
  "Shares outstanding: 120,000,000",
  "Units sold: 80,000,000",
  "Average price: $30",
  "Consulting: $9,000,000",
].join("\n");
