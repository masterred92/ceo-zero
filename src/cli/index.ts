#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { GRAPH } from "../data/graph";
import { checkGraphIntegrity } from "../graph/integrity";
import { allocateCapital, CAPITAL_ALLOCATOR_PRESETS } from "../engines/capital-allocator";
import { SAVINGS_PRESETS, savingsToMarkdown, simulateSavings } from "../engines/savings-simulator";
import { forgeProposal, PROXY_FORGE_PRESETS, type ProposalTemplateId } from "../engines/proxy-forge";
import { DECISION_ROUTER_PRESETS, routeDecisions } from "../engines/decision-router";
import { MA_SCORER_PRESETS, scoreDeal } from "../engines/ma-scorer";
import { LEDGER_PRESETS, synthesizeLedger } from "../engines/ledger-synthesizer";
import { evaluatePayCap, PAY_CAP_PRESETS } from "../engines/audit-pay-cap";
import { buildBlueprint } from "../engines/blueprint";
import { extractFiling, FILING_SAMPLE } from "../engines/filing-extract";
import { assessMandatePortfolio, compareMandate, MANDATE_POLICY_PRESET, MANDATE_PRESETS, MANDATE_REGRET_EXAMPLE } from "../engines/mandate-kernel";
import { simulateVote, VOTE_PRESETS } from "../engines/vote-simulator";
import { auditPayFairness, PAY_FAIRNESS_PRESET } from "../engines/pay-fairness";
import { assessCommunityOutcomes, COMMUNITY_PRESET, referenceWage } from "../engines/community-safeguards";
import { buildOrgWaterfall } from "../engines/waterfall";
import { simulateEconomyStress, ECONOMY_STRESS_PRESET } from "../engines/economy-stress";
import {
  DEFAULT_STRESS_SEED,
  DEFAULT_STRESS_TRIALS,
  ILLUSTRATIVE_LIQUIDITY,
  formatCents,
  importInstitutionalState,
  runInstitutionalDemo,
  runLiquidityStress,
} from "../engines/institutional-ledger";
import { ILLUSTRATIVE_ECONOMY, macroToMarkdown, simulateMacro } from "../engines/macro-simulator";
import type { CharterMechanism, MarketStructure, PassThroughRegime } from "../engines/market-structure";
import { computeCounters, fullCeoZero } from "../graph/simulation";
import { DEFAULT_HUD } from "../graph/url-state";
import { formatTable, parseArgv } from "./format";

export interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

function flagNumber(flags: Record<string, string | boolean>, key: string): number | undefined {
  if (!(key in flags)) return undefined;
  const value = flags[key];
  if (typeof value !== "string" || !Number.isFinite(Number(value))) throw new Error(`--${key} requires a number.`);
  return Number(value);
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

const COMMAND_FLAGS: Record<string, string[]> = {
  help: ["help", "json", "markdown"],
  "capital-allocator": ["preset", "volatility", "mu", "sleeve", "json", "markdown", "help"],
  "savings-simulator": ["preset", "market", "regime", "mechanism", "theta", "json", "markdown", "help"],
  ledger: ["state-file", "seed", "trials", "json", "markdown", "help"],
  macro: ["firms", "alpha", "mpc", "s", "friction", "json", "markdown", "help"],
  "proxy-forge": ["template", "company", "proponent", "json", "markdown", "help"],
  "decision-router": ["preset", "json", "markdown", "help"],
  "ma-scorer": ["preset", "json", "markdown", "help"],
  "ledger-synthesizer": ["preset", "json", "markdown", "help"],
  "audit-pay-cap": ["preset", "json", "markdown", "help"],
  "graph-integrity": ["json", "help"],
  blueprint: ["json", "markdown", "help"],
  "filing-extract": ["json", "markdown", "help"],
  "vote-simulator": ["preset", "json", "markdown", "help"],
  "mandate-kernel": ["preset", "json", "markdown", "help"],
  "pay-fairness": ["json", "markdown", "help"],
  "community-safeguards": ["json", "markdown", "help"],
  waterfall: ["preset", "json", "markdown", "help"],
  "economy-stress": ["json", "markdown", "help"],
};

function positionals(argv: string[]): string[] {
  const rest = argv.slice(1);
  const found: string[] = [];
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index]!;
    if (token.startsWith("--")) {
      const next = rest[index + 1];
      if (next && !next.startsWith("--")) index += 1;
      continue;
    }
    found.push(token);
  }
  return found;
}

