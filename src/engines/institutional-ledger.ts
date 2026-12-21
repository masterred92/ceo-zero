import { sha256Hex } from "./sha256";

export const BASIS_POINT_SCALE = 10_000n;
export const APPROVAL_FRESHNESS_MS = 24 * 60 * 60 * 1000;
export const GENESIS_HASH = "0".repeat(64);
export const DEFAULT_STRESS_SEED = 4311;
export const DEFAULT_STRESS_TRIALS = 100;

export const ROLES = ["proposer", "reviewer", "executor", "auditor", "board_member"] as const;
export type Role = (typeof ROLES)[number];

export type AccountClass = "asset" | "liability" | "equity" | "revenue" | "expense";
export type JsonScalar = string | number | boolean | null;

export class InstitutionalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InstitutionalError";
  }
}

export interface Account {
  id: string;
  name: string;
  class: AccountClass;
}

export interface JournalLine {
  accountId: string;
  debitCents: bigint;
  creditCents: bigint;
}

export interface JournalEntry {
  id: string;
  memo: string;
  postedAt: string;
  lines: JournalLine[];
}

export interface BalanceSheet {
  assetsCents: bigint;
  liabilitiesCents: bigint;
  equityCents: bigint;
  balanced: boolean;
}

export interface TrialBalance {
  debitCents: bigint;
  creditCents: bigint;
  balanced: boolean;
}

export interface SavingsSlice {
  id: string;
  label: string;
  basisPoints: bigint;
}

export interface NetSavingsInput {
  grossSavingsCents: bigint;
  replacementSoftwareCents: bigint;
  transitionCents: bigint;
  independentAuditCents: bigint;
  allocations: SavingsSlice[];
}

export interface NetSavingsAllocation {
  id: string;
  label: string;
  basisPoints: bigint;
  cents: bigint;
}

export interface NetSavingsResult {
  illustrative: true;
  grossSavingsCents: bigint;
  replacementSoftwareCents: bigint;
  transitionCents: bigint;
  independentAuditCents: bigint;
  deductionsCents: bigint;
  netSavingsCents: bigint;
  allocations: NetSavingsAllocation[];
  allocatedCents: bigint;
  conserved: true;
  notes: string[];
}

export interface LiquidityStressInput {
  label: string;
  illustrative: true;
  seed: number;
  trials?: number;
  months?: number;
  openingCashCents: bigint;
  monthlyInflowCents: bigint;
  monthlyFixedCents: bigint;
  minimumReserveCents: bigint;
  surplusDividendCents: bigint;
  maxShockBps?: bigint;
}

export interface LiquidityStressResult {
  label: string;
  illustrative: true;
  seed: number;
  trials: number;
  months: number;
  insolventTrials: number;
  insolvencyRate: number;
  minimumCashReserveCents: bigint;
  pausedDividendMonths: number;
  dividendMonths: number;
  surplusDividendPauseRate: number;
  notes: string[];
}

export interface ChainEvent {
  seq: number;
  timestamp: string;
  actorId: string;
  role: Role;
  type: string;
  payload: Record<string, JsonScalar>;
  prevHash: string;
  hash: string;
}

export interface ChainFailure {
  seq: number;
  kind: "hash_mismatch" | "prev_hash" | "sequence_gap";
  detail: string;
}

export interface ChainReport {
  ok: boolean;
  eventCount: number;
  failures: ChainFailure[];
}

export interface ActorView {
  id: string;
  board: boolean;
}

export interface ApprovalView {
  actorId: string;
  at: string;
  fresh: boolean;
}

export interface ChallengeView {
  id: string;
  actorId: string;
  reason: string;
  resolved: boolean;
}

export interface ProposalView {
  id: string;
  title: string;
  proposerId: string;
  openedAt: string;
  grossCents: string;
  softwareCents: string;
  transitionCents: string;
  auditCents: string;
  allocation: string;
  approvals: ApprovalView[];
  challenges: ChallengeView[];
  executedBy: string | null;
  executedAt: string | null;
  auditedBy: string | null;
  blockReason: string | null;
}

export interface AmendmentView {
  id: string;
  ruleKey: string;
  ruleValue: string;
  votes: string[];
  requiredVotes: number;
  adopted: boolean;
}

export interface KernelSnapshot {
  illustrative: true;
  eventCount: number;
  headHash: string;
  chain: ChainReport;
  actors: ActorView[];
  boardSize: number;
  requiredVotes: number;
  proposals: ProposalView[];
  amendments: AmendmentView[];
  rules: Record<string, string>;
  events: ChainEvent[];
}

export interface LedgerJson {
  accounts: Account[];
  entries: {
    id: string;
    memo: string;
    postedAt: string;
    lines: { accountId: string; debitCents: string; creditCents: string }[];
  }[];
}

export interface PersistedInstitutionalState {
  version: 1;
  illustrative: true;
  label: string;
  events: ChainEvent[];
  ledger: LedgerJson;
}

export const STANDARD_ACCOUNTS: Account[] = [
  { id: "cash", name: "Cash", class: "asset" },
  { id: "replacement-software", name: "Replacement software", class: "asset" },
  { id: "customer-rebate-payable", name: "Customer rebate payable", class: "liability" },
  { id: "worker-payout-payable", name: "Worker payout payable", class: "liability" },
  { id: "contributed-capital", name: "Contributed capital", class: "equity" },
  { id: "retained-earnings", name: "Retained earnings", class: "equity" },
  { id: "overhead-savings", name: "Overhead savings", class: "revenue" },
  { id: "transition-expense", name: "Transition cost", class: "expense" },
  { id: "audit-expense", name: "Independent audit", class: "expense" },
];

export const DEFAULT_ALLOCATIONS: SavingsSlice[] = [
  { id: "consumer-rebate", label: "Consumer rebate", basisPoints: 5500n },
  { id: "worker-payout", label: "Worker payout", basisPoints: 1500n },
  { id: "retained-investment", label: "Retained investment", basisPoints: 3000n },
];

export const ILLUSTRATIVE_LIQUIDITY: Omit<LiquidityStressInput, "seed" | "trials"> = {
  label: "Illustrative liquidity desk",
  illustrative: true,
  months: 12,
  openingCashCents: 12_000_000n,
  monthlyInflowCents: 10_000_000n,
  monthlyFixedCents: 9_000_000n,
  minimumReserveCents: 8_000_000n,
  surplusDividendCents: 2_000_000n,
  maxShockBps: 5_500n,
};

