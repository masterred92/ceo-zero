#!/usr/bin/env node
import { GRAPH } from "../data/graph";
import { checkGraphIntegrity } from "../graph/integrity";
import { allocateCapital, CAPITAL_ALLOCATOR_PRESETS } from "../engines/capital-allocator";
import { SAVINGS_PRESETS, savingsToMarkdown, simulateSavings } from "../engines/savings-simulator";
import { forgeProposal, PROXY_FORGE_PRESETS, type ProposalTemplateId } from "../engines/proxy-forge";
import { DECISION_ROUTER_PRESETS, routeDecisions } from "../engines/decision-router";
import { MA_SCORER_PRESETS, scoreDeal } from "../engines/ma-scorer";
import { LEDGER_PRESETS, synthesizeLedger } from "../engines/ledger-synthesizer";
import { evaluatePayCap, PAY_CAP_PRESETS } from "../engines/audit-pay-cap";
import { formatTable, parseArgv } from "./format";

export interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

function flagString(flags: Record<string, string | boolean>, key: string, fallback: string): string {
  const value = flags[key];
  return typeof value === "string" ? value : fallback;
}

function emit(data: unknown, markdown: string, table: string, flags: Record<string, string | boolean>): string {
  if (flags.json) return `${JSON.stringify(data, null, 2)}\n`;
  if (flags.markdown) return markdown.endsWith("\n") ? markdown : `${markdown}\n`;
  return `${table}\n`;
}

