import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli/index";

describe("CLI", () => {
  it("prints help", () => {
    const result = runCli(["help"]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("capital-allocator");
    expect(result.stdout).toContain("illustrative archetypes");
  });

  it("runs every engine command as a table, JSON, and Markdown", () => {
    const commands = [
      ["capital-allocator", "--preset", "illustrative-midmarket"],
      ["savings-simulator", "--preset", "illustrative-growth-startup"],
      ["proxy-forge", "--template", "pay-cap"],
      ["decision-router", "--preset", "routine-week"],
      ["ma-scorer", "--preset", "disciplined-capability-bolt-on"],
      ["ledger-synthesizer"],
      ["audit-pay-cap", "--preset", "illustrative-disciplined"],
      ["blueprint"],
      ["filing-extract"],
      ["vote-simulator", "--preset", "illustrative-dispersed"],
      ["mandate-kernel"],
      ["pay-fairness"],
      ["community-safeguards"],
      ["waterfall", "--preset", "baseline"],
      ["economy-stress"],
    ];
    for (const command of commands) {
      const table = runCli(command);
      expect(table.code).toBe(0);
      expect(table.stdout.length).toBeGreaterThan(20);

      const json = runCli([...command, "--json"]);
      expect(json.code).toBe(0);
      expect(() => JSON.parse(json.stdout)).not.toThrow();

      const markdown = runCli([...command, "--markdown"]);
      expect(markdown.code).toBe(0);
      expect(markdown.stdout).toMatch(/#|RESOLVED|Verdict|Words|Pay|GAAP|Capital|Decision/i);
    }
  });

  it("reports graph integrity", () => {
    const result = runCli(["graph-integrity", "--json"]);
    expect(result.code).toBe(0);
    const report = JSON.parse(result.stdout) as { ok: boolean; nodeCount: number };
    expect(report.ok).toBe(true);
    expect(report.nodeCount).toBeGreaterThanOrEqual(60);
  });

  it("fails unknown commands", () => {
    const result = runCli(["not-a-command"]);
    expect(result.code).toBe(1);
  });
});
