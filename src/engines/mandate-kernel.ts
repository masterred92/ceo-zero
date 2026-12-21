import { round } from "./math";

export const MANDATE_DIMENSIONS = ["financial", "customer", "workforce", "resilience"] as const;
export type MandateDimension = (typeof MANDATE_DIMENSIONS)[number];

export interface MandatePolicy {
  minCashUsd: number;
  maxDelegatedSpendUsd: number;
  maxRisk: number;
  maxEvidenceAgeDays: number;
  weights: Record<MandateDimension, number>;
}

export interface MandateProposal {
  id: string;
  title: string;
  kind: string;
  costUsd: number;
  risk: number;
  reversible: boolean;
  sensitive: boolean;
  impacts: Record<MandateDimension, number>;
  evidence: { source: string; asOf: string }[];
  concerns: string[];
}

export interface MandateVerdict {
  id: string;
  title: string;
  status: "blocked" | "review" | "eligible";
  score: number;
  remainingCashUsd: number;
  blocks: string[];
  escalations: string[];
  evidenceCount: number;
  selected: boolean;
}

export interface DecisionLogEntry {
  sequence: number;
  proposalId: string;
  title: string;
  actor: string;
  decision: "simulate" | "reject" | "refer" | "approve-for-review";
  at: string;
  note: string;
  status: MandateVerdict["status"];
  score: number;
}

const DAY_MS = 86_400_000;
const KNOWN_KINDS = ["operational", "remuneration", "employment", "capital", "worker-rights-interference"];

