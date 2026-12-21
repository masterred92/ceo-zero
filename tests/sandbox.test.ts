import { describe, expect, it } from "vitest";
import { GRAPH } from "../src/data/graph";
import { applyCustomDuties, nextCustomDutyId } from "../src/graph/custom-nodes";
import { checkGraphIntegrity } from "../src/graph/integrity";
import { shortestPath } from "../src/graph/pathfinder";
import { computeCounters } from "../src/graph/simulation";
import { decodeSandboxHash, DEFAULT_HUD, encodeSandboxHash } from "../src/graph/url-state";
import { buildShockReplay, SHOCK_CATALOG } from "../src/engines/shock-simulator";

describe("path finder", () => {
  it("finds a shortest chain from CEO to consumer price reduction", () => {
    const path = shortestPath(GRAPH, "ceo", "consumer-price-reduction");
    expect(path.found).toBe(true);
    expect(path.nodeIds[0]).toBe("ceo");
    expect(path.nodeIds.at(-1)).toBe("consumer-price-reduction");
    expect(path.hops.length).toBe(path.nodeIds.length - 1);
    expect(path.hops[0]?.explanation).toMatch(/→/);
  });

  it("returns not found for a missing node", () => {
    const path = shortestPath(GRAPH, "ceo", "does-not-exist");
    expect(path.found).toBe(false);
    expect(path.hops).toEqual([]);
  });
});

describe("url state", () => {
  it("round-trips sandbox hash state", () => {
    const hash = encodeSandboxHash({
      tier: "midmarket",
      layout: "layered",
      replaced: ["ceo", "budget-approval"],
      hud: { ...DEFAULT_HUD, consumerSplit: 0.7, captureIntensity: 0.4 },
      customDuties: [
        {
          id: "custom-fleet-signoff",
          label: "Fleet sign-off",
          replacementModuleId: "sw-kpi-router",
          redundancyScore: 80,
        },
      ],
    });
    const decoded = decodeSandboxHash(hash);
    expect(decoded?.tier).toBe("midmarket");
    expect(decoded?.layout).toBe("layered");
    expect(decoded?.replaced).toEqual(["ceo", "budget-approval"]);
    expect(decoded?.hud.consumerSplit).toBeCloseTo(0.7);
    expect(decoded?.customDuties[0]?.label).toBe("Fleet sign-off");
  });

  it("rejects malformed hashes", () => {
    expect(decodeSandboxHash("#s=%%%")).toBeNull();
  });
});

describe("custom duties", () => {
  it("injects a duty that participates in integrity and counters", () => {
    const id = nextCustomDutyId("Fleet sign-off", GRAPH.nodes.map((node) => node.id));
    const graph = applyCustomDuties(GRAPH, [
      { id, label: "Fleet sign-off", replacementModuleId: "sw-kpi-router", redundancyScore: 84 },
    ]);
    const report = checkGraphIntegrity(graph);
    expect(report.ok).toBe(true);
    expect(graph.nodes.some((node) => node.id === id)).toBe(true);
    const before = computeCounters(graph, {}, "sp500");
    const after = computeCounters(graph, { [id]: true }, "sp500");
    expect(after.redundancyPct).toBeGreaterThan(before.redundancyPct);
    expect(after.replacedDutyCount).toBe(1);
  });
});

describe("shock simulator", () => {
  it("builds a three-step replay for every catalog shock", () => {
    expect(SHOCK_CATALOG).toHaveLength(6);
    for (const shock of SHOCK_CATALOG) {
      const replay = buildShockReplay(shock.id);
      expect(replay.illustrative).toBe(true);
      expect(replay.steps).toHaveLength(3);
      for (const step of replay.steps) {
        expect(step.automated.delayDays).toBeLessThan(step.legacy.delayDays);
        expect(step.highlightNodes.length).toBeGreaterThan(0);
      }
    }
  });

  it("scales consulting spend with the revenue slider", () => {
    const base = buildShockReplay("hostile-ma", DEFAULT_HUD);
    const bigger = buildShockReplay("hostile-ma", { ...DEFAULT_HUD, revenueUsd: DEFAULT_HUD.revenueUsd * 2 });
    expect(bigger.steps[0]!.legacy.consultingSpendUsd).toBeGreaterThan(base.steps[0]!.legacy.consultingSpendUsd);
  });
});

describe("hud counters", () => {
  it("moves consumer and shareholder split with the HUD slider", () => {
    const replaced = { ceo: true, "budget-approval": true };
    const consumerHeavy = computeCounters(GRAPH, replaced, "sp500", { ...DEFAULT_HUD, consumerSplit: 0.8 });
    const ownerHeavy = computeCounters(GRAPH, replaced, "sp500", { ...DEFAULT_HUD, consumerSplit: 0.2 });
    expect(consumerHeavy.consumerPriceSavingsUsd).toBeGreaterThan(ownerHeavy.consumerPriceSavingsUsd);
    expect(ownerHeavy.shareholderFcfLiftUsd).toBeGreaterThan(consumerHeavy.shareholderFcfLiftUsd);
  });
});
