import { describe, expect, it } from "vitest";
import { GRAPH } from "../src/data/graph";
import { allocateCapital } from "../src/engines/capital-allocator";
import { simulateSavings, SAVINGS_PRESETS } from "../src/engines/savings-simulator";
import { forgeProposal, PROXY_FORGE_PRESETS } from "../src/engines/proxy-forge";
import { wordCount } from "../src/engines/math";
import { routeDecisions, DEFAULT_ROUTER_RULES } from "../src/engines/decision-router";
import { extractFiling, FILING_SAMPLE } from "../src/engines/filing-extract";
import { simulateVote, VOTE_PRESETS } from "../src/engines/vote-simulator";
import { compareMandate, evaluateMandate, MANDATE_POLICY_PRESET, MANDATE_PRESETS, MANDATE_REGRET_EXAMPLE, recordMandateDecision } from "../src/engines/mandate-kernel";
import { auditPayFairness, PAY_FAIRNESS_POLICY, PAY_FAIRNESS_PRESET } from "../src/engines/pay-fairness";
import { assessCommunityOutcomes, COMMUNITY_PRESET, referenceWage } from "../src/engines/community-safeguards";
import { buildBlueprint } from "../src/engines/blueprint";
import { buildOrgWaterfall } from "../src/engines/waterfall";
import { buildShockReplay, SHOCK_CATALOG } from "../src/engines/shock-simulator";
import { shortestPath } from "../src/graph/pathfinder";
import { decodeSandboxHash, DEFAULT_HUD, encodeSandboxHash } from "../src/graph/url-state";
import { computeCounters, fullCeoZero } from "../src/graph/simulation";
import { isEditableTarget } from "../src/graph/shortcuts";
import { relaxOverlaps } from "../src/graph/layout";
import { runCli } from "../src/cli/index";

describe("capital boundary cases", () => {
  it("treats debt principal as a cash outlay and reserves maintenance first", () => {
    const plan = allocateCapital({
      wacc: 0.1,
      availableCapitalUsd: 100,
      uses: [
        {
          id: "glam",
          name: "Growth project",
          category: "rd",
          investmentUsd: 80,
          annualCashFlows: [40, 40, 40, 40],
          riskScore: 0.1,
        },
        {
          id: "maint",
          name: "Safety maintenance",
          category: "maintenance",
          investmentUsd: 50,
          annualCashFlows: [1, 1, 1],
          riskScore: 0.2,
        },
        {
          id: "debt",
          name: "Cheap debt",
          category: "debt_paydown",
          investmentUsd: 100,
          annualCashFlows: [5, 5, 5],
          riskScore: 0,
        },
      ],
    });
    expect(plan.ranked.find((item) => item.id === "debt")?.npvUsd).toBeLessThan(0);
    expect(plan.ranked.find((item) => item.id === "debt")?.decision).toBe("reject");
    expect(plan.ranked.find((item) => item.id === "maint")?.allocatedUsd).toBe(50);
    expect(plan.ranked.find((item) => item.id === "glam")?.decision).toBe("partial");
  });

  it("rejects a non-finite cash flow and an unknown category", () => {
    expect(() =>
      allocateCapital({
        wacc: 0.1,
        availableCapitalUsd: 10,
        uses: [
          { id: "bad", name: "Bad", category: "rd", investmentUsd: 1, annualCashFlows: [Number.NaN], riskScore: 0.1 },
        ],
      }),
    ).toThrow(/finite/);
    expect(() =>
      allocateCapital({
        wacc: 0.1,
        availableCapitalUsd: 10,
        uses: [
          {
            id: "bad",
            name: "Bad",
            category: "not-a-category" as "rd",
            investmentUsd: 1,
            annualCashFlows: [1],
            riskScore: 0.1,
          },
        ],
      }),
    ).toThrow(/category/);
  });
});