const ACCOUNT_CLASSES: AccountClass[] = ["asset", "liability", "equity", "revenue", "expense"];
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

function assertId(value: string, label: string): string {
  if (!ID_PATTERN.test(value)) {
    throw new InstitutionalError(`${label} must be 1 to 64 letters, numbers, hyphens, or underscores.`);
  }
  return value;
}

function assertText(value: string, label: string, max: number): string {
  const trimmed = value.trim();
  if (!trimmed) throw new InstitutionalError(`${label} is required.`);
  if (trimmed.length > max) throw new InstitutionalError(`${label} must be at most ${max} characters.`);
  return trimmed;
}

function assertCents(value: bigint, label: string): bigint {
  if (typeof value !== "bigint") throw new InstitutionalError(`${label} must be an integer number of cents.`);
  if (value < 0n) throw new InstitutionalError(`${label} cannot be negative.`);
  return value;
}

function assertNow(nowMs: number): number {
  if (!Number.isInteger(nowMs) || nowMs < 0 || !Number.isSafeInteger(nowMs)) {
    throw new InstitutionalError("Clock time must be a non-negative safe integer of milliseconds.");
  }
  return nowMs;
}

function iso(nowMs: number): string {
  return new Date(nowMs).toISOString();
}

function parseCents(value: string, label: string): bigint {
  if (!/^(0|[1-9][0-9]*)$/.test(value)) throw new InstitutionalError(`${label} must be a non-negative integer cent string.`);
  return BigInt(value);
}

export function formatCents(cents: bigint): string {
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  const dollars = absolute / 100n;
  const remainder = absolute % 100n;
  const grouped = dollars.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const body = `$${grouped}.${remainder.toString().padStart(2, "0")}`;
  return negative ? `-${body}` : body;
}

export function requiredBoardVotes(seated: number): number {
  if (!Number.isInteger(seated) || seated <= 0) {
    throw new InstitutionalError("A governance amendment needs at least one seated board member.");
  }
  return Math.ceil((seated * 2) / 3);
}

function cloneEntry(entry: JournalEntry): JournalEntry {
  return {
    id: entry.id,
    memo: entry.memo,
    postedAt: entry.postedAt,
    lines: entry.lines.map((line) => ({ ...line })),
  };
}

export class DoubleEntryLedger {
  private readonly accounts = new Map<string, Account>();
  private readonly entries: JournalEntry[] = [];

  openAccount(account: Account): void {
    assertId(account.id, "Account id");
    assertText(account.name, "Account name", 80);
    if (!ACCOUNT_CLASSES.includes(account.class)) throw new InstitutionalError(`Unknown account class: ${String(account.class)}`);
    if (this.accounts.has(account.id)) throw new InstitutionalError(`Account ${account.id} is already open.`);
    this.accounts.set(account.id, { id: account.id, name: account.name.trim(), class: account.class });
  }

  openStandardChart(): void {
    for (const account of STANDARD_ACCOUNTS) {
      if (!this.accounts.has(account.id)) this.openAccount(account);
    }
  }

  post(entry: JournalEntry): void {
    assertId(entry.id, "Entry id");
    const memo = assertText(entry.memo, "Memo", 200);
    if (!entry.postedAt || Number.isNaN(Date.parse(entry.postedAt))) {
      throw new InstitutionalError("Posted time must be an ISO timestamp.");
    }
    if (this.entries.some((item) => item.id === entry.id)) throw new InstitutionalError(`Entry ${entry.id} is already posted.`);
    if (entry.lines.length < 2) throw new InstitutionalError("A journal entry needs at least two lines.");

    let debit = 0n;
    let credit = 0n;
    for (const line of entry.lines) {
      if (!this.accounts.has(line.accountId)) throw new InstitutionalError(`Unknown account: ${line.accountId}`);
      assertCents(line.debitCents, "Debit");
      assertCents(line.creditCents, "Credit");
      const debitOn = line.debitCents > 0n;
      const creditOn = line.creditCents > 0n;
      if (debitOn === creditOn) throw new InstitutionalError("Each line must be a debit or a credit, not both and not neither.");
      debit += line.debitCents;
      credit += line.creditCents;
    }
    if (debit !== credit) throw new InstitutionalError("Journal entry is unbalanced: debits must equal credits.");
    if (debit === 0n) throw new InstitutionalError("Journal entry cannot be zero.");

    this.entries.push(cloneEntry({ ...entry, memo }));
    const sheet = this.balanceSheet();
    const trial = this.trialBalance();
    if (!sheet.balanced || !trial.balanced) {
      this.entries.pop();
      throw new InstitutionalError("Posting rejected: assets must equal liabilities plus equity.");
    }
  }

  balanceOf(accountId: string): bigint {
    const account = this.accounts.get(accountId);
    if (!account) throw new InstitutionalError(`Unknown account: ${accountId}`);
    let debit = 0n;
    let credit = 0n;
    for (const entry of this.entries) {
      for (const line of entry.lines) {
        if (line.accountId !== accountId) continue;
        debit += line.debitCents;
        credit += line.creditCents;
      }
    }
    return account.class === "asset" || account.class === "expense" ? debit - credit : credit - debit;
  }

  trialBalance(): TrialBalance {
    let debitCents = 0n;
    let creditCents = 0n;
    for (const entry of this.entries) {
      for (const line of entry.lines) {
        debitCents += line.debitCents;
        creditCents += line.creditCents;
      }
    }
    return { debitCents, creditCents, balanced: debitCents === creditCents };
  }

  balanceSheet(): BalanceSheet {
    let assetsCents = 0n;
    let liabilitiesCents = 0n;
    let equityCents = 0n;
    for (const account of this.accounts.values()) {
      const natural = this.balanceOf(account.id);
      if (account.class === "asset") assetsCents += natural;
      else if (account.class === "liability") liabilitiesCents += natural;
      else if (account.class === "equity" || account.class === "revenue") equityCents += natural;
      else equityCents -= natural;
    }
    return {
      assetsCents,
      liabilitiesCents,
      equityCents,
      balanced: assetsCents === liabilitiesCents + equityCents,
    };
  }

