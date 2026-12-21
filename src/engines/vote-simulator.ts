import { round } from "./math";

export interface VoteInput {
  label: string;
  illustrative: boolean;
  insiderEconomicPct: number;
  institutionalEconomicPct: number;
  retailEconomicPct: number;
  insiderTurnout: number;
  institutionalTurnout: number;
  retailTurnout: number;
  insiderSupport: number;
  institutionalSupport: number;
  retailSupport: number;
  insiderVotesPerShare: number;
  proposalThreshold: number;
  boardClasses: number;
}

export interface VoteResult {
  label: string;
  illustrative: boolean;
  votesFor: number;
  votesCast: number;
  supportPct: number;
  proposalPasses: boolean;
  insiderVoteSharePct: number;
  insiderControlsElection: boolean;
  institutionalSupportNeeded: number | null;
  seatsUpForElection: number;
  yearsToRefreshBoard: number;
  notes: string[];
}

function unit(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw new Error(`${label} must be between 0 and 1.`);
  return value;
}

export function simulateVote(input: VoteInput): VoteResult {
  const insiderEconomicPct = unit(input.insiderEconomicPct, "Insider economic ownership");
  const institutionalEconomicPct = unit(input.institutionalEconomicPct, "Institutional economic ownership");
  const retailEconomicPct = unit(input.retailEconomicPct, "Retail economic ownership");
  const ownership = insiderEconomicPct + institutionalEconomicPct + retailEconomicPct;
  if (Math.abs(ownership - 1) > 0.001) throw new Error("Insider, institutional, and retail ownership must sum to 100%.");
  const insiderTurnout = unit(input.insiderTurnout, "Insider turnout");
  const institutionalTurnout = unit(input.institutionalTurnout, "Institutional turnout");
  const retailTurnout = unit(input.retailTurnout, "Retail turnout");
  const insiderSupport = unit(input.insiderSupport, "Insider support");
  const institutionalSupport = unit(input.institutionalSupport, "Institutional support");
  const retailSupport = unit(input.retailSupport, "Retail support");
  if (!Number.isFinite(input.insiderVotesPerShare) || input.insiderVotesPerShare < 1) {
    throw new Error("Insider votes per share must be at least 1.");
  }
  if (!Number.isFinite(input.proposalThreshold) || input.proposalThreshold <= 0 || input.proposalThreshold > 1) {
    throw new Error("Proposal threshold must be between 0 and 100%, excluding zero.");
  }
  if (!Number.isInteger(input.boardClasses) || input.boardClasses < 1 || input.boardClasses > 5) {
    throw new Error("Board classes must be an integer from 1 to 5.");
  }

  const insiderVotes = insiderEconomicPct * insiderTurnout * input.insiderVotesPerShare;
  const institutionalVotes = institutionalEconomicPct * institutionalTurnout;
  const retailVotes = retailEconomicPct * retailTurnout;
  const votesCast = insiderVotes + institutionalVotes + retailVotes;
  const votesFor = insiderVotes * insiderSupport + institutionalVotes * institutionalSupport + retailVotes * retailSupport;
  const supportPct = votesCast === 0 ? 0 : (votesFor / votesCast) * 100;
  const insiderVoteSharePct = votesCast === 0 ? 0 : (insiderVotes / votesCast) * 100;
  let institutionalSupportNeeded: number | null = null;
  if (institutionalVotes > 0 && votesCast > 0) {
    const otherFor = votesFor - institutionalVotes * institutionalSupport;
    const needed = (input.proposalThreshold * votesCast - otherFor) / institutionalVotes;
    institutionalSupportNeeded = round(Math.min(1, Math.max(0, needed)), 4);
  }

  const notes = [
    input.illustrative
      ? `${input.label} is an illustrative ownership mix, not a cap table from a filing.`
      : `${input.label} uses operator-supplied ownership.`,
    "Turnout is the share of that bloc's economic stake that votes. Dual-class power multiplies insider votes, not insider economics.",
    input.boardClasses > 1
      ? `A classified board puts about one of ${input.boardClasses} classes up for election. A passed proposal does not by itself replace the board.`
      : "Every board seat is in play at one meeting.",
    insiderVoteSharePct > 50
      ? "Insider voting power is a majority of votes cast, so a one-share-one-vote coalition of outside owners cannot elect a board on these turnout assumptions."
      : "Insider voting power is not a majority of votes cast.",
    "This is a teaching model of vote arithmetic. It is not a proxy solicitor's opinion.",
  ];

  return {
    label: input.label,
    illustrative: input.illustrative,
    votesFor: round(votesFor, 6),
    votesCast: round(votesCast, 6),
    supportPct: round(supportPct, 2),
    proposalPasses: votesCast > 0 && votesFor / votesCast + 1e-12 >= input.proposalThreshold,
    insiderVoteSharePct: round(insiderVoteSharePct, 2),
    insiderControlsElection: insiderVoteSharePct > 50,
    institutionalSupportNeeded,
    seatsUpForElection: input.boardClasses,
    yearsToRefreshBoard: input.boardClasses,
    notes,
  };
}

export const VOTE_PRESETS: Record<string, VoteInput> = {
  "illustrative-dispersed": {
    label: "Illustrative dispersed public company",
    illustrative: true,
    insiderEconomicPct: 0.04,
    institutionalEconomicPct: 0.78,
    retailEconomicPct: 0.18,
    insiderTurnout: 0.95,
    institutionalTurnout: 0.86,
    retailTurnout: 0.32,
    insiderSupport: 0.1,
    institutionalSupport: 0.42,
    retailSupport: 0.61,
    insiderVotesPerShare: 1,
    proposalThreshold: 0.5,
    boardClasses: 1,
  },
  "illustrative-dual-class": {
    label: "Illustrative dual-class founder control",
    illustrative: true,
    insiderEconomicPct: 0.12,
    institutionalEconomicPct: 0.7,
    retailEconomicPct: 0.18,
    insiderTurnout: 1,
    institutionalTurnout: 0.84,
    retailTurnout: 0.28,
    insiderSupport: 0.05,
    institutionalSupport: 0.7,
    retailSupport: 0.66,
    insiderVotesPerShare: 10,
    proposalThreshold: 0.5,
    boardClasses: 3,
  },
};