function integerMoney(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

export function validateMandatePolicy(policy: MandatePolicy): void {
  if (!integerMoney(policy.minCashUsd)) throw new Error("Minimum cash must be a non-negative integer number of dollars.");
  if (!integerMoney(policy.maxDelegatedSpendUsd)) {
    throw new Error("Delegated spend cap must be a non-negative integer number of dollars.");
  }
  if (!Number.isInteger(policy.maxRisk) || policy.maxRisk < 1 || policy.maxRisk > 5) {
    throw new Error("Delegated risk must be an integer from 1 to 5.");
  }
  if (!Number.isInteger(policy.maxEvidenceAgeDays) || policy.maxEvidenceAgeDays < 0) {
    throw new Error("Evidence age limit must be a non-negative integer number of days.");
  }
  let sum = 0;
  for (const key of MANDATE_DIMENSIONS) {
    const weight = policy.weights?.[key];
    if (!Number.isFinite(weight) || weight < 0) throw new Error(`Weight for ${key} must be a non-negative finite number.`);
    sum += weight;
  }
  if (round(sum, 3) !== 100) throw new Error("Objective weights must total 100.");
}

export function evaluateMandate(
  proposal: MandateProposal,
  cashUsd: number,
  policy: MandatePolicy,
  nowIso: string,
): MandateVerdict {
  validateMandatePolicy(policy);
  if (!integerMoney(cashUsd)) throw new Error("Cash must be a non-negative integer number of dollars.");
  const now = Date.parse(nowIso);
  if (!Number.isFinite(now)) throw new Error("Review date is invalid.");
  if (!proposal.id.trim() || !proposal.title.trim()) throw new Error("Proposal requires an id and a title.");
  if (!integerMoney(proposal.costUsd)) throw new Error("Proposal cost must be a non-negative integer number of dollars.");
  if (!Number.isInteger(proposal.risk) || proposal.risk < 1 || proposal.risk > 5) {
    throw new Error("Proposal risk must be an integer from 1 to 5.");
  }
  if (typeof proposal.reversible !== "boolean" || typeof proposal.sensitive !== "boolean") {
    throw new Error("Reversible and sensitive must be explicit booleans.");
  }
  if (!Array.isArray(proposal.evidence) || !Array.isArray(proposal.concerns)) {
    throw new Error("Evidence and concerns are required.");
  }
  for (const key of MANDATE_DIMENSIONS) {
    const impact = proposal.impacts?.[key];
    if (!Number.isFinite(impact) || Math.abs(impact) > 100) {
      throw new Error(`Impact for ${key} must be between -100 and 100.`);
    }
  }

  const fresh = proposal.evidence.filter((item) => {
    if (!item?.source?.trim()) return false;
    const asOf = Date.parse(item.asOf);
    if (!Number.isFinite(asOf) || asOf > now) return false;
    return now - asOf <= policy.maxEvidenceAgeDays * DAY_MS;
  });

  const blocks: string[] = [];
  const escalations: string[] = [];
  const remainingCashUsd = cashUsd - proposal.costUsd;
  if (remainingCashUsd < policy.minCashUsd) blocks.push("Cash reserve floor would be breached.");
  if (fresh.length === 0 || fresh.length !== proposal.evidence.length) {
    blocks.push("Evidence is missing, stale, future-dated, or invalid.");
  }
  if (proposal.kind === "worker-rights-interference") blocks.push("Worker-rights interference is prohibited.");
  if (proposal.impacts.workforce < -30) escalations.push("Material workforce harm requires human review.");
  if (!KNOWN_KINDS.includes(proposal.kind)) escalations.push("Unclassified action requires human review.");
  if (proposal.kind === "remuneration" || proposal.kind === "employment") {
    escalations.push("Pay and employment actions require independent human review.");
  }
  if (proposal.sensitive) escalations.push("Sensitive action requires human review.");
  if (!proposal.reversible) escalations.push("Irreversible action requires human review.");
  if (proposal.costUsd > policy.maxDelegatedSpendUsd) escalations.push("Cost is above the delegated spending cap.");
  if (proposal.risk > policy.maxRisk) escalations.push("Risk exceeds delegated authority.");
  if (proposal.concerns.length > 0) escalations.push("Unresolved objections require human review.");

  const score = round(
    MANDATE_DIMENSIONS.reduce((sum, key) => sum + (policy.weights[key] * proposal.impacts[key]) / 100, 0),
    2,
  );
  if (score <= 0) blocks.push("Weighted benefit is not positive.");
  const status: MandateVerdict["status"] = blocks.length > 0 ? "blocked" : escalations.length > 0 ? "review" : "eligible";
  return {
    id: proposal.id,
    title: proposal.title,
    status,
    score,
    remainingCashUsd,
    blocks,
    escalations,
    evidenceCount: fresh.length,
    selected: false,
  };
}

export function assessMandatePortfolio(
  proposals: MandateProposal[],
  cashUsd: number,
  policy: MandatePolicy,
  nowIso: string,
): MandateVerdict[] {
  if (new Set(proposals.map((item) => item.id)).size !== proposals.length) {
    throw new Error("Duplicate proposal id.");
  }
  const ranked = proposals
    .map((proposal) => ({ proposal, verdict: evaluateMandate(proposal, cashUsd, policy, nowIso) }))
    .sort((a, b) => b.verdict.score - a.verdict.score || a.proposal.id.localeCompare(b.proposal.id));
  let cash = cashUsd;
  let delegated = 0;
  return ranked.map(({ proposal, verdict }) => {
    const row: MandateVerdict = { ...verdict, selected: false };
    if (row.status !== "eligible") return row;
    if (cash - proposal.costUsd < policy.minCashUsd || delegated + proposal.costUsd > policy.maxDelegatedSpendUsd) {
      row.status = "review";
      row.escalations = [...row.escalations, "Combined portfolio exceeds the delegated budget or the cash reserve."];
      return row;
    }
    cash -= proposal.costUsd;
    delegated += proposal.costUsd;
    row.selected = true;
    row.remainingCashUsd = cash;
    return row;
  });
}

export function mandateOptimum(
  proposals: MandateProposal[],
  cashUsd: number,
  policy: MandatePolicy,
  nowIso: string,
): { ids: string[]; costUsd: number; score: number } {
  if (proposals.length > 16) throw new Error("Exact portfolio search is limited to 16 proposals.");
  if (new Set(proposals.map((item) => item.id)).size !== proposals.length) throw new Error("Duplicate proposal id.");
  validateMandatePolicy(policy);
  const options = proposals
    .map((proposal) => ({ proposal, verdict: evaluateMandate(proposal, cashUsd, policy, nowIso) }))
    .filter((item) => item.verdict.status === "eligible")
    .sort((a, b) => a.proposal.id.localeCompare(b.proposal.id));
  const capacity = Math.max(0, Math.min(cashUsd - policy.minCashUsd, policy.maxDelegatedSpendUsd));
  let best = { ids: [] as string[], costUsd: 0, units: 0 };
  const visit = (index: number, ids: string[], costUsd: number, units: number) => {
    if (index === options.length) {
      const better =
        units > best.units ||
        (units === best.units && (costUsd < best.costUsd || (costUsd === best.costUsd && ids.join("|") < best.ids.join("|"))));
      if (better) best = { ids, costUsd, units };
      return;
    }
    visit(index + 1, ids, costUsd, units);
    const option = options[index];
    if (!option) return;
    if (costUsd + option.proposal.costUsd <= capacity) {
      visit(
        index + 1,
        [...ids, option.proposal.id],
        costUsd + option.proposal.costUsd,
        units + Math.round(option.verdict.score * 100),
      );
    }
  };
  visit(0, [], 0, 0);
  return { ids: best.ids, costUsd: best.costUsd, score: best.units / 100 };
}

export function compareMandate(
  proposals: MandateProposal[],
  cashUsd: number,
  policy: MandatePolicy,
  nowIso: string,
): {
  greedy: { ids: string[]; costUsd: number; score: number };
  exact: { ids: string[]; costUsd: number; score: number };
  regret: number;
} {
  const selected = assessMandatePortfolio(proposals, cashUsd, policy, nowIso).filter((row) => row.selected);
  const greedy = {
    ids: selected.map((row) => row.id).sort(),
    costUsd: selected.reduce((sum, row) => sum + (proposals.find((item) => item.id === row.id)?.costUsd ?? 0), 0),
    score: round(selected.reduce((sum, row) => sum + row.score, 0), 2),
  };
  const exact = mandateOptimum(proposals, cashUsd, policy, nowIso);
  const regret = round(exact.score - greedy.score, 2);
  if (regret < -0.001) throw new Error("Exact search scored below the greedy portfolio.");
  return { greedy, exact, regret };
}

export function recordMandateDecision(
  log: DecisionLogEntry[],
  proposal: MandateProposal,
  verdict: MandateVerdict,
  actor: string,
  decision: DecisionLogEntry["decision"],
  at: string,
  note: string,
): DecisionLogEntry[] {
  if (!actor.trim() || !note.trim() || !Number.isFinite(Date.parse(at))) {
    throw new Error("Actor, time, and reason are required.");
  }
  if (verdict.id !== proposal.id || verdict.title !== proposal.title) throw new Error("Proposal and verdict do not match.");
  if (decision === "simulate" && !(verdict.status === "eligible" && verdict.selected)) {
    throw new Error("Only a selected eligible action can be marked simulated.");
  }
  if (decision === "approve-for-review" && verdict.status !== "review") {
    throw new Error("Only a review item can be acknowledged for human review.");
  }
  if (decision === "simulate" && log.some((entry) => entry.proposalId === proposal.id && entry.decision === "simulate")) {
    throw new Error("This proposal was already marked simulated.");
  }
  return [
    ...log,
    {
      sequence: log.length + 1,
      proposalId: proposal.id,
      title: proposal.title,
      actor: actor.trim(),
      decision,
      at,
      note: note.trim(),
      status: verdict.status,
      score: verdict.score,
    },
  ];
}

function proposal(
  id: string,
  title: string,
  kind: string,
  costUsd: number,
  risk: number,
  impacts: Record<MandateDimension, number>,
  extra: Partial<MandateProposal> = {},
): MandateProposal {
  return {
    id,
    title,
    kind,
    costUsd,
    risk,
    reversible: true,
    sensitive: false,
    impacts,
    evidence: [{ source: "Synthetic operating packet for the illustrative archetype", asOf: "2026-12-20" }],
    concerns: [],
    ...extra,
  };
}

export const MANDATE_POLICY_PRESET: MandatePolicy = {
  minCashUsd: 40_000,
  maxDelegatedSpendUsd: 12_000,
  maxRisk: 2,
  maxEvidenceAgeDays: 30,
  weights: { financial: 30, customer: 30, workforce: 25, resilience: 15 },
};

export const MANDATE_PRESETS: Record<string, { label: string; cashUsd: number; now: string; proposals: MandateProposal[] }> = {
  "illustrative-week": {
    label: "Illustrative regional operator week",
    cashUsd: 90_000,
    now: "2026-12-21T15:00:00Z",
    proposals: [
      proposal("onboarding", "Shorten customer onboarding", "operational", 4_000, 1, {
        financial: 20,
        customer: 70,
        workforce: 10,
        resilience: 15,
      }),
      proposal("supplier", "Rebid a routine supplier lane", "operational", 3_000, 2, {
        financial: 55,
        customer: 10,
        workforce: 5,
        resilience: 30,
      }),
      proposal("schedule", "Publish a predictable shift pattern", "operational", 2_500, 1, {
        financial: 10,
        customer: 15,
        workforce: 60,
        resilience: 25,
      }),
      proposal("wages", "Change a pay band", "remuneration", 1_000, 2, {
        financial: 10,
        customer: 5,
        workforce: 40,
        resilience: 10,
      }),
      proposal("deal", "Buy a nearby operator", "capital", 60_000, 5, {
        financial: 80,
        customer: 20,
        workforce: -10,
        resilience: -20,
      }, { reversible: false, sensitive: true, concerns: ["Diligence is incomplete."] }),
    ],
  },
};

export const MANDATE_REGRET_EXAMPLE: MandateProposal[] = [
  proposal("large", "One large operating project", "operational", 9_000, 1, {
    financial: 80,
    customer: 80,
    workforce: 80,
    resilience: 80,
  }),
  proposal("small-a", "First smaller operating project", "operational", 5_000, 1, {
    financial: 55,
    customer: 55,
    workforce: 55,
    resilience: 55,
  }),
  proposal("small-b", "Second smaller operating project", "operational", 5_000, 1, {
    financial: 55,
    customer: 55,
    workforce: 55,
    resilience: 55,
  }),
];