  listAccounts(): Account[] {
    return [...this.accounts.values()].map((account) => ({ ...account }));
  }

  listEntries(): JournalEntry[] {
    return this.entries.map(cloneEntry);
  }

  toJson(): LedgerJson {
    return {
      accounts: this.listAccounts(),
      entries: this.entries.map((entry) => ({
        id: entry.id,
        memo: entry.memo,
        postedAt: entry.postedAt,
        lines: entry.lines.map((line) => ({
          accountId: line.accountId,
          debitCents: line.debitCents.toString(),
          creditCents: line.creditCents.toString(),
        })),
      })),
    };
  }

  static fromJson(raw: LedgerJson): DoubleEntryLedger {
    const ledger = new DoubleEntryLedger();
    if (!raw || !Array.isArray(raw.accounts) || !Array.isArray(raw.entries)) {
      throw new InstitutionalError("Ledger state is missing accounts or entries.");
    }
    for (const account of raw.accounts) ledger.openAccount(account);
    for (const entry of raw.entries) {
      ledger.post({
        id: entry.id,
        memo: entry.memo,
        postedAt: entry.postedAt,
        lines: entry.lines.map((line) => ({
          accountId: line.accountId,
          debitCents: parseCents(line.debitCents, "Debit"),
          creditCents: parseCents(line.creditCents, "Credit"),
        })),
      });
    }
    const sheet = ledger.balanceSheet();
    if (!sheet.balanced) throw new InstitutionalError("Loaded ledger fails the balance-sheet invariant.");
    return ledger;
  }
}

export function distributeNetSavings(input: NetSavingsInput): NetSavingsResult {
  assertCents(input.grossSavingsCents, "Gross savings");
  assertCents(input.replacementSoftwareCents, "Replacement software");
  assertCents(input.transitionCents, "Transition cost");
  assertCents(input.independentAuditCents, "Independent audit");
  const deductionsCents = input.replacementSoftwareCents + input.transitionCents + input.independentAuditCents;
  if (deductionsCents > input.grossSavingsCents) {
    throw new InstitutionalError("Replacement software, transition, and independent audit costs exceed gross savings.");
  }
  const netSavingsCents = input.grossSavingsCents - deductionsCents;
  if (input.allocations.length === 0) throw new InstitutionalError("Net savings need at least one allocation.");

  let basisPoints = 0n;
  const seen = new Set<string>();
  for (const slice of input.allocations) {
    assertId(slice.id, "Allocation id");
    assertText(slice.label, "Allocation label", 80);
    if (seen.has(slice.id)) throw new InstitutionalError("Allocation ids must be unique.");
    seen.add(slice.id);
    if (typeof slice.basisPoints !== "bigint" || slice.basisPoints < 0n || slice.basisPoints > BASIS_POINT_SCALE) {
      throw new InstitutionalError("Allocation basis points must be an integer from 0 to 10000.");
    }
    basisPoints += slice.basisPoints;
  }
  if (basisPoints !== BASIS_POINT_SCALE) {
    throw new InstitutionalError("Allocation basis points must sum to 10000.");
  }

  const parts = input.allocations.map((slice, index) => {
    const product = netSavingsCents * slice.basisPoints;
    return {
      slice,
      index,
      base: product / BASIS_POINT_SCALE,
      remainder: product % BASIS_POINT_SCALE,
    };
  });
  let leftover = netSavingsCents;
  for (const part of parts) leftover -= part.base;
  const order = [...parts].sort((left, right) => {
    if (left.remainder === right.remainder) return left.index - right.index;
    return left.remainder > right.remainder ? -1 : 1;
  });
  const extra = new Map<number, bigint>();
  for (const part of order) {
    if (leftover === 0n) break;
    extra.set(part.index, 1n);
    leftover -= 1n;
  }
  if (leftover !== 0n) throw new InstitutionalError("Penny allocation failed to conserve net savings.");

  const allocations = parts.map((part) => ({
    id: part.slice.id,
    label: part.slice.label,
    basisPoints: part.slice.basisPoints,
    cents: part.base + (extra.get(part.index) ?? 0n),
  }));
  const allocatedCents = allocations.reduce((sum, row) => sum + row.cents, 0n);
  if (allocatedCents !== netSavingsCents) throw new InstitutionalError("Penny allocation failed to conserve net savings.");

  return {
    illustrative: true,
    grossSavingsCents: input.grossSavingsCents,
    replacementSoftwareCents: input.replacementSoftwareCents,
    transitionCents: input.transitionCents,
    independentAuditCents: input.independentAuditCents,
    deductionsCents,
    netSavingsCents,
    allocations,
    allocatedCents,
    conserved: true,
    notes: [
      "Replacement software, transition cost, and the independent audit are deducted before any split.",
      "The remainder is allocated in integer cents with basis points on a 10,000 scale.",
      "Every cent of net savings is assigned. None is created and none is dropped.",
      "Figures in a built-in desk are illustrative, not a real-company extract.",
    ],
  };
}

function payableFor(allocationId: string): "customer-rebate-payable" | "worker-payout-payable" | "retain" {
  if (allocationId === "consumer-rebate") return "customer-rebate-payable";
  if (allocationId === "worker-payout") return "worker-payout-payable";
  if (allocationId === "retained-investment") return "retain";
  throw new InstitutionalError(`Allocation ${allocationId} has no ledger mapping. Use consumer-rebate, worker-payout, or retained-investment.`);
}

