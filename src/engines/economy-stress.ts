export interface EconomyStressInput {
  label: string;
  illustrative: boolean;
  physicalCapacityUnits: number;
  alphaCentsPerUnit: number;
  liquidPoolCents: number;
  materialsCents: number;
  headcount: number;
  livingWageBaseCents: number;
  rigidWageCents: number;
  surplusDividendCents: number;
  revenueCents: number;
  demandDropBps: number;
  maintenanceCents: number;
  capitalChargeCents: number;
}

export interface WageRegimeResult {
  wageBillCents: number;
  surplusPaidCents: number;
  solvencyGateCents: number;
  surplusPaused: boolean;
  quantityUnits: number;
  capitalBinds: boolean;
  endingLiquidCents: number;
  shortfallCents: number;
}

export interface EconomyStressResult {
  label: string;
  illustrative: boolean;
  revenueAfterShockCents: number;
  rigid: WageRegimeResult;
  twoTier: WageRegimeResult;
  notes: string[];
}

function assertInt(value: number, label: string, allowZero = true): number {
  if (!Number.isInteger(value) || value < 0 || (!allowZero && value === 0)) {
    throw new Error(`${label} must be a ${allowZero ? "non-negative" : "positive"} integer.`);
  }
  return value;
}

function regime(args: {
  wageBillCents: number;
  surplusDesiredCents: number;
  revenueCents: number;
  maintenanceCents: number;
  capitalChargeCents: number;
  liquidPoolCents: number;
  materialsCents: number;
  alphaCentsPerUnit: number;
  physicalCapacityUnits: number;
  pauseSurplusWhenInsolvent: boolean;
}): WageRegimeResult {
  const solvencyGateCents = args.revenueCents - (args.wageBillCents + args.maintenanceCents + args.capitalChargeCents);
  const surplusPaused = args.pauseSurplusWhenInsolvent && solvencyGateCents < 0;
  const surplusPaidCents = surplusPaused ? 0 : Math.min(args.surplusDesiredCents, Math.max(0, solvencyGateCents));
  const circulating = args.wageBillCents + args.materialsCents;
  const fundedUnits = Math.floor(circulating / args.alphaCentsPerUnit);
  const quantityUnits = Math.min(args.physicalCapacityUnits, fundedUnits);
  const endingLiquidCents =
    args.liquidPoolCents + args.revenueCents - args.wageBillCents - args.maintenanceCents - args.capitalChargeCents - surplusPaidCents;
  return {
    wageBillCents: args.wageBillCents,
    surplusPaidCents,
    solvencyGateCents,
    surplusPaused,
    quantityUnits,
    capitalBinds: fundedUnits < args.physicalCapacityUnits,
    endingLiquidCents,
    shortfallCents: Math.max(0, -solvencyGateCents),
  };
}

export function simulateEconomyStress(input: EconomyStressInput): EconomyStressResult {
  assertInt(input.physicalCapacityUnits, "Physical capacity", false);
  assertInt(input.alphaCentsPerUnit, "Alpha", false);
  assertInt(input.liquidPoolCents, "Liquid pool");
  assertInt(input.materialsCents, "Materials");
  assertInt(input.headcount, "Headcount", false);
  assertInt(input.livingWageBaseCents, "Living-wage base", false);
  assertInt(input.rigidWageCents, "Rigid wage", false);
  assertInt(input.surplusDividendCents, "Surplus dividend");
  assertInt(input.revenueCents, "Revenue");
  assertInt(input.maintenanceCents, "Maintenance");
  assertInt(input.capitalChargeCents, "Capital charge");
  if (!Number.isInteger(input.demandDropBps) || input.demandDropBps < 0 || input.demandDropBps > 10_000) {
    throw new Error("Demand drop must be an integer number of basis points from 0 to 10000.");
  }
  if (input.rigidWageCents < input.livingWageBaseCents) {
    throw new Error("The rigid wage must be at least the living-wage base.");
  }

  const revenueAfterShockCents = Math.floor((input.revenueCents * (10_000 - input.demandDropBps)) / 10_000);
  const shared = {
    revenueCents: revenueAfterShockCents,
    maintenanceCents: input.maintenanceCents,
    capitalChargeCents: input.capitalChargeCents,
    liquidPoolCents: input.liquidPoolCents,
    materialsCents: input.materialsCents,
    alphaCentsPerUnit: input.alphaCentsPerUnit,
    physicalCapacityUnits: input.physicalCapacityUnits,
  };
  const rigid = regime({
    ...shared,
    wageBillCents: input.headcount * input.rigidWageCents,
    surplusDesiredCents: 0,
    pauseSurplusWhenInsolvent: false,
  });
  const twoTier = regime({
    ...shared,
    wageBillCents: input.headcount * input.livingWageBaseCents,
    surplusDesiredCents: input.headcount * input.surplusDividendCents,
    pauseSurplusWhenInsolvent: true,
  });

  return {
    label: input.label,
    illustrative: input.illustrative,
    revenueAfterShockCents,
    rigid,
    twoTier,
    notes: [
      input.illustrative
        ? `${input.label} is an illustrative integer-cent scenario, not a named firm's accounts.`
        : `${input.label} uses operator-supplied cents.`,
      "Hayekian gate: quantity = min(physical capacity, floor((wage bill + materials) / alpha)). The wage fund is circulating capital for this period's output.",
      "Ricardian gate: solvency = revenue after the demand drop − (base wages + maintenance + capital charge). A negative gate pauses the surplus dividend and leaves the living-wage base in place.",
      "A rigid wage has no separate surplus to pause, so the whole bill stays committed and can impair next-period liquid capital.",
      "This is a teaching account. It is not a payroll instruction or a forecast.",
    ],
  };
}

export const ECONOMY_STRESS_PRESET: EconomyStressInput = {
  label: "Illustrative demand-drop archetype",
  illustrative: true,
  physicalCapacityUnits: 20,
  alphaCentsPerUnit: 200_000,
  liquidPoolCents: 800_000,
  materialsCents: 500_000,
  headcount: 10,
  livingWageBaseCents: 50_000,
  rigidWageCents: 120_000,
  surplusDividendCents: 40_000,
  revenueCents: 2_000_000,
  demandDropBps: 7_000,
  maintenanceCents: 200_000,
  capitalChargeCents: 150_000,
};
