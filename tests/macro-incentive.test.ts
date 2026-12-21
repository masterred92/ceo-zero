import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli/index";
import { compareIncentiveMechanisms, illustrativePeerCosts } from "../src/engines/incentive-pricing";
import {
  ILLUSTRATIVE_ECONOMY,
  simulateMacro,
  steadyConsumption,
} from "../src/engines/macro-simulator";
import { forgeProposal, PROXY_FORGE_PRESETS, RULE_14A8_WORD_LIMIT } from "../src/engines/proxy-forge";
import { SAVINGS_PRESETS, simulateSavings } from "../src/engines/savings-simulator";

describe("macro golden rule", () => {
  it("sets the golden-rule savings rate equal to alpha and maximizes steady consumption", () => {
    for (const alpha of [0.2, 0.3, 0.45]) {
      const golden = steadyConsumption(alpha, alpha, 0.01, 0.06);
      for (const savings of [0.02, 0.1, 0.18, 0.25, 0.35, 0.5, 0.8, 0.95]) {
        if (Math.abs(savings - alpha) < 1e-9) continue;
        expect(golden + 1e-8).toBeGreaterThanOrEqual(steadyConsumption(savings, alpha, 0.01, 0.06));
      }
    }
  });

  it("gives the rebate regime the larger year-1 demand impulse and the golden rule the larger long-run capital", () => {
    const result = simulateMacro(ILLUSTRATIVE_ECONOMY);
    expect(result.illustrative).toBe(true);
    expect(result.goldenRuleSavingsRate).toBe(result.alpha);
    const rebate = result.regimes.find((regime) => regime.id === "full-rebate")!;
    const golden = result.regimes.find((regime) => regime.id === "golden-rule")!;
    const status = result.regimes.find((regime) => regime.id === "status-quo-rent")!;
    expect(golden.savingsRate).toBe(result.alpha);
    expect(rebate.snapshots[0]!.dollars.demandImpulseUsd).toBeGreaterThan(golden.snapshots[0]!.dollars.demandImpulseUsd);
    expect(golden.steadyState.capitalPerWorker).toBeGreaterThan(rebate.steadyState.capitalPerWorker);
    expect(golden.steadyState.realWage).toBeGreaterThan(rebate.steadyState.realWage);
    expect(status.steadyState.capitalPerWorker).toBeLessThan(golden.steadyState.capitalPerWorker);
    expect(golden.snapshots.map((row) => row.year)).toEqual([1, 5, 10, 25]);
    expect(rebate.snapshots[0]!.dollars.displacedIncomeUsd).toBeGreaterThan(0);
    expect(status.snapshots[0]!.dollars.consumerRebateUsd).toBe(0);
  });

  it("lowers net purchasing power when transition friction rises", () => {
    const low = simulateMacro({ ...ILLUSTRATIVE_ECONOMY, transitionFriction: 0 });
    const high = simulateMacro({ ...ILLUSTRATIVE_ECONOMY, transitionFriction: 0.8 });
    const lowPower = low.regimes[0]!.snapshots[0]!.dollars.consumerPurchasingPowerUsd;
    const highPower = high.regimes[0]!.snapshots[0]!.dollars.consumerPurchasingPowerUsd;
    expect(highPower).toBeLessThan(lowPower);
  });

  it("rejects firm counts and capital shares outside the allowed range", () => {
    expect(() => simulateMacro({ ...ILLUSTRATIVE_ECONOMY, firmCount: 0 })).toThrow(/Adopting firms/);
    expect(() => simulateMacro({ ...ILLUSTRATIVE_ECONOMY, firmCount: 501 })).toThrow(/Adopting firms/);
    expect(() => simulateMacro({ ...ILLUSTRATIVE_ECONOMY, alpha: 0.19 })).toThrow(/alpha/);
    expect(() => simulateMacro({ ...ILLUSTRATIVE_ECONOMY, alpha: 0.46 })).toThrow(/alpha/);
    expect(simulateMacro({ ...ILLUSTRATIVE_ECONOMY, firmCount: 1 }).firmCount).toBe(1);
    expect(simulateMacro({ ...ILLUSTRATIVE_ECONOMY, firmCount: 500 }).firmCount).toBe(500);
  });
});

