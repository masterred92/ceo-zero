import { describe, expect, it } from "vitest";
import { GRAPH } from "../src/data/graph";
import { allocateCapital } from "../src/engines/capital-allocator";
import { agencyOverheadDrag, TIER_EXEC_EQUITY } from "../src/engines/agency-drag";
import { SAVINGS_PRESETS, simulateSavings } from "../src/engines/savings-simulator";
import { forgeProposal, PROXY_FORGE_PRESETS, RULE_14A8_WORD_LIMIT } from "../src/engines/proxy-forge";
import { transitionTrajectory } from "../src/engines/market-structure";
import { ECONOMY_STRESS_PRESET, simulateEconomyStress } from "../src/engines/economy-stress";
import { buildBlueprint } from "../src/engines/blueprint";
import { fullCeoZero, computeCounters } from "../src/graph/simulation";
import { DEFAULT_HUD } from "../src/graph/url-state";
import { buildRedundancyMatrix, filterMatrix } from "../src/graph/matrix";

const baseSavings = {
  ...SAVINGS_PRESETS["illustrative-growth-startup"]!,
  operatingCashFlowUsd: 0,
  execEquityShare: 0,
  agencyPhi: 0,
};

describe("market structure and charter mechanisms", () => {
  it("gives a monopoly zero automatic pass-through and a charter a positive share", () => {
    const market = simulateSavings({
      ...baseSavings,
      marketStructure: "monopoly",
      passThroughRegime: "market-only",
      charterMechanism: "none",
      consumerPassThrough: 1,
    });
    const charter = simulateSavings({
      ...baseSavings,
      marketStructure: "monopoly",
      passThroughRegime: "charter-mandated",
      charterMechanism: "none",
      consumerPassThrough: 0.5,
    });
    expect(market.consumerPoolUsd).toBe(0);
    expect(market.newPriceUsd).toBe(baseSavings.currentPriceUsd);
    expect(charter.consumerPoolUsd).toBeGreaterThan(0);
    expect(charter.newPriceUsd).toBeLessThan(baseSavings.currentPriceUsd);
    expect(market.lerner.identified).toBe(true);
    expect(market.lerner.markup).toBeGreaterThan(1);
  });

  it("rebates overhead without moving the list price, and a yardstick can move an oligopoly price", () => {
    const patronage = simulateSavings({
      ...baseSavings,
      marketStructure: "oligopoly",
      passThroughRegime: "market-only",
      charterMechanism: "patronage-dividend",
    });
    const yardstick = simulateSavings({
      ...baseSavings,
      marketStructure: "oligopoly",
      passThroughRegime: "market-only",
      charterMechanism: "yardstick-disclosure",
    });
    const ceiling = simulateSavings({
      ...baseSavings,
      marketStructure: "oligopoly",
      charterMechanism: "atc-ceiling",
    });
    expect(patronage.newPriceUsd).toBe(baseSavings.currentPriceUsd);
    expect(patronage.volumeChangePct).toBe(0);
    expect(patronage.consumerPoolUsd).toBeCloseTo(patronage.freedExecutiveUsd, 2);
    expect(yardstick.newPriceUsd).toBeLessThan(baseSavings.currentPriceUsd);
    expect(yardstick.consumerPoolUsd).toBeGreaterThan(0);
    expect(ceiling.newPriceUsd).toBeLessThanOrEqual(baseSavings.currentPriceUsd);
    expect(ceiling.newPriceUsd).toBeGreaterThanOrEqual(ceiling.lerner.impliedMarginalCostUsd ?? 0);
  });

  it("traces competition to full long-run pass-through and keeps oligopoly year 1 with owners", () => {
    const competitive = transitionTrajectory("competitive", "market-only", "none", 0.5);
    const oligopoly = transitionTrajectory("oligopoly", "market-only", "none", 0.5);
    const chartered = transitionTrajectory("oligopoly", "charter-mandated", "none", 0.5);
    expect(competitive[0]?.narrative).toMatch(/Marshallian quasi-rent/);
    expect(competitive[1]?.narrative).toMatch(/attrition/);
    expect(competitive[2]?.consumerPassThrough).toBe(1);
    expect(competitive[2]?.narrative).toMatch(/min ATC/);
    expect(oligopoly[0]?.consumerPassThrough).toBe(0);
    expect(oligopoly[0]?.narrative).toMatch(/Shareholders/);
    expect(oligopoly[2]?.narrative).toMatch(/overhead compression/);
    expect(chartered[0]?.consumerPassThrough).toBeGreaterThanOrEqual(0.5);
    const patronage = transitionTrajectory("oligopoly", "market-only", "patronage-dividend", 0.35);
    expect(patronage[0]?.narrative).toMatch(/patronage rebate/);
    expect(patronage[0]?.narrative).not.toMatch(/retains the fixed-cost saving/);
    expect(patronage.every((year) => year.consumerPassThrough === 0.35)).toBe(true);
  });
});

