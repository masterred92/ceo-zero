import { round } from "./math";

export type IncentiveMechanismId = "naive-cost-plus" | "exogenous-yardstick" | "tapered-shared-savings";

export const DEFAULT_SHARED_SAVINGS_THETA = 0.7;

export interface IncentivePeer {
  id: string;
  label: string;
  atcUsd: number;
  illustrative: boolean;
}

export interface IncentiveInput {
  firmId: string;
  atcUsd: number;
  atcBaseUsd: number;
  peers: IncentivePeer[];
  theta?: number;
  illustrative: boolean;
}

export interface IncentiveMechanismResult {
  id: IncentiveMechanismId;
  label: string;
  formula: string;
  priceUsd: number | null;
  rebatePerUnitUsd: number;
  formulaRebatePerUnitUsd: number;
  marginPerUnitUsd: number;
  marginalRetentionRate: number;
  xInefficiencyWarning: string | null;
  summary: string;
}

export interface IncentiveComparison {
  illustrative: boolean;
  firmId: string;
  firmAtcUsd: number;
  baselineAtcUsd: number;
  theta: number;
  peerCount: number;
  yardstickPriceUsd: number;
  mechanisms: IncentiveMechanismResult[];
  notes: string[];
}

function assertCost(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a finite non-negative amount.`);
  return value;
}

export function illustrativePeerCosts(atcBaseUsd: number, firmId: string): IncentivePeer[] {
  assertCost(atcBaseUsd, "Baseline ATC");
  const factors = [0.97, 1.03, 1.01];
  return factors
    .map((factor, index) => ({
      id: `illustrative-peer-${index + 1}`,
      label: `Illustrative peer ${index + 1}`,
      atcUsd: round(atcBaseUsd * factor, 4),
      illustrative: true,
    }))
    .filter((peer) => peer.id !== firmId);
}

export function compareIncentiveMechanisms(input: IncentiveInput): IncentiveComparison {
  assertCost(input.atcUsd, "Firm ATC");
  assertCost(input.atcBaseUsd, "Baseline ATC");
  if (!input.firmId.trim()) throw new Error("Firm id is required.");
  const theta = input.theta ?? DEFAULT_SHARED_SAVINGS_THETA;
  if (!Number.isFinite(theta) || !(theta > 0 && theta < 1)) {
    throw new Error("Shared-savings theta must be greater than 0 and less than 1.");
  }
  const peers = input.peers.filter((peer) => peer.id !== input.firmId);
  if (peers.length === 0) throw new Error("Exogenous yardstick needs at least one peer excluding this firm.");
  for (const peer of peers) assertCost(peer.atcUsd, `Peer ${peer.id} ATC`);

  const yardstick = peers.reduce((sum, peer) => sum + peer.atcUsd, 0) / peers.length;
  const incremental = input.atcBaseUsd - input.atcUsd;
  const formulaRebate = theta * incremental;
  const paidRebate = Math.max(0, formulaRebate);
  const firmKeeps = Math.max(0, (1 - theta) * incremental);
  const warning =
    "Naive cost-plus sets price equal to this firm's own average total cost. A marginal cost cut lowers the price by the same amount, so marginal cost-cutting retention is 0%. That is an X-inefficiency: waste can be recovered in the price.";

  return {
    illustrative: input.illustrative,
    firmId: input.firmId,
    firmAtcUsd: round(input.atcUsd, 4),
    baselineAtcUsd: round(input.atcBaseUsd, 4),
    theta: round(theta, 4),
    peerCount: peers.length,
    yardstickPriceUsd: round(yardstick, 4),
    mechanisms: [
      {
        id: "naive-cost-plus",
        label: "Naive cost-plus",
        formula: "P = ATC",
        priceUsd: round(input.atcUsd, 4),
        rebatePerUnitUsd: 0,
        formulaRebatePerUnitUsd: 0,
        marginPerUnitUsd: 0,
        marginalRetentionRate: 0,
        xInefficiencyWarning: warning,
        summary: warning,
      },
      {
        id: "exogenous-yardstick",
        label: "Exogenous yardstick",
        formula: "P_i = mean(ATC of peers excluding firm i)",
        priceUsd: round(yardstick, 4),
        rebatePerUnitUsd: 0,
        formulaRebatePerUnitUsd: 0,
        marginPerUnitUsd: round(yardstick - input.atcUsd, 4),
        marginalRetentionRate: 1,
        xInefficiencyWarning: null,
        summary:
          "Exogenous yardstick sets this firm's price from the average total cost of peers and leaves the firm out of its own benchmark. Its own cost does not move that price, so marginal cost-cutting retention is 100%.",
      },
      {
        id: "tapered-shared-savings",
        label: "Tapered shared-savings",
        formula: "rebate = theta * (ATC_base - ATC_i)",
        priceUsd: null,
        rebatePerUnitUsd: round(paidRebate, 4),
        formulaRebatePerUnitUsd: round(formulaRebate, 4),
        marginPerUnitUsd: round(firmKeeps, 4),
        marginalRetentionRate: round(1 - theta, 4),
        xInefficiencyWarning: null,
        summary: `Tapered shared-savings pays customers theta of the incremental saving below the baseline and leaves 1 - theta with the firm. Theta is ${round(theta, 2)}. Marginal cost-cutting retention is ${round((1 - theta) * 100, 1)}%.`,
      },
    ],
    notes: [
      input.illustrative
        ? "Peer costs in this comparison are illustrative synthetic figures, not observed prices of any named firm."
        : "Peer costs were supplied by the operator.",
      "Naive cost-plus is shown so the X-inefficiency is visible. It is not the recommended charter rule.",
      "The yardstick excludes this firm. A change in this firm's ATC does not change the yardstick price.",
      incremental < 0
        ? "The firm is above the disclosed baseline, so the tapered formula is not positive and no rebate is paid."
        : "The tapered rebate uses the incremental saving below the disclosed baseline.",
      "This comparison is educational. It is not a price instruction and not legal advice.",
    ],
  };
}
