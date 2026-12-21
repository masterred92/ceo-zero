import { describe, expect, it } from "vitest";
import { GRAPH } from "../src/data/graph";
import { checkGraphIntegrity } from "../src/graph/integrity";
import { buildRedundancyMatrix, filterMatrix, sortMatrix } from "../src/graph/matrix";
import {
  computeCounters,
  directedChain,
  fullCeoZero,
  PRESET_AUTOMATE_APPROVALS,
  softwareLit,
} from "../src/graph/simulation";
import { seedLayout } from "../src/graph/layout";

describe("graph integrity", () => {
  it("has 60+ nodes, 120+ edges, 30+ duties, and all six layers", () => {
    const report = checkGraphIntegrity(GRAPH);
    expect(report.ok).toBe(true);
    expect(report.nodeCount).toBeGreaterThanOrEqual(60);
    expect(report.edgeCount).toBeGreaterThanOrEqual(120);
    expect(report.dutyCount).toBeGreaterThanOrEqual(30);
    expect(report.danglingEdges).toEqual([]);
    expect(report.layers.csuite).toBeGreaterThan(0);
    expect(report.layers.duty).toBeGreaterThan(0);
    expect(report.layers.failure).toBeGreaterThan(0);
    expect(report.layers.software).toBeGreaterThan(0);
    expect(report.layers.legal).toBeGreaterThan(0);
    expect(report.layers.outcome).toBeGreaterThan(0);
  });

  it("maps every duty to a replacement software node", () => {
    const software = new Set(GRAPH.nodes.filter((node) => node.layer === "software").map((node) => node.id));
    for (const duty of GRAPH.nodes.filter((node) => node.layer === "duty")) {
      expect(duty.replacementModuleId).toBeTruthy();
      expect(software.has(duty.replacementModuleId!)).toBe(true);
      expect(duty.workbenchToolId).toBeTruthy();
    }
  });
});

describe("simulation", () => {
  it("starts at zero and rises when duties are replaced", () => {
    const empty = computeCounters(GRAPH, {}, "sp500");
    expect(empty.redundancyPct).toBe(0);
    const replaced = Object.fromEntries(PRESET_AUTOMATE_APPROVALS.map((id) => [id, true]));
    const next = computeCounters(GRAPH, replaced, "sp500");
    expect(next.redundancyPct).toBeGreaterThan(0);
    expect(next.decisionLatencyDaysSaved).toBeGreaterThan(0);
    expect(softwareLit(GRAPH, replaced).size).toBeGreaterThan(0);
  });

  it("full CEO-Zero mode severs capture edges and frees overhead", () => {
    const full = computeCounters(GRAPH, fullCeoZero(GRAPH), "all");
    expect(full.redundancyPct).toBeGreaterThan(90);
    expect(full.annualOverheadFreedUsd).toBeGreaterThan(0);
    expect(full.consumerPriceSavingsUsd).toBeGreaterThan(0);
    expect(full.shareholderFcfLiftUsd).toBeGreaterThan(0);
    expect(full.severedCaptureEdges).toBeGreaterThan(0);
  });

  it("traces upstream and downstream chains", () => {
    const chain = directedChain(GRAPH, "capital-allocation");
    expect(chain.upstream.size + chain.downstream.size).toBeGreaterThan(0);
  });
});

describe("matrix and layout", () => {
  it("builds a sortable 30+ duty matrix", () => {
    const rows = buildRedundancyMatrix(GRAPH);
    expect(rows.length).toBeGreaterThanOrEqual(30);
    const sorted = sortMatrix(rows, "redundancy", "desc");
    expect(sorted[0]!.redundancy).toBeGreaterThanOrEqual(sorted[sorted.length - 1]!.redundancy);
    expect(filterMatrix(rows, "pricing", false).length).toBeGreaterThan(0);
  });

  it("seeds all three layout modes", () => {
    for (const mode of ["force", "radial", "layered"] as const) {
      const layout = seedLayout(GRAPH.nodes, 1000, 800, mode);
      expect(layout).toHaveLength(GRAPH.nodes.length);
      const xs = layout.map((node) => node.x);
      const ys = layout.map((node) => node.y);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(100);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(100);
    }
  });
});
