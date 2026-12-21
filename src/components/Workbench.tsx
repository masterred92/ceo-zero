import { useMemo, useState } from "react";
import type { WorkbenchToolId } from "../types";
import {
  CAPITAL_ALLOCATOR_PRESETS,
  allocateCapital,
  type AllocatorInput,
  type CapitalUse,
  type CapitalUseCategory,
} from "../engines/capital-allocator";
import {
  SAVINGS_PRESETS,
  savingsToMarkdown,
  simulateSavings,
  type SavingsInput,
} from "../engines/savings-simulator";
import {
  PROXY_FORGE_PRESETS,
  RULE_14A8_WORD_LIMIT,
  forgeProposal,
  type ProposalTemplateId,
  type ProxyForgeInput,
} from "../engines/proxy-forge";
import {
  DECISION_ROUTER_PRESETS,
  routeDecisions,
  type MetricReading,
  type SpendRequest,
} from "../engines/decision-router";
import { MA_SCORER_PRESETS, scoreDeal, type DealInput } from "../engines/ma-scorer";
import { LEDGER_PRESETS, synthesizeLedger, type LedgerInput } from "../engines/ledger-synthesizer";
import { PAY_CAP_PRESETS, evaluatePayCap, type PayCapInput } from "../engines/audit-pay-cap";
import { asBoolean, asNumber, parseCsv } from "../lib/csv";
import { downloadJson, downloadMarkdown } from "../lib/download";
import { BarChart, SplitChart } from "./Charts";

const TOOLS: { id: WorkbenchToolId; label: string }[] = [
  { id: "capital-allocator", label: "Capital Allocator" },
  { id: "savings-simulator", label: "Savings Simulator" },
  { id: "proxy-forge", label: "Proxy & Bylaw Forge" },
  { id: "decision-router", label: "Decision Router" },
  { id: "ma-scorer", label: "M&A Red-Flag Scorer" },
  { id: "ledger-synthesizer", label: "Ledger Synthesizer" },
  { id: "raci-protocol", label: "RACI-as-Code" },
  { id: "audit-pay-cap", label: "Audit & Pay-Cap" },
];

interface WorkbenchProps {
  tool: WorkbenchToolId;
  onTool: (tool: WorkbenchToolId) => void;
}

