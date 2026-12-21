import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli/index";
import {
  APPROVAL_FRESHNESS_MS,
  DEMO_EPOCH_MS,
  DoubleEntryLedger,
  ILLUSTRATIVE_LIQUIDITY,
  InstitutionalKernel,
  distributeNetSavings,
  importInstitutionalState,
  postNetSavings,
  requiredBoardVotes,
  runInstitutionalDemo,
  runLiquidityStress,
  verifyChain,
  withTamperedPayload,
} from "../src/engines/institutional-ledger";
import { sha256Hex } from "../src/engines/sha256";

function seatedKernel(): InstitutionalKernel {
  const kernel = new InstitutionalKernel();
  const now = DEMO_EPOCH_MS;
  kernel.registerActor("proposer-1", "proposer", now);
  kernel.registerActor("reviewer-1", "reviewer", now);
  kernel.registerActor("reviewer-2", "reviewer", now);
  kernel.registerActor("executor-1", "executor", now);
  kernel.registerActor("auditor-1", "auditor", now);
  kernel.registerActor("board-1", "board_member", now);
  kernel.registerActor("board-2", "board_member", now);
  kernel.registerActor("board-3", "board_member", now);
  return kernel;
}

function openSavings(kernel: InstitutionalKernel, now = DEMO_EPOCH_MS): void {
  kernel.openProposal("proposer-1", now, {
    proposalId: "savings-1",
    title: "Illustrative savings",
    grossCents: 10_000n,
    softwareCents: 1_000n,
    transitionCents: 500n,
    auditCents: 500n,
    allocation: "consumer-rebate:5500,worker-payout:1500,retained-investment:3000",
  });
}

