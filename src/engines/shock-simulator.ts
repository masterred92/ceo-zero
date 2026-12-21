import type { HudTuning } from "../graph/url-state";
import { DEFAULT_HUD } from "../graph/url-state";
import { round } from "./math";

export type ShockId =
  | "supply-spike"
  | "hostile-ma"
  | "recession"
  | "activist-proxy"
  | "inflation-temptation"
  | "ceo-departure";

export interface ShockMetrics {
  delayDays: number;
  defensiveBuybacksUsd: number;
  consumerPricePassThroughPct: number;
  consultingSpendUsd: number;
  goldenParachuteRisk: number;
  narrative: string;
}

export interface ShockStep {
  id: string;
  title: string;
  legacy: ShockMetrics;
  automated: ShockMetrics;
  highlightNodes: string[];
  highlightEdges: string[];
}

export interface ShockReplay {
  id: ShockId;
  title: string;
  summary: string;
  illustrative: true;
  steps: ShockStep[];
}

export const SHOCK_CATALOG: { id: ShockId; title: string; summary: string }[] = [
  {
    id: "supply-spike",
    title: "Supply Chain Cost Spike (+18%)",
    summary: "Input costs jump. The question is whether the firm delays, passes the spike to shoppers, or reallocates cash.",
  },
  {
    id: "hostile-ma",
    title: "Hostile Empire-Building M&A Bid",
    summary: "A banker-led adjacent deal appears. Legacy process rewards size; CEO-Zero runs a red-flag screen.",
  },
  {
    id: "recession",
    title: "Recession Demand Drop (-15%)",
    summary: "Volume falls. Legacy defense often protects EPS optics; the automated path protects price and cash.",
  },
  {
    id: "activist-proxy",
    title: "Activist Shareholder Proxy Fight",
    summary: "Owners challenge capture. Legacy response is narrative; CEO-Zero publishes rules and a proposal packet.",
  },
  {
    id: "inflation-temptation",
    title: "Inflation Price-Gouging Temptation",
    summary: "Headline inflation creates room to lift prices beyond cost. The split rule decides who keeps the cash.",
  },
  {
    id: "ceo-departure",
    title: "Sudden CEO Departure / Succession Shock",
    summary: "The apex calendar disappears. Legacy firms stall; RACI and exception routing keep ordinary work moving.",
  },
];

function scale(hud: HudTuning, value: number): number {
  return value * (hud.revenueUsd / DEFAULT_HUD.revenueUsd);
}

function metrics(
  delayDays: number,
  buybacks: number,
  passThrough: number,
  consulting: number,
  parachute: number,
  narrative: string,
): ShockMetrics {
  return {
    delayDays: round(delayDays, 1),
    defensiveBuybacksUsd: round(buybacks, 0),
    consumerPricePassThroughPct: round(passThrough, 1),
    consultingSpendUsd: round(consulting, 0),
    goldenParachuteRisk: round(parachute, 1),
    narrative,
  };
}

