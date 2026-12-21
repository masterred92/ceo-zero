import { wordCount } from "./math";

export const RULE_14A8_WORD_LIMIT = 500;

export type ProposalTemplateId =
  | "independent-chair"
  | "pay-cap"
  | "capital-allocation-disclosure"
  | "golden-parachute-elimination"
  | "board-interlock-ban"
  | "patronage-yardstick"
  | "yardstick-shared-savings";

export interface ProxyForgeInput {
  templateId: ProposalTemplateId;
  companyName: string;
  proponentName: string;
  payCapMultiple?: number;
  includeBylaw: boolean;
  extraSupport?: string;
}

export interface ProxyForgeResult {
  templateId: ProposalTemplateId;
  title: string;
  resolved: string;
  supportingStatement: string;
  proposalText: string;
  bylawAmendment: string | null;
  wordCount: number;
  withinWordLimit: boolean;
  complianceNotes: string[];
  markdown: string;
}

const TEMPLATE_META: Record<
  ProposalTemplateId,
  { title: string; resolved: (input: ProxyForgeInput) => string; support: (input: ProxyForgeInput) => string; bylaw: (input: ProxyForgeInput) => string }
> = {
  "independent-chair": {
    title: "Independent Board Chair",
    resolved: (input) =>
      `RESOLVED: Shareholders of ${input.companyName} request that the Board adopt a policy, and amend the governing documents as needed, so that the Chair of the Board is an independent director who has not served as an executive officer of the Company.`,
    support: (input) =>
      `An independent Chair separates oversight from management. Combining the CEO and Chair roles concentrates agenda control, information flow, and evaluation of the CEO in one office. ${input.proponentName} believes an independent Chair improves board-challenge quality, reduces capture risk, and supports long-term capital allocation discipline. The requested policy is a governance structure change. It does not dictate day-to-day operations.`,
    bylaw: (input) =>
      `Bylaw amendment for ${input.companyName}: The Chair of the Board shall be an independent director. The Chair shall not simultaneously serve as Chief Executive Officer or in any other executive office of the Corporation.`,
  },
  "pay-cap": {
    title: "CEO-to-Median-Worker Pay Cap",
    resolved: (input) =>
      `RESOLVED: Shareholders request that the Board adopt a policy that annual CEO total compensation not exceed ${input.payCapMultiple ?? 50} times the median annual total compensation of Company employees, with any exception requiring a separate shareholder vote.`,
    support: (input) =>
      `Peer-group benchmarking can ratchet pay upward without a matching increase in long-term value. A disclosed multiple versus median worker pay gives owners a simple ceiling and a vote if the Board seeks an exception. ${input.proponentName} requests this policy to align incentives with durable cash generation rather than relative-pay competition.`,
    bylaw: (input) =>
      `Compensation policy: CEO total annual compensation shall not exceed ${input.payCapMultiple ?? 50} times median employee total annual compensation unless shareholders approve a higher amount by majority of votes cast.`,
  },
  "capital-allocation-disclosure": {
    title: "Algorithmic Capital Allocation Disclosure",
    resolved: (input) =>
      `RESOLVED: Shareholders request that ${input.companyName} publish an annual capital-allocation schedule covering dividends, buybacks, organic investment, price investment, debt reduction, and acquisitions, including NPV or equivalent return screens, WACC or hurdle rate, and any compensation metrics tied to deal size or EPS.`,
    support: (input) =>
      `Owners cannot evaluate empire-building or short-term EPS management without a consistent allocation record. A rules-based disclosure lets shareholders compare organic uses against acquisitions and buybacks. ${input.proponentName} seeks transparency, not a mandate that software replace fiduciary judgment.`,
    bylaw: () =>
      `Disclosure bylaw: The Board shall cause the Corporation to publish, with the annual proxy or annual report, a capital-allocation schedule using a consistent return screen and disclosing compensation links to acquisition size or EPS.`,
  },
  "golden-parachute-elimination": {
    title: "Golden Parachute Elimination",
    resolved: () =>
      `RESOLVED: Shareholders request that the Board end tax gross-ups and single-trigger cash severance, and that change-in-control benefits require a double trigger and be submitted to a shareholder advisory vote when material.`,
    support: (input) =>
      `Single-trigger parachutes and tax gross-ups can reward executives for a transaction regardless of integration results. Double-trigger structures and advisory votes reduce moral hazard. ${input.proponentName} requests this policy to protect owners in sale or merger scenarios.`,
    bylaw: () =>
      `Severance bylaw: The Corporation shall not provide tax gross-ups. Change-in-control cash severance requires both a change in control and a qualifying termination. Material parachute arrangements shall be submitted to a shareholder advisory vote.`,
  },
  "board-interlock-ban": {
    title: "Board Interlock Ban",
    resolved: (input) =>
      `RESOLVED: Shareholders request a policy that no director of ${input.companyName} serve on the compensation committee if that director is, or within three years was, an executive officer of a company on whose board a current Company executive sits.`,
    support: (input) =>
      `Interlocking directorates can soften pay scrutiny when directors evaluate one another's compensation. A cooling-off and recusal rule reduces reciprocal leniency. ${input.proponentName} requests this policy as a structural independence safeguard.`,
    bylaw: () =>
      `Independence bylaw: A director shall not serve on the compensation committee while an interlocking employment or board relationship exists with a Company executive, including a three-year lookback.`,
  },
  "patronage-yardstick": {
    title: "Patronage Rebate and Overhead Yardstick",
    resolved: (input) =>
      `RESOLVED: Shareholders of ${input.companyName} request a policy that executive-overhead savings below a disclosed baseline be returned to customers as a year-end patronage rebate, and that per-unit executive overhead be published annually as a yardstick.`,
    support: (input) =>
      `Fixed overhead does not enter the marginal condition that clears price and quantity. In a concentrated market a cut can raise owner cash flow and leave the shelf price unchanged. A patronage rebate remits the measured saving without moving the list price or pricing below marginal cost. A published per-unit yardstick lets buyers and rivals see bloat. ${input.proponentName} requests disclosure and a rebate rule, not day-to-day price management.`,
    bylaw: (input) =>
      `Bylaw for ${input.companyName}: The Corporation shall measure executive overhead against a disclosed baseline. Savings below that baseline shall be paid to customers as a year-end patronage rebate. The Corporation shall publish per-unit executive overhead each year. The rebate shall not require a price below marginal cost. An optional average-cost ceiling may be adopted by the Board so that a lower fixed overhead lowers the ceiling while remaining fixed costs stay recovered.`,
  },
  "yardstick-shared-savings": {
    title: "Exogenous Yardstick and Tapered Shared-Savings",
    resolved: (input) =>
      `RESOLVED: Shareholders of ${input.companyName} request that the Board adopt a policy with three pricing rules. Do not set price equal to the Company's own average total cost. Benchmark price to the average total cost of a disclosed peer group that excludes the Company. Pay customers a tapered shared-savings rebate equal to 70 percent of incremental unit-cost savings below a disclosed baseline, and let the Company retain the other 30 percent.`,
    support: (input) =>
      `A naive cost-plus rule sets price at the firm's own average total cost. Price then falls one-for-one with a cost cut, so marginal cost-cutting retention is zero and waste can be recovered in the price. That is X-inefficiency. An exogenous yardstick sets this firm's price from the average total cost of other firms and leaves the firm out of its own benchmark. Its own cost does not move that price, so a further cut stays with the firm. A tapered rebate returns part of measured savings below a baseline to customers and leaves the rest with the firm. Buyers share the gain, and the firm still has a reason to cut cost. ${input.proponentName} requests a charter rule and a published baseline. This proposal does not direct day-to-day prices and does not ask the Board to price below marginal cost.`,
    bylaw: () =>
      `Pricing bylaw: The Corporation shall not use its own average total cost as the price. Price shall be benchmarked to the average total cost of a disclosed peer group that excludes the Corporation. Customers shall receive a rebate of 70 percent of incremental unit-cost savings below a disclosed baseline. The Corporation retains the other 30 percent. The rebate shall not require a price below marginal cost.`,
  },
};

