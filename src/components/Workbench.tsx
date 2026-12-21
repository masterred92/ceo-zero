import { useEffect, useMemo, useState } from "react";
import type { GraphDataset, TierFilter, WorkbenchToolId } from "../types";
import type { HudTuning } from "../graph/url-state";
import type { ReplacementMap } from "../graph/simulation";
import {
  CAPITAL_ALLOCATOR_PRESETS,
  CAPITAL_USE_CATEGORIES,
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
import { asBoolean, asNumber, parseCsv, parseJsonObject } from "../lib/csv";
import { downloadJson, downloadMarkdown } from "../lib/download";
import { BarChart, SplitChart } from "./Charts";
import { CommunityTool, EconomyStressTool, FilingTool, MandateTool, PayFairnessTool, VoteTool, WaterfallTool } from "./Suite";
import { InstitutionalPanel } from "./InstitutionalPanel";
import { MacroPanel } from "./MacroPanel";

const TOOLS: { id: WorkbenchToolId; label: string }[] = [
  { id: "capital-allocator", label: "Capital Allocator" },
  { id: "savings-simulator", label: "Savings Simulator" },
  { id: "institutional-ledger", label: "Institutional Ledger" },
  { id: "macro-simulator", label: "Macro & Golden Rule" },
  { id: "proxy-forge", label: "Proxy & Bylaw Forge" },
  { id: "decision-router", label: "Decision Router" },
  { id: "ma-scorer", label: "M&A Red-Flag Scorer" },
  { id: "ledger-synthesizer", label: "Ledger Synthesizer" },
  { id: "raci-protocol", label: "RACI-as-Code" },
  { id: "audit-pay-cap", label: "Audit & Pay-Cap" },
  { id: "filing-extract", label: "Filing paste" },
  { id: "waterfall", label: "Org & waterfall" },
  { id: "vote-simulator", label: "Shareholder vote" },
  { id: "mandate-kernel", label: "Mandate kernel" },
  { id: "pay-fairness", label: "Pay fairness" },
  { id: "community-safeguards", label: "Worker safeguards" },
  { id: "economy-stress", label: "Circulating capital" },
];

interface WorkbenchProps {
  tool: WorkbenchToolId;
  onTool: (tool: WorkbenchToolId) => void;
  graph: GraphDataset;
  replaced: ReplacementMap;
  tier: TierFilter;
  hud: HudTuning;
}

export function Workbench({ tool, onTool, graph, replaced, tier, hud }: WorkbenchProps) {
  const [savingsSeed, setSavingsSeed] = useState<SavingsInput | null>(null);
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
      {tool === "savings-simulator" && <SavingsTool seed={savingsSeed} />}
      {tool === "institutional-ledger" && <InstitutionalPanel />}
      {tool === "macro-simulator" && <MacroPanel />}
      {tool === "proxy-forge" && <ProxyTool />}
      {(tool === "decision-router" || tool === "raci-protocol") && <RouterTool raciOnly={tool === "raci-protocol"} />}
      {tool === "ma-scorer" && <MaTool />}
      {tool === "ledger-synthesizer" && <LedgerTool />}
      {tool === "audit-pay-cap" && <PayCapTool />}
      {tool === "filing-extract" && (
        <FilingTool
          onApply={(input) => {
            setSavingsSeed(input);
            onTool("savings-simulator");
          }}
        />
      )}
      {tool === "waterfall" && <WaterfallTool graph={graph} replaced={replaced} tier={tier} hud={hud} />}
      {tool === "vote-simulator" && <VoteTool />}
      {tool === "mandate-kernel" && <MandateTool />}
      {tool === "pay-fairness" && <PayFairnessTool />}
      {tool === "community-safeguards" && <CommunityTool />}
      {tool === "economy-stress" && <EconomyStressTool />}
    </div>
  );
}