export function runCli(argv: string[]): CliResult {
  try {
    const { command, flags } = parseArgv(argv);
    if (command === "help" || flags.help) {
      return {
        code: 0,
        stdout: [
          "CEO-Zero CLI",
          "",
          "Commands:",
          "  capital-allocator [--preset name] [--json|--markdown]",
          "  savings-simulator [--preset name] [--json|--markdown]",
          "  proxy-forge [--template id] [--company name] [--proponent name] [--json|--markdown]",
          "  decision-router [--preset name] [--json|--markdown]",
          "  ma-scorer [--preset name] [--json|--markdown]",
          "  ledger-synthesizer [--preset name] [--json|--markdown]",
          "  audit-pay-cap [--preset name] [--json|--markdown]",
          "  graph-integrity [--json]",
          "",
          "Built-in presets are illustrative archetypes, not real-company extracts.",
          "",
        ].join("\n"),
        stderr: "",
      };
    }

    if (command === "graph-integrity") {
      const report = checkGraphIntegrity(GRAPH);
      return {
        code: report.ok ? 0 : 1,
        stdout: flags.json
          ? `${JSON.stringify(report, null, 2)}\n`
          : `nodes=${report.nodeCount} edges=${report.edgeCount} duties=${report.dutyCount} ok=${report.ok}\n`,
        stderr: "",
      };
    }

    if (command === "capital-allocator") {
      const preset = flagString(flags, "preset", "illustrative-sp500-retailer");
      const input = CAPITAL_ALLOCATOR_PRESETS[preset];
      if (!input) throw new Error(`Unknown preset: ${preset}`);
      const result = allocateCapital(input);
      const table = [
        `Capital allocator · ${preset} (illustrative archetype)`,
        formatTable(
          ["Decision", "Use", "Score", "Allocated"],
          result.ranked.map((item) => [item.decision, item.name, String(item.score), String(item.allocatedUsd)]),
        ),
        ...result.summary,
      ].join("\n");
      const markdown = [`# Capital allocator — ${preset}`, "", ...result.summary.map((line) => `- ${line}`), ""].join("\n");
      return { code: 0, stdout: emit(result, markdown, table, flags), stderr: "" };
    }

    if (command === "savings-simulator") {
      const preset = flagString(flags, "preset", "illustrative-sp500-consumer-retailer");
      const input = SAVINGS_PRESETS[preset];
      if (!input) throw new Error(`Unknown preset: ${preset}`);
      const result = simulateSavings(input);
      const table = [
        result.label,
        formatTable(
          ["Metric", "Value"],
          [
            ["Total freed", String(result.totalFreedUsd)],
            ["Consumer pool", String(result.consumerPoolUsd)],
            ["Shareholder FCF", String(result.fcfLiftUsd)],
            ["New price", String(result.newPriceUsd)],
          ],
        ),
      ].join("\n");
      return { code: 0, stdout: emit(result, savingsToMarkdown(result), table, flags), stderr: "" };
    }

    if (command === "proxy-forge") {
      const template = flagString(flags, "template", "independent-chair") as ProposalTemplateId;
      const base = PROXY_FORGE_PRESETS[template];
      if (!base) throw new Error(`Unknown template: ${template}`);
      const result = forgeProposal({
        ...base,
        companyName: flagString(flags, "company", base.companyName),
        proponentName: flagString(flags, "proponent", base.proponentName),
      });
      const table = [
        result.title,
        `Words: ${result.wordCount} / 500  withinLimit=${result.withinWordLimit}`,
        result.resolved,
      ].join("\n");
      return { code: result.withinWordLimit ? 0 : 2, stdout: emit(result, result.markdown, table, flags), stderr: "" };
    }

    if (command === "decision-router") {
      const preset = flagString(flags, "preset", "exception-week");
      const input = DECISION_ROUTER_PRESETS[preset];
      if (!input) throw new Error(`Unknown preset: ${preset}`);
      const result = routeDecisions(input.metrics, input.spend, input.rules);
      const table = [
        `Decision router · ${preset}`,
        formatTable(
          ["Action", "Item", "Detail"],
          [
            ...result.metrics.map((item) => [item.action, item.name, `z=${item.zScore}`]),
            ...result.spend.map((item) => [item.action, item.title, `$${item.amountUsd}`]),
          ],
        ),
      ].join("\n");
      const markdown = ["# Decision router", "", ...result.summary.map((line) => `- ${line}`), ""].join("\n");
      return { code: 0, stdout: emit(result, markdown, table, flags), stderr: "" };
    }

    if (command === "ma-scorer") {
      const preset = flagString(flags, "preset", "empire-adjacent-banner");
      const input = MA_SCORER_PRESETS[preset];
      if (!input) throw new Error(`Unknown preset: ${preset}`);
      const result = scoreDeal(input);
      const table = [
        `${result.targetName} · ${result.verdict} · ${result.riskScore}`,
        formatTable(
          ["Component", "Points"],
          result.components.map((item) => [item.label, String(item.points)]),
        ),
      ].join("\n");
      return { code: 0, stdout: emit(result, result.memo, table, flags), stderr: "" };
    }

    if (command === "ledger-synthesizer") {
      const preset = flagString(flags, "preset", "illustrative-quarter");
      const input = LEDGER_PRESETS[preset];
      if (!input) throw new Error(`Unknown preset: ${preset}`);
      const result = synthesizeLedger(input);
      const table = formatTable(
        ["Metric", "Value"],
        [
          ["GAAP net income", String(result.gaapNetIncomeUsd)],
          ["Free cash flow", String(result.freeCashFlowUsd)],
          ["GAAP EPS", String(result.gaapEps)],
        ],
      );
      return { code: 0, stdout: emit(result, result.markdown, table, flags), stderr: "" };
    }

    if (command === "audit-pay-cap") {
      const preset = flagString(flags, "preset", "illustrative-bloated");
      const input = PAY_CAP_PRESETS[preset];
      if (!input) throw new Error(`Unknown preset: ${preset}`);
      const result = evaluatePayCap(input);
      const table = formatTable(
        ["Metric", "Value"],
        [
          ["Pay ratio", `${result.payRatio}x`],
          ["Within cap", String(result.withinCap)],
          ["Score", String(result.score)],
        ],
      );
      return { code: 0, stdout: emit(result, result.markdown, table, flags), stderr: "" };
    }

    return { code: 1, stdout: "", stderr: `Unknown command: ${command}\n` };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { code: 1, stdout: "", stderr: `${message}\n` };
  }
}

const isDirect = process.argv[1]?.includes("cli/index") || process.argv[1]?.endsWith("ceo-zero");
if (isDirect) {
  const result = runCli(process.argv.slice(2));
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  process.exit(result.code);
}
