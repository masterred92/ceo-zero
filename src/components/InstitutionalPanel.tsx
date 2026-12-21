import { useMemo, useRef, useState } from "react";
import {
  APPROVAL_FRESHNESS_MS,
  DEFAULT_ALLOCATIONS,
  DEMO_EPOCH_MS,
  DoubleEntryLedger,
  ILLUSTRATIVE_LIQUIDITY,
  InstitutionalKernel,
  distributeNetSavings,
  formatCents,
  postNetSavings,
  runLiquidityStress,
  verifyChain,
  withTamperedPayload,
  type ChainReport,
  type LiquidityStressResult,
  type Role,
} from "../engines/institutional-ledger";

const SEATS: { role: Role; actorId: string; label: string }[] = [
  { role: "proposer", actorId: "proposer-1", label: "Proposer" },
  { role: "reviewer", actorId: "reviewer-1", label: "Reviewer 1" },
  { role: "reviewer", actorId: "reviewer-2", label: "Reviewer 2" },
  { role: "executor", actorId: "executor-1", label: "Executor" },
  { role: "auditor", actorId: "auditor-1", label: "Auditor" },
  { role: "board_member", actorId: "board-1", label: "Board member 1" },
  { role: "board_member", actorId: "board-2", label: "Board member 2" },
  { role: "board_member", actorId: "board-3", label: "Board member 3" },
];

function parseCentInput(value: string, label: string): bigint {
  if (!/^(0|[1-9][0-9]*)$/.test(value.trim())) throw new Error(`${label} must be a whole number of cents.`);
  return BigInt(value.trim());
}

function buildDesk(): { kernel: InstitutionalKernel; ledger: DoubleEntryLedger } {
  const kernel = new InstitutionalKernel();
  const seen = new Set<string>();
  for (const seat of SEATS) {
    if (seen.has(seat.actorId)) continue;
    seen.add(seat.actorId);
    kernel.registerActor(seat.actorId, seat.role, DEMO_EPOCH_MS);
  }
  const ledger = new DoubleEntryLedger();
  ledger.openStandardChart();
  ledger.post({
    id: "open-1",
    memo: "Illustrative opening cash",
    postedAt: new Date(DEMO_EPOCH_MS).toISOString(),
    lines: [
      { accountId: "cash", debitCents: 50_000_000n, creditCents: 0n },
      { accountId: "contributed-capital", debitCents: 0n, creditCents: 50_000_000n },
    ],
  });
  return { kernel, ledger };
}