export function postNetSavings(ledger: DoubleEntryLedger, distribution: NetSavingsResult, postedAt: string, entryId: string): void {
  ledger.openStandardChart();
  const recognitionLines: JournalLine[] = [];
  if (distribution.netSavingsCents > 0n) {
    recognitionLines.push({ accountId: "cash", debitCents: distribution.netSavingsCents, creditCents: 0n });
  }
  if (distribution.replacementSoftwareCents > 0n) {
    recognitionLines.push({ accountId: "replacement-software", debitCents: distribution.replacementSoftwareCents, creditCents: 0n });
  }
  if (distribution.transitionCents > 0n) {
    recognitionLines.push({ accountId: "transition-expense", debitCents: distribution.transitionCents, creditCents: 0n });
  }
  if (distribution.independentAuditCents > 0n) {
    recognitionLines.push({ accountId: "audit-expense", debitCents: distribution.independentAuditCents, creditCents: 0n });
  }
  recognitionLines.push({ accountId: "overhead-savings", debitCents: 0n, creditCents: distribution.grossSavingsCents });
  if (recognitionLines.length < 2) throw new InstitutionalError("Savings recognition needs a gross saving and at least one offsetting line.");
  ledger.post({
    id: `${entryId}-recognize`,
    memo: "Recognize gross savings after software, transition, and audit costs",
    postedAt,
    lines: recognitionLines,
  });

  let payout = 0n;
  const payoutLines: JournalLine[] = [];
  for (const allocation of distribution.allocations) {
    const target = payableFor(allocation.id);
    if (target === "retain" || allocation.cents === 0n) continue;
    payout += allocation.cents;
    payoutLines.push({ accountId: target, debitCents: 0n, creditCents: allocation.cents });
  }
  if (payout === 0n) return;
  ledger.post({
    id: `${entryId}-distribute`,
    memo: "Accrue consumer rebate and worker payout from net savings",
    postedAt,
    lines: [{ accountId: "retained-earnings", debitCents: payout, creditCents: 0n }, ...payoutLines],
  });
}

function assertSeed(seed: number): number {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new InstitutionalError("Seed must be an integer from 0 through 4294967295.");
  }
  return seed >>> 0;
}

function nextUint32(state: number): { state: number; value: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let mixed = Math.imul(next ^ (next >>> 15), 1 | next);
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
  return { state: next, value: (mixed ^ (mixed >>> 14)) >>> 0 };
}

export function runLiquidityStress(input: LiquidityStressInput): LiquidityStressResult {
  if (input.illustrative !== true) throw new InstitutionalError("Liquidity stress figures must be marked illustrative.");
  const seed = assertSeed(input.seed);
  const trials = input.trials ?? DEFAULT_STRESS_TRIALS;
  const months = input.months ?? 12;
  if (!Number.isInteger(trials) || trials < 1 || trials > 10_000) {
    throw new InstitutionalError("Trials must be an integer from 1 to 10000.");
  }
  if (!Number.isInteger(months) || months < 1 || months > 120) {
    throw new InstitutionalError("Months must be an integer from 1 to 120.");
  }
  assertCents(input.openingCashCents, "Opening cash");
  assertCents(input.monthlyInflowCents, "Monthly inflow");
  assertCents(input.monthlyFixedCents, "Monthly fixed cost");
  assertCents(input.minimumReserveCents, "Minimum reserve");
  assertCents(input.surplusDividendCents, "Surplus dividend");
  const maxShockBps = input.maxShockBps ?? 4_000n;
  assertCents(maxShockBps, "Maximum shock");
  if (maxShockBps > 10_000n) throw new InstitutionalError("Maximum shock cannot exceed 10000 basis points.");

  const span = Number(maxShockBps) * 2 + 1;
  let state = seed;
  let insolventTrials = 0;
  let pausedDividendMonths = 0;
  let minimumCash = input.openingCashCents;
  const dividendMonths = trials * months;

  for (let trial = 0; trial < trials; trial += 1) {
    let cash = input.openingCashCents;
    let insolvent = false;
    if (cash < minimumCash) minimumCash = cash;
    for (let month = 0; month < months; month += 1) {
      const draw = nextUint32(state);
      state = draw.state;
      const shock = BigInt(draw.value % span) - maxShockBps;
      const inflow = (input.monthlyInflowCents * (BASIS_POINT_SCALE + shock)) / BASIS_POINT_SCALE;
      cash = cash + inflow - input.monthlyFixedCents;
      if (cash < minimumCash) minimumCash = cash;
      if (input.surplusDividendCents > 0n) {
        if (cash - input.surplusDividendCents < input.minimumReserveCents) {
          pausedDividendMonths += 1;
        } else {
          cash -= input.surplusDividendCents;
        }
      }
      if (cash < minimumCash) minimumCash = cash;
      if (cash < 0n) insolvent = true;
    }
    if (insolvent) insolventTrials += 1;
  }

  return {
    label: input.label,
    illustrative: true,
    seed,
    trials,
    months,
    insolventTrials,
    insolvencyRate: insolventTrials / trials,
    minimumCashReserveCents: minimumCash,
    pausedDividendMonths,
    dividendMonths,
    surplusDividendPauseRate: dividendMonths === 0 ? 0 : pausedDividendMonths / dividendMonths,
    notes: [
      `${input.label} is an illustrative cash path, not a forecast for any named firm.`,
      `Seed ${seed} fixes the shock path. The same seed repeats the same insolvency count, cash trough, and pause count.`,
      "A surplus dividend pauses when paying it would take cash below the reserve. A paused month is not itself an insolvency.",
      "Insolvency means cash falls below zero in that trial.",
    ],
  };
}

function stablePayload(payload: Record<string, JsonScalar>): Record<string, JsonScalar> {
  const sorted: Record<string, JsonScalar> = {};
  for (const key of Object.keys(payload).sort()) {
    const value = payload[key];
    if (value === undefined) continue;
    if (typeof value === "number" && !Number.isSafeInteger(value)) {
      throw new InstitutionalError("Event payload numbers must be safe integers.");
    }
    sorted[key] = value;
  }
  return sorted;
}

function eventBody(event: Omit<ChainEvent, "hash">): string {
  return JSON.stringify({
    seq: event.seq,
    timestamp: event.timestamp,
    actorId: event.actorId,
    role: event.role,
    type: event.type,
    payload: stablePayload(event.payload),
    prevHash: event.prevHash,
  });
}

function cloneEvent(event: ChainEvent): ChainEvent {
  return { ...event, payload: { ...event.payload } };
}

