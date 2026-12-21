import type { GraphNode, TierFilter } from "../types";
import type { HudTuning } from "../graph/url-state";
import type { SimulationCounters } from "../types";
import { TIER_LABELS } from "../types";
import { forgeProposal, PROXY_FORGE_PRESETS } from "./proxy-forge";
import { formatUsd, round } from "./math";
import { DEFAULT_REINVESTMENT_SHARE } from "./waterfall";
import { COPARTNERY_CLAUSES, COPARTNERY_INTRO } from "./copartnery";

export interface BlueprintNode {
  id: string;
  label: string;
  layer: GraphNode["layer"];
  tags: string[];
  tool?: string;
  guardrail: string;
  legalPath: string;
}

export interface BlueprintInput {
  tier: TierFilter;
  hud: HudTuning;
  counters: SimulationCounters;
  replaced: BlueprintNode[];
  remainingDuties: BlueprintNode[];
  software: { id: string; label: string }[];
  companyName: string;
  proponentName: string;
}

export interface BlueprintPacket {
  markdown: string;
  html: string;
  json: string;
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function list(items: string[]): string {
  if (items.length === 0) return "- None in the current sandbox state.";
  return items.map((item) => `- ${item}`).join("\n");
}

export function buildBlueprint(input: BlueprintInput): BlueprintPacket {
  const companyName = input.companyName.trim() || "Operator company";
  const proponentName = input.proponentName.trim() || "Illustrative shareholder";
  const approvals = input.replaced.filter((node) => node.tags.includes("approvals") || node.tags.includes("operations"));
  const capital = input.replaced.filter((node) => node.tags.includes("capital") || node.tags.includes("consumer"));
  const disclosure = input.replaced.filter((node) => node.tags.includes("disclosure") || node.tags.includes("pay") || node.tags.includes("board"));
  const proposals = (["independent-chair", "pay-cap", "capital-allocation-disclosure", "patronage-yardstick"] as const).map((id) =>
    forgeProposal({
      ...PROXY_FORGE_PRESETS[id]!,
      companyName,
      proponentName,
    }),
  );
  const ownerPool = input.counters.shareholderFcfLiftUsd;
  const reinvestment = ownerPool * DEFAULT_REINVESTMENT_SHARE;
  const dividend = ownerPool - reinvestment;
  const phase = (title: string, body: string[]) => [`## ${title}`, "", ...body, ""].join("\n");

  const markdown = [
    `# CEO replacement blueprint — ${companyName}`,
    "",
    "_Illustrative transition packet for the current sandbox. It is not a board resolution, a filing, or a forecast for a named issuer._",
    "",
    `Tier lens: ${TIER_LABELS[input.tier]}. Consumer split ${round(input.hud.consumerSplit * 100, 0)}%. Capture intensity ${round(input.hud.captureIntensity * 100, 0)}%.`,
    "",
    "## Current sandbox result",
    "",
    `- Duties marked redundant: ${input.counters.replacedDutyCount} of ${input.counters.totalDutyCount}`,
    `- Redundancy score: ${round(input.counters.redundancyPct, 1)}%`,
    `- Modeled overhead freed: ${formatUsd(input.counters.annualOverheadFreedUsd)}`,
    `- Consumer price relief: ${formatUsd(input.counters.consumerPriceSavingsUsd)}`,
    `- Owner pool: ${formatUsd(ownerPool)}, of which ${formatUsd(reinvestment)} is shown as frontline/R&D reinvestment and ${formatUsd(dividend)} as dividends at a ${round(DEFAULT_REINVESTMENT_SHARE * 100, 0)}% reinvestment share`,
    `- Decision latency saved: ${round(input.counters.decisionLatencyDaysSaved, 1)} days`,
    "",
    phase("Days 1–30 — publish the operating rules", [
      approvals.length
        ? "These marked duties move to the decision router and a written RACI in the first month:"
        : "No approval or operating duty is marked yet. The first month should still publish thresholds before any office is removed. A practical first wave is routine budget, vendor, pricing-exception, and supply-chain sign-off.",
      "",
      list(approvals.map((node) => `${node.label} → ${node.tool ?? "decision router"}`)),
      "",
      "Human stop: related-party, safety, and legal exceptions stay on a named council.",
    ]),
    phase("Days 31–60 — capital and price rules", [
      capital.length
        ? "Marked capital and price duties get a written screen:"
        : "Capital and price duties are still unmarked. Draft the allocator and price rule, and do not describe them as live.",
      "",
      list(capital.map((node) => node.label)),
      "",
      "Maintenance and safety capital is reserved before discretionary projects. Debt paydown is scored as a real cash outlay, not as free interest savings.",
    ]),
    phase("Days 61–90 — disclosure and owner drafts", [
      disclosure.length ? "Marked disclosure, pay, and board duties:" : "Disclosure and pay duties are still on the legacy path.",
      "",
      list(disclosure.map((node) => node.label)),
      "",
      "Counsel drafts below are educational. Download is filing-ready only when each draft is within 500 words.",
      "",
      ...proposals.flatMap((proposal) => [
        `### ${proposal.title}`,
        "",
        `Words ${proposal.wordCount} / 500. Filing-ready: ${proposal.withinWordLimit ? "yes" : "no"}.`,
        "",
        proposal.resolved,
        "",
      ]),
    ]),
    phase("Days 91–180 — residual human duties", [
      "These duties stay with named people until a board minute says otherwise:",
      "",
      list(input.remainingDuties.map((node) => `${node.label}. Guardrail: ${node.guardrail}`)),
      "",
      "Software stack lit by the current marks:",
      "",
      list(input.software.map((item) => item.label)),
      "",
      "## Smithian copartnery for the human council",
      "",
      COPARTNERY_INTRO,
      "",
      ...COPARTNERY_CLAUSES.map((clause, index) => `${index + 1}. ${clause}`),
      "",
      "These four terms are an illustrative educational design. They are not a compensation opinion and not legal advice.",
      "",
      "Every engine override is minuted. The board keeps duty of care and loyalty.",
    ]),
    "## Fiduciary guardrails in force for marked nodes",
    "",
    list(input.replaced.map((node) => `${node.label}: ${node.guardrail}`)),
    "",
  ].join("\n");

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>CEO replacement blueprint</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:820px;margin:32px auto;padding:0 16px;color:#142018;background:#f4f7f5}h1{font-size:28px}code,pre{white-space:pre-wrap}</style></head>
<body><article>${markdown
    .split("\n")
    .map((line) => {
      if (line.startsWith("# ")) return `<h1>${escapeHtml(line.slice(2))}</h1>`;
      if (line.startsWith("## ")) return `<h2>${escapeHtml(line.slice(3))}</h2>`;
      if (line.startsWith("### ")) return `<h3>${escapeHtml(line.slice(4))}</h3>`;
      if (line.startsWith("- ")) return `<p>${escapeHtml(line)}</p>`;
      if (line.startsWith("_")) return `<p><em>${escapeHtml(line.replaceAll("_", ""))}</em></p>`;
      return line.trim() ? `<p>${escapeHtml(line)}</p>` : "";
    })
    .join("")}</article></body></html>`;

  const json = JSON.stringify(
    {
      illustrative: true,
      companyName,
      proponentName,
      tier: input.tier,
      hud: input.hud,
      counters: input.counters,
      reinvestmentShare: DEFAULT_REINVESTMENT_SHARE,
      replaced: input.replaced.map((node) => node.id),
      remainingDuties: input.remainingDuties.map((node) => node.id),
      software: input.software,
      proposals: proposals.map((proposal) => ({
        title: proposal.title,
        wordCount: proposal.wordCount,
        withinWordLimit: proposal.withinWordLimit,
        resolved: proposal.resolved,
      })),
    },
    null,
    2,
  );

  return { markdown, html, json };
}
