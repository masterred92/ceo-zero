import { useMemo, useState } from "react";
import type { GraphDataset, TierFilter } from "../types";
import type { HudTuning } from "../graph/url-state";
import type { ReplacementMap } from "../graph/simulation";
import { buildOrgWaterfall, DEFAULT_REINVESTMENT_SHARE } from "../engines/waterfall";
import { extractFiling, FILING_SAMPLE, type FilingExtract } from "../engines/filing-extract";
import { simulateVote, VOTE_PRESETS, type VoteInput } from "../engines/vote-simulator";
import {
  assessMandatePortfolio,
  compareMandate,
  MANDATE_POLICY_PRESET,
  MANDATE_PRESETS,
  MANDATE_REGRET_EXAMPLE,
  recordMandateDecision,
  type DecisionLogEntry,
} from "../engines/mandate-kernel";
import { auditPayFairness, PAY_FAIRNESS_PRESET } from "../engines/pay-fairness";
import { assessCommunityOutcomes, COMMUNITY_PRESET, referenceWage } from "../engines/community-safeguards";
import { simulateEconomyStress, ECONOMY_STRESS_PRESET, type EconomyStressInput } from "../engines/economy-stress";
import { formatUsd } from "../engines/math";
import type { SavingsInput } from "../engines/savings-simulator";
import { BarChart } from "./Charts";

export function FilingTool({ onApply }: { onApply: (input: SavingsInput) => void }) {
  const [text, setText] = useState(FILING_SAMPLE);
  const [error, setError] = useState("");
  const extract = useMemo(() => extractFiling(text), [text]);
  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Filing paste</h3>
        <p className="muted small">
          Paste labeled lines from a 10-K or DEF 14A. The sample below is synthetic. Nothing is fetched from EDGAR.
        </p>
        <textarea value={text} onChange={(event) => setText(event.target.value)} rows={14} />
        <button className="ghost" onClick={() => setText(FILING_SAMPLE)}>
          Load synthetic sample
        </button>
        {error && <p className="error small">{error}</p>}
      </div>
      <FilingResult
        extract={extract}
        onApply={(input) => {
          onApply(input);
          setError("");
        }}
        onMissing={() => setError("Add shares, a price or revenue, and a unit or customer count before sending this to the simulator.")}
      />
    </div>
  );
}

function FilingResult({
  extract,
  onApply,
  onMissing,
}: {
  extract: FilingExtract | null;
  onApply: (input: SavingsInput) => void;
  onMissing: () => void;
}) {
  if (!extract) return <div className="card">The paste could not be read.</div>;
  return (
    <div className="card stack">
      <h3>Read from the paste</h3>
      <pre className="report">
        {Object.entries(extract.fields)
          .map(([key, value]) => `${key}: ${value}`)
          .join("\n") || "No recognized lines yet."}
      </pre>
      <p>Pay ratio: {extract.payRatio === null ? "needs CEO pay and median worker pay" : `${extract.payRatio}x`}</p>
      <p>Excess over a 50x cap: {extract.excessOver50xUsd === null ? "n/a" : formatUsd(extract.excessOver50xUsd)}</p>
      <p>Price cut per unit or customer: {extract.priceCutPerUnitUsd === null ? "incomplete" : formatUsd(extract.priceCutPerUnitUsd)}</p>
      <p>Per-share owner equivalent: {extract.dividendPerShareUsd === null ? "needs shares outstanding" : formatUsd(extract.dividendPerShareUsd)}</p>
      {extract.missing.length > 0 && <p className="small">Still missing: {extract.missing.join(", ")}.</p>}
      {extract.warnings.map((warning) => (
        <p className="muted small" key={warning}>
          {warning}
        </p>
      ))}
      <button
        className="primary"
        onClick={() => {
          if (extract.savingsInput) onApply(extract.savingsInput);
          else onMissing();
        }}
      >
        Send to savings simulator
      </button>
    </div>
  );
}

export function WaterfallTool({
  graph,
  replaced,
  tier,
  hud,
}: {
  graph: GraphDataset;
  replaced: ReplacementMap;
  tier: TierFilter;
  hud: HudTuning;
}) {
  const [share, setShare] = useState(DEFAULT_REINVESTMENT_SHARE);
  const picture = useMemo(() => buildOrgWaterfall(graph, replaced, tier, hud, share), [graph, replaced, tier, hud, share]);
  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Before</h3>
        {picture.officesBefore.map((office) => (
          <p key={office.id}>
            {office.label}: {formatUsd(office.overheadUsd)}
          </p>
        ))}
        <h3>After</h3>
        {picture.officesAfter.length === 0 ? <p>No named office kept in the sandbox.</p> : picture.officesAfter.map((office) => (
          <p key={office.id}>
            {office.label}: {formatUsd(office.overheadUsd)}
          </p>
        ))}
        <p className="small">Lit software: {picture.softwareLabels.join(", ") || "none yet"}.</p>
      </div>
      <div className="card stack">
        <h3>Where the modeled dollars go</h3>
        <label className="field">
          <span>Frontline / R&D share of the owner pool {Math.round(share * 100)}%</span>
          <input type="range" min={0} max={1} step={0.01} value={share} onChange={(event) => setShare(Number(event.target.value))} />
        </label>
        <BarChart items={picture.bars.map((bar) => ({ label: bar.label, value: bar.amountUsd / 1_000_000, color: "#3dffb0" }))} />
        <p>Lean oversight kept: {formatUsd(picture.leanOversightUsd)}</p>
        <p>Consumer relief {formatUsd(picture.consumerUsd)} · reinvestment {formatUsd(picture.reinvestmentUsd)} · dividends {formatUsd(picture.dividendUsd)}</p>
        {picture.notes.map((note) => (
          <p className="muted small" key={note}>
            {note}
          </p>
        ))}
      </div>
    </div>
  );
}