export function verifyChain(events: readonly ChainEvent[]): ChainReport {
  const failures: ChainFailure[] = [];
  let previous = GENESIS_HASH;
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index]!;
    const expectedSeq = index + 1;
    if (event.seq !== expectedSeq) {
      failures.push({
        seq: event.seq,
        kind: "sequence_gap",
        detail: `Expected sequence ${expectedSeq} and found ${event.seq}.`,
      });
    }
    if (event.prevHash !== previous) {
      failures.push({
        seq: event.seq,
        kind: "prev_hash",
        detail: "Previous hash does not match the prior event.",
      });
    }
    let recomputed = "";
    try {
      recomputed = sha256Hex(eventBody(event));
    } catch {
      recomputed = "";
    }
    if (recomputed !== event.hash) {
      failures.push({
        seq: event.seq,
        kind: "hash_mismatch",
        detail: "Event hash does not match its contents.",
      });
    }
    previous = event.hash;
  }
  return { ok: failures.length === 0, eventCount: events.length, failures };
}

export function withTamperedPayload(events: readonly ChainEvent[], seq: number, key: string, value: string): ChainEvent[] {
  let found = false;
  const next = events.map((event) => {
    if (event.seq !== seq) return cloneEvent(event);
    found = true;
    return { ...cloneEvent(event), payload: { ...event.payload, [key]: value } };
  });
  if (!found) throw new InstitutionalError(`No event with sequence ${seq}.`);
  return next;
}

interface ActorRec {
  id: string;
  board: boolean;
}

interface ApprovalRec {
  actorId: string;
  atMs: number;
}

interface ChallengeRec {
  id: string;
  actorId: string;
  reason: string;
  resolved: boolean;
}

interface ProposalRec {
  id: string;
  title: string;
  proposerId: string;
  openedAtMs: number;
  grossCents: string;
  softwareCents: string;
  transitionCents: string;
  auditCents: string;
  allocation: string;
  approvals: ApprovalRec[];
  challenges: ChallengeRec[];
  executedBy: string | null;
  executedAtMs: number | null;
  auditedBy: string | null;
}

interface AmendmentRec {
  id: string;
  ruleKey: string;
  ruleValue: string;
  openerId: string;
  votes: string[];
  adopted: boolean;
}

interface ReducedState {
  actors: Map<string, ActorRec>;
  proposals: Map<string, ProposalRec>;
  amendments: Map<string, AmendmentRec>;
  rules: Map<string, string>;
}

function requireActor(state: ReducedState, actorId: string): ActorRec {
  const actor = state.actors.get(actorId);
  if (!actor) throw new InstitutionalError(`Actor ${actorId} is not registered.`);
  return actor;
}

function requireProposal(state: ReducedState, proposalId: string): ProposalRec {
  const proposal = state.proposals.get(proposalId);
  if (!proposal) throw new InstitutionalError(`Unknown proposal: ${proposalId}`);
  return proposal;
}

function openChallenge(proposal: ProposalRec): boolean {
  return proposal.challenges.some((challenge) => !challenge.resolved);
}

function payloadString(payload: Record<string, JsonScalar>, key: string): string {
  const value = payload[key];
  if (typeof value !== "string") throw new InstitutionalError(`Event payload is missing ${key}.`);
  return value;
}