export function forgeProposal(input: ProxyForgeInput): ProxyForgeResult {
  const companyName = input.companyName.trim();
  const proponentName = input.proponentName.trim();
  if (!companyName) throw new Error("Company name is required.");
  if (!proponentName) throw new Error("Proponent name is required.");

  const meta = TEMPLATE_META[input.templateId];
  const resolved = meta.resolved(input);
  const extra = input.extraSupport?.trim();
  const supportingStatement = extra ? `${meta.support(input)} ${extra}` : meta.support(input);
  const proposalText = `${resolved}\n\n${supportingStatement}`;
  const count = wordCount(proposalText);
  const withinWordLimit = count <= RULE_14A8_WORD_LIMIT;
  const bylawAmendment = input.includeBylaw ? meta.bylaw(input) : null;

  const complianceNotes = [
    `Word count ${count} / ${RULE_14A8_WORD_LIMIT}. The count covers the resolved clause and supporting statement only.`,
    "Staff practice for Rule 14a-8 excludes the proposal title and the proponent caption. Hyphenated compounds count as one word. Words inside the statement, including a name used in a sentence, still count.",
    withinWordLimit
      ? "Draft is within the 500-word ceiling. Download is allowed."
      : "Draft exceeds 500 words. Shorten the supporting statement. This forge blocks filing-ready download until the draft is within the ceiling.",
    "This draft is an educational template, not legal advice, and not a filing.",
    "Eligibility, ownership, timing, and no-action practice must be confirmed against current SEC rules and company bylaws.",
    "Rule 14a-8 proposals are typically precatory unless state law and the charter allow a binding bylaw amendment.",
  ];

  const markdown = [
    `# ${meta.title}`,
    "",
    `**Company:** ${companyName}  `,
    `**Proponent:** ${proponentName}  `,
    `**Word count:** ${count} / ${RULE_14A8_WORD_LIMIT}`,
    "",
    "## Resolved",
    "",
    resolved,
    "",
    "## Supporting statement",
    "",
    supportingStatement,
    "",
    bylawAmendment ? `## Optional bylaw amendment\n\n${bylawAmendment}\n` : "",
    "## Compliance notes",
    "",
    ...complianceNotes.map((note) => `- ${note}`),
    "",
  ].join("\n");

  return {
    templateId: input.templateId,
    title: meta.title,
    resolved,
    supportingStatement,
    proposalText,
    bylawAmendment,
    wordCount: count,
    withinWordLimit,
    complianceNotes,
    markdown,
  };
}