describe("savings boundary cases", () => {
  it("floors volume at zero and caps a price cut at the current price", () => {
    const base = SAVINGS_PRESETS["illustrative-growth-startup"]!;
    const result = simulateSavings({
      ...base,
      unitsSold: 10,
      currentPriceUsd: 5,
      sharesOutstanding: 100,
      ceoTotalCompUsd: 1_000,
      otherNamedExecutiveCompUsd: 0,
      perksUsd: 0,
      consultingUsd: 0,
      decisionDragUsd: 0,
      redundancyRate: 1,
      consumerPassThrough: 1,
      priceElasticity: 5,
    });
    expect(result.projectedUnits).toBe(0);
    expect(result.priceCutPerUnitUsd).toBe(5);
    expect(result.newPriceUsd).toBe(0);
    expect(result.undeliverableConsumerUsd).toBeGreaterThan(0);
    expect(result.directConsumerSavingsUsd).toBeLessThanOrEqual(50);
  });

  it("keeps a zero consumer split entirely with owners", () => {
    const result = simulateSavings({ ...SAVINGS_PRESETS["illustrative-growth-startup"]!, consumerPassThrough: 0 });
    expect(result.consumerPoolUsd).toBe(0);
    expect(result.shareholderPoolUsd).toBeCloseTo(result.totalFreedUsd, 2);
  });
});

describe("proxy word count", () => {
  it("excludes the title and blocks an over-limit draft from counting as filing-ready", () => {
    const result = forgeProposal(PROXY_FORGE_PRESETS["independent-chair"]!);
    expect(result.wordCount).toBe(wordCount(`${result.resolved}\n\n${result.supportingStatement}`));
    expect(wordCount(`${result.title}\n${result.proposalText}`)).toBeGreaterThan(result.wordCount);
    expect(wordCount("board-challenge quality")).toBe(2);
  });
});

describe("decision router boundaries", () => {
  it("does not auto-approve a non-finite metric or a negative spend", () => {
    const result = routeDecisions(
      [{ id: "bad", name: "Bad", value: Number.NaN, baseline: 1, stdev: 1 }],
      [{ id: "neg", title: "Refund reversal", amountUsd: -5, category: "operating", requesterRole: "clerk" }],
      { ...DEFAULT_ROUTER_RULES, autoApproveMaxUsd: 100_000, councilMaxUsd: 1_000 },
    );
    expect(result.metrics[0]?.action).toBe("escalate_board");
    expect(result.spend[0]?.action).toBe("escalate_board");
    expect(result.spend[0]?.reason).toMatch(/Negative/);
    const normalized = routeDecisions(
      [],
      [{ id: "mid", title: "Mid", amountUsd: 50_000, category: "operating", requesterRole: "clerk" }],
      { ...DEFAULT_ROUTER_RULES, autoApproveMaxUsd: 100_000, councilMaxUsd: 1_000 },
    );
    expect(normalized.spend[0]?.action).toBe("auto_approve");
  });
});