function applyEvent(state: ReducedState, event: ChainEvent): void {
  const atMs = Date.parse(event.timestamp);
  if (Number.isNaN(atMs)) throw new InstitutionalError("Event timestamp is not a valid time.");
  const { actorId, role, type, payload } = event;

  if (type === "actor.registered") {
    if (state.actors.has(actorId)) throw new InstitutionalError(`Actor ${actorId} is already registered.`);
    const board = payload.board === "true";
    if (board !== (role === "board_member")) {
      throw new InstitutionalError("Board registration must use the board_member role.");
    }
    state.actors.set(actorId, { id: actorId, board });
    return;
  }

  requireActor(state, actorId);

  if (type === "proposal.opened") {
    if (role !== "proposer") throw new InstitutionalError("Opening a proposal requires the proposer role.");
    const proposalId = assertId(payloadString(payload, "proposalId"), "Proposal id");
    if (state.proposals.has(proposalId)) throw new InstitutionalError(`Proposal ${proposalId} already exists.`);
    state.proposals.set(proposalId, {
      id: proposalId,
      title: assertText(payloadString(payload, "title"), "Title", 120),
      proposerId: actorId,
      openedAtMs: atMs,
      grossCents: payloadString(payload, "grossCents"),
      softwareCents: payloadString(payload, "softwareCents"),
      transitionCents: payloadString(payload, "transitionCents"),
      auditCents: payloadString(payload, "auditCents"),
      allocation: payloadString(payload, "allocation"),
      approvals: [],
      challenges: [],
      executedBy: null,
      executedAtMs: null,
      auditedBy: null,
    });
    return;
  }

  if (type === "proposal.approved") {
    if (role !== "reviewer") throw new InstitutionalError("Approval requires the reviewer role.");
    const proposal = requireProposal(state, payloadString(payload, "proposalId"));
    if (actorId === proposal.proposerId) throw new InstitutionalError("The same actor cannot approve their own proposal.");
    if (proposal.executedBy) throw new InstitutionalError("An executed proposal cannot be approved.");
    if (openChallenge(proposal)) throw new InstitutionalError("Open challenges block new approvals until they are resolved.");
    const existing = proposal.approvals.find((approval) => approval.actorId === actorId);
    if (existing) existing.atMs = atMs;
    else proposal.approvals.push({ actorId, atMs });
    return;
  }

  if (type === "proposal.challenged") {
    const proposal = requireProposal(state, payloadString(payload, "proposalId"));
    if (proposal.executedBy) throw new InstitutionalError("An executed proposal cannot be challenged.");
    const challengeId = assertId(payloadString(payload, "challengeId"), "Challenge id");
    if (proposal.challenges.some((challenge) => challenge.id === challengeId)) {
      throw new InstitutionalError(`Challenge ${challengeId} already exists.`);
    }
    proposal.approvals = [];
    proposal.challenges.push({
      id: challengeId,
      actorId,
      reason: assertText(payloadString(payload, "reason"), "Challenge reason", 400),
      resolved: false,
    });
    return;
  }

  if (type === "proposal.challenge_resolved") {
    if (role !== "reviewer") throw new InstitutionalError("Resolving a challenge requires the reviewer role.");
    const proposal = requireProposal(state, payloadString(payload, "proposalId"));
    const challengeId = payloadString(payload, "challengeId");
    const challenge = proposal.challenges.find((item) => item.id === challengeId);
    if (!challenge) throw new InstitutionalError(`Unknown challenge: ${challengeId}`);
    if (challenge.resolved) throw new InstitutionalError("That challenge is already resolved.");
    if (actorId === challenge.actorId) throw new InstitutionalError("The challenger cannot resolve their own challenge.");
    challenge.resolved = true;
    return;
  }

  if (type === "proposal.executed") {
    if (role !== "executor") throw new InstitutionalError("Execution requires the executor role.");
    const proposal = requireProposal(state, payloadString(payload, "proposalId"));
    if (proposal.executedBy) throw new InstitutionalError("This proposal is already executed.");
    if (openChallenge(proposal)) throw new InstitutionalError("Open challenges block execution until they are resolved.");
    if (proposal.approvals.some((approval) => approval.actorId === actorId)) {
      throw new InstitutionalError("The same actor cannot execute their own approval.");
    }
    if (proposal.approvals.length === 0) throw new InstitutionalError("Execution needs a reviewer approval.");
    const fresh = proposal.approvals.filter((approval) => atMs >= approval.atMs && atMs - approval.atMs <= APPROVAL_FRESHNESS_MS);
    if (fresh.length === 0) throw new InstitutionalError("Expired approvals cannot authorize execution.");
    proposal.executedBy = actorId;
    proposal.executedAtMs = atMs;
    return;
  }

  if (type === "proposal.audited") {
    if (role !== "auditor") throw new InstitutionalError("Audit requires the auditor role.");
    const proposal = requireProposal(state, payloadString(payload, "proposalId"));
    if (!proposal.executedBy) throw new InstitutionalError("Audit requires an execution.");
    if (proposal.auditedBy) throw new InstitutionalError("This proposal is already audited.");
    if (actorId === proposal.executedBy) throw new InstitutionalError("The same actor cannot audit their own execution.");
    const opinion = payloadString(payload, "opinion");
    if (opinion !== "clean" && opinion !== "exception") throw new InstitutionalError("Audit opinion must be clean or exception.");
    proposal.auditedBy = actorId;
    return;
  }

  if (type === "amendment.opened") {
    const actor = requireActor(state, actorId);
    if (role !== "board_member" || !actor.board) {
      throw new InstitutionalError("Only a seated board member can open a governance amendment.");
    }
    const amendmentId = assertId(payloadString(payload, "amendmentId"), "Amendment id");
    if (state.amendments.has(amendmentId)) throw new InstitutionalError(`Amendment ${amendmentId} already exists.`);
    const ruleKey = payloadString(payload, "ruleKey");
    if (!/^[a-z0-9-]{1,40}$/.test(ruleKey)) throw new InstitutionalError("Rule key must be 1 to 40 lowercase letters, numbers, or hyphens.");
    state.amendments.set(amendmentId, {
      id: amendmentId,
      ruleKey,
      ruleValue: assertText(payloadString(payload, "ruleValue"), "Rule value", 120),
      openerId: actorId,
      votes: [],
      adopted: false,
    });
    return;
  }

  if (type === "amendment.voted") {
    const actor = requireActor(state, actorId);
    if (role !== "board_member" || !actor.board) {
      throw new InstitutionalError("Only a seated board member can vote on a governance amendment.");
    }
    const amendment = state.amendments.get(payloadString(payload, "amendmentId"));
    if (!amendment) throw new InstitutionalError(`Unknown amendment: ${payloadString(payload, "amendmentId")}`);
    if (amendment.adopted) throw new InstitutionalError("This amendment is already adopted.");
    if (amendment.votes.includes(actorId)) throw new InstitutionalError("This board member has already voted.");
    amendment.votes.push(actorId);
    const seated = [...state.actors.values()].filter((item) => item.board).length;
    if (amendment.votes.length >= requiredBoardVotes(seated)) {
      amendment.adopted = true;
      state.rules.set(amendment.ruleKey, amendment.ruleValue);
    }
    return;
  }

  throw new InstitutionalError(`Unknown event type: ${type}`);
}

function reduceEvents(events: readonly ChainEvent[]): ReducedState {
  const state: ReducedState = {
    actors: new Map(),
    proposals: new Map(),
    amendments: new Map(),
    rules: new Map(),
  };
  for (const event of events) applyEvent(state, event);
  return state;
}

function executionBlock(proposal: ProposalRec, actorId: string, nowMs: number): string | null {
  if (proposal.executedBy) return "This proposal is already executed.";
  if (openChallenge(proposal)) return "Open challenges block execution until they are resolved.";
  if (proposal.approvals.some((approval) => approval.actorId === actorId)) {
    return "The same actor cannot execute their own approval.";
  }
  if (proposal.approvals.length === 0) return "Execution needs a reviewer approval.";
  const fresh = proposal.approvals.filter((approval) => nowMs >= approval.atMs && nowMs - approval.atMs <= APPROVAL_FRESHNESS_MS);
  if (fresh.length === 0) return "Expired approvals cannot authorize execution.";
  return null;
}

export class InstitutionalKernel {
  private events: ChainEvent[] = [];
  private reduced: ReducedState = reduceEvents([]);

  registerActor(actorId: string, role: Role, nowMs: number): ChainEvent {
    assertId(actorId, "Actor id");
    if (!ROLES.includes(role)) throw new InstitutionalError(`Unknown role: ${String(role)}`);
    return this.commit(actorId, role, "actor.registered", { board: role === "board_member" ? "true" : "false" }, nowMs);
  }

  openProposal(
    actorId: string,
    nowMs: number,
    input: {
      proposalId: string;
      title: string;
      grossCents: bigint;
      softwareCents: bigint;
      transitionCents: bigint;
      auditCents: bigint;
      allocation: string;
    },
  ): ChainEvent {
    assertCents(input.grossCents, "Gross savings");
    assertCents(input.softwareCents, "Replacement software");
    assertCents(input.transitionCents, "Transition cost");
    assertCents(input.auditCents, "Independent audit");
    return this.commit(
      assertId(actorId, "Actor id"),
      "proposer",
      "proposal.opened",
      {
        proposalId: input.proposalId,
        title: input.title,
        grossCents: input.grossCents.toString(),
        softwareCents: input.softwareCents.toString(),
        transitionCents: input.transitionCents.toString(),
        auditCents: input.auditCents.toString(),
        allocation: assertText(input.allocation, "Allocation", 200),
      },
      nowMs,
    );
  }