export function buildShockReplay(id: ShockId, hud: HudTuning = DEFAULT_HUD): ShockReplay {
  const catalog = SHOCK_CATALOG.find((item) => item.id === id);
  if (!catalog) throw new Error(`Unknown shock: ${id}`);
  const capture = hud.captureIntensity;
  const consumer = hud.consumerSplit;

  const stepsById: Record<ShockId, ShockStep[]> = {
    "supply-spike": [
      {
        id: "detect",
        title: "Detect the cost spike",
        legacy: metrics(9 + capture * 6, 0, 0, scale(hud, 1_200_000), 10, "CEO calendar waits for a staff memo."),
        automated: metrics(1.2, 0, 0, 0, 4, "KPI router flags the cost z-score the same day."),
        highlightNodes: ["supply-chain-signoff", "sw-kpi-router", "coo"],
        highlightEdges: ["coo->supply-chain-signoff:owns", "supply-chain-signoff->sw-kpi-router:replaces"],
      },
      {
        id: "price",
        title: "Decide price versus margin",
        legacy: metrics(14, 0, 18, scale(hud, 2_400_000), 12, "Price architecture review passes most of the spike through."),
        automated: metrics(2, 0, 18 * (1 - consumer), 0, 4, "Consumer split rule caps pass-through and funds a partial hold."),
        highlightNodes: ["pricing-strategy", "price-gouging-passthrough", "consumer-price-reduction", "sw-pricing-sim"],
        highlightEdges: ["pricing-strategy->price-gouging-passthrough:enables", "sw-pricing-sim->consumer-price-reduction:produces"],
      },
      {
        id: "capital",
        title: "Reallocate cash",
        legacy: metrics(21, scale(hud, 180_000_000), 16, scale(hud, 3_100_000), 14, "Buybacks defend EPS while the operating fix waits."),
        automated: metrics(3, 0, 8 * (1 - consumer), 0, 4, "Allocator funds maintenance and a consumer hold before any buyback."),
        highlightNodes: ["capital-allocation", "buyback-authorization", "sw-capital-allocator", "eps-buyback-distortion"],
        highlightEdges: ["capital-allocation->sw-capital-allocator:replaces", "buyback-authorization->eps-buyback-distortion:enables"],
      },
    ],
    "hostile-ma": [
      {
        id: "bid",
        title: "Receive the banker book",
        legacy: metrics(6, 0, 0, scale(hud, 4_500_000), 22, "Strategy staff and the CEO sponsor a process."),
        automated: metrics(1, 0, 0, 0, 6, "Reserved-matter rule requires a red-flag memo before any mandate."),
        highlightNodes: ["ma-empire", "cso", "ma-deal-screening", "sw-ma-scorer"],
        highlightEdges: ["ma-empire->ma-deal-screening:owns", "ma-deal-screening->sw-ma-scorer:replaces"],
      },
      {
        id: "screen",
        title: "Screen synergies and conflicts",
        legacy: metrics(18, 0, 2, scale(hud, 6_000_000), 28, "Synergy case is advocacy; deal-size bonus risk stays live."),
        automated: metrics(2, 0, 0, 0, 6, "Scorer applies base-rate, goodwill, and compensation-link penalties."),
        highlightNodes: ["empire-ma", "sw-ma-scorer", "golden-parachute-hazard"],
        highlightEdges: ["ma-deal-screening->empire-ma:enables", "sw-ma-scorer->empire-ma:mitigates"],
      },
      {
        id: "verdict",
        title: "Board verdict",
        legacy: metrics(30, scale(hud, 90_000_000), 4, scale(hud, 7_200_000), 34, "Deal proceeds; owners absorb integration and price pressure."),
        automated: metrics(4, 0, 0, 0, 8, "Reject or pause unless organic NPV dominates and conflicts are cleared."),
        highlightNodes: ["fcf-yield-lift", "consumer-price-reduction", "independent-chair"],
        highlightEdges: ["empire-ma->fcf-yield-lift:distorts", "sw-ma-scorer->fcf-yield-lift:produces"],
      },
    ],
    recession: [
      {
        id: "demand",
        title: "Demand drops 15%",
        legacy: metrics(11, 0, 0, scale(hud, 2_000_000), 12, "Guidance committee debates the narrative."),
        automated: metrics(1.5, 0, 0, 0, 4, "Exception router flags volume and cash conversion."),
        highlightNodes: ["okr-cascading", "sw-kpi-router", "quarterly-guidance"],
        highlightEdges: ["coo->okr-cascading:owns", "okr-cascading->sw-kpi-router:replaces"],
      },
      {
        id: "defend",
        title: "Defend optics or customers",
        legacy: metrics(20, scale(hud, 240_000_000), 6, scale(hud, 3_400_000), 16, "Buybacks and selective price holds protect EPS."),
        automated: metrics(3, 0, -4 * consumer, 0, 5, "Price protection and residual cash beat defensive repurchase."),
        highlightNodes: ["buyback-authorization", "pricing-strategy", "sw-pricing-sim", "consumer-price-reduction"],
        highlightEdges: ["sw-pricing-sim->consumer-price-reduction:produces", "buyback-authorization->eps-buyback-distortion:enables"],
      },
      {
        id: "report",
        title: "Report to owners",
        legacy: metrics(28, scale(hud, 240_000_000), 6, scale(hud, 3_800_000), 16, "Non-GAAP bridge and CEO letter dominate the quarter."),
        automated: metrics(4, 0, -4 * consumer, 0, 5, "Ledger publishes GAAP, cash conversion, and the price rule."),
        highlightNodes: ["earnings-theater", "sw-ledger", "transparency-score"],
        highlightEdges: ["earnings-theater->sw-ledger:replaces", "sw-ledger->transparency-score:produces"],
      },
    ],
    "activist-proxy": [
      {
        id: "letter",
        title: "Activist letter arrives",
        legacy: metrics(8, 0, 0, scale(hud, 3_600_000), 18, "CEO and communications staff draft a defense."),
        automated: metrics(2, 0, 0, 0, 6, "Independent chair owns the board response path."),
        highlightNodes: ["exec-comms", "board-capture", "independent-chair"],
        highlightEdges: ["board-capture->ceo:captures", "independent-chair->board-capture:mitigates"],
      },
      {
        id: "proposal",
        title: "Governance repair",
        legacy: metrics(25, scale(hud, 70_000_000), 3, scale(hud, 5_000_000), 20, "Company resists; pay and agenda control stay intact."),
        automated: metrics(5, 0, 0, 0, 6, "Proxy forge drafts chair, pay-cap, and disclosure proposals."),
        highlightNodes: ["rule-14a-8", "sw-proxy-forge", "exec-comp-benchmarking"],
        highlightEdges: ["rule-14a-8->sw-proxy-forge:adopts", "sw-proxy-forge->board-capture:mitigates"],
      },
      {
        id: "vote",
        title: "Owner vote and aftermath",
        legacy: metrics(40, scale(hud, 70_000_000), 3, scale(hud, 5_400_000), 22, "Capture survives if the slate stays insider-controlled."),
        automated: metrics(7, 0, 0, 0, 6, "Published rules let owners recompute pay, allocation, and exceptions."),
        highlightNodes: ["say-on-pay", "transparency-score", "overhead-reduction"],
        highlightEdges: ["say-on-pay->sw-audit-pay:adopts", "sw-ledger->transparency-score:produces"],
      },
    ],
    "inflation-temptation": [
      {
        id: "headline",
        title: "Headline inflation creates cover",
        legacy: metrics(7, 0, 4, scale(hud, 1_100_000), 10, "Brand and IR prefer a quiet list-price lift."),
        automated: metrics(1, 0, 0, 0, 4, "Pricing duty is scored against the consumer split rule."),
        highlightNodes: ["pricing-strategy", "ceo", "sw-pricing-sim"],
        highlightEdges: ["ceo->pricing-strategy:owns", "pricing-strategy->sw-pricing-sim:replaces"],
      },
      {
        id: "tempt",
        title: "Pass-through versus gouge",
        legacy: metrics(12, 0, 12, scale(hud, 1_800_000), 12, "Overhead and failed-deal costs ride into shelf prices."),
        automated: metrics(2, 0, 12 * (1 - consumer), 0, 4, "Only documented cost moves; freed overhead returns to price."),
        highlightNodes: ["price-gouging-passthrough", "consumer-price-reduction", "overhead-reduction"],
        highlightEdges: ["pricing-strategy->price-gouging-passthrough:enables", "overhead-reduction->consumer-price-reduction:produces"],
      },
      {
        id: "disclose",
        title: "Disclose the rule",
        legacy: metrics(18, scale(hud, 50_000_000), 12, scale(hud, 2_200_000), 12, "Margin expansion is narrated as mix and brand."),
        automated: metrics(3, 0, 12 * (1 - consumer), 0, 4, "Ledger and capital schedule show the pass-through math."),
        highlightNodes: ["sw-ledger", "transparency-score", "benefit-charter"],
        highlightEdges: ["benefit-charter->sw-pricing-sim:adopts", "sw-ledger->transparency-score:produces"],
      },
    ],
    "ceo-departure": [
      {
        id: "vacuum",
        title: "Apex calendar disappears",
        legacy: metrics(16, 0, 0, scale(hud, 2_800_000), 40, "Approvals freeze until an interim CEO is named."),
        automated: metrics(1, 0, 0, 0, 8, "RACI keeps routine spend and KPI exceptions moving."),
        highlightNodes: ["ceo", "chief-of-staff", "sw-raci", "budget-approval"],
        highlightEdges: ["ceo->budget-approval:owns", "budget-approval->sw-kpi-router:replaces"],
      },
      {
        id: "succession",
        title: "Succession process",
        legacy: metrics(35, 0, 2, scale(hud, 4_000_000), 48, "Incumbent network shapes the slate; parachute terms surface."),
        automated: metrics(6, 0, 0, 0, 10, "Nominating committee and independent chair own the bench."),
        highlightNodes: ["succession-planning", "golden-parachute-hazard", "independent-chair"],
        highlightEdges: ["succession-planning->board-capture:enables", "independent-chair->board-capture:mitigates"],
      },
      {
        id: "steady",
        title: "Steady-state operations",
        legacy: metrics(50, scale(hud, 60_000_000), 5, scale(hud, 4_600_000), 30, "Buybacks and consultants fill the narrative gap."),
        automated: metrics(8, 0, 0, 0, 8, "Allocator, router, and ledger continue without a celebrity office."),
        highlightNodes: ["sw-capital-allocator", "sw-kpi-router", "decision-latency", "overhead-reduction"],
        highlightEdges: ["sw-kpi-router->decision-latency:produces", "sw-audit-pay->overhead-reduction:produces"],
      },
    ],
  };

  return {
    id,
    title: catalog.title,
    summary: catalog.summary,
    illustrative: true,
    steps: stepsById[id],
  };
}