describe("sandbox edges", () => {
  it("keeps a zero consumer split and a complete custom duty through the hash", () => {
    const hash = encodeSandboxHash({
      tier: "startup",
      layout: "radial",
      replaced: [],
      hud: { ...DEFAULT_HUD, captureIntensity: 0, consumerSplit: 0, revenueUsd: 8_000_000 },
      customDuties: [
        { id: "custom-yard", label: "Yard check", replacementModuleId: "sw-kpi-router", redundancyScore: 40 },
      ],
    });
    const decoded = decodeSandboxHash(hash);
    expect(decoded?.hud.captureIntensity).toBe(0);
    expect(decoded?.hud.consumerSplit).toBe(0);
    expect(decoded?.customDuties).toHaveLength(1);
    const partial = JSON.parse(
      decodeURIComponent(
        Buffer.from(
          hash
            .slice(3)
            .replaceAll("-", "+")
            .replaceAll("_", "/"),
          "base64",
        ).toString("utf8"),
      ),
    ) as { customDuties: { id: string; label: string }[] };
    partial.customDuties = [{ id: "custom-broken", label: "Missing fields" }];
    const broken = `#s=${Buffer.from(JSON.stringify(partial)).toString("base64url")}`;
    expect(decodeSandboxHash(broken)?.customDuties).toEqual([]);
  });

  it("points every shock highlight at a real node and edge", () => {
    const nodeIds = new Set(GRAPH.nodes.map((node) => node.id));
    const edgeIds = new Set(GRAPH.edges.map((edge) => edge.id));
    for (const shock of SHOCK_CATALOG) {
      for (const step of buildShockReplay(shock.id).steps) {
        for (const id of step.highlightNodes) expect(nodeIds.has(id), id).toBe(true);
        for (const id of step.highlightEdges) expect(edgeIds.has(id), id).toBe(true);
      }
    }
  });

  it("says when two nodes do not connect and marks a reversed hop", () => {
    const missing = shortestPath(GRAPH, "ceo", "does-not-exist");
    expect(missing.found).toBe(false);
    expect(missing.note).toMatch(/No connecting path/);
    const same = shortestPath(GRAPH, "ceo", "ceo");
    expect(same.found).toBe(true);
    expect(same.hops).toEqual([]);
    const forward = shortestPath(GRAPH, "ceo", "consumer-price-reduction");
    expect(forward.directed).toBe(true);
    expect(forward.hops.some((hop) => hop.reversed)).toBe(false);
  });

  it("separates overlapping seed positions", () => {
    const relaxed = relaxOverlaps(
      [
        { id: "a", x: 0, y: 0, vx: 0, vy: 0 },
        { id: "b", x: 1, y: 0, vx: 0, vy: 0 },
      ],
      20,
      8,
    );
    const distance = Math.hypot((relaxed[0]?.x ?? 0) - (relaxed[1]?.x ?? 0), (relaxed[0]?.y ?? 0) - (relaxed[1]?.y ?? 0));
    expect(distance).toBeGreaterThanOrEqual(19);
  });
});