  approve(actorId: string, proposalId: string, nowMs: number): ChainEvent {
    return this.commit(assertId(actorId, "Actor id"), "reviewer", "proposal.approved", { proposalId }, nowMs);
  }

  challenge(actorId: string, proposalId: string, reason: string, nowMs: number, role: Role = "reviewer"): ChainEvent {
    const challengeId = `c-${this.events.length + 1}`;
    return this.commit(
      assertId(actorId, "Actor id"),
      role,
      "proposal.challenged",
      { proposalId, challengeId, reason },
      nowMs,
    );
  }

  resolveChallenge(actorId: string, proposalId: string, challengeId: string, nowMs: number): ChainEvent {
    return this.commit(
      assertId(actorId, "Actor id"),
      "reviewer",
      "proposal.challenge_resolved",
      { proposalId, challengeId },
      nowMs,
    );
  }

  execute(actorId: string, proposalId: string, nowMs: number): ChainEvent {
    return this.commit(assertId(actorId, "Actor id"), "executor", "proposal.executed", { proposalId }, nowMs);
  }

  audit(actorId: string, proposalId: string, nowMs: number, opinion: "clean" | "exception" = "clean"): ChainEvent {
    return this.commit(assertId(actorId, "Actor id"), "auditor", "proposal.audited", { proposalId, opinion }, nowMs);
  }

  openAmendment(actorId: string, nowMs: number, amendmentId: string, ruleKey: string, ruleValue: string): ChainEvent {
    return this.commit(
      assertId(actorId, "Actor id"),
      "board_member",
      "amendment.opened",
      { amendmentId, ruleKey, ruleValue },
      nowMs,
    );
  }

  voteAmendment(actorId: string, amendmentId: string, nowMs: number): ChainEvent {
    return this.commit(assertId(actorId, "Actor id"), "board_member", "amendment.voted", { amendmentId }, nowMs);
  }

  verifyChain(): ChainReport {
    return verifyChain(this.events);
  }

  listEvents(): ChainEvent[] {
    return this.events.map(cloneEvent);
  }

  snapshot(nowMs: number): KernelSnapshot {
    assertNow(nowMs);
    const boardSize = [...this.reduced.actors.values()].filter((actor) => actor.board).length;
    return {
      illustrative: true,
      eventCount: this.events.length,
      headHash: this.events.at(-1)?.hash ?? GENESIS_HASH,
      chain: this.verifyChain(),
      actors: [...this.reduced.actors.values()].map((actor) => ({ ...actor })),
      boardSize,
      requiredVotes: boardSize === 0 ? 0 : requiredBoardVotes(boardSize),
      proposals: [...this.reduced.proposals.values()].map((proposal) => ({
        id: proposal.id,
        title: proposal.title,
        proposerId: proposal.proposerId,
        openedAt: iso(proposal.openedAtMs),
        grossCents: proposal.grossCents,
        softwareCents: proposal.softwareCents,
        transitionCents: proposal.transitionCents,
        auditCents: proposal.auditCents,
        allocation: proposal.allocation,
        approvals: proposal.approvals.map((approval) => ({
          actorId: approval.actorId,
          at: iso(approval.atMs),
          fresh: nowMs >= approval.atMs && nowMs - approval.atMs <= APPROVAL_FRESHNESS_MS,
        })),
        challenges: proposal.challenges.map((challenge) => ({ ...challenge })),
        executedBy: proposal.executedBy,
        executedAt: proposal.executedAtMs === null ? null : iso(proposal.executedAtMs),
        auditedBy: proposal.auditedBy,
        blockReason: proposal.executedBy ? null : executionBlock(proposal, "", nowMs),
      })),
      amendments: [...this.reduced.amendments.values()].map((amendment) => ({
        id: amendment.id,
        ruleKey: amendment.ruleKey,
        ruleValue: amendment.ruleValue,
        votes: [...amendment.votes],
        requiredVotes: boardSize === 0 ? 0 : requiredBoardVotes(boardSize),
        adopted: amendment.adopted,
      })),
      rules: Object.fromEntries(this.reduced.rules),
      events: this.listEvents(),
    };
  }

  static fromEvents(events: readonly ChainEvent[]): InstitutionalKernel {
    const report = verifyChain(events);
    if (!report.ok) throw new InstitutionalError(report.failures[0]?.detail ?? "Chain verification failed.");
    const reduced = reduceEvents(events);
    const kernel = new InstitutionalKernel();
    kernel.events = events.map(cloneEvent);
    kernel.reduced = reduced;
    return kernel;
  }

  private commit(actorId: string, role: Role, type: string, payload: Record<string, JsonScalar>, nowMs: number): ChainEvent {
    assertNow(nowMs);
    if (!ROLES.includes(role)) throw new InstitutionalError(`Unknown role: ${String(role)}`);
    const last = this.events.at(-1);
    if (last && nowMs < Date.parse(last.timestamp)) throw new InstitutionalError("The clock cannot move backward.");
    const unsigned: Omit<ChainEvent, "hash"> = {
      seq: this.events.length + 1,
      timestamp: iso(nowMs),
      actorId,
      role,
      type,
      payload: stablePayload(payload),
      prevHash: last?.hash ?? GENESIS_HASH,
    };
    const event: ChainEvent = { ...unsigned, hash: sha256Hex(eventBody(unsigned)) };
    this.events.push(event);
    try {
      this.reduced = reduceEvents(this.events);
    } catch (error) {
      this.events.pop();
      throw error;
    }
    return event;
  }
}

export const DEMO_EPOCH_MS = Date.UTC(2026, 0, 15, 15, 0, 0);

export interface InstitutionalDemo {
  illustrative: true;
  label: string;
  state: PersistedInstitutionalState;
  chain: ChainReport;
  tamper: ChainReport;
  balanceSheet: {
    assetsCents: string;
    liabilitiesCents: string;
    equityCents: string;
    balanced: boolean;
  };
  distribution: {
    grossSavingsCents: string;
    deductionsCents: string;
    netSavingsCents: string;
    allocatedCents: string;
    conserved: boolean;
    allocations: { id: string; cents: string; basisPoints: string }[];
  };
  stress: {
    seed: number;
    trials: number;
    months: number;
    insolventTrials: number;
    insolvencyRate: number;
    minimumCashReserveCents: string;
    pausedDividendMonths: number;
    surplusDividendPauseRate: number;
  };
  notes: string[];
}

