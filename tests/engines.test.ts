import { describe, expect, it } from "vitest";
import { allocateCapital, CAPITAL_ALLOCATOR_PRESETS } from "../src/engines/capital-allocator";
import { SAVINGS_PRESETS, simulateSavings } from "../src/engines/savings-simulator";
import { forgeProposal, PROXY_FORGE_PRESETS, RULE_14A8_WORD_LIMIT } from "../src/engines/proxy-forge";
import { DECISION_ROUTER_PRESETS, routeDecisions } from "../src/engines/decision-router";
import { MA_SCORER_PRESETS, scoreDeal } from "../src/engines/ma-scorer";
import { LEDGER_PRESETS, synthesizeLedger } from "../src/engines/ledger-synthesizer";
import { evaluatePayCap, PAY_CAP_PRESETS } from "../src/engines/audit-pay-cap";
import { npv, paybackYears, wordCount } from "../src/engines/math";
import { parseCsv } from "../src/lib/csv";

describe("math helpers", () => {
  it("computes NPV and payback deterministically", () => {
    expect(npv(0.1, [110], 100)).toBeCloseTo(0, 6);
    expect(paybackYears(100, [40, 40, 40])).toBeCloseTo(2.5, 2);
  });
});

describe("capital allocator", () => {
  it("ranks consumer price cuts ahead of empire M&A on the S&P archetype", () => {
    const plan = allocateCapital(CAPITAL_ALLOCATOR_PRESETS["illustrative-sp500-retailer"]!);
    const price = plan.ranked.find((item) => item.id === "price-cut");
    const deal = plan.ranked.find((item) => item.id === "ma");
    expect(price).toBeTruthy();
    expect(deal).toBeTruthy();
    expect(price!.score).toBeGreaterThan(deal!.score);
    expect(deal!.empirePenalty).toBeGreaterThan(0);
    expect(plan.allocatedUsd).toBeGreaterThan(0);
    expect(plan.allocatedUsd).toBeLessThanOrEqual(plan.deployableCapitalUsd);
    expect(deal!.decision).toBe("reject");
    expect(price!.decision === "fund" || price!.decision === "partial").toBe(true);
  });

  it("is deterministic", () => {
    const a = allocateCapital(CAPITAL_ALLOCATOR_PRESETS["illustrative-startup"]!);
    const b = allocateCapital(CAPITAL_ALLOCATOR_PRESETS["illustrative-startup"]!);
    expect(a).toEqual(b);
  });
});

describe("savings simulator", () => {
  it("splits freed capital and labels archetypes", () => {
    const result = simulateSavings(SAVINGS_PRESETS["illustrative-sp500-consumer-retailer"]!);
    expect(result.illustrative).toBe(true);
    expect(result.label).toMatch(/Illustrative/);
    expect(result.totalFreedUsd).toBeGreaterThan(0);
    expect(result.consumerPoolUsd + result.shareholderPoolUsd).toBeCloseTo(result.totalFreedUsd, 1);
    expect(result.newPriceUsd).toBeLessThan(SAVINGS_PRESETS["illustrative-sp500-consumer-retailer"]!.currentPriceUsd);
  });

  it("accepts operator-supplied figures", () => {
    const result = simulateSavings({
      ...SAVINGS_PRESETS["illustrative-growth-startup"]!,
      label: "Operator extract",
      illustrative: false,
      ceoTotalCompUsd: 500_000,
    });
    expect(result.illustrative).toBe(false);
    expect(result.notes[0]).toMatch(/operator/i);
  });
});

describe("proxy forge", () => {
  it("stays within the 500-word Rule 14a-8 ceiling for default templates", () => {
    for (const preset of Object.values(PROXY_FORGE_PRESETS)) {
      const result = forgeProposal(preset);
      expect(result.wordCount).toBeLessThanOrEqual(RULE_14A8_WORD_LIMIT);
      expect(result.withinWordLimit).toBe(true);
      expect(result.markdown).toContain("RESOLVED");
    }
  });

  it("flags drafts that exceed 500 words", () => {
    const extra = Array.from({ length: 520 }, (_, i) => `word${i}`).join(" ");
    const result = forgeProposal({
      ...PROXY_FORGE_PRESETS["independent-chair"]!,
      extraSupport: extra,
    });
    expect(result.wordCount).toBeGreaterThan(RULE_14A8_WORD_LIMIT);
    expect(result.withinWordLimit).toBe(false);
    expect(wordCount(result.proposalText)).toBe(result.wordCount);
  });
});

describe("decision router", () => {
  it("auto-approves routine items and escalates exceptions", () => {
    const routine = DECISION_ROUTER_PRESETS["routine-week"]!;
    const quiet = routeDecisions(routine.metrics, routine.spend, routine.rules);
    expect(quiet.autoApprovedCount).toBeGreaterThan(0);
    expect(quiet.escalatedCount).toBe(0);

    const hot = DECISION_ROUTER_PRESETS["exception-week"]!;
    const loud = routeDecisions(hot.metrics, hot.spend, hot.rules);
    expect(loud.escalatedCount).toBeGreaterThan(0);
    expect(loud.spend.find((item) => item.id === "s3")?.action).toBe("escalate_board");
  });
});

describe("M&A scorer", () => {
  it("rejects empire deals and related-party deals", () => {
    const empire = scoreDeal(MA_SCORER_PRESETS["empire-adjacent-banner"]!);
    const bolt = scoreDeal(MA_SCORER_PRESETS["disciplined-capability-bolt-on"]!);
    const related = scoreDeal(MA_SCORER_PRESETS["related-party-pause"]!);
    expect(empire.verdict).toBe("Reject");
    expect(bolt.riskScore).toBeLessThan(empire.riskScore);
    expect(related.verdict).toBe("Reject");
    expect(empire.memo).toContain("Verdict");
  });
});

describe("ledger and pay cap", () => {
  it("synthesizes a GAAP-first ledger", () => {
    const result = synthesizeLedger(LEDGER_PRESETS["illustrative-quarter"]!);
    expect(result.gaapNetIncomeUsd).toBeGreaterThan(0);
    expect(result.markdown).toContain("GAAP");
  });

  it("flags a bloated pay ratio", () => {
    const bloated = evaluatePayCap(PAY_CAP_PRESETS["illustrative-bloated"]!);
    const tight = evaluatePayCap(PAY_CAP_PRESETS["illustrative-disciplined"]!);
    expect(bloated.withinCap).toBe(false);
    expect(tight.withinCap).toBe(true);
    expect(tight.score).toBeGreaterThan(bloated.score);
  });
});

describe("csv import", () => {
  it("parses quoted commas", () => {
    const rows = parseCsv('name,investmentUsd\n"Price, cut",100\n');
    expect(rows[0]?.name).toBe("Price, cut");
    expect(rows[0]?.investmentUsd).toBe("100");
  });
});