describe("new governance tools", () => {
  it("reads a synthetic filing paste without inventing a missing median", () => {
    const extract = extractFiling(FILING_SAMPLE);
    expect(extract.payRatio).toBeGreaterThan(50);
    expect(extract.savings?.illustrative).toBe(false);
    expect(extract.priceCutPerUnitUsd).not.toBeNull();
    const partial = extractFiling("Revenue: $10 million");
    expect(partial.payRatio).toBeNull();
    expect(partial.savings).toBeNull();
    expect(partial.missing.length).toBeGreaterThan(0);
  });

  it("shows dual-class insider control and the institutional support required", () => {
    const dispersed = simulateVote(VOTE_PRESETS["illustrative-dispersed"]!);
    const dual = simulateVote(VOTE_PRESETS["illustrative-dual-class"]!);
    expect(dual.insiderControlsElection).toBe(true);
    expect(dual.yearsToRefreshBoard).toBe(3);
    expect(dispersed.illustrative).toBe(true);
    expect(dispersed.institutionalSupportNeeded).not.toBeNull();
  });

  it("blocks worker-rights interference, keeps pay on review, and reports greedy regret", () => {
    const week = MANDATE_PRESETS["illustrative-week"]!;
    const pay = evaluateMandate(week.proposals[3]!, week.cashUsd, MANDATE_POLICY_PRESET, week.now);
    expect(pay.status).toBe("review");
    const interference = evaluateMandate(
      { ...week.proposals[0]!, kind: "worker-rights-interference" },
      week.cashUsd,
      MANDATE_POLICY_PRESET,
      week.now,
    );
    expect(interference.status).toBe("blocked");
    const compared = compareMandate(
      MANDATE_REGRET_EXAMPLE,
      20_000,
      { ...MANDATE_POLICY_PRESET, minCashUsd: 10_000, maxDelegatedSpendUsd: 10_000 },
      week.now,
    );
    expect(compared.regret).toBeGreaterThan(0);
    expect(compared.exact.score).toBeGreaterThan(compared.greedy.score);
    const selected = compared.greedy.ids;
    expect(selected).not.toEqual(compared.exact.ids);
    expect(() =>
      recordMandateDecision([], week.proposals[4]!, { ...pay, id: week.proposals[4]!.id, title: week.proposals[4]!.title, status: "blocked", selected: false }, "Operator", "simulate", week.now, "no"),
    ).toThrow(/selected eligible/);
  });

  it("suppresses small pay cohorts and does not publish individual records", () => {
    const result = auditPayFairness(PAY_FAIRNESS_PRESET);
    expect(result.leadershipRatio).toBeGreaterThan(PAY_FAIRNESS_POLICY.leadershipRatioThreshold);
    expect(JSON.stringify(result)).not.toMatch(/recordId|gender|name/);
    const hidden = auditPayFairness([{ ...PAY_FAIRNESS_PRESET[0]!, count: 2 }]);
    expect(hidden.cohorts[0]?.suppressed).toBe(true);
    expect(hidden.cohorts[0]?.medianBaseUsd).toBeUndefined();
  });

  it("withholds a stale wage reference and refuses to trade away an appeal", () => {
    const fresh = referenceWage(COMMUNITY_PRESET.market);
    expect(fresh.floorAnnualUsd).toBeGreaterThan(COMMUNITY_PRESET.market.legalFloorAnnualUsd);
    const stale = referenceWage({ ...COMMUNITY_PRESET.market, asOf: "2020-01-01" });
    expect(stale.floorAnnualUsd).toBeNull();
    const outcomes = assessCommunityOutcomes(COMMUNITY_PRESET.outcomes);
    expect(outcomes.missingSafeguards).toContain("independentAppeal");
    expect(outcomes.reviewRequired).toBe(true);
  });

  it("builds a blueprint and a waterfall that balance the freed pool", () => {
    const replaced = fullCeoZero(GRAPH);
    const counters = computeCounters(GRAPH, replaced, "sp500");
    const packet = buildBlueprint({
      tier: "sp500",
      hud: DEFAULT_HUD,
      counters,
      companyName: "Operator company",
      proponentName: "Illustrative shareholder",
      replaced: [],
      remainingDuties: [],
      software: [],
    });
    expect(packet.markdown).toMatch(/Days 1/);
    expect(packet.markdown).toMatch(/Days 91/);
    expect(packet.html).toContain("Operator company");
    expect(packet.html).not.toContain("<script");
    const picture = buildOrgWaterfall(GRAPH, replaced, "sp500");
    expect(picture.consumerUsd + picture.reinvestmentUsd + picture.dividendUsd).toBeCloseTo(picture.totalFreedUsd, 0);
  });
});

describe("display formatting", () => {
  it("keeps sub-dollar price cuts visible", async () => {
    const { formatUsd } = await import("../src/engines/math");
    expect(formatUsd(0.0615)).toBe("$0.0615");
    expect(formatUsd(1_800_000)).toBe("$1.8M");
    expect(formatUsd(0)).toBe("$0");
    expect(formatUsd(Number.NaN)).toBe("n/a");
  });
});
describe("keyboard guard", () => {
  it("treats inputs, textareas, selects, and editable text as typing", () => {
    expect(isEditableTarget("INPUT")).toBe(true);
    expect(isEditableTarget("TEXTAREA")).toBe(true);
    expect(isEditableTarget("SELECT")).toBe(true);
    expect(isEditableTarget("DIV", true)).toBe(true);
    expect(isEditableTarget("BUTTON")).toBe(false);
  });
});

describe("cli flags", () => {
  it("rejects an unknown flag, a bare preset, and both output formats", () => {
    expect(runCli(["capital-allocator", "--nope"]).code).toBe(1);
    expect(runCli(["capital-allocator", "--preset"]).stderr).toMatch(/requires a value/);
    expect(runCli(["savings-simulator", "--json", "--markdown"]).code).toBe(1);
    expect(runCli(["blueprint", "--markdown"]).stdout).toContain("Days 1");
    expect(runCli(["vote-simulator", "--preset", "illustrative-dual-class", "--json"]).code).toBe(0);
  });
});