function ImportBox({ onLoad }: { onLoad: (text: string) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  return (
    <div className="stack">
      <label className="field">
        <span>Paste JSON or CSV from a 10-K / DEF 14A extract or your own model</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <button
        className="ghost"
        onClick={() => {
          try {
            onLoad(text);
            setError("");
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Import failed.");
          }
        }}
      >
        Import pasted data
      </button>
      {error && <p className="error small">{error}</p>}
    </div>
  );
}

function validateUse(use: CapitalUse, index: number): CapitalUse {
  if (!CAPITAL_USE_CATEGORIES.includes(use.category)) {
    throw new Error(`Row ${index + 1} has unknown category "${String(use.category)}". Use one of: ${CAPITAL_USE_CATEGORIES.join(", ")}.`);
  }
  if (!Number.isFinite(use.investmentUsd) || use.investmentUsd < 0) {
    throw new Error(`Row ${index + 1} needs a finite non-negative investment.`);
  }
  if (!use.annualCashFlows.every((flow) => Number.isFinite(flow))) {
    throw new Error(`Row ${index + 1} has a non-finite cash flow.`);
  }
  return use;
}

function AllocatorTool() {
  const [preset, setPreset] = useState("illustrative-sp500-retailer");
  const [input, setInput] = useState<AllocatorInput>(CAPITAL_ALLOCATOR_PRESETS[preset]!);
  const [scenarioB, setScenarioB] = useState<ReturnType<typeof allocateCapital> | null>(null);
  const result = useMemo(() => {
    try {
      return allocateCapital(input);
    } catch {
      return null;
    }
  }, [input]);
  const allocationError = useMemo(() => {
    try {
      allocateCapital(input);
      return "";
    } catch (cause) {
      return cause instanceof Error ? cause.message : "Allocation failed.";
    }
  }, [input]);

  const loadPreset = (key: string) => {
    setPreset(key);
    setInput(CAPITAL_ALLOCATOR_PRESETS[key]!);
  };

  const importText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      const parsed = parseJsonObject(trimmed) as AllocatorInput | CapitalUse[];
      if (Array.isArray(parsed)) setInput({ ...input, uses: parsed.map((use, index) => validateUse(use, index)) });
      else setInput(parsed);
      return;
    }
    const rows = parseCsv(trimmed);
    if (rows.length === 0) throw new Error("CSV needs a header row and at least one use.");
    const uses: CapitalUse[] = rows.map((row, index) =>
      validateUse(
        {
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
        },
        index,
      ),
    );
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
          <span>Volatility (Knightian uncertainty)</span>
          <input type="number" step="0.05" value={input.volatility ?? 0} onChange={(event) => setInput({ ...input, volatility: asNumber(event.target.value) })} />
        </label>
        <label className="field">
          <span>Uncertainty sensitivity mu</span>
          <input type="number" step="0.05" value={input.uncertaintySensitivity ?? 0} onChange={(event) => setInput({ ...input, uncertaintySensitivity: asNumber(event.target.value) })} />
        </label>
        <label className="field">
          <span>Innovation sleeve share 0-1</span>
          <input type="number" step="0.05" value={input.innovationSleeveShare ?? 0} onChange={(event) => setInput({ ...input, innovationSleeveShare: asNumber(event.target.value) })} />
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
          <button className="ghost" disabled={!result} onClick={() => result && downloadJson("capital-allocation.json", result)}>
            Download JSON
          </button>
          <button
            className="ghost"
            disabled={!result}
            onClick={() =>
              result &&
              downloadMarkdown(
                "capital-allocation.md",
                [`# Capital allocation plan`, "", ...result.summary.map((line) => `- ${line}`), "", ...result.ranked.map((item) => `## ${item.name}\n- Decision: ${item.decision}\n- Score: ${item.score}\n- Allocated: ${item.allocatedUsd}\n${item.justification.map((line) => `- ${line}`).join("\n")}`)].join("\n"),
              )
            }
          >
            Download Markdown
          </button>
          <button className="primary" disabled={!result} onClick={() => result && setScenarioB(result)}>
            Pin as scenario A/B baseline
          </button>
        </div>
      </div>
      <div className="stack">
        {allocationError && <p className="error small">{allocationError}</p>}
        {result && (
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
        )}
        {scenarioB && result && (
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

function SavingsTool({ seed }: { seed: SavingsInput | null }) {
  const [preset, setPreset] = useState(seed ? "" : "illustrative-sp500-consumer-retailer");
  const [input, setInput] = useState<SavingsInput>(seed ?? SAVINGS_PRESETS["illustrative-sp500-consumer-retailer"]!);
  const [pinned, setPinned] = useState<ReturnType<typeof simulateSavings> | null>(null);
  const result = useMemo(() => {
    try {
      return simulateSavings(input);
    } catch {
      return null;
    }
  }, [input]);
  const savingsError = useMemo(() => {
    try {
      simulateSavings(input);
      return "";
    } catch (cause) {
      return cause instanceof Error ? cause.message : "Savings could not be computed.";
    }
  }, [input]);

  const importText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("{")) {
      setInput({ ...input, ...(parseJsonObject(trimmed) as Partial<SavingsInput>), illustrative: false, label: "Operator-supplied figures" });
      return;
    }
    const row = parseCsv(trimmed)[0];
    if (!row) throw new Error("CSV needs a header row and one data row.");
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
              const next = SAVINGS_PRESETS[event.target.value];
              if (next) setInput(next);
            }}
          >
            {preset === "" && <option value="">Operator filing extract</option>}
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
        <label className="field">
          <span>Market structure</span>
          <select
            value={input.marketStructure ?? "oligopoly"}
            onChange={(event) => setInput({ ...input, marketStructure: event.target.value as SavingsInput["marketStructure"], illustrative: false })}
          >
            <option value="competitive">Perfect competition</option>
            <option value="monopolistic-competition">Monopolistic competition</option>
            <option value="oligopoly">Tight oligopoly</option>
            <option value="monopoly">Monopoly</option>
          </select>
        </label>
        <label className="field">
          <span>Pass-through regime</span>
          <select
            value={input.passThroughRegime ?? "charter-mandated"}
            onChange={(event) => setInput({ ...input, passThroughRegime: event.target.value as SavingsInput["passThroughRegime"], illustrative: false })}
          >
            <option value="market-only">Market only</option>
            <option value="charter-mandated">Charter mandated</option>
          </select>
        </label>
        <label className="field">
          <span>Charter mechanism</span>
          <select
            value={input.charterMechanism ?? "none"}
            onChange={(event) => setInput({ ...input, charterMechanism: event.target.value as SavingsInput["charterMechanism"], illustrative: false })}
          >
            <option value="none">None</option>
            <option value="patronage-dividend">Customer patronage dividend</option>
            <option value="atc-ceiling">Average-cost price ceiling</option>
            <option value="yardstick-disclosure">Yardstick overhead disclosure</option>
            <option value="naive-cost-plus">Naive cost-plus</option>
            <option value="exogenous-yardstick">Exogenous yardstick</option>
            <option value="tapered-shared-savings">Tapered shared-savings rebate</option>
          </select>
        </label>
        <label className="field">
          <span>Shared-savings theta (0 to 1, exclusive)</span>
          <input
            type="number"
            step="0.01"
            value={input.sharedSavingsTheta ?? 0.7}
            onChange={(event) => setInput({ ...input, sharedSavingsTheta: asNumber(event.target.value), illustrative: false })}
          />
        </label>
        <label className="field">
          <span>Executive equity share 0-1</span>
          <input
            type="number"
            step="0.01"
            value={input.execEquityShare ?? (input.tier === "startup" ? 0.45 : input.tier === "midmarket" ? 0.12 : 0.015)}
            onChange={(event) => setInput({ ...input, execEquityShare: asNumber(event.target.value), illustrative: false })}
          />
        </label>
        <label className="field">
          <span>Operating cash flow</span>
          <input
            type="number"
            value={input.operatingCashFlowUsd ?? 0}
            onChange={(event) => setInput({ ...input, operatingCashFlowUsd: asNumber(event.target.value), illustrative: false })}
          />
        </label>
        <ImportBox onLoad={importText} />
        <div className="row">
          <button className="ghost" disabled={!result} onClick={() => result && downloadJson("savings.json", result)}>
            Download JSON
          </button>
          <button className="ghost" disabled={!result} onClick={() => result && downloadMarkdown("savings.md", savingsToMarkdown(result))}>
            Download Markdown
          </button>
          <button className="primary" disabled={!result} onClick={() => result && setPinned(result)}>
            Pin scenario
          </button>
        </div>
      </div>
      <div className="stack">
        {savingsError && <p className="error small">{savingsError}</p>}
        {result && (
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
          <pre className="report">{result ? savingsToMarkdown(result) : ""}</pre>
          {result && (
            <div className="stack">
              <p className="small">Delivery: {result.delivery}. Effective pass-through {(result.effectivePassThrough * 100).toFixed(1)}%. Market ceiling {(result.marketPassThroughCeiling * 100).toFixed(0)}%.</p>
              <p className="small">
                Lerner reference: {result.lerner.identified ? `markup ${result.lerner.markup} × implied MC ${result.lerner.impliedMarginalCostUsd}` : "not identified"}. {result.lerner.note}
              </p>
              {result.trajectory.map((year) => (
                <p className="small" key={year.year}>
                  Year {year.year}: consumers {(year.consumerPassThrough * 100).toFixed(0)}% / owners {(year.shareholderShare * 100).toFixed(0)}%. {year.narrative}
                </p>
              ))}
            </div>
          )}
          <div className="compare-3">
            {result.incentives.mechanisms.map((row) => (
              <div className="card" key={row.id}>
                <h3>{row.label}</h3>
                <p className="small">{row.formula}</p>
                <p className="small">Marginal retention {(row.marginalRetentionRate * 100).toFixed(0)}%</p>
                {row.priceUsd !== null && <p className="small">Price {row.priceUsd}</p>}
                {row.id === "tapered-shared-savings" && <p className="small">Rebate per unit {row.rebatePerUnitUsd}</p>}
                {row.xInefficiencyWarning && <p className="error small">{row.xInefficiencyWarning}</p>}
                {!row.xInefficiencyWarning && <p className="small muted">{row.summary}</p>}
              </div>
            ))}
          </div>
          <p className="small muted">{result.incentives.notes[0]}</p>
        </div>
        )}
        {pinned && result && (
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
  const [error, setError] = useState("");
  const [result, setResult] = useState(() => forgeProposal(input));
  useEffect(() => {
    try {
      setResult(forgeProposal(input));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The draft could not be built.");
    }
  }, [input]);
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
            if (text.trim().startsWith("{")) setInput({ ...input, ...(parseJsonObject(text) as Partial<ProxyForgeInput>) });
          }}
        />
      </div>
      <div className="card stack">
        <h3>
          Live word count {result.wordCount} / {RULE_14A8_WORD_LIMIT}
        </h3>
        {error && <p className="error small">{error}</p>}
        <div className={result.withinWordLimit ? "word-meter" : "word-meter over"}>
          <i style={{ width: `${pct}%` }} />
        </div>
        <pre className="report">{result.markdown}</pre>
        <div className="row">
          <button className="ghost" disabled={!result.withinWordLimit} onClick={() => downloadJson("proposal.json", result)}>
            Download JSON
          </button>
          <button className="primary" disabled={!result.withinWordLimit} onClick={() => downloadMarkdown("proposal.md", result.markdown)}>
            Download Markdown
          </button>
          {!result.withinWordLimit && <p className="error small">Download stays off until the draft is within 500 words.</p>}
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
            const parsed = parseJsonObject(text) as { metrics?: MetricReading[]; spend?: SpendRequest[] };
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
  const [error, setError] = useState("");
  const [result, setResult] = useState(() => scoreDeal(input));
  useEffect(() => {
    try {
      setResult(scoreDeal(input));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The scorer could not run.");
    }
  }, [input]);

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
            if (text.trim().startsWith("{")) setInput({ ...input, ...(parseJsonObject(text) as Partial<DealInput>) });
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
          {error && <p className="error small">{error}</p>}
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
  const [error, setError] = useState("");
  const [result, setResult] = useState(() => synthesizeLedger(input));
  useEffect(() => {
    try {
      setResult(synthesizeLedger(input));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The ledger could not be built.");
    }
  }, [input]);
  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Transparent ledger</h3>
        {error && <p className="error small">{error}</p>}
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
            if (text.trim().startsWith("{")) setInput({ ...input, ...(parseJsonObject(text) as Partial<LedgerInput>) });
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
  const [error, setError] = useState("");
  const [result, setResult] = useState(() => evaluatePayCap(input));
  useEffect(() => {
    try {
      setResult(evaluatePayCap(input));
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The pay-cap ruleset could not run.");
    }
  }, [input]);
  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Audit and pay-cap ruleset</h3>
        {error && <p className="error small">{error}</p>}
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
            if (text.trim().startsWith("{")) setInput({ ...input, ...(parseJsonObject(text) as Partial<PayCapInput>) });
            else {
              const row = parseCsv(text)[0];
              if (!row) throw new Error("CSV needs a header row and one data row.");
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