describe("Smithian agency drag", () => {
  it("is lower when executives own more of the firm", () => {
    const cash = 1_000_000;
    const startup = agencyOverheadDrag({ phi: 0.04, execEquityShare: TIER_EXEC_EQUITY.startup, operatingCashFlowUsd: cash });
    const publicCo = agencyOverheadDrag({ phi: 0.04, execEquityShare: TIER_EXEC_EQUITY.sp500, operatingCashFlowUsd: cash });
    expect(TIER_EXEC_EQUITY.startup).toBeGreaterThan(TIER_EXEC_EQUITY.midmarket);
    expect(TIER_EXEC_EQUITY.midmarket).toBeGreaterThan(TIER_EXEC_EQUITY.sp500);
    expect(startup.agencyCostUsd).toBeLessThan(publicCo.agencyCostUsd);
    expect(agencyOverheadDrag({ phi: 0.04, execEquityShare: 1, operatingCashFlowUsd: cash }).agencyCostUsd).toBe(0);
    expect(agencyOverheadDrag({ phi: 0.04, execEquityShare: 0, operatingCashFlowUsd: -5 }).agencyCostUsd).toBe(0);
  });
});

describe("Knightian duties", () => {
  it("are classified and left human in full CEO-Zero mode", () => {
    const replaced = fullCeoZero(GRAPH);
    for (const id of ["crisis-escalation", "related-party-approval", "succession-planning", "geographic-expansion"]) {
      expect(GRAPH.nodes.find((node) => node.id === id)?.economicClass).toBe("knightian");
      expect(replaced[id]).toBeUndefined();
    }
    expect(replaced["budget-approval"]).toBe(true);
    expect(GRAPH.nodes.find((node) => node.id === "budget-approval")?.economicClass).toBe("smithian");
    expect(computeCounters(GRAPH, replaced, "all").redundancyPct).toBeGreaterThan(90);
    const rows = buildRedundancyMatrix(GRAPH);
    expect(filterMatrix(rows, "", false, "knightian").every((row) => row.economicClass === "knightian")).toBe(true);
    expect(filterMatrix(rows, "", false, "knightian").length).toBe(4);
  });
});