export const PROXY_FORGE_PRESETS: Record<string, ProxyForgeInput> = {
  "independent-chair": {
    templateId: "independent-chair",
    companyName: "Illustrative Public Company",
    proponentName: "Illustrative Shareholder",
    includeBylaw: true,
  },
  "pay-cap": {
    templateId: "pay-cap",
    companyName: "Illustrative Public Company",
    proponentName: "Illustrative Shareholder",
    payCapMultiple: 50,
    includeBylaw: true,
  },
  "capital-allocation-disclosure": {
    templateId: "capital-allocation-disclosure",
    companyName: "Illustrative Public Company",
    proponentName: "Illustrative Shareholder",
    includeBylaw: true,
  },
  "golden-parachute-elimination": {
    templateId: "golden-parachute-elimination",
    companyName: "Illustrative Public Company",
    proponentName: "Illustrative Shareholder",
    includeBylaw: true,
  },
  "patronage-yardstick": {
    templateId: "patronage-yardstick",
    companyName: "Illustrative Public Company",
    proponentName: "Illustrative Shareholder",
    includeBylaw: true,
  },
  "yardstick-shared-savings": {
    templateId: "yardstick-shared-savings",
    companyName: "Illustrative Public Company",
    proponentName: "Illustrative Shareholder",
    includeBylaw: true,
  },
};
