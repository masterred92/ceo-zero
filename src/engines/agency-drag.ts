import type { CompanyTier } from "../types";
import { round } from "./math";

export const DEFAULT_AGENCY_PHI = 0.04;

export const TIER_EXEC_EQUITY: Record<CompanyTier, number> = {
  startup: 0.45,
  midmarket: 0.12,
  sp500: 0.015,
};

export interface AgencyDragInput {
  phi: number;
  execEquityShare: number;
  operatingCashFlowUsd: number;
}

export interface AgencyDragResult {
  phi: number;
  execEquityShare: number;
  operatingCashFlowUsd: number;
  agencyCostUsd: number;
  note: string;
}

export function agencyOverheadDrag(input: AgencyDragInput): AgencyDragResult {
  if (!Number.isFinite(input.phi) || input.phi < 0 || input.phi > 1) {
    throw new Error("Agency sensitivity phi must be between 0 and 1.");
  }
  if (!Number.isFinite(input.execEquityShare) || input.execEquityShare < 0 || input.execEquityShare > 1) {
    throw new Error("Executive equity share must be between 0 and 1.");
  }
  if (!Number.isFinite(input.operatingCashFlowUsd)) {
    throw new Error("Operating cash flow must be finite.");
  }
  const cashFlow = Math.max(0, input.operatingCashFlowUsd);
  const agencyCostUsd = input.phi * (1 - input.execEquityShare) * cashFlow;
  return {
    phi: input.phi,
    execEquityShare: input.execEquityShare,
    operatingCashFlowUsd: round(cashFlow, 2),
    agencyCostUsd: round(agencyCostUsd, 2),
    note:
      cashFlow === 0
        ? "Agency drag is zero because operating cash flow is not positive. The formula is phi × (1 − executive equity share) × operating cash flow."
        : "Illustrative Smithian agency drag: managers of other people's money watch it less closely. A larger executive equity share lowers the drag. This is not a measured residual from a named firm.",
  };
}