export function exportInstitutionalState(kernel: InstitutionalKernel, ledger: DoubleEntryLedger, label: string): PersistedInstitutionalState {
  return {
    version: 1,
    illustrative: true,
    label,
    events: kernel.listEvents(),
    ledger: ledger.toJson(),
  };
}

export function importInstitutionalState(raw: unknown): { kernel: InstitutionalKernel; ledger: DoubleEntryLedger; state: PersistedInstitutionalState } {
  if (!raw || typeof raw !== "object") throw new InstitutionalError("State file is not an object.");
  const state = raw as Partial<PersistedInstitutionalState>;
  if (state.version !== 1) throw new InstitutionalError("State file version must be 1.");
  if (state.illustrative !== true) throw new InstitutionalError("State file must be marked illustrative.");
  if (!Array.isArray(state.events) || !state.ledger) throw new InstitutionalError("State file is missing the event log or the ledger.");
  const kernel = InstitutionalKernel.fromEvents(state.events);
  const ledger = DoubleEntryLedger.fromJson(state.ledger);
  return {
    kernel,
    ledger,
    state: {
      version: 1,
      illustrative: true,
      label: typeof state.label === "string" ? state.label : "Illustrative institutional desk",
      events: kernel.listEvents(),
      ledger: ledger.toJson(),
    },
  };
}

export function runInstitutionalDemo(options?: { seed?: number; nowMs?: number }): InstitutionalDemo {
  const now = options?.nowMs ?? DEMO_EPOCH_MS;
  const seed = options?.seed ?? DEFAULT_STRESS_SEED;
  const kernel = new InstitutionalKernel();
  kernel.registerActor("proposer-1", "proposer", now);
  kernel.registerActor("reviewer-1", "reviewer", now);
  kernel.registerActor("executor-1", "executor", now);
  kernel.registerActor("auditor-1", "auditor", now);
  kernel.registerActor("board-1", "board_member", now);
  kernel.registerActor("board-2", "board_member", now);
  kernel.registerActor("board-3", "board_member", now);

  const gross = 25_000_000n;
  const software = 1_200_000n;
  const transition = 800_000n;
  const audit = 500_000n;
  kernel.openProposal("proposer-1", now, {
    proposalId: "savings-1",
    title: "Illustrative executive-overhead savings allocation",
    grossCents: gross,
    softwareCents: software,
    transitionCents: transition,
    auditCents: audit,
    allocation: "consumer-rebate:5500,worker-payout:1500,retained-investment:3000",
  });
  kernel.approve("reviewer-1", "savings-1", now + 60_000);
  kernel.execute("executor-1", "savings-1", now + 120_000);
  kernel.audit("auditor-1", "savings-1", now + 180_000, "clean");
  kernel.openAmendment("board-1", now + 240_000, "amend-1", "freshness-hours", "24");
  kernel.voteAmendment("board-1", "amend-1", now + 300_000);
  kernel.voteAmendment("board-2", "amend-1", now + 360_000);

  const distribution = distributeNetSavings({
    grossSavingsCents: gross,
    replacementSoftwareCents: software,
    transitionCents: transition,
    independentAuditCents: audit,
    allocations: DEFAULT_ALLOCATIONS,
  });

  const ledger = new DoubleEntryLedger();
  ledger.openStandardChart();
  ledger.post({
    id: "open-1",
    memo: "Illustrative opening cash",
    postedAt: iso(now),
    lines: [
      { accountId: "cash", debitCents: 50_000_000n, creditCents: 0n },
      { accountId: "contributed-capital", debitCents: 0n, creditCents: 50_000_000n },
    ],
  });
  postNetSavings(ledger, distribution, iso(now + 120_000), "save-1");

  const stress = runLiquidityStress({ ...ILLUSTRATIVE_LIQUIDITY, seed, trials: DEFAULT_STRESS_TRIALS });
  const chain = kernel.verifyChain();
  const tampered = withTamperedPayload(kernel.listEvents(), 1, "board", "tampered");
  const tamper = verifyChain(tampered);
  const sheet = ledger.balanceSheet();
  if (!chain.ok) throw new InstitutionalError("Demo chain failed verification.");
  if (tamper.ok) throw new InstitutionalError("Demo tamper check failed to catch a mutated event.");
  if (!sheet.balanced) throw new InstitutionalError("Demo ledger failed the balance-sheet invariant.");

  return {
    illustrative: true,
    label: "Illustrative institutional desk",
    state: exportInstitutionalState(kernel, ledger, "Illustrative institutional desk"),
    chain,
    tamper,
    balanceSheet: {
      assetsCents: sheet.assetsCents.toString(),
      liabilitiesCents: sheet.liabilitiesCents.toString(),
      equityCents: sheet.equityCents.toString(),
      balanced: sheet.balanced,
    },
    distribution: {
      grossSavingsCents: distribution.grossSavingsCents.toString(),
      deductionsCents: distribution.deductionsCents.toString(),
      netSavingsCents: distribution.netSavingsCents.toString(),
      allocatedCents: distribution.allocatedCents.toString(),
      conserved: distribution.conserved,
      allocations: distribution.allocations.map((row) => ({
        id: row.id,
        cents: row.cents.toString(),
        basisPoints: row.basisPoints.toString(),
      })),
    },
    stress: {
      seed: stress.seed,
      trials: stress.trials,
      months: stress.months,
      insolventTrials: stress.insolventTrials,
      insolvencyRate: stress.insolvencyRate,
      minimumCashReserveCents: stress.minimumCashReserveCents.toString(),
      pausedDividendMonths: stress.pausedDividendMonths,
      surplusDividendPauseRate: stress.surplusDividendPauseRate,
    },
    notes: [
      "Illustrative institutional desk. Not a real company, filing, or audit opinion.",
      "The event log is append-only and hash-chained. A mutated copy fails verifyChain.",
      "Assets equal liabilities plus equity after the opening entry and the savings distribution.",
      ...distribution.notes,
      ...stress.notes,
    ],
  };
}