export function Workbench({ tool, onTool }: WorkbenchProps) {
  return (
    <div className="workbench">
      <div className="row" style={{ marginBottom: 14 }}>
        {TOOLS.map((item) => (
          <button key={item.id} className={tool === item.id ? "chip active" : "chip"} onClick={() => onTool(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {tool === "capital-allocator" && <AllocatorTool />}
      {tool === "savings-simulator" && <SavingsTool />}
      {tool === "proxy-forge" && <ProxyTool />}
      {(tool === "decision-router" || tool === "raci-protocol") && <RouterTool raciOnly={tool === "raci-protocol"} />}
      {tool === "ma-scorer" && <MaTool />}
      {tool === "ledger-synthesizer" && <LedgerTool />}
      {tool === "audit-pay-cap" && <PayCapTool />}
    </div>
  );
}

function ImportBox({ onLoad }: { onLoad: (text: string) => void }) {
  const [text, setText] = useState("");
  return (
    <div className="stack">
      <label className="field">
        <span>Paste JSON or CSV from a 10-K / DEF 14A extract or your own model</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <button className="ghost" onClick={() => onLoad(text)}>
        Import pasted data
      </button>
    </div>
  );
}

function AllocatorTool() {
  const [preset, setPreset] = useState("illustrative-sp500-retailer");
  const [input, setInput] = useState<AllocatorInput>(CAPITAL_ALLOCATOR_PRESETS[preset]!);
  const [scenarioB, setScenarioB] = useState<ReturnType<typeof allocateCapital> | null>(null);
  const result = useMemo(() => allocateCapital(input), [input]);

  const loadPreset = (key: string) => {
    setPreset(key);
    setInput(CAPITAL_ALLOCATOR_PRESETS[key]!);
  };

  const importText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      const parsed = JSON.parse(trimmed) as AllocatorInput | CapitalUse[];
      if (Array.isArray(parsed)) setInput({ ...input, uses: parsed });
      else setInput(parsed);
      return;
    }
    const rows = parseCsv(trimmed);
    const uses: CapitalUse[] = rows.map((row, index) => ({
      id: row.id || `use-${index + 1}`,
      name: row.name || `Imported use ${index + 1}`,
      category: (row.category as CapitalUseCategory) || "rd",
      investmentUsd: asNumber(row.investmentUsd),
      annualCashFlows: (row.annualCashFlows || "")
        .split(/[|; ]+/)
        .filter(Boolean)
        .map((value) => asNumber(value)),
      riskScore: asNumber(row.riskScore, 0.3),
      organicAlternativeNpvUsd: row.organicAlternativeNpvUsd ? asNumber(row.organicAlternativeNpvUsd) : undefined,
      ceoCompLinked: asBoolean(row.ceoCompLinked),
    }));
    setInput({ ...input, uses });
  };

  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Capital allocator</h3>
        <p className="muted small">Presets are illustrative archetypes, not real-company plans.</p>
        <label className="field">
          <span>Preset</span>
          <select value={preset} onChange={(event) => loadPreset(event.target.value)}>
            {Object.keys(CAPITAL_ALLOCATOR_PRESETS).map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>WACC</span>
          <input
            type="number"
            step="0.005"
            value={input.wacc}
            onChange={(event) => setInput({ ...input, wacc: asNumber(event.target.value, input.wacc) })}
          />
        </label>
        <label className="field">
          <span>Available capital USD</span>
          <input
            type="number"
            value={input.availableCapitalUsd}
            onChange={(event) => setInput({ ...input, availableCapitalUsd: asNumber(event.target.value) })}
          />
        </label>
        <ImportBox onLoad={importText} />
        <div className="row">
          <button className="ghost" onClick={() => downloadJson("capital-allocation.json", result)}>
            Download JSON
          </button>
          <button
            className="ghost"
            onClick={() =>
              downloadMarkdown(
                "capital-allocation.md",
                [`# Capital allocation plan`, "", ...result.summary.map((line) => `- ${line}`), "", ...result.ranked.map((item) => `## ${item.name}\n- Decision: ${item.decision}\n- Score: ${item.score}\n- Allocated: ${item.allocatedUsd}\n${item.justification.map((line) => `- ${line}`).join("\n")}`)].join("\n"),
              )
            }
          >
            Download Markdown
          </button>
          <button className="primary" onClick={() => setScenarioB(result)}>
            Pin as scenario A/B baseline
          </button>
        </div>
      </div>
      <div className="stack">
        <div className="card">
          <h3>Ranked scores</h3>
          <BarChart
            items={result.ranked.map((item) => ({
              label: item.name,
              value: item.score,
              color: item.decision === "reject" ? "#ff3b5c" : item.category === "ma" ? "#ffb020" : "#3dffb0",
            }))}
          />
          <pre className="report">{result.ranked.map((item) => `${item.decision.toUpperCase()}  ${item.name}  alloc=${item.allocatedUsd}  score=${item.score}`).join("\n")}</pre>
        </div>
        {scenarioB && (
          <div className="compare">
            <div className="card">
              <h3>Scenario A (pinned)</h3>
              <p>Allocated {scenarioB.allocatedUsd.toLocaleString()}</p>
            </div>
            <div className="card">
              <h3>Scenario B (live)</h3>
              <p>Allocated {result.allocatedUsd.toLocaleString()}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SavingsTool() {
  const [preset, setPreset] = useState("illustrative-sp500-consumer-retailer");
  const [input, setInput] = useState<SavingsInput>(SAVINGS_PRESETS[preset]!);
  const [pinned, setPinned] = useState<ReturnType<typeof simulateSavings> | null>(null);
  const result = useMemo(() => simulateSavings(input), [input]);

  const importText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("{")) {
      setInput({ ...input, ...(JSON.parse(trimmed) as Partial<SavingsInput>), illustrative: false, label: "Operator-supplied figures" });
      return;
    }
    const row = parseCsv(trimmed)[0];
    if (!row) return;
    setInput({
      ...input,
      label: row.label || "Operator-supplied figures",
      illustrative: false,
      revenueUsd: asNumber(row.revenueUsd, input.revenueUsd),
      ceoTotalCompUsd: asNumber(row.ceoTotalCompUsd, input.ceoTotalCompUsd),
      otherNamedExecutiveCompUsd: asNumber(row.otherNamedExecutiveCompUsd, input.otherNamedExecutiveCompUsd),
      perksUsd: asNumber(row.perksUsd, input.perksUsd),
      consultingUsd: asNumber(row.consultingUsd, input.consultingUsd),
      decisionDragUsd: asNumber(row.decisionDragUsd, input.decisionDragUsd),
      unitsSold: asNumber(row.unitsSold, input.unitsSold),
      currentPriceUsd: asNumber(row.currentPriceUsd, input.currentPriceUsd),
      sharesOutstanding: asNumber(row.sharesOutstanding, input.sharesOutstanding),
    });
  };

  const field = (key: keyof SavingsInput, label: string) => (
    <label className="field" key={key}>
      <span>{label}</span>
      <input
        type="number"
        value={Number(input[key])}
        onChange={(event) => setInput({ ...input, [key]: asNumber(event.target.value), illustrative: false })}
      />
    </label>
  );

  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Savings simulator</h3>
        <div className="banner">Built-in profiles are illustrative archetypes. Paste real filing figures if you have them.</div>
        <label className="field">
          <span>Archetype</span>
          <select
            value={preset}
            onChange={(event) => {
              setPreset(event.target.value);
              setInput(SAVINGS_PRESETS[event.target.value]!);
            }}
          >
            {Object.entries(SAVINGS_PRESETS).map(([key, value]) => (
              <option key={key} value={key}>
                {value.label}
              </option>
            ))}
          </select>
        </label>
        {field("ceoTotalCompUsd", "CEO total compensation")}
        {field("otherNamedExecutiveCompUsd", "Other named-executive compensation")}
        {field("perksUsd", "Perks")}
        {field("consultingUsd", "Consulting layers")}
        {field("decisionDragUsd", "Decision-drag cost")}
        {field("redundancyRate", "Redundancy rate 0-1")}
        {field("consumerPassThrough", "Consumer pass-through 0-1")}
        {field("unitsSold", "Units sold")}
        {field("currentPriceUsd", "Current price")}
        {field("sharesOutstanding", "Shares outstanding")}
        <ImportBox onLoad={importText} />
        <div className="row">
          <button className="ghost" onClick={() => downloadJson("savings.json", result)}>
            Download JSON
          </button>
          <button className="ghost" onClick={() => downloadMarkdown("savings.md", savingsToMarkdown(result))}>
            Download Markdown
          </button>
          <button className="primary" onClick={() => setPinned(result)}>
            Pin scenario
          </button>
        </div>
      </div>
      <div className="stack">
        <div className="card">
          <h3>{result.label}</h3>
          <SplitChart
            left={result.consumerPoolUsd}
            right={result.shareholderPoolUsd}
            leftLabel="Consumer price relief"
            rightLabel="Shareholder FCF lift"
          />
          <BarChart
            items={[
              { label: "Exec freed", value: result.freedExecutiveUsd / 1_000_000, color: "#ffb020" },
              { label: "Consulting", value: result.freedConsultingUsd / 1_000_000, color: "#9b8cff" },
              { label: "Drag", value: result.freedDragUsd / 1_000_000, color: "#4fd2ff" },
            ]}
          />
          <pre className="report">{savingsToMarkdown(result)}</pre>
        </div>
        {pinned && (
          <div className="compare">
            <div className="card">
              <h3>Pinned freed capital</h3>
              <p>{pinned.totalFreedUsd.toLocaleString()}</p>
            </div>
            <div className="card">
              <h3>Live freed capital</h3>
              <p>{result.totalFreedUsd.toLocaleString()}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ProxyTool() {
  const [input, setInput] = useState<ProxyForgeInput>(PROXY_FORGE_PRESETS["independent-chair"]!);
  const result = useMemo(() => forgeProposal(input), [input]);
  const pct = Math.min(100, (result.wordCount / RULE_14A8_WORD_LIMIT) * 100);

  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Rule 14a-8 forge</h3>
        <p className="muted small">Educational drafts only. Not legal advice and not a filing.</p>
        <label className="field">
          <span>Template</span>
          <select
            value={input.templateId}
            onChange={(event) =>
              setInput({
                ...PROXY_FORGE_PRESETS[event.target.value]!,
                companyName: input.companyName,
                proponentName: input.proponentName,
              })
            }
          >
            {Object.keys(PROXY_FORGE_PRESETS).map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Company name</span>
          <input value={input.companyName} onChange={(event) => setInput({ ...input, companyName: event.target.value })} />
        </label>
        <label className="field">
          <span>Proponent</span>
          <input value={input.proponentName} onChange={(event) => setInput({ ...input, proponentName: event.target.value })} />
        </label>
        {input.templateId === "pay-cap" && (
          <label className="field">
            <span>Pay-cap multiple</span>
            <input
              type="number"
              value={input.payCapMultiple ?? 50}
              onChange={(event) => setInput({ ...input, payCapMultiple: asNumber(event.target.value, 50) })}
            />
          </label>
        )}
        <label className="field">
          <span>Extra supporting sentence</span>
          <textarea
            value={input.extraSupport ?? ""}
            onChange={(event) => setInput({ ...input, extraSupport: event.target.value })}
          />
        </label>
        <label className="row">
          <input
            type="checkbox"
            checked={input.includeBylaw}
            onChange={(event) => setInput({ ...input, includeBylaw: event.target.checked })}
          />
          Include optional bylaw amendment
        </label>
        <ImportBox
          onLoad={(text) => {
            if (text.trim().startsWith("{")) setInput({ ...input, ...(JSON.parse(text) as Partial<ProxyForgeInput>) });
          }}
        />
      </div>
      <div className="card stack">
        <h3>
          Live word count {result.wordCount} / {RULE_14A8_WORD_LIMIT}
        </h3>
        <div className={result.withinWordLimit ? "word-meter" : "word-meter over"}>
          <i style={{ width: `${pct}%` }} />
        </div>
        <pre className="report">{result.markdown}</pre>
        <div className="row">
          <button className="ghost" onClick={() => downloadJson("proposal.json", result)}>
            Download JSON
          </button>
          <button className="primary" onClick={() => downloadMarkdown("proposal.md", result.markdown)}>
            Download Markdown
          </button>
        </div>
      </div>
    </div>
  );
}

function RouterTool({ raciOnly }: { raciOnly: boolean }) {
  const [preset, setPreset] = useState("routine-week");
  const [metrics, setMetrics] = useState<MetricReading[]>(DECISION_ROUTER_PRESETS[preset]!.metrics);
  const [spend, setSpend] = useState<SpendRequest[]>(DECISION_ROUTER_PRESETS[preset]!.spend);
  const rules = DECISION_ROUTER_PRESETS[preset]!.rules;
  const result = useMemo(() => routeDecisions(metrics, spend, rules), [metrics, spend, rules]);

  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>{raciOnly ? "RACI-as-Code protocol" : "Management-by-exception router"}</h3>
        <label className="field">
          <span>Preset</span>
          <select
            value={preset}
            onChange={(event) => {
              setPreset(event.target.value);
              setMetrics(DECISION_ROUTER_PRESETS[event.target.value]!.metrics);
              setSpend(DECISION_ROUTER_PRESETS[event.target.value]!.spend);
            }}
          >
            {Object.keys(DECISION_ROUTER_PRESETS).map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </label>
        <ImportBox
          onLoad={(text) => {
            const parsed = JSON.parse(text) as { metrics?: MetricReading[]; spend?: SpendRequest[] };
            if (parsed.metrics) setMetrics(parsed.metrics);
            if (parsed.spend) setSpend(parsed.spend);
          }}
        />
        <div className="row">
          <button className="ghost" onClick={() => downloadJson("router.json", result)}>
            Download JSON
          </button>
          <button
            className="ghost"
            onClick={() => downloadMarkdown("router.md", ["# Decision router", "", ...result.summary.map((line) => `- ${line}`)].join("\n"))}
          >
            Download Markdown
          </button>
        </div>
      </div>
      <div className="stack">
        <div className="card">
          <BarChart
            items={[
              { label: "Auto", value: result.autoApprovedCount, color: "#3dffb0" },
              { label: "Flagged", value: result.flaggedCount, color: "#ffb020" },
              { label: "Escalated", value: result.escalatedCount, color: "#ff3b5c" },
            ]}
          />
          <pre className="report">
            {result.metrics.map((item) => `${item.action}  ${item.name}  z=${item.zScore}`).join("\n")}
            {"\n"}
            {result.spend.map((item) => `${item.action}  ${item.title}  $${item.amountUsd}`).join("\n")}
          </pre>
        </div>
        <div className="card">
          <h3>RACI matrix</h3>
          <pre className="report">
            {rules.raci
              .map(
                (row) =>
                  `${row.decision}: R=${row.responsible}; A=${row.accountable}; C=${row.consulted.join("/")}; I=${row.informed.join("/")}`,
              )
              .join("\n")}
          </pre>
        </div>
      </div>
    </div>
  );
}

function MaTool() {
  const [preset, setPreset] = useState("empire-adjacent-banner");
  const [input, setInput] = useState<DealInput>(MA_SCORER_PRESETS[preset]!);
  const [pinned, setPinned] = useState<ReturnType<typeof scoreDeal> | null>(null);
  const result = useMemo(() => scoreDeal(input), [input]);

  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>M&A red-flag scorer</h3>
        <div className="banner">Deal presets are illustrative. They are not real transactions.</div>
        <label className="field">
          <span>Preset</span>
          <select
            value={preset}
            onChange={(event) => {
              setPreset(event.target.value);
              setInput(MA_SCORER_PRESETS[event.target.value]!);
            }}
          >
            {Object.keys(MA_SCORER_PRESETS).map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </label>
        {(
          [
            ["purchasePriceUsd", "Purchase price"],
            ["acquirerEquityUsd", "Acquirer equity"],
            ["goodwillUsd", "Goodwill"],
            ["claimedSynergiesAnnualUsd", "Claimed annual synergies"],
            ["synergyEvidenceScore", "Synergy evidence 0-1"],
            ["organicAlternativeNpvUsd", "Organic alternative NPV"],
            ["dealNpvUsd", "Deal NPV"],
          ] as const
        ).map(([key, label]) => (
          <label className="field" key={key}>
            <span>{label}</span>
            <input
              type="number"
              value={input[key]}
              onChange={(event) => setInput({ ...input, [key]: asNumber(event.target.value) })}
            />
          </label>
        ))}
        <label className="row">
          <input
            type="checkbox"
            checked={input.ceoBonusLinkedToDealSize}
            onChange={(event) => setInput({ ...input, ceoBonusLinkedToDealSize: event.target.checked })}
          />
          CEO bonus linked to deal size
        </label>
        <ImportBox
          onLoad={(text) => {
            if (text.trim().startsWith("{")) setInput({ ...input, ...(JSON.parse(text) as Partial<DealInput>) });
          }}
        />
        <div className="row">
          <button className="ghost" onClick={() => downloadJson("ma-memo.json", result)}>
            Download JSON
          </button>
          <button className="ghost" onClick={() => downloadMarkdown("ma-memo.md", result.memo)}>
            Download Markdown
          </button>
          <button className="primary" onClick={() => setPinned(result)}>
            Pin scenario
          </button>
        </div>
      </div>
      <div className="stack">
        <div className="card">
          <h3>
            {result.verdict} · {result.riskScore}
          </h3>
          <BarChart items={result.components.map((item) => ({ label: item.label, value: item.points, color: "#ffb020" }))} />
          <pre className="report">{result.memo}</pre>
        </div>
        {pinned && (
          <div className="compare">
            <div className="card">
              <h3>Pinned</h3>
              <p>
                {pinned.verdict} {pinned.riskScore}
              </p>
            </div>
            <div className="card">
              <h3>Live</h3>
              <p>
                {result.verdict} {result.riskScore}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function LedgerTool() {
  const [input, setInput] = useState<LedgerInput>(LEDGER_PRESETS["illustrative-quarter"]!);
  const result = useMemo(() => synthesizeLedger(input), [input]);
  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Transparent ledger</h3>
        <div className="banner">Illustrative quarter. Not a filing extract.</div>
        {(
          [
            ["revenueUsd", "Revenue"],
            ["cogsUsd", "COGS"],
            ["opexUsd", "Opex"],
            ["operatingCashFlowUsd", "Operating cash flow"],
            ["capexUsd", "Capex"],
            ["sharesOutstanding", "Shares"],
          ] as const
        ).map(([key, label]) => (
          <label className="field" key={key}>
            <span>{label}</span>
            <input
              type="number"
              value={input[key]}
              onChange={(event) => setInput({ ...input, [key]: asNumber(event.target.value) })}
            />
          </label>
        ))}
        <ImportBox
          onLoad={(text) => {
            if (text.trim().startsWith("{")) setInput({ ...input, ...(JSON.parse(text) as Partial<LedgerInput>) });
          }}
        />
      </div>
      <div className="card">
        <BarChart
          items={[
            { label: "GAAP NI", value: result.gaapNetIncomeUsd / 1_000_000, color: "#4fd2ff" },
            { label: "FCF", value: result.freeCashFlowUsd / 1_000_000, color: "#3dffb0" },
            { label: "Adj.", value: result.nonGaapAdjustmentsUsd / 1_000_000, color: "#ffb020" },
          ]}
        />
        <pre className="report">{result.markdown}</pre>
        <button className="ghost" onClick={() => downloadMarkdown("ledger.md", result.markdown)}>
          Download Markdown
        </button>
      </div>
    </div>
  );
}

function PayCapTool() {
  const [input, setInput] = useState<PayCapInput>(PAY_CAP_PRESETS["illustrative-bloated"]!);
  const result = useMemo(() => evaluatePayCap(input), [input]);
  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Audit and pay-cap ruleset</h3>
        <label className="field">
          <span>Preset</span>
          <select
            onChange={(event) => setInput(PAY_CAP_PRESETS[event.target.value]!)}
            defaultValue="illustrative-bloated"
          >
            {Object.keys(PAY_CAP_PRESETS).map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>CEO total compensation</span>
          <input
            type="number"
            value={input.ceoTotalCompUsd}
            onChange={(event) => setInput({ ...input, ceoTotalCompUsd: asNumber(event.target.value) })}
          />
        </label>
        <label className="field">
          <span>Median worker compensation</span>
          <input
            type="number"
            value={input.medianWorkerCompUsd}
            onChange={(event) => setInput({ ...input, medianWorkerCompUsd: asNumber(event.target.value) })}
          />
        </label>
        <ImportBox
          onLoad={(text) => {
            if (text.trim().startsWith("{")) setInput({ ...input, ...(JSON.parse(text) as Partial<PayCapInput>) });
            else {
              const row = parseCsv(text)[0];
              if (!row) return;
              setInput({
                ...input,
                ceoTotalCompUsd: asNumber(row.ceoTotalCompUsd, input.ceoTotalCompUsd),
                medianWorkerCompUsd: asNumber(row.medianWorkerCompUsd, input.medianWorkerCompUsd),
              });
            }
          }}
        />
      </div>
      <div className="card">
        <BarChart
          items={[
            { label: "Ratio", value: result.payRatio, color: "#ffb020" },
            { label: "Score", value: result.score, color: "#3dffb0" },
          ]}
        />
        <pre className="report">{result.markdown}</pre>
        <button className="ghost" onClick={() => downloadMarkdown("pay-cap.md", result.markdown)}>
          Download Markdown
        </button>
      </div>
    </div>
  );
}

export type { ProposalTemplateId };