describe("uncertainty haircut and innovation sleeve", () => {
  const project = {
    id: "bet",
    name: "Non-linear research bet",
    category: "rd" as const,
    investmentUsd: 40,
    annualCashFlows: [1, 1, 1],
    riskScore: 0.2,
    strategicInnovation: true,
  };
  const maintenance = {
    id: "safe",
    name: "Safety",
    category: "maintenance" as const,
    investmentUsd: 30,
    annualCashFlows: [1, 1, 1],
    riskScore: 0.1,
  };

  it("discounts forecast NPV as volatility rises and does not discount maintenance", () => {
    const calm = allocateCapital({ wacc: 0.1, availableCapitalUsd: 100, volatility: 0, uncertaintySensitivity: 1, uses: [project, maintenance] });
    const storm = allocateCapital({ wacc: 0.1, availableCapitalUsd: 100, volatility: 1, uncertaintySensitivity: 1, uses: [project, maintenance] });
    const calmBet = calm.ranked.find((item) => item.id === "bet");
    const stormBet = storm.ranked.find((item) => item.id === "bet");
    const stormSafe = storm.ranked.find((item) => item.id === "safe");
    expect(stormBet!.npvUsd).toBeLessThan(calmBet!.npvUsd);
    expect(storm.uncertaintyDiscount).toBeLessThan(1);
    expect(stormSafe!.uncertaintyDiscount).toBe(1);
    expect(stormSafe!.allocatedUsd).toBe(30);
  });

  it("funds a negative-NPV innovation only inside the sleeve", () => {
    const uses = [project, maintenance];
    const bare = allocateCapital({ wacc: 0.08, availableCapitalUsd: 100, volatility: 2, uncertaintySensitivity: 2, innovationSleeveShare: 0, uses });
    const sleeved = allocateCapital({
      wacc: 0.08,
      availableCapitalUsd: 100,
      volatility: 2,
      uncertaintySensitivity: 2,
      innovationSleeveShare: 0.5,
      uses,
    });
    expect(bare.ranked.find((item) => item.id === "bet")?.allocatedUsd).toBe(0);
    expect(sleeved.ranked.find((item) => item.id === "bet")?.allocatedUsd).toBeGreaterThan(0);
    expect(sleeved.innovationSleeveUsd).toBeGreaterThan(0);
    expect(sleeved.ranked.find((item) => item.id === "safe")?.decision).toBe("fund");
  });
});

describe("circulating capital and the wage buffer", () => {
  it("binds quantity, pauses surplus, and keeps the rigid bill harsher on liquidity", () => {
    const result = simulateEconomyStress(ECONOMY_STRESS_PRESET);
    expect(Number.isInteger(result.twoTier.quantityUnits)).toBe(true);
    expect(result.twoTier.capitalBinds).toBe(true);
    expect(result.twoTier.surplusPaused).toBe(true);
    expect(result.twoTier.surplusPaidCents).toBe(0);
    expect(result.twoTier.wageBillCents).toBe(ECONOMY_STRESS_PRESET.headcount * ECONOMY_STRESS_PRESET.livingWageBaseCents);
    expect(result.twoTier.endingLiquidCents).toBeGreaterThanOrEqual(0);
    expect(result.rigid.endingLiquidCents).toBeLessThan(0);
    expect(result.rigid.shortfallCents).toBeGreaterThan(result.twoTier.shortfallCents);
    expect(result.rigid.quantityUnits).toBeGreaterThanOrEqual(result.twoTier.quantityUnits);
  });

  it("rejects a zero alpha", () => {
    expect(() => simulateEconomyStress({ ...ECONOMY_STRESS_PRESET, alphaCentsPerUnit: 0 })).toThrow(/Alpha/);
  });
});

describe("patronage proposal and copartnery blueprint", () => {
  it("stays inside 500 words", () => {
    const result = forgeProposal(PROXY_FORGE_PRESETS["patronage-yardstick"]!);
    expect(result.wordCount).toBeLessThanOrEqual(RULE_14A8_WORD_LIMIT);
    expect(result.withinWordLimit).toBe(true);
    expect(result.resolved).toMatch(/patronage rebate/);
    expect(result.bylawAmendment).toMatch(/yardstick|per-unit executive overhead/i);
  });

  it("prints the four copartnery terms", () => {
    const packet = buildBlueprint({
      tier: "sp500",
      hud: DEFAULT_HUD,
      counters: computeCounters(GRAPH, {}, "sp500"),
      companyName: "Operator company",
      proponentName: "Illustrative shareholder",
      replaced: [],
      remainingDuties: [],
      software: [],
    });
    expect(packet.markdown).toMatch(/Non-transferable locked equity/);
    expect(packet.markdown).toMatch(/first-loss/);
    expect(packet.markdown).toMatch(/clawback/i);
    expect(packet.markdown).toMatch(/stipend/);
  });
});
