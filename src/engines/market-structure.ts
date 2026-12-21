import { round } from "./math";

export type MarketStructure = "competitive" | "monopolistic-competition" | "oligopoly" | "monopoly";
export type PassThroughRegime = "market-only" | "charter-mandated";
export type CharterMechanism =
  | "none"
  | "patronage-dividend"
  | "atc-ceiling"
  | "yardstick-disclosure"
  | "naive-cost-plus"
  | "exogenous-yardstick"
  | "tapered-shared-savings";

export const MARKET_STRUCTURES: MarketStructure[] = [
  "competitive",
  "monopolistic-competition",
  "oligopoly",
  "monopoly",
];

export const CHARTER_MECHANISMS: CharterMechanism[] = [
  "none",
  "patronage-dividend",
  "atc-ceiling",
  "yardstick-disclosure",
  "naive-cost-plus",
  "exogenous-yardstick",
  "tapered-shared-savings",
];

export interface LernerBenchmark {
  identified: boolean;
  elasticityAbs: number;
  lernerIndex: number | null;
  markup: number | null;
  impliedMarginalCostUsd: number | null;
  referencePriceUsd: number | null;
  note: string;
}

export interface TrajectoryYear {
  year: 1 | 5 | 10;
  consumerPassThrough: number;
  shareholderShare: number;
  narrative: string;
}

export function marketPassThroughCeiling(structure: MarketStructure, elasticity: number): number {
  const elasticityAbs = Math.abs(elasticity);
  if (structure === "monopoly" || structure === "oligopoly") return 0;
  if (structure === "competitive") return 1;
  if (elasticityAbs <= 1) return 0;
  return (elasticityAbs - 1) / elasticityAbs;
}

export function lernerBenchmark(priceUsd: number, elasticity: number): LernerBenchmark {
  const elasticityAbs = Math.abs(elasticity);
  if (!(elasticityAbs > 1) || !(priceUsd > 0)) {
    return {
      identified: false,
      elasticityAbs: round(elasticityAbs, 4),
      lernerIndex: null,
      markup: null,
      impliedMarginalCostUsd: null,
      referencePriceUsd: null,
      note: "The Lerner markup P = (e / (e - 1)) * MC is identified only when demand elasticity is greater than 1. This line is a reference, not a price the simulator sets.",
    };
  }
  const markup = elasticityAbs / (elasticityAbs - 1);
  const marginalCost = priceUsd / markup;
  return {
    identified: true,
    elasticityAbs: round(elasticityAbs, 4),
    lernerIndex: round(1 / elasticityAbs, 4),
    markup: round(markup, 4),
    impliedMarginalCostUsd: round(marginalCost, 4),
    referencePriceUsd: round(markup * marginalCost, 4),
    note: "Read-only benchmark. Marginal cost is implied by the current price and elasticity. A cut in fixed overhead does not enter MR = MC, so it does not move this price by itself.",
  };
}