describe("incentive pricing", () => {
  const peers = [
    { id: "peer-a", label: "Illustrative peer A", atcUsd: 9, illustrative: true },
    { id: "peer-b", label: "Illustrative peer B", atcUsd: 11, illustrative: true },
    { id: "self", label: "This firm", atcUsd: 1, illustrative: true },
  ];

  it("warns that naive cost-plus keeps none of a marginal cost cut", () => {
    const before = compareIncentiveMechanisms({
      firmId: "self",
      atcUsd: 10,
      atcBaseUsd: 12,
      peers,
      illustrative: true,
    });
    const after = compareIncentiveMechanisms({
      firmId: "self",
      atcUsd: 9,
      atcBaseUsd: 12,
      peers,
      illustrative: true,
    });
    const costPlus = before.mechanisms.find((row) => row.id === "naive-cost-plus")!;
    expect(costPlus.priceUsd).toBe(10);
    expect(costPlus.marginalRetentionRate).toBe(0);
    expect(costPlus.xInefficiencyWarning).toMatch(/0%/);
    expect(after.mechanisms.find((row) => row.id === "naive-cost-plus")!.priceUsd).toBe(9);
  });

  it("prices the yardstick from peers excluding the firm and keeps the full marginal cut", () => {
    const before = compareIncentiveMechanisms({
      firmId: "self",
      atcUsd: 10,
      atcBaseUsd: 12,
      peers,
      illustrative: true,
    });
    const after = compareIncentiveMechanisms({
      firmId: "self",
      atcUsd: 8,
      atcBaseUsd: 12,
      peers,
      illustrative: true,
    });
    expect(before.yardstickPriceUsd).toBe(10);
    expect(after.yardstickPriceUsd).toBe(10);
    expect(before.peerCount).toBe(2);
    expect(before.mechanisms.find((row) => row.id === "exogenous-yardstick")!.marginalRetentionRate).toBe(1);
  });

  it("pays theta of the incremental saving and leaves the rest with the firm", () => {
    const result = compareIncentiveMechanisms({
      firmId: "self",
      atcUsd: 10,
      atcBaseUsd: 12,
      peers,
      theta: 0.7,
      illustrative: true,
    });
    const tapered = result.mechanisms.find((row) => row.id === "tapered-shared-savings")!;
    expect(tapered.rebatePerUnitUsd).toBeCloseTo(1.4, 6);
    expect(tapered.marginPerUnitUsd).toBeCloseTo(0.6, 6);
    expect(tapered.marginalRetentionRate).toBeCloseTo(0.3, 6);
    expect(() =>
      compareIncentiveMechanisms({ firmId: "self", atcUsd: 10, atcBaseUsd: 12, peers, theta: 0, illustrative: true }),
    ).toThrow(/theta/);
    expect(() =>
      compareIncentiveMechanisms({ firmId: "self", atcUsd: 10, atcBaseUsd: 12, peers, theta: 1, illustrative: true }),
    ).toThrow(/theta/);
    expect(() =>
      compareIncentiveMechanisms({
        firmId: "self",
        atcUsd: 10,
        atcBaseUsd: 12,
        peers: [{ id: "self", label: "This firm", atcUsd: 10, illustrative: true }],
        illustrative: true,
      }),
    ).toThrow(/peer/);
  });

  it("attaches the three-way contrast to the savings simulator and honors the new charter mechanisms", () => {
    const base = SAVINGS_PRESETS["illustrative-growth-startup"]!;
    const plain = simulateSavings(base);
    expect(plain.incentives.mechanisms).toHaveLength(3);
    expect(plain.incentives.mechanisms[0]?.xInefficiencyWarning).toMatch(/X-inefficiency/);
    expect(illustrativePeerCosts(10, "illustrative-firm").every((peer) => peer.illustrative)).toBe(true);

    const costPlus = simulateSavings({ ...base, charterMechanism: "naive-cost-plus" });
    expect(costPlus.notes.some((note) => /retention is 0%/.test(note))).toBe(true);
    expect(costPlus.newPriceUsd).toBeCloseTo(costPlus.incentives.firmAtcUsd, 3);

    const yardstick = simulateSavings({ ...base, charterMechanism: "exogenous-yardstick" });
    expect(yardstick.newPriceUsd).toBeCloseTo(yardstick.incentives.yardstickPriceUsd, 3);

    const tapered = simulateSavings({ ...base, charterMechanism: "tapered-shared-savings", sharedSavingsTheta: 0.7 });
    expect(tapered.delivery).toBe("rebate");
    expect(tapered.newPriceUsd).toBe(base.currentPriceUsd);
    expect(tapered.rebatePerUnitUsd).toBeCloseTo(tapered.incentives.mechanisms[2]!.rebatePerUnitUsd, 3);
  });

  it("keeps the yardstick shared-savings proposal within 500 words", () => {
    const result = forgeProposal(PROXY_FORGE_PRESETS["yardstick-shared-savings"]!);
    expect(result.wordCount).toBeLessThanOrEqual(RULE_14A8_WORD_LIMIT);
    expect(result.withinWordLimit).toBe(true);
    expect(result.resolved).toMatch(/peer group that excludes the Company/);
    expect(result.supportingStatement).toMatch(/X-inefficiency/);
    expect(result.proposalText).toMatch(/70 percent/);
  });
});

describe("macro CLI", () => {
  it("runs the illustrative economy and rejects bad flags", () => {
    const json = runCli(["macro", "--json"]);
    expect(json.code).toBe(0);
    const parsed = JSON.parse(json.stdout) as { illustrative: boolean; regimes: unknown[] };
    expect(parsed.illustrative).toBe(true);
    expect(parsed.regimes).toHaveLength(3);

    const markdown = runCli(["macro", "--firms", "25", "--alpha", "0.33", "--markdown"]);
    expect(markdown.code).toBe(0);
    expect(markdown.stdout).toMatch(/golden rule/i);

    expect(runCli(["macro", "--alpha", "0.9"]).code).toBe(1);
    expect(runCli(["macro", "--firms", "0"]).code).toBe(1);
    expect(runCli(["macro", "--firms", "12.5"]).code).toBe(1);
    expect(runCli(["macro", "--nope", "1"]).code).toBe(1);
    expect(runCli(["macro", "extra"]).code).toBe(1);

    const savings = runCli(["savings-simulator", "--mechanism", "tapered-shared-savings", "--theta", "0.7", "--json"]);
    expect(savings.code).toBe(0);
    expect(JSON.parse(savings.stdout).delivery).toBe("rebate");
    expect(runCli(["savings-simulator", "--mechanism", "tapered-shared-savings", "--theta", "1"]).code).toBe(1);
  });
});