export function InstitutionalPanel() {
  const desk = useRef(buildDesk());
  const [version, setVersion] = useState(0);
  const [role, setRole] = useState<Role>("proposer");
  const [actorId, setActorId] = useState("proposer-1");
  const [clock, setClock] = useState(DEMO_EPOCH_MS);
  const [gross, setGross] = useState("25000000");
  const [software, setSoftware] = useState("1200000");
  const [transition, setTransition] = useState("800000");
  const [auditCost, setAuditCost] = useState("500000");
  const [consumerBps, setConsumerBps] = useState("5500");
  const [workerBps, setWorkerBps] = useState("1500");
  const [retainBps, setRetainBps] = useState("3000");
  const [reason, setReason] = useState("The allocation omits a disclosed audit trail.");
  const [debitAccount, setDebitAccount] = useState("cash");
  const [creditAccount, setCreditAccount] = useState("contributed-capital");
  const [entryCents, setEntryCents] = useState("10000");
  const [memo, setMemo] = useState("Illustrative balanced entry");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("Desk opened. Figures are illustrative.");
  const [tamper, setTamper] = useState<ChainReport | null>(null);
  const [stress, setStress] = useState<LiquidityStressResult | null>(null);
  const [posted, setPosted] = useState(false);
  const entrySeq = useRef(1);

  const snapshot = useMemo(() => desk.current.kernel.snapshot(clock), [clock, version]);
  const sheet = useMemo(() => desk.current.ledger.balanceSheet(), [version]);
  const accounts = useMemo(() => desk.current.ledger.listAccounts(), [version]);
  const proposal = snapshot.proposals.find((item) => item.id === "savings-1");

  const run = (action: () => string) => {
    try {
      const message = action();
      setError("");
      setNotice(message);
      setVersion((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The action failed.");
    }
  };

  const ensureActor = () => {
    const known = desk.current.kernel.snapshot(clock).actors.some((actor) => actor.id === actorId);
    if (!known) desk.current.kernel.registerActor(actorId, role, clock);
  };

  return (
    <div className="workbench-grid">
      <div className="card stack">
        <h3>Institutional ledger</h3>
        <div className="banner">Illustrative desk. Not a real company, filing, or audit opinion. Amounts are integer cents.</div>
        <label className="field">
          <span>Role</span>
          <select
            value={`${role}:${actorId}`}
            onChange={(event) => {
              const seat = SEATS.find((item) => `${item.role}:${item.actorId}` === event.target.value);
              if (!seat) return;
              setRole(seat.role);
              setActorId(seat.actorId);
            }}
          >
            {SEATS.map((seat) => (
              <option key={`${seat.role}:${seat.actorId}`} value={`${seat.role}:${seat.actorId}`}>
                {seat.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Actor id</span>
          <input value={actorId} onChange={(event) => setActorId(event.target.value)} />
        </label>
        <p className="small muted">Clock: {new Date(clock).toISOString()}. Approvals expire after 24 hours.</p>
        <label className="field">
          <span>Gross savings, cents</span>
          <input value={gross} onChange={(event) => setGross(event.target.value)} />
        </label>
        <label className="field">
          <span>Replacement software, cents</span>
          <input value={software} onChange={(event) => setSoftware(event.target.value)} />
        </label>
        <label className="field">
          <span>Transition cost, cents</span>
          <input value={transition} onChange={(event) => setTransition(event.target.value)} />
        </label>
        <label className="field">
          <span>Independent audit, cents</span>
          <input value={auditCost} onChange={(event) => setAuditCost(event.target.value)} />
        </label>
        <label className="field">
          <span>Consumer rebate basis points</span>
          <input value={consumerBps} onChange={(event) => setConsumerBps(event.target.value)} />
        </label>
        <label className="field">
          <span>Worker payout basis points</span>
          <input value={workerBps} onChange={(event) => setWorkerBps(event.target.value)} />
        </label>
        <label className="field">
          <span>Retained investment basis points</span>
          <input value={retainBps} onChange={(event) => setRetainBps(event.target.value)} />
        </label>
        <div className="row">
          <button
            className="primary"
            onClick={() =>
              run(() => {
                ensureActor();
                desk.current.kernel.openProposal(actorId, clock, {
                  proposalId: "savings-1",
                  title: "Illustrative executive-overhead savings allocation",
                  grossCents: parseCentInput(gross, "Gross savings"),
                  softwareCents: parseCentInput(software, "Replacement software"),
                  transitionCents: parseCentInput(transition, "Transition cost"),
                  auditCents: parseCentInput(auditCost, "Independent audit"),
                  allocation: `consumer-rebate:${consumerBps},worker-payout:${workerBps},retained-investment:${retainBps}`,
                });
                return "Proposal opened.";
              })
            }
          >
            Propose allocation
          </button>
          <button className="ghost" onClick={() => run(() => {
            ensureActor();
            desk.current.kernel.approve(actorId, "savings-1", clock);
            return "Approval recorded.";
          })}>
            Approve
          </button>
          <button className="ghost" onClick={() => run(() => {
            ensureActor();
            desk.current.kernel.challenge(actorId, "savings-1", reason, clock, role);
            return "Challenge filed. Prior approvals were wiped. Resolve it as a different reviewer.";
          })}>
            File challenge
          </button>
          <button className="ghost" onClick={() => run(() => {
            ensureActor();
            const open = proposal?.challenges.filter((item) => !item.resolved) ?? [];
            if (open.length === 0) throw new Error("There is no open challenge.");
            for (const item of open) desk.current.kernel.resolveChallenge(actorId, "savings-1", item.id, clock);
            return "Challenges resolved. A fresh approval is required.";
          })}>
            Resolve challenge
          </button>
          <button className="ghost" onClick={() => run(() => {
            ensureActor();
            desk.current.kernel.execute(actorId, "savings-1", clock);
            return "Proposal executed.";
          })}>
            Execute
          </button>
          <button className="ghost" onClick={() => run(() => {
            ensureActor();
            desk.current.kernel.audit(actorId, "savings-1", clock, "clean");
            return "Execution audited.";
          })}>
            Audit
          </button>
          <button className="ghost" onClick={() => {
            setClock((value) => value + 25 * 60 * 60 * 1000);
            setNotice("Clock advanced 25 hours. Approvals older than 24 hours cannot authorize execution.");
            setError("");
          }}>
            Advance clock 25 hours
          </button>
        </div>
        <label className="field">
          <span>Challenge reason</span>
          <input value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <h3>Balanced entry</h3>
        <label className="field">
          <span>Debit account</span>
          <select value={debitAccount} onChange={(event) => setDebitAccount(event.target.value)}>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>{account.name}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Credit account</span>
          <select value={creditAccount} onChange={(event) => setCreditAccount(event.target.value)}>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>{account.name}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Amount, cents</span>
          <input value={entryCents} onChange={(event) => setEntryCents(event.target.value)} />
        </label>
        <label className="field">
          <span>Memo</span>
          <input value={memo} onChange={(event) => setMemo(event.target.value)} />
        </label>
        <div className="row">
          <button className="ghost" onClick={() => run(() => {
            const amount = parseCentInput(entryCents, "Amount");
            entrySeq.current += 1;
            desk.current.ledger.post({
              id: `manual-${entrySeq.current}`,
              memo,
              postedAt: new Date(clock).toISOString(),
              lines: [
                { accountId: debitAccount, debitCents: amount, creditCents: 0n },
                { accountId: creditAccount, debitCents: 0n, creditCents: amount },
              ],
            });
            return "Balanced entry posted.";
          })}>
            Post entry
          </button>
          <button className="primary" onClick={() => run(() => {
            if (!proposal?.executedBy) throw new Error("Post the distribution only after execution.");
            if (posted) throw new Error("This distribution is already posted.");
            const slices = proposal.allocation.split(",").map((part) => {
              const [id, points] = part.split(":");
              if (!id || !points) throw new Error("The approved allocation is malformed.");
              const label = DEFAULT_ALLOCATIONS.find((item) => item.id === id)?.label ?? id;
              return { id, label, basisPoints: parseCentInput(points, "Basis points") };
            });
            const distribution = distributeNetSavings({
              grossSavingsCents: parseCentInput(proposal.grossCents, "Gross savings"),
              replacementSoftwareCents: parseCentInput(proposal.softwareCents, "Replacement software"),
              transitionCents: parseCentInput(proposal.transitionCents, "Transition cost"),
              independentAuditCents: parseCentInput(proposal.auditCents, "Independent audit"),
              allocations: slices,
            });
            postNetSavings(desk.current.ledger, distribution, new Date(clock).toISOString(), "save-1");
            setPosted(true);
            return `Net savings ${formatCents(distribution.netSavingsCents)} allocated with every cent conserved.`;
          })}>
            Post distribution
          </button>
          <button className="ghost" onClick={() => {
            const events = desk.current.kernel.listEvents();
            if (events.length === 0) {
              setError("The log is empty.");
              return;
            }
            const mutated = withTamperedPayload(events, 1, "board", "tampered");
            setTamper(verifyChain(mutated));
            setNotice("Tamper test mutated a copy of event 1. The live log was not changed.");
            setError("");
          }}>
            Tamper test
          </button>
          <button className="ghost" onClick={() => {
            setStress(runLiquidityStress({ ...ILLUSTRATIVE_LIQUIDITY, seed: 4311, trials: 100 }));
            setNotice("100-trial, 12-month liquidity benchmark finished. The path is seeded and illustrative.");
            setError("");
          }}>
            Run 100-trial stress
          </button>
        </div>
        <div className="row">
          <button className="ghost" onClick={() => run(() => {
            ensureActor();
            if (!snapshot.amendments.some((item) => item.id === "amend-1")) {
              desk.current.kernel.openAmendment(actorId, clock, "amend-1", "freshness-hours", "24");
            }
            desk.current.kernel.voteAmendment(actorId, "amend-1", clock);
            return "Board vote recorded.";
          })}>
            Vote amendment
          </button>
        </div>
        {error && <p className="error small">{error}</p>}
        {notice && <p className="small">{notice}</p>}
      </div>
      <div className="stack">
        <div className="card">
          <h3>Balance sheet</h3>
          <p>Assets {formatCents(sheet.assetsCents)}</p>
          <p>Liabilities {formatCents(sheet.liabilitiesCents)}</p>
          <p>Equity {formatCents(sheet.equityCents)}</p>
          <p className={sheet.balanced ? "small" : "error small"}>
            {sheet.balanced ? "Assets === Liabilities + Equity" : "Balance sheet is out of balance."}
          </p>
        </div>
        <div className="card stack">
          <h3>Approval state</h3>
          {!proposal && <p className="small muted">No savings proposal is open.</p>}
          {proposal && (
            <>
              <p className="small">Proposer {proposal.proposerId}. {proposal.title}</p>
              <p className="small">Approvals: {proposal.approvals.length === 0 ? "none" : proposal.approvals.map((item) => `${item.actorId}${item.fresh ? "" : " (expired)"}`).join(", ")}</p>
              <p className="small">Open challenges: {proposal.challenges.filter((item) => !item.resolved).length}</p>
              <p className="small">Executed by: {proposal.executedBy ?? "not yet"}</p>
              <p className="small">Audited by: {proposal.auditedBy ?? "not yet"}</p>
              {proposal.blockReason && <p className="small">{proposal.blockReason}</p>}
              <p className="small muted">Freshness window is {APPROVAL_FRESHNESS_MS / 3_600_000} hours.</p>
            </>
          )}
          <p className="small">Chain events: {snapshot.eventCount}. Verify: {snapshot.chain.ok ? "intact" : "failed"}.</p>
          <p className="small">Board seats {snapshot.boardSize}. Votes required for an amendment: {snapshot.requiredVotes}.</p>
          {snapshot.amendments.map((item) => (
            <p className="small" key={item.id}>
              Amendment {item.ruleKey}: {item.votes.length} of {item.requiredVotes} votes. {item.adopted ? "Adopted." : "Not adopted."}
            </p>
          ))}
        </div>
        {tamper && (
          <div className="card">
            <h3>Tamper result</h3>
            <p className={tamper.ok ? "error small" : "small"}>
              {tamper.ok ? "The mutated copy still verified. That should not happen." : "verifyChain caught the mutated history."}
            </p>
            {tamper.failures.slice(0, 4).map((failure) => (
              <p className="small" key={`${failure.seq}-${failure.kind}`}>{failure.kind} at sequence {failure.seq}: {failure.detail}</p>
            ))}
          </div>
        )}
        {stress && (
          <div className="card">
            <h3>Liquidity benchmark</h3>
            <p className="small">Illustrative. Seed {stress.seed}. {stress.trials} trials. {stress.months} months.</p>
            <p>Insolvency rate {(stress.insolvencyRate * 100).toFixed(1)}%</p>
            <p>Minimum cash reserve {formatCents(stress.minimumCashReserveCents)}</p>
            <p>Surplus-dividend pause rate {(stress.surplusDividendPauseRate * 100).toFixed(1)}%</p>
          </div>
        )}
        <div className="card">
          <h3>Default split</h3>
          <p className="small muted">
            {DEFAULT_ALLOCATIONS.map((item) => `${item.label} ${item.basisPoints.toString()} bp`).join(" · ")}
          </p>
        </div>
      </div>
    </div>
  );
}