export function transitionTrajectory(
  structure: MarketStructure,
  regime: PassThroughRegime,
  mechanism: CharterMechanism,
  charterShare: number,
): TrajectoryYear[] {
  const share = Math.min(1, Math.max(0, charterShare));
  if (mechanism === "patronage-dividend") {
    const lines = [
      "Year 1. The patronage rebate remits fixed-overhead savings to buyers. The list price stays on the MR = MC clearing.",
      "Year 5. The rebate continues. It does not wait for rival entry.",
      "Year 10. The rebate continues while overhead stays below the disclosed baseline.",
    ];
    return ([1, 5, 10] as const).map((year, index) => ({
      year,
      consumerPassThrough: round(share, 4),
      shareholderShare: round(1 - share, 4),
      narrative: lines[index] ?? "",
    }));
  }
  if (mechanism === "atc-ceiling") {
    const lines = [
      "Year 1. The average-cost ceiling falls with fixed overhead and stays at or above marginal cost.",
      "Year 5. The ceiling remains tied to the lower fixed cost. It does not ration output.",
      "Year 10. Remaining fixed cost is still recovered at the ceiling. This is not the same as competitive P = min ATC unless the market is competitive.",
    ];
    return ([1, 5, 10] as const).map((year, index) => ({
      year,
      consumerPassThrough: round(Math.max(share, structure === "competitive" ? [0.2, 0.65, 1][index] ?? share : share), 4),
      shareholderShare: round(1 - Math.max(share, structure === "competitive" ? [0.2, 0.65, 1][index] ?? share : share), 4),
      narrative: lines[index] ?? "",
    }));
  }
  if (mechanism === "naive-cost-plus") {
    const lines = [
      "Year 1. Naive cost-plus sets price at this firm's own average total cost. A further cost cut lowers the price again, so the firm keeps none of the marginal saving.",
      "Year 5. The X-inefficiency remains. The firm has no marginal reason to cut cost below the ceiling.",
      "Year 10. Cost-plus still reimburses waste. This is a warning case, not the recommended charter rule.",
    ];
    return ([1, 5, 10] as const).map((year, index) => ({
      year,
      consumerPassThrough: round(share, 4),
      shareholderShare: round(1 - share, 4),
      narrative: lines[index] ?? "",
    }));
  }
  if (mechanism === "exogenous-yardstick") {
    const lines = [
      "Year 1. The exogenous yardstick sets price from peer average total cost and leaves this firm out of its own benchmark.",
      "Year 5. A further cost cut does not move the yardstick price, so the firm keeps the marginal saving.",
      "Year 10. The benchmark stays exogenous. It does not require the firm to price at its own average cost.",
    ];
    return ([1, 5, 10] as const).map((year, index) => ({
      year,
      consumerPassThrough: round(share, 4),
      shareholderShare: round(1 - share, 4),
      narrative: lines[index] ?? "",
    }));
  }
  if (mechanism === "tapered-shared-savings") {
    const lines = [
      "Year 1. The tapered rebate returns theta of the incremental saving below the baseline. The list price stays put.",
      "Year 5. The firm keeps 1 - theta of a further cut, so the cost-cutting incentive stays positive.",
      "Year 10. The rebate continues while cost stays below the disclosed baseline.",
    ];
    return ([1, 5, 10] as const).map((year, index) => ({
      year,
      consumerPassThrough: round(share, 4),
      shareholderShare: round(1 - share, 4),
      narrative: lines[index] ?? "",
    }));
  }
  if (mechanism === "yardstick-disclosure") {
    const lines = [
      "Year 1. The yardstick publishes per-unit executive overhead and the illustrated Bertrand response matches the disclosed gap.",
      "Year 5. Rivals can keep using the published gap. Disclosure does not by itself create perfect competition.",
      "Year 10. The yardstick still disciplines bloat. Long-run P = min ATC is a competitive result, not a disclosure result.",
    ];
    return ([1, 5, 10] as const).map((year, index) => ({
      year,
      consumerPassThrough: round(share, 4),
      shareholderShare: round(1 - share, 4),
      narrative: lines[index] ?? "",
    }));
  }
  const marketPath: Record<MarketStructure, [number, number, number]> = {
    competitive: [0.2, 0.65, 1],
    "monopolistic-competition": [0.1, 0.45, 0.8],
    oligopoly: [0, 0.35, 0.55],
    monopoly: [0, 0.15, 0.35],
  };
  const stories: Record<MarketStructure, [string, string, string]> = {
    competitive: [
      "Year 1. Marshallian quasi-rent: incumbents keep most of the fixed-cost saving until rivals respond.",
      "Year 5. Rival attrition and imitation erode the quasi-rent.",
      "Year 10. Long-run entry drives P = min ATC, so consumer pass-through reaches 100%.",
    ],
    "monopolistic-competition": [
      "Year 1. Differentiated incumbents keep a quasi-rent on the fixed-cost cut.",
      "Year 5. Imitation and entry narrow the markup, short of perfect competition.",
      "Year 10. Free entry removes profit but a residual markup remains, so pass-through stays below 100%.",
    ],
    oligopoly: [
      "Year 1. Shareholders retain the fixed-cost saving as free cash flow. MR = MC does not cut the shelf price.",
      "Year 5. Strategic undercutting or activist pressure can move part of the saving.",
      "Year 10. Structural overhead compression is partial. It is not an automatic P = min ATC result.",
    ],
    monopoly: [
      "Year 1. The monopolist retains the fixed-cost saving. The shelf price does not fall on its own.",
      "Year 5. Activist or regulatory pressure is the only illustrated path to a partial concession.",
      "Year 10. Overhead may be compressed, and the firm can still price on the demand curve rather than at min ATC.",
    ],
  };
  const base = marketPath[structure];
  const text = stories[structure];
  const pulledForward = regime === "charter-mandated" || mechanism !== "none";
  return ([1, 5, 10] as const).map((year, index) => {
    const marketRate = base[index] ?? 0;
    const rate = pulledForward ? Math.max(marketRate, share) : marketRate;
    const charterNote = pulledForward
      ? " A charter rule or rebate, ceiling, or yardstick is in force, so consumer delivery is at least the committed share from year 1."
      : "";
    return {
      year,
      consumerPassThrough: round(rate, 4),
      shareholderShare: round(1 - rate, 4),
      narrative: `${text[index] ?? ""}${charterNote}`,
    };
  });
}