export function VoteTool() {
  const [preset, setPreset] = useState("illustrative-dispersed");
  const [input, setInput] = useState<VoteInput>(VOTE_PRESETS[preset]!);
  const result = useMemo(() => {
    try {
      return simulateVote(input);
    } catch (cause) {
      return null;
    }
  }, [input]);
  const setNumber = (key: keyof VoteInput, value: number) => setInput({ ...input, [key]: value, illustrative: false, label: "Operator-supplied vote" });
  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Shareholder vote</h3>
        <div className="banner">Presets are illustrative ownership mixes, not real cap tables.</div>
        <select
          value={preset}
          onChange={(event) => {
            setPreset(event.target.value);
            setInput(VOTE_PRESETS[event.target.value]!);
          }}
        >
          {Object.entries(VOTE_PRESETS).map(([key, value]) => (
            <option key={key} value={key}>
              {value.label}
            </option>
          ))}
        </select>
        {(
          [
            ["insiderEconomicPct", "Insider economic share 0-1"],
            ["institutionalEconomicPct", "Institutional economic share 0-1"],
            ["retailEconomicPct", "Retail economic share 0-1"],
            ["insiderSupport", "Insider support 0-1"],
            ["institutionalSupport", "Institutional support 0-1"],
            ["retailSupport", "Retail support 0-1"],
            ["insiderVotesPerShare", "Insider votes per share"],
            ["proposalThreshold", "Passage threshold 0-1"],
            ["boardClasses", "Board classes"],
          ] as const
        ).map(([key, label]) => (
          <label className="field" key={key}>
            <span>{label}</span>
            <input type="number" step="0.01" value={Number(input[key])} onChange={(event) => setNumber(key, Number(event.target.value))} />
          </label>
        ))}
      </div>
      <div className="card stack">
        {result ? (
          <>
            <h3>{result.proposalPasses ? "Proposal passes" : "Proposal fails"} · {result.supportPct}%</h3>
            <p>Insider share of votes cast: {result.insiderVoteSharePct}%</p>
            <p>
              Institutional support needed to clear the threshold:{" "}
              {result.institutionalSupportNeeded === null ? "n/a" : `${Math.round(result.institutionalSupportNeeded * 1000) / 10}%`}
            </p>
            <p>
              Board classes: {result.seatsUpForElection}. A full board refresh takes {result.yearsToRefreshBoard} election cycle
              {result.yearsToRefreshBoard === 1 ? "" : "s"} on this calendar.
            </p>
            <p>{result.insiderControlsElection ? "Insiders control the election on these assumptions." : "Insiders do not control the election on these assumptions."}</p>
            {result.notes.map((note) => (
              <p className="muted small" key={note}>
                {note}
              </p>
            ))}
          </>
        ) : (
          <p className="error">Ownership must sum to 100%, and every share must stay inside its allowed range.</p>
        )}
      </div>
    </div>
  );
}

export function MandateTool() {
  const preset = MANDATE_PRESETS["illustrative-week"]!;
  const portfolio = useMemo(
    () => assessMandatePortfolio(preset.proposals, preset.cashUsd, MANDATE_POLICY_PRESET, preset.now),
    [],
  );
  const regret = useMemo(
    () => compareMandate(MANDATE_REGRET_EXAMPLE, 20_000, { ...MANDATE_POLICY_PRESET, minCashUsd: 10_000, maxDelegatedSpendUsd: 10_000 }, preset.now),
    [preset.now],
  );
  const [log, setLog] = useState<DecisionLogEntry[]>([]);
  const [note, setNote] = useState("Reviewed against the published mandate.");
  const [error, setError] = useState("");
  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Mandate kernel</h3>
        <p className="muted small">
          {preset.label}. Cash, evidence, worker-rights interference, and pay actions are hard gates. Scores do not override them.
        </p>
        <pre className="report">
          {portfolio
            .map((row) => `${row.status.toUpperCase()}${row.selected ? " SELECTED" : ""}  ${row.title}  score=${row.score}`)
            .join("\n")}
        </pre>
        <label className="field">
          <span>Reason for the record</span>
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        {error && <p className="error small">{error}</p>}
        {portfolio.map((row) => (
          <div className="row" key={row.id}>
            <span className="small">{row.title}</span>
            <button
              className="ghost"
              onClick={() => {
                const proposal = preset.proposals.find((item) => item.id === row.id);
                if (!proposal) return;
                try {
                  const decision = row.selected ? "simulate" : row.status === "review" ? "approve-for-review" : "reject";
                  setLog((current) => recordMandateDecision(current, proposal, row, "Operator", decision, preset.now, note));
                  setError("");
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : "The record was rejected.");
                }
              }}
            >
              Record
            </button>
          </div>
        ))}
      </div>
      <div className="card stack">
        <h3>Greedy regret on a constructed case</h3>
        <p>
          Greedy score {regret.greedy.score}. Exact score {regret.exact.score}. Regret {regret.regret}. The exact search is a research check for at most 16 proposals, not an automatic spender.
        </p>
        <h3>Decision record</h3>
        <pre className="report">
          {log.map((entry) => `#${entry.sequence} ${entry.decision} ${entry.title} — ${entry.note}`).join("\n") || "No decisions recorded."}
        </pre>
      </div>
    </div>
  );
}