describe("sha256", () => {
  it("matches the published empty and abc digests", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("double-entry ledger", () => {
  it("keeps assets equal to liabilities plus equity after balanced postings", () => {
    const ledger = new DoubleEntryLedger();
    ledger.openStandardChart();
    ledger.post({
      id: "open",
      memo: "Opening",
      postedAt: "2026-01-15T15:00:00.000Z",
      lines: [
        { accountId: "cash", debitCents: 500n, creditCents: 0n },
        { accountId: "contributed-capital", debitCents: 0n, creditCents: 500n },
      ],
    });
    ledger.post({
      id: "earn",
      memo: "Savings",
      postedAt: "2026-01-15T15:01:00.000Z",
      lines: [
        { accountId: "cash", debitCents: 80n, creditCents: 0n },
        { accountId: "overhead-savings", debitCents: 0n, creditCents: 80n },
      ],
    });
    ledger.post({
      id: "cost",
      memo: "Audit",
      postedAt: "2026-01-15T15:02:00.000Z",
      lines: [
        { accountId: "audit-expense", debitCents: 20n, creditCents: 0n },
        { accountId: "cash", debitCents: 0n, creditCents: 20n },
      ],
    });
    const sheet = ledger.balanceSheet();
    expect(sheet.balanced).toBe(true);
    expect(sheet.assetsCents).toBe(sheet.liabilitiesCents + sheet.equityCents);
    expect(ledger.trialBalance().balanced).toBe(true);
    expect(sheet.assetsCents).toBe(560n);
    expect(sheet.equityCents).toBe(560n);
  });

  it("rejects an unbalanced entry and leaves the books unchanged", () => {
    const ledger = new DoubleEntryLedger();
    ledger.openStandardChart();
    expect(() =>
      ledger.post({
        id: "bad",
        memo: "Unbalanced",
        postedAt: "2026-01-15T15:00:00.000Z",
        lines: [
          { accountId: "cash", debitCents: 10n, creditCents: 0n },
          { accountId: "contributed-capital", debitCents: 0n, creditCents: 9n },
        ],
      }),
    ).toThrow(/unbalanced/i);
    expect(ledger.listEntries()).toHaveLength(0);
    expect(ledger.balanceSheet().assetsCents).toBe(0n);
  });

  it("rejects negative cents, unknown accounts, and a zero entry", () => {
    const ledger = new DoubleEntryLedger();
    ledger.openStandardChart();
    expect(() =>
      ledger.post({
        id: "neg",
        memo: "Negative",
        postedAt: "2026-01-15T15:00:00.000Z",
        lines: [
          { accountId: "cash", debitCents: -1n, creditCents: 0n },
          { accountId: "contributed-capital", debitCents: 0n, creditCents: -1n },
        ],
      }),
    ).toThrow(/negative/i);
    expect(() =>
      ledger.post({
        id: "missing",
        memo: "Missing",
        postedAt: "2026-01-15T15:00:00.000Z",
        lines: [
          { accountId: "nope", debitCents: 1n, creditCents: 0n },
          { accountId: "cash", debitCents: 0n, creditCents: 1n },
        ],
      }),
    ).toThrow(/Unknown account/);
    expect(() =>
      ledger.post({
        id: "zero",
        memo: "Zero",
        postedAt: "2026-01-15T15:00:00.000Z",
        lines: [
          { accountId: "cash", debitCents: 0n, creditCents: 0n },
          { accountId: "contributed-capital", debitCents: 0n, creditCents: 0n },
        ],
      }),
    ).toThrow(/debit or a credit/);
  });
});

describe("net savings distribution", () => {
  it("deducts software, transition, and audit before the basis-point split", () => {
    const result = distributeNetSavings({
      grossSavingsCents: 10_001n,
      replacementSoftwareCents: 1_000n,
      transitionCents: 500n,
      independentAuditCents: 250n,
      allocations: [
        { id: "consumer-rebate", label: "Consumer rebate", basisPoints: 5500n },
        { id: "worker-payout", label: "Worker payout", basisPoints: 1500n },
        { id: "retained-investment", label: "Retained investment", basisPoints: 3000n },
      ],
    });
    expect(result.deductionsCents).toBe(1_750n);
    expect(result.netSavingsCents).toBe(8_251n);
    expect(result.allocatedCents).toBe(8_251n);
    expect(result.allocations.reduce((sum, row) => sum + row.cents, 0n)).toBe(8_251n);
    expect(result.conserved).toBe(true);
  });

  it("conserves a single cent across a three-way split", () => {
    const result = distributeNetSavings({
      grossSavingsCents: 1n,
      replacementSoftwareCents: 0n,
      transitionCents: 0n,
      independentAuditCents: 0n,
      allocations: [
        { id: "a", label: "A", basisPoints: 3333n },
        { id: "b", label: "B", basisPoints: 3333n },
        { id: "c", label: "C", basisPoints: 3334n },
      ],
    });
    expect(result.allocations.map((row) => row.cents)).toEqual([0n, 0n, 1n]);
    expect(result.allocatedCents).toBe(1n);
  });

  it("fails closed when deductions exceed gross or basis points do not sum to 10000", () => {
    expect(() =>
      distributeNetSavings({
        grossSavingsCents: 100n,
        replacementSoftwareCents: 80n,
        transitionCents: 30n,
        independentAuditCents: 0n,
        allocations: [{ id: "a", label: "A", basisPoints: 10_000n }],
      }),
    ).toThrow(/exceed gross/);
    expect(() =>
      distributeNetSavings({
        grossSavingsCents: 100n,
        replacementSoftwareCents: 0n,
        transitionCents: 0n,
        independentAuditCents: 0n,
        allocations: [{ id: "a", label: "A", basisPoints: 9999n }],
      }),
    ).toThrow(/10000/);
  });

  it("posts the distribution without breaking the balance sheet", () => {
    const ledger = new DoubleEntryLedger();
    ledger.openStandardChart();
    const distribution = distributeNetSavings({
      grossSavingsCents: 25_000_000n,
      replacementSoftwareCents: 1_200_000n,
      transitionCents: 800_000n,
      independentAuditCents: 500_000n,
      allocations: [
        { id: "consumer-rebate", label: "Consumer rebate", basisPoints: 5500n },
        { id: "worker-payout", label: "Worker payout", basisPoints: 1500n },
        { id: "retained-investment", label: "Retained investment", basisPoints: 3000n },
      ],
    });
    postNetSavings(ledger, distribution, "2026-01-15T15:00:00.000Z", "save");
    const sheet = ledger.balanceSheet();
    expect(sheet.balanced).toBe(true);
    expect(sheet.assetsCents).toBe(sheet.liabilitiesCents + sheet.equityCents);
  });
});

describe("liquidity stress", () => {
  it("repeats the same seed and reports the three benchmark figures", () => {
    const first = runLiquidityStress({ ...ILLUSTRATIVE_LIQUIDITY, seed: 4311, trials: 100 });
    const second = runLiquidityStress({ ...ILLUSTRATIVE_LIQUIDITY, seed: 4311, trials: 100 });
    expect(first).toEqual(second);
    expect(first.trials).toBe(100);
    expect(first.months).toBe(12);
    expect(first.insolvencyRate).toBe(first.insolventTrials / 100);
    expect(first.surplusDividendPauseRate).toBe(first.pausedDividendMonths / first.dividendMonths);
    expect(typeof first.minimumCashReserveCents).toBe("bigint");
  });

  it("marks a zero-cash desk insolvent and pauses a dividend that would breach the reserve", () => {
    const broke = runLiquidityStress({
      ...ILLUSTRATIVE_LIQUIDITY,
      seed: 1,
      trials: 4,
      openingCashCents: 0n,
      monthlyInflowCents: 0n,
      monthlyFixedCents: 100n,
      minimumReserveCents: 0n,
      surplusDividendCents: 0n,
      maxShockBps: 0n,
    });
    expect(broke.insolventTrials).toBe(4);
    expect(broke.insolvencyRate).toBe(1);

    const paused = runLiquidityStress({
      ...ILLUSTRATIVE_LIQUIDITY,
      seed: 2,
      trials: 3,
      openingCashCents: 1_000n,
      monthlyInflowCents: 100n,
      monthlyFixedCents: 100n,
      minimumReserveCents: 1_000n,
      surplusDividendCents: 50n,
      maxShockBps: 0n,
    });
    expect(paused.insolventTrials).toBe(0);
    expect(paused.pausedDividendMonths).toBe(paused.dividendMonths);
    expect(paused.minimumCashReserveCents).toBe(1_000n);
  });

  it("rejects a bad seed and a trial count outside the allowed range", () => {
    expect(() => runLiquidityStress({ ...ILLUSTRATIVE_LIQUIDITY, seed: -1 })).toThrow(/Seed/);
    expect(() => runLiquidityStress({ ...ILLUSTRATIVE_LIQUIDITY, seed: 1, trials: 0 })).toThrow(/Trials/);
  });
});

describe("institutional kernel", () => {
  it("verifies an intact chain and catches a mutated event, a broken prev hash, and a sequence gap", () => {
    const kernel = seatedKernel();
    openSavings(kernel);
    const events = kernel.listEvents();
    expect(verifyChain(events).ok).toBe(true);

    const mutated = withTamperedPayload(events, 1, "board", "tampered");
    const mutatedReport = verifyChain(mutated);
    expect(mutatedReport.ok).toBe(false);
    expect(mutatedReport.failures.some((failure) => failure.kind === "hash_mismatch")).toBe(true);

    const broken = events.map((event, index) => (index === 1 ? { ...event, prevHash: "f".repeat(64) } : event));
    expect(verifyChain(broken).failures.some((failure) => failure.kind === "prev_hash")).toBe(true);

    const gapped = events.filter((event) => event.seq !== 2);
    expect(verifyChain(gapped).failures.some((failure) => failure.kind === "sequence_gap")).toBe(true);
  });

  it("blocks self-approval, self-execution, and self-audit", () => {
    const kernel = seatedKernel();
    openSavings(kernel);
    const before = kernel.listEvents().length;
    expect(() => kernel.approve("proposer-1", "savings-1", DEMO_EPOCH_MS)).toThrow(/own proposal/);
    expect(kernel.listEvents()).toHaveLength(before);

    kernel.approve("reviewer-1", "savings-1", DEMO_EPOCH_MS);
    expect(() => kernel.execute("reviewer-1", "savings-1", DEMO_EPOCH_MS)).toThrow(/own approval/);
    kernel.execute("executor-1", "savings-1", DEMO_EPOCH_MS);
    expect(() => kernel.audit("executor-1", "savings-1", DEMO_EPOCH_MS)).toThrow(/own execution/);
    kernel.audit("auditor-1", "savings-1", DEMO_EPOCH_MS);
    expect(kernel.snapshot(DEMO_EPOCH_MS).proposals[0]?.auditedBy).toBe("auditor-1");
  });

  it("wipes approvals on a challenge and blocks execution until the challenge is resolved", () => {
    const kernel = seatedKernel();
    openSavings(kernel);
    kernel.approve("reviewer-1", "savings-1", DEMO_EPOCH_MS);
    expect(kernel.snapshot(DEMO_EPOCH_MS).proposals[0]?.approvals).toHaveLength(1);
    kernel.challenge("reviewer-2", "savings-1", "Missing audit trail", DEMO_EPOCH_MS);
    const challenged = kernel.snapshot(DEMO_EPOCH_MS).proposals[0]!;
    expect(challenged.approvals).toHaveLength(0);
    expect(challenged.challenges.some((item) => !item.resolved)).toBe(true);
    expect(() => kernel.execute("executor-1", "savings-1", DEMO_EPOCH_MS)).toThrow(/challenge/i);
    const challengeId = challenged.challenges[0]!.id;
    expect(() => kernel.resolveChallenge("reviewer-2", "savings-1", challengeId, DEMO_EPOCH_MS)).toThrow(/own challenge/);
    kernel.resolveChallenge("reviewer-1", "savings-1", challengeId, DEMO_EPOCH_MS);
    expect(() => kernel.execute("executor-1", "savings-1", DEMO_EPOCH_MS)).toThrow(/reviewer approval/);
    kernel.approve("reviewer-1", "savings-1", DEMO_EPOCH_MS);
    kernel.execute("executor-1", "savings-1", DEMO_EPOCH_MS);
  });

  it("lets an approval at 24 hours execute and rejects one past the window", () => {
    const kernel = seatedKernel();
    openSavings(kernel);
    kernel.approve("reviewer-1", "savings-1", DEMO_EPOCH_MS);
    kernel.execute("executor-1", "savings-1", DEMO_EPOCH_MS + APPROVAL_FRESHNESS_MS);

    const late = seatedKernel();
    openSavings(late);
    late.approve("reviewer-1", "savings-1", DEMO_EPOCH_MS);
    expect(() => late.execute("executor-1", "savings-1", DEMO_EPOCH_MS + APPROVAL_FRESHNESS_MS + 1)).toThrow(/Expired approvals/);
  });

  it("requires two-thirds of distinct board members to amend a rule", () => {
    expect(requiredBoardVotes(3)).toBe(2);
    expect(requiredBoardVotes(4)).toBe(3);
    const kernel = seatedKernel();
    kernel.openAmendment("board-1", DEMO_EPOCH_MS, "amend-1", "freshness-hours", "24");
    kernel.voteAmendment("board-1", "amend-1", DEMO_EPOCH_MS);
    expect(kernel.snapshot(DEMO_EPOCH_MS).amendments[0]?.adopted).toBe(false);
    expect(() => kernel.voteAmendment("board-1", "amend-1", DEMO_EPOCH_MS)).toThrow(/already voted/);
    expect(() => kernel.voteAmendment("reviewer-1", "amend-1", DEMO_EPOCH_MS)).toThrow(/board member/);
    kernel.voteAmendment("board-2", "amend-1", DEMO_EPOCH_MS);
    const snap = kernel.snapshot(DEMO_EPOCH_MS);
    expect(snap.amendments[0]?.adopted).toBe(true);
    expect(snap.rules["freshness-hours"]).toBe("24");
  });

  it("round-trips a persisted state and rejects a tampered file", () => {
    const demo = runInstitutionalDemo({ seed: 4311 });
    const loaded = importInstitutionalState(demo.state);
    expect(loaded.kernel.verifyChain().ok).toBe(true);
    expect(loaded.ledger.balanceSheet().balanced).toBe(true);
    const tampered = {
      ...demo.state,
      events: withTamperedPayload(demo.state.events, 2, "board", "nope"),
    };
    expect(() => importInstitutionalState(tampered)).toThrow(/hash|Previous|contents/i);
  });
});

describe("ledger CLI", () => {
  it("runs demo, stress-test, and verify, and rejects unknown flags", () => {
    const demo = runCli(["ledger", "demo", "--json"]);
    expect(demo.code).toBe(0);
    const parsed = JSON.parse(demo.stdout) as { chain: { ok: boolean }; balanceSheet: { balanced: boolean } };
    expect(parsed.chain.ok).toBe(true);
    expect(parsed.balanceSheet.balanced).toBe(true);

    const stress = runCli(["ledger", "stress-test", "--seed", "4311", "--trials", "100", "--markdown"]);
    expect(stress.code).toBe(0);
    expect(stress.stdout).toMatch(/Insolvency rate/);
    expect(stress.stdout).toMatch(/illustrative/i);

    const dir = mkdtempSync(join(tmpdir(), "ceo-zero-ledger-"));
    const path = join(dir, "state.json");
    const written = runCli(["ledger", "demo", "--state-file", path]);
    expect(written.code).toBe(0);
    const verified = runCli(["ledger", "verify", "--state-file", path, "--json"]);
    expect(verified.code).toBe(0);
    expect(JSON.parse(verified.stdout).ok).toBe(true);

    const again = runCli(["ledger", "demo", "--state-file", path]);
    expect(again.code).toBe(0);
    expect(again.stdout).toMatch(/already verifies/);

    const raw = JSON.parse(readFileSync(path, "utf8")) as { events: { payload: Record<string, string> }[] };
    raw.events[0]!.payload.board = "tampered";
    writeFileSync(path, JSON.stringify(raw));
    const failed = runCli(["ledger", "verify", "--state-file", path]);
    expect(failed.code).toBe(1);

    expect(runCli(["ledger", "demo", "--nope", "1"]).code).toBe(1);
    expect(runCli(["ledger"]).code).toBe(1);
    expect(runCli(["ledger", "verify"]).code).toBe(1);
    expect(runCli(["ledger", "stress-test", "--trials", "0"]).code).toBe(1);
  });
});
