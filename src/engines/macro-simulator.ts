import { clamp } from "./math";

export const ALPHA_MIN = 0.2;
export const ALPHA_MAX = 0.45;
export const FIRM_MIN = 1;
export const FIRM_MAX = 500;
export const MACRO_SNAPSHOT_YEARS = [1, 5, 10, 25] as const;
export const BASELINE_SAVINGS_RATE = 0.18;
export const LUXURY_MPC = 0.35;
export const DEFAULT_LABOR_GROWTH = 0.01;
export const DEFAULT_DEPRECIATION = 0.06;
export const DEFAULT_INITIAL_CAPITAL = 3;

export type MacroRegimeId = "full-rebate" | "golden-rule" | "status-quo-rent";

export interface MacroInput {
  label: string;
  illustrative: true;
  firmCount: number;
  alpha: number;
  consumerMpc: number;
  retainedInvestmentShare: number;
  transitionFriction: number;
  laborGrowth?: number;
  depreciation?: number;
  initialCapitalPerWorker?: number;
  outputPerFirmUsd: number;
  overheadPerFirmUsd: number;
  workersPerFirm: number;
}

export interface MacroDollarYear {
  year: number;
  grossFreedUsd: number;
  displacedIncomeUsd: number;
  consumerRebateUsd: number;
  productiveInvestmentUsd: number;
  demandImpulseUsd: number;
  consumerPurchasingPowerUsd: number;
  netCirculatingLiftUsd: number;
  productiveCapitalUsd: number;
}

export interface MacroSnapshot {
  year: (typeof MACRO_SNAPSHOT_YEARS)[number];
  capitalPerWorker: number;
  outputPerWorker: number;
  consumptionPerWorker: number;
  realWage: number;
  dollars: MacroDollarYear;
}

export interface MacroSteadyState {
  capitalPerWorker: number;
  outputPerWorker: number;
  consumptionPerWorker: number;
  realWage: number;
  savingsRate: number;
}

export interface MacroRegimeResult {
  id: MacroRegimeId;
  label: string;
  savingsRate: number;
  path: { year: number; capitalPerWorker: number; consumptionPerWorker: number; realWage: number }[];
  snapshots: MacroSnapshot[];
  steadyState: MacroSteadyState;
  notes: string[];
}

export interface MacroResult {
  label: string;
  illustrative: true;
  firmCount: number;
  alpha: number;
  goldenRuleSavingsRate: number;
  consumerMpc: number;
  retainedInvestmentShare: number;
  transitionFriction: number;
  laborGrowth: number;
  depreciation: number;
  operatorSteadyConsumption: number;
  goldenSteadyConsumption: number;
  regimes: MacroRegimeResult[];
  notes: string[];
}

export const ILLUSTRATIVE_ECONOMY: MacroInput = {
  label: "Illustrative multi-firm economy archetype",
  illustrative: true,
  firmCount: 100,
  alpha: 0.3,
  consumerMpc: 0.8,
  retainedInvestmentShare: 0.3,
  transitionFriction: 0.35,
  laborGrowth: DEFAULT_LABOR_GROWTH,
  depreciation: DEFAULT_DEPRECIATION,
  initialCapitalPerWorker: DEFAULT_INITIAL_CAPITAL,
  outputPerFirmUsd: 80_000_000,
  overheadPerFirmUsd: 1_500_000,
  workersPerFirm: 400,
};

function assertRange(value: number, label: string, min: number, max: number): number {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${label} must be a finite number from ${min} to ${max}.`);
  }
  return value;
}

function assertPositive(value: number, label: string): number {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label} must be a positive finite number.`);
  return value;
}

export function production(capitalPerWorker: number, alpha: number, outputScale = 1): number {
  if (capitalPerWorker <= 0) return 0;
  return outputScale * capitalPerWorker ** alpha;
}

export function marginalProduct(capitalPerWorker: number, alpha: number, outputScale = 1): number {
  if (capitalPerWorker <= 0) return Number.POSITIVE_INFINITY;
  return outputScale * alpha * capitalPerWorker ** (alpha - 1);
}