export function PayFairnessTool() {
  const result = useMemo(() => auditPayFairness(PAY_FAIRNESS_PRESET, undefined, true), []);
  return (
    <div className="card stack">
      <h3>Pay fairness diagnostic</h3>
      <div className="banner">Synthetic cohorts only. No individual pay, and no recommendation to cut anyone's pay.</div>
      <p>Leadership to worker median-total ratio: {result.leadershipRatio ?? "suppressed"}</p>
      <p>Review required: {result.reviewRequired ? "yes" : "no"}</p>
      <pre className="report">{JSON.stringify({ cohorts: result.cohorts, flagCounts: result.flagCounts }, null, 2)}</pre>
      {result.limitations.map((line) => (
        <p className="muted small" key={line}>
          {line}
        </p>
      ))}
    </div>
  );
}

export function CommunityTool() {
  const market = useMemo(() => referenceWage(COMMUNITY_PRESET.market), []);
  const outcomes = useMemo(() => assessCommunityOutcomes(COMMUNITY_PRESET.outcomes), []);
  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Local wage reference</h3>
        <p className="muted small">{COMMUNITY_PRESET.market.geography}. Synthetic observations.</p>
        <p>Reference floor: {market.floorAnnualUsd === null ? "withheld — stale or missing evidence" : formatUsd(market.floorAnnualUsd)}</p>
        {market.roles.map((role) => (
          <p key={role.roleId}>
            {role.title}: {role.status}
            {role.referenceAnnualUsd ? ` · reference ${formatUsd(role.referenceAnnualUsd)}` : ""}
          </p>
        ))}
        <p className="small">{market.method}</p>
      </div>
      <div className="card stack">
        <h3>Worker safeguards</h3>
        <p>Missing: {outcomes.missingSafeguards.join(", ") || "none"}.</p>
        <p>{outcomes.conclusion}</p>
        <pre className="report">
          {outcomes.results.map((item) => `${item.metric}: ${item.status}`).join("\n")}
        </pre>
      </div>
    </div>
  );
}

function cents(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${(Math.abs(value) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function EconomyStressTool() {
  const [input, setInput] = useState<EconomyStressInput>(ECONOMY_STRESS_PRESET);
  const result = useMemo(() => {
    try {
      return simulateEconomyStress(input);
    } catch {
      return null;
    }
  }, [input]);
  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Circulating capital and solvency</h3>
        <div className="banner">Integer-cent illustrative scenario. Not a payroll instruction.</div>
        <label className="field">
          <span>Demand drop, basis points</span>
          <input
            type="number"
            value={input.demandDropBps}
            onChange={(event) =>
              setInput({
                ...input,
                demandDropBps: Math.round(Number(event.target.value)),
                illustrative: false,
                label: "Operator stress case",
              })
            }
          />
        </label>
        <button className="ghost" onClick={() => setInput(ECONOMY_STRESS_PRESET)}>
          Reset illustrative case
        </button>
      </div>
      <div className="card stack">
        {result ? (
          <>
            <p>Revenue after the drop: {cents(result.revenueAfterShockCents)}</p>
            <h3>Rigid wage</h3>
            <p>
              Bill {cents(result.rigid.wageBillCents)}. Gate {cents(result.rigid.solvencyGateCents)}. Quantity {result.rigid.quantityUnits}. Ending liquid {cents(result.rigid.endingLiquidCents)}.
            </p>
            <h3>Living-wage base plus surplus dividend</h3>
            <p>
              Base bill {cents(result.twoTier.wageBillCents)}. Surplus {result.twoTier.surplusPaused ? "paused" : cents(result.twoTier.surplusPaidCents)}. Gate {cents(result.twoTier.solvencyGateCents)}. Quantity {result.twoTier.quantityUnits}. Ending liquid {cents(result.twoTier.endingLiquidCents)}.
            </p>
            {result.notes.map((note) => (
              <p className="muted small" key={note}>
                {note}
              </p>
            ))}
          </>
        ) : (
          <p className="error">The stress case needs positive integer cents, a positive alpha, and a demand drop from 0 to 10000 basis points.</p>
        )}
      </div>
    </div>
  );
}