function assertLedgerFlags(subcommand: string, flags: Record<string, string | boolean>): void {
  const allowed: Record<string, string[]> = {
    demo: ["state-file", "seed", "json", "markdown", "help"],
    verify: ["state-file", "json", "help"],
    "stress-test": ["seed", "trials", "json", "markdown", "help"],
  };
  const set = new Set(allowed[subcommand] ?? []);
  for (const [key, value] of Object.entries(flags)) {
    if (!set.has(key)) throw new Error(`Unknown flag: --${key}`);
    if (key !== "json" && key !== "markdown" && key !== "help" && typeof value !== "string") {
      throw new Error(`--${key} requires a value.`);
    }
  }
  if (flags.json && flags.markdown) throw new Error("Choose either --json or --markdown.");
}

function integerFlag(flags: Record<string, string | boolean>, key: string, fallback: number): number {
  if (!(key in flags)) return fallback;
  const value = flagNumber(flags, key);
  if (value === undefined || !Number.isInteger(value)) throw new Error(`--${key} requires an integer.`);
  return value;
}

function runLedger(argv: string[], flags: Record<string, string | boolean>): CliResult {
  const args = positionals(argv);
  if (args.length === 0) throw new Error("ledger requires a subcommand: demo, verify, or stress-test.");
  if (args.length > 1) throw new Error(`Unexpected argument: ${args[1]}`);
  const subcommand = args[0]!;
  if (subcommand !== "demo" && subcommand !== "verify" && subcommand !== "stress-test") {
    throw new Error(`Unknown ledger subcommand: ${subcommand}`);
  }
  assertLedgerFlags(subcommand, flags);
  if (flags.help) {
    return {
      code: 0,
      stdout: [
        "ledger demo [--state-file path] [--seed n] [--json|--markdown]",
        "ledger verify --state-file path [--json]",
        "ledger stress-test [--seed n] [--trials n] [--json|--markdown]",
        "Illustrative desk only. Not a real-company extract.",
        "",
      ].join("\n"),
      stderr: "",
    };
  }

  if (subcommand === "stress-test") {
    const seed = integerFlag(flags, "seed", DEFAULT_STRESS_SEED);
    const trials = integerFlag(flags, "trials", DEFAULT_STRESS_TRIALS);
    const result = runLiquidityStress({ ...ILLUSTRATIVE_LIQUIDITY, seed, trials });
    const table = [
      `${result.label} (illustrative)`,
      formatTable(
        ["Metric", "Value"],
        [
          ["Seed", String(result.seed)],
          ["Trials", String(result.trials)],
          ["Insolvency rate", result.insolvencyRate.toFixed(4)],
          ["Minimum cash reserve", formatCents(result.minimumCashReserveCents)],
          ["Surplus-dividend pause rate", result.surplusDividendPauseRate.toFixed(4)],
        ],
      ),
    ].join("\n");
    const markdown = [
      "# Liquidity stress",
      "",
      "_Illustrative synthetic cash path. Not a forecast for any named firm._",
      "",
      `- Seed: ${result.seed}`,
      `- Trials: ${result.trials}`,
      `- Insolvency rate: ${result.insolvencyRate}`,
      `- Minimum cash reserve: ${formatCents(result.minimumCashReserveCents)}`,
      `- Surplus-dividend pause rate: ${result.surplusDividendPauseRate}`,
      "",
      ...result.notes.map((note) => `- ${note}`),
      "",
    ].join("\n");
    const json = {
      ...result,
      minimumCashReserveCents: result.minimumCashReserveCents.toString(),
    };
    return { code: 0, stdout: emit(json, markdown, table, flags), stderr: "" };
  }

  if (subcommand === "verify") {
    const path = flagString(flags, "state-file", "");
    if (!path) throw new Error("ledger verify requires --state-file.");
    if (!existsSync(path)) throw new Error(`State file not found: ${path}`);
    const loaded = importInstitutionalState(JSON.parse(readFileSync(path, "utf8")));
    const chain = loaded.kernel.verifyChain();
    const sheet = loaded.ledger.balanceSheet();
    const ok = chain.ok && sheet.balanced;
    const payload = {
      illustrative: true,
      ok,
      chain,
      assetsCents: sheet.assetsCents.toString(),
      liabilitiesCents: sheet.liabilitiesCents.toString(),
      equityCents: sheet.equityCents.toString(),
      balanced: sheet.balanced,
    };
    const table = [
      ok ? "State file verifies." : "State file failed verification.",
      formatTable(
        ["Check", "Value"],
        [
          ["Chain", String(chain.ok)],
          ["Events", String(chain.eventCount)],
          ["Assets", formatCents(sheet.assetsCents)],
          ["Liabilities", formatCents(sheet.liabilitiesCents)],
          ["Equity", formatCents(sheet.equityCents)],
          ["Balanced", String(sheet.balanced)],
        ],
      ),
      ...chain.failures.map((failure) => `${failure.kind} at seq ${failure.seq}: ${failure.detail}`),
    ].join("\n");
    return { code: ok ? 0 : 1, stdout: flags.json ? `${JSON.stringify(payload, null, 2)}\n` : `${table}\n`, stderr: ok ? "" : "Verification failed.\n" };
  }

  const seed = integerFlag(flags, "seed", DEFAULT_STRESS_SEED);
  const stateFile = flagString(flags, "state-file", "");
  if (stateFile && existsSync(stateFile)) {
    const loaded = importInstitutionalState(JSON.parse(readFileSync(stateFile, "utf8")));
    const chain = loaded.kernel.verifyChain();
    const sheet = loaded.ledger.balanceSheet();
    if (!chain.ok || !sheet.balanced) {
      throw new Error("Existing state file failed verification and was left unchanged.");
    }
    const table = `Append-only state file already verifies: ${stateFile}\n`;
    const payload = { illustrative: true, persisted: true, rewritten: false, path: stateFile, events: chain.eventCount, balanced: sheet.balanced };
    return {
      code: 0,
      stdout: flags.json ? `${JSON.stringify(payload, null, 2)}\n` : flags.markdown ? `# Ledger state\n\n${table}` : table,
      stderr: "",
    };
  }

  const demo = runInstitutionalDemo({ seed });
  if (stateFile) writeFileSync(stateFile, `${JSON.stringify(demo.state, null, 2)}\n`);
  const table = [
    `${demo.label} (illustrative)`,
    formatTable(
      ["Metric", "Value"],
      [
        ["Chain ok", String(demo.chain.ok)],
        ["Tamper caught", String(!demo.tamper.ok)],
        ["Assets", formatCents(BigInt(demo.balanceSheet.assetsCents))],
        ["Liabilities", formatCents(BigInt(demo.balanceSheet.liabilitiesCents))],
        ["Equity", formatCents(BigInt(demo.balanceSheet.equityCents))],
        ["Balanced", String(demo.balanceSheet.balanced)],
        ["Net savings cents", demo.distribution.netSavingsCents],
        ["Insolvency rate", demo.stress.insolvencyRate.toFixed(4)],
        ["Minimum cash reserve", formatCents(BigInt(demo.stress.minimumCashReserveCents))],
        ["Pause rate", demo.stress.surplusDividendPauseRate.toFixed(4)],
      ],
    ),
    stateFile ? `Wrote append-only state to ${stateFile}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const markdown = [
    "# Institutional ledger demo",
    "",
    "_Illustrative desk. Not a real company, filing, or audit opinion._",
    "",
    `- Chain ok: ${demo.chain.ok}`,
    `- Tamper caught: ${!demo.tamper.ok}`,
    `- Assets: ${formatCents(BigInt(demo.balanceSheet.assetsCents))}`,
    `- Liabilities: ${formatCents(BigInt(demo.balanceSheet.liabilitiesCents))}`,
    `- Equity: ${formatCents(BigInt(demo.balanceSheet.equityCents))}`,
    `- Balanced: ${demo.balanceSheet.balanced}`,
    `- Net savings cents: ${demo.distribution.netSavingsCents}`,
    `- Insolvency rate: ${demo.stress.insolvencyRate}`,
    `- Minimum cash reserve: ${formatCents(BigInt(demo.stress.minimumCashReserveCents))}`,
    `- Surplus-dividend pause rate: ${demo.stress.surplusDividendPauseRate}`,
    "",
    ...demo.notes.map((note) => `- ${note}`),
    "",
  ].join("\n");
  return { code: 0, stdout: emit(demo, markdown, table, flags), stderr: "" };
}

function assertFlags(command: string, flags: Record<string, string | boolean>): void {
  const allowed = new Set(COMMAND_FLAGS[command] ?? []);
  for (const [key, value] of Object.entries(flags)) {
    if (!allowed.has(key)) throw new Error(`Unknown flag: --${key}`);
    if (key !== "json" && key !== "markdown" && key !== "help" && typeof value !== "string") {
      throw new Error(`--${key} requires a value.`);
    }
  }
  if (flags.json && flags.markdown) throw new Error("Choose either --json or --markdown.");
}

export function runCli(argv: string[]): CliResult {
  try {
    const { command, flags } = parseArgv(argv);
    if (!COMMAND_FLAGS[command]) return { code: 1, stdout: "", stderr: `Unknown command: ${command}\n` };
    if (command === "ledger") return runLedger(argv, flags);
    assertFlags(command, flags);
    if (command === "help" || flags.help) {
      return {
        code: 0,
        stdout: [
          "CEO-Zero CLI",
          "",
          "Commands:",
          "  capital-allocator [--preset name] [--volatility n] [--mu n] [--sleeve 0-1] [--json|--markdown]",
          "  savings-simulator [--preset name] [--market structure] [--regime market-only|charter-mandated] [--mechanism none|patronage-dividend|atc-ceiling|yardstick-disclosure|naive-cost-plus|exogenous-yardstick|tapered-shared-savings] [--theta n] [--json|--markdown]",
          "  ledger demo [--state-file path] [--seed n] [--json|--markdown]",
          "  ledger verify --state-file path [--json]",
          "  ledger stress-test [--seed n] [--trials n] [--json|--markdown]",
          "  macro [--firms n] [--alpha n] [--mpc n] [--s n] [--friction n] [--json|--markdown]",
          "  proxy-forge [--template id] [--company name] [--proponent name] [--json|--markdown]",
          "  decision-router [--preset name] [--json|--markdown]",
          "  ma-scorer [--preset name] [--json|--markdown]",
          "  ledger-synthesizer [--preset name] [--json|--markdown]",
          "  audit-pay-cap [--preset name] [--json|--markdown]",
          "  graph-integrity [--json]",
          "  blueprint [--json|--markdown]",
          "  filing-extract [--json|--markdown]",
          "  vote-simulator [--preset name] [--json|--markdown]",
          "  mandate-kernel [--preset name] [--json|--markdown]",
          "  pay-fairness [--json|--markdown]",
          "  community-safeguards [--json|--markdown]",
          "  waterfall [--preset baseline|full] [--json|--markdown]",
          "  economy-stress [--json|--markdown]",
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
      const base = CAPITAL_ALLOCATOR_PRESETS[preset];
      if (!base) throw new Error(`Unknown preset: ${preset}`);
      const input = {
        ...base,
        volatility: flagNumber(flags, "volatility") ?? base.volatility,
        uncertaintySensitivity: flagNumber(flags, "mu") ?? base.uncertaintySensitivity,
        innovationSleeveShare: flagNumber(flags, "sleeve") ?? base.innovationSleeveShare,
      };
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
      const base = SAVINGS_PRESETS[preset];
      if (!base) throw new Error(`Unknown preset: ${preset}`);
      const market = flagString(flags, "market", base.marketStructure ?? "oligopoly") as MarketStructure;
      const regime = flagString(flags, "regime", base.passThroughRegime ?? "charter-mandated") as PassThroughRegime;
      const mechanism = flagString(flags, "mechanism", base.charterMechanism ?? "none") as CharterMechanism;
      const theta = flagNumber(flags, "theta");
      const result = simulateSavings({
        ...base,
        marketStructure: market,
        passThroughRegime: regime,
        charterMechanism: mechanism,
        sharedSavingsTheta: theta,
      });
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

    if (command === "blueprint") {
      const replaced = fullCeoZero(GRAPH);
      const counters = computeCounters(GRAPH, replaced, "all", DEFAULT_HUD);
      const packet = buildBlueprint({
        tier: "all",
        hud: DEFAULT_HUD,
        counters,
        companyName: "Operator company",
        proponentName: "Illustrative shareholder",
        replaced: GRAPH.nodes.filter((node) => replaced[node.id]).map((node) => ({
          id: node.id,
          label: node.label,
          layer: node.layer,
          tags: node.tags,
          tool: node.workbenchToolId,
          guardrail: node.fiduciaryGuardrail,
          legalPath: node.legalPath,
        })),
        remainingDuties: [],
        software: GRAPH.nodes.filter((node) => node.layer === "software").map((node) => ({ id: node.id, label: node.label })),
      });
      return { code: 0, stdout: emit({ illustrative: true, markdown: packet.markdown }, packet.markdown, "CEO replacement blueprint\n", flags), stderr: "" };
    }

    if (command === "filing-extract") {
      const extract = extractFiling(FILING_SAMPLE);
      const table = formatTable(
        ["Field", "Value"],
        [
          ["Pay ratio", extract.payRatio === null ? "n/a" : String(extract.payRatio)],
          ["Price cut", extract.priceCutPerUnitUsd === null ? "n/a" : String(extract.priceCutPerUnitUsd)],
          ["Per share", extract.dividendPerShareUsd === null ? "n/a" : String(extract.dividendPerShareUsd)],
        ],
      );
      const markdown = ["# Filing extract", "", "Synthetic sample paste. Not a real filing.", ""].join("\n");
      return { code: 0, stdout: emit(extract, markdown, table, flags), stderr: "" };
    }

    if (command === "vote-simulator") {
      const preset = flagString(flags, "preset", "illustrative-dispersed");
      const input = VOTE_PRESETS[preset];
      if (!input) throw new Error(`Unknown preset: ${preset}`);
      const result = simulateVote(input);
      const table = formatTable(
        ["Metric", "Value"],
        [
          ["Support %", String(result.supportPct)],
          ["Passes", String(result.proposalPasses)],
          ["Insider vote share %", String(result.insiderVoteSharePct)],
        ],
      );
      const markdown = [`# ${result.label}`, "", ...result.notes.map((line) => `- ${line}`), ""].join("\n");
      return { code: 0, stdout: emit(result, markdown, table, flags), stderr: "" };
    }

    if (command === "mandate-kernel") {
      const presetName = flagString(flags, "preset", "illustrative-week");
      const preset = MANDATE_PRESETS[presetName];
      if (!preset) throw new Error(`Unknown preset: ${presetName}`);
      const portfolio = assessMandatePortfolio(preset.proposals, preset.cashUsd, MANDATE_POLICY_PRESET, preset.now);
      const regret = compareMandate(
        MANDATE_REGRET_EXAMPLE,
        20_000,
        { ...MANDATE_POLICY_PRESET, minCashUsd: 10_000, maxDelegatedSpendUsd: 10_000 },
        preset.now,
      );
      const table = formatTable(
        ["Status", "Proposal", "Score"],
        portfolio.map((row) => [row.selected ? `${row.status} selected` : row.status, row.title, String(row.score)]),
      );
      const markdown = [`# Mandate kernel`, "", `Regret on the constructed case: ${regret.regret}`, ""].join("\n");
      return { code: 0, stdout: emit({ portfolio, regret }, markdown, table, flags), stderr: "" };
    }

    if (command === "pay-fairness") {
      const result = auditPayFairness(PAY_FAIRNESS_PRESET, undefined, true);
      const table = formatTable(
        ["Cohort", "Suppressed", "Median total"],
        result.cohorts.map((cohort) => [cohort.title, String(cohort.suppressed), cohort.medianTotalUsd === undefined ? "n/a" : String(cohort.medianTotalUsd)]),
      );
      const markdown = ["# Pay fairness diagnostic", "", ...result.limitations.map((line) => `- ${line}`), ""].join("\n");
      return { code: 0, stdout: emit(result, markdown, table, flags), stderr: "" };
    }

    if (command === "community-safeguards") {
      const market = referenceWage(COMMUNITY_PRESET.market);
      const outcomes = assessCommunityOutcomes(COMMUNITY_PRESET.outcomes);
      const table = formatTable(
        ["Check", "Value"],
        [
          ["Reference floor", market.floorAnnualUsd === null ? "withheld" : String(market.floorAnnualUsd)],
          ["Missing safeguards", outcomes.missingSafeguards.join(", ") || "none"],
        ],
      );
      const markdown = ["# Worker and wage safeguards", "", outcomes.conclusion, ""].join("\n");
      return { code: 0, stdout: emit({ market, outcomes }, markdown, table, flags), stderr: "" };
    }

    if (command === "waterfall") {
      const preset = flagString(flags, "preset", "full");
      if (preset !== "baseline" && preset !== "full") throw new Error(`Unknown preset: ${preset}`);
      const replaced = preset === "full" ? fullCeoZero(GRAPH) : {};
      const picture = buildOrgWaterfall(GRAPH, replaced, "sp500", DEFAULT_HUD);
      const table = formatTable(
        ["Use", "USD"],
        picture.bars.map((bar) => [bar.label, String(bar.amountUsd)]),
      );
      const markdown = ["# Org and cost waterfall", "", ...picture.notes.map((line) => `- ${line}`), ""].join("\n");
      return { code: 0, stdout: emit(picture, markdown, table, flags), stderr: "" };
    }

    if (command === "macro") {
      const extra = positionals(argv);
      if (extra.length > 0) throw new Error(`Unexpected argument: ${extra[0]}`);
      const firms = flagNumber(flags, "firms") ?? ILLUSTRATIVE_ECONOMY.firmCount;
      const alpha = flagNumber(flags, "alpha") ?? ILLUSTRATIVE_ECONOMY.alpha;
      const mpc = flagNumber(flags, "mpc") ?? ILLUSTRATIVE_ECONOMY.consumerMpc;
      const retained = flagNumber(flags, "s") ?? ILLUSTRATIVE_ECONOMY.retainedInvestmentShare;
      const friction = flagNumber(flags, "friction") ?? ILLUSTRATIVE_ECONOMY.transitionFriction;
      const result = simulateMacro({
        ...ILLUSTRATIVE_ECONOMY,
        firmCount: firms,
        alpha,
        consumerMpc: mpc,
        retainedInvestmentShare: retained,
        transitionFriction: friction,
      });
      const table = [
        `${result.label} (illustrative synthetic economy)`,
        formatTable(
          ["Regime", "s", "Year-25 k", "Steady c*", "Steady w*", "Year-1 demand"],
          result.regimes.map((regime) => {
            const year25 = regime.snapshots.find((row) => row.year === 25)!;
            const year1 = regime.snapshots.find((row) => row.year === 1)!;
            return [
              regime.label,
              String(regime.savingsRate),
              String(year25.capitalPerWorker),
              String(regime.steadyState.consumptionPerWorker),
              String(regime.steadyState.realWage),
              String(year1.dollars.demandImpulseUsd),
            ];
          }),
        ),
      ].join("\n");
      return { code: 0, stdout: emit(result, macroToMarkdown(result), table, flags), stderr: "" };
    }

    if (command === "economy-stress") {
      const result = simulateEconomyStress(ECONOMY_STRESS_PRESET);
      const table = formatTable(
        ["Regime", "Gate cents", "Surplus cents", "Ending liquid"],
        [
          ["Rigid", String(result.rigid.solvencyGateCents), String(result.rigid.surplusPaidCents), String(result.rigid.endingLiquidCents)],
          ["Two-tier", String(result.twoTier.solvencyGateCents), String(result.twoTier.surplusPaidCents), String(result.twoTier.endingLiquidCents)],
        ],
      );
      const markdown = ["# Circulating capital and solvency", "", ...result.notes.map((line) => `- ${line}`), ""].join("\n");
      return { code: 0, stdout: emit(result, markdown, table, flags), stderr: "" };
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