export function realWage(capitalPerWorker: number, alpha: number, outputScale = 1): number {
  if (capitalPerWorker <= 0) return 0;
  const output = production(capitalPerWorker, alpha, outputScale);
  return output - marginalProduct(capitalPerWorker, alpha, outputScale) * capitalPerWorker;
}

export function steadyCapital(savingsRate: number, alpha: number, laborGrowth: number, depreciation: number, outputScale = 1): number {
  if (savingsRate <= 0 || outputScale <= 0) return 0;
  const breakEven = laborGrowth + depreciation;
  return ((savingsRate * outputScale) / breakEven) ** (1 / (1 - alpha));
}

export function steadyConsumption(savingsRate: number, alpha: number, laborGrowth: number, depreciation: number, outputScale = 1): number {
  const capital = steadyCapital(savingsRate, alpha, laborGrowth, depreciation, outputScale);
  if (capital <= 0) return 0;
  return production(capital, alpha, outputScale) - (laborGrowth + depreciation) * capital;
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function frictionAt(year: number, friction: number): number {
  return friction * 0.5 ** (year - 1);
}

function stepCapital(
  capital: number,
  savingsRate: number,
  alpha: number,
  laborGrowth: number,
  depreciation: number,
  outputScale: number,
): number {
  const output = production(capital, alpha, outputScale);
  const next = capital + savingsRate * output - (laborGrowth + depreciation) * capital;
  return Math.max(0, next);
}

function dollarYear(
  year: number,
  regime: MacroRegimeId,
  input: Required<Pick<MacroInput, "firmCount" | "alpha" | "consumerMpc" | "transitionFriction" | "overheadPerFirmUsd" | "depreciation">>,
  capitalStock: number,
): { dollars: MacroDollarYear; nextCapital: number } {
  const gross = input.firmCount * input.overheadPerFirmUsd;
  const friction = regime === "status-quo-rent" ? 0 : frictionAt(year, input.transitionFriction);
  const displaced = gross * friction;
  let rebateShare = 0;
  let investShare = 0;
  let mpc = input.consumerMpc;
  if (regime === "full-rebate") {
    rebateShare = 1;
    investShare = 0;
  } else if (regime === "golden-rule") {
    rebateShare = 1 - input.alpha;
    investShare = input.alpha;
  } else {
    rebateShare = 0;
    investShare = 0;
    mpc = LUXURY_MPC;
  }
  const rebate = regime === "status-quo-rent" ? 0 : gross * rebateShare;
  const investment = gross * investShare;
  const luxury = regime === "status-quo-rent" ? gross : 0;
  const spendBase = regime === "status-quo-rent" ? luxury : rebate;
  const demandImpulse = mpc * spendBase * (regime === "status-quo-rent" ? 1 : 1 - friction);
  const consumerPurchasingPower = spendBase * mpc - displaced;
  const nextCapital = capitalStock * (1 - input.depreciation) + investment;
  return {
    nextCapital,
    dollars: {
      year,
      grossFreedUsd: round2(regime === "status-quo-rent" ? 0 : gross),
      displacedIncomeUsd: round2(displaced),
      consumerRebateUsd: round2(rebate),
      productiveInvestmentUsd: round2(investment),
      demandImpulseUsd: round2(demandImpulse),
      consumerPurchasingPowerUsd: round2(consumerPurchasingPower),
      netCirculatingLiftUsd: round2(investment + consumerPurchasingPower),
      productiveCapitalUsd: round2(nextCapital),
    },
  };
}

function simulateRegime(
  id: MacroRegimeId,
  label: string,
  savingsRate: number,
  outputScale: number,
  input: MacroInput,
  laborGrowth: number,
  depreciation: number,
  initialCapital: number,
): MacroRegimeResult {
  let capital = initialCapital;
  let productiveCapital = 0;
  const path = [{ year: 0, capitalPerWorker: round4(capital), consumptionPerWorker: round4((1 - savingsRate) * production(capital, input.alpha, outputScale)), realWage: round4(realWage(capital, input.alpha, outputScale)) }];
  const byYear = new Map<number, { capital: number; dollars: MacroDollarYear }>();
  const dollarInput = {
    firmCount: input.firmCount,
    alpha: input.alpha,
    consumerMpc: input.consumerMpc,
    transitionFriction: input.transitionFriction,
    overheadPerFirmUsd: input.overheadPerFirmUsd,
    depreciation,
  };

  for (let year = 1; year <= 25; year += 1) {
    capital = stepCapital(capital, savingsRate, input.alpha, laborGrowth, depreciation, outputScale);
    const dollars = dollarYear(year, id, dollarInput, productiveCapital);
    productiveCapital = dollars.nextCapital;
    byYear.set(year, { capital, dollars: dollars.dollars });
    const output = production(capital, input.alpha, outputScale);
    path.push({
      year,
      capitalPerWorker: round4(capital),
      consumptionPerWorker: round4((1 - savingsRate) * output),
      realWage: round4(realWage(capital, input.alpha, outputScale)),
    });
  }

  const snapshots = MACRO_SNAPSHOT_YEARS.map((year) => {
    const row = byYear.get(year)!;
    const output = production(row.capital, input.alpha, outputScale);
    return {
      year,
      capitalPerWorker: round4(row.capital),
      outputPerWorker: round4(output),
      consumptionPerWorker: round4((1 - savingsRate) * output),
      realWage: round4(realWage(row.capital, input.alpha, outputScale)),
      dollars: row.dollars,
    };
  });

  const steadyK = steadyCapital(savingsRate, input.alpha, laborGrowth, depreciation, outputScale);
  const steadyY = production(steadyK, input.alpha, outputScale);
  const notes =
    id === "full-rebate"
      ? [
          "100 percent of freed overhead is paid as consumer rebates and worker payouts. Year-1 Keynesian demand uses the consumer MPC.",
          "The economy savings rate stays at the illustrative baseline, so long-run capital per worker is below the golden-rule path.",
        ]
      : id === "golden-rule"
        ? [
            "The Solow-Swan golden rule sets the savings rate equal to the capital share alpha.",
            "Alpha of freed overhead is retained as productive capital. One minus alpha is paid as high-MPC rebates and worker payouts.",
            "Steady-state consumption per worker is c* = f(k*) - (n + delta) k*. The real wage is w* = f(k*) - f'(k*) k*.",
          ]
        : [
            "Status quo leaves the overhead as executive rent. Luxury consumption uses a lower illustrative MPC than a broad consumer rebate.",
            "An illustrative agency haircut equal to the overhead share of output lowers effective production. The overhead is not invested.",
          ];

  return {
    id,
    label,
    savingsRate: round4(savingsRate),
    path,
    snapshots,
    steadyState: {
      capitalPerWorker: round4(steadyK),
      outputPerWorker: round4(steadyY),
      consumptionPerWorker: round4(steadyConsumption(savingsRate, input.alpha, laborGrowth, depreciation, outputScale)),
      realWage: round4(realWage(steadyK, input.alpha, outputScale)),
      savingsRate: round4(savingsRate),
    },
    notes,
  };
}

export function simulateMacro(input: MacroInput): MacroResult {
  if (input.illustrative !== true) throw new Error("Macro figures must be marked illustrative.");
  if (!Number.isInteger(input.firmCount) || input.firmCount < FIRM_MIN || input.firmCount > FIRM_MAX) {
    throw new Error(`Adopting firms must be an integer from ${FIRM_MIN} to ${FIRM_MAX}.`);
  }
  assertRange(input.alpha, "Capital share alpha", ALPHA_MIN, ALPHA_MAX);
  assertRange(input.consumerMpc, "Consumer MPC", 0, 1);
  assertRange(input.retainedInvestmentShare, "Retained investment share", 0, 1);
  assertRange(input.transitionFriction, "Transition friction", 0, 1);
  const laborGrowth = input.laborGrowth ?? DEFAULT_LABOR_GROWTH;
  const depreciation = input.depreciation ?? DEFAULT_DEPRECIATION;
  const initialCapital = input.initialCapitalPerWorker ?? DEFAULT_INITIAL_CAPITAL;
  assertRange(laborGrowth, "Labor growth", 0, 0.2);
  assertRange(depreciation, "Depreciation", 0.01, 0.3);
  assertPositive(initialCapital, "Initial capital per worker");
  assertPositive(input.outputPerFirmUsd, "Output per firm");
  assertPositive(input.overheadPerFirmUsd, "Overhead per firm");
  assertPositive(input.workersPerFirm, "Workers per firm");
  if (input.overheadPerFirmUsd >= input.outputPerFirmUsd) {
    throw new Error("Overhead per firm must be below output per firm.");
  }
  if (laborGrowth + depreciation >= 1) throw new Error("Labor growth plus depreciation must be below 1.");

  const haircut = clamp(input.overheadPerFirmUsd / input.outputPerFirmUsd, 0, 0.2);
  const regimes = [
    simulateRegime("full-rebate", "100% consumption and rebates", BASELINE_SAVINGS_RATE, 1, input, laborGrowth, depreciation, initialCapital),
    simulateRegime("golden-rule", "Solow-Swan golden rule", input.alpha, 1, input, laborGrowth, depreciation, initialCapital),
    simulateRegime(
      "status-quo-rent",
      "Status quo executive rent",
      BASELINE_SAVINGS_RATE,
      1 - haircut,
      input,
      laborGrowth,
      depreciation,
      initialCapital,
    ),
  ];

  return {
    label: input.label,
    illustrative: true,
    firmCount: input.firmCount,
    alpha: input.alpha,
    goldenRuleSavingsRate: input.alpha,
    consumerMpc: input.consumerMpc,
    retainedInvestmentShare: input.retainedInvestmentShare,
    transitionFriction: input.transitionFriction,
    laborGrowth,
    depreciation,
    operatorSteadyConsumption: round4(steadyConsumption(input.retainedInvestmentShare, input.alpha, laborGrowth, depreciation, 1)),
    goldenSteadyConsumption: round4(steadyConsumption(input.alpha, input.alpha, laborGrowth, depreciation, 1)),
    regimes,
    notes: [
      `${input.label} is an illustrative synthetic economy. It is not a calibration to any country or named firm.`,
      "Production is the textbook Cobb-Douglas Solow-Swan form y = k^alpha, in model units per worker.",
      "The golden-rule savings rate equals the capital share alpha. That rate maximizes steady-state consumption per worker.",
      "Year-1 demand impulses use the consumer MPC on rebates. Transition friction offsets displaced executive and advisory income.",
      "Dollar accounts scale with the adopting-firm count. They are teaching figures, not a forecast.",
      "This model is educational. It is not investment, tax, or legal advice.",
    ],
  };
}

export function macroToMarkdown(result: MacroResult): string {
  const lines = [
    `# Macro and golden rule — ${result.label}`,
    "",
    "_Illustrative synthetic economy. Not a real-country or real-company extract._",
    "",
    `- Adopting firms: ${result.firmCount}`,
    `- Capital share alpha: ${result.alpha}`,
    `- Golden-rule savings rate: ${result.goldenRuleSavingsRate}`,
    `- Consumer MPC: ${result.consumerMpc}`,
    `- Operator retained share: ${result.retainedInvestmentShare}`,
    `- Transition friction: ${result.transitionFriction}`,
    `- Operator steady consumption: ${result.operatorSteadyConsumption}`,
    `- Golden-rule steady consumption: ${result.goldenSteadyConsumption}`,
    "",
  ];
  for (const regime of result.regimes) {
    lines.push(`## ${regime.label}`, "");
    lines.push(`- Savings rate: ${regime.savingsRate}`);
    lines.push(`- Steady capital per worker: ${regime.steadyState.capitalPerWorker}`);
    lines.push(`- Steady consumption per worker: ${regime.steadyState.consumptionPerWorker}`);
    lines.push(`- Steady real wage: ${regime.steadyState.realWage}`);
    for (const snapshot of regime.snapshots) {
      lines.push(
        `- Year ${snapshot.year}: k=${snapshot.capitalPerWorker}, c=${snapshot.consumptionPerWorker}, w=${snapshot.realWage}, demand impulse $${snapshot.dollars.demandImpulseUsd}, net circulating $${snapshot.dollars.netCirculatingLiftUsd}`,
      );
    }
    lines.push("");
  }
  lines.push("## Notes", "", ...result.notes.map((note) => `- ${note}`), "");
  return lines.join("\n");
}
