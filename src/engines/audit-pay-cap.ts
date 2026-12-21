import { round } from "./math";

export interface PayCapInput {
  ceoTotalCompUsd: number;
  medianWorkerCompUsd: number;
  capMultiple: number;
  clawbackPolicyAdopted: boolean;
  restatementLastThreeYears: boolean;
  incentiveCompReceivedUsd: number;
  independentChair: boolean;
  interlockingCompCommittee: boolean;
}

export interface PayCapResult {
  payRatio: number;
  capUsd: number;
  excessUsd: number;
  withinCap: boolean;
  clawbackExposureUsd: number;
  findings: string[];
  score: number;
  markdown: string;
}

export function evaluatePayCap(input: PayCapInput): PayCapResult {
  if (!Number.isFinite(input.medianWorkerCompUsd) || input.medianWorkerCompUsd <= 0) {
    throw new Error("Median worker compensation must be a finite positive amount.");
  }
  if (!Number.isFinite(input.capMultiple) || input.capMultiple <= 0) {
    throw new Error("Cap multiple must be a finite positive number.");
  }
  if (!Number.isFinite(input.ceoTotalCompUsd) || input.ceoTotalCompUsd < 0) {
    throw new Error("CEO total compensation must be a finite non-negative amount.");
  }
  if (!Number.isFinite(input.incentiveCompReceivedUsd) || input.incentiveCompReceivedUsd < 0) {
    throw new Error("Incentive compensation must be a finite non-negative amount.");
  }

  const payRatio = input.ceoTotalCompUsd / input.medianWorkerCompUsd;
  const capUsd = input.medianWorkerCompUsd * input.capMultiple;
  const excessUsd = Math.max(0, input.ceoTotalCompUsd - capUsd);
  const withinCap = excessUsd === 0;
  const clawbackExposureUsd =
    input.restatementLastThreeYears && input.clawbackPolicyAdopted
      ? input.incentiveCompReceivedUsd
      : 0;

  const findings: string[] = [];
  findings.push(
    withinCap
      ? `Pay ratio ${round(payRatio, 1)}x is within the ${input.capMultiple}x cap.`
      : `Pay ratio ${round(payRatio, 1)}x exceeds the ${input.capMultiple}x cap by ${round(excessUsd, 0)} USD.`,
  );
  findings.push(
    input.clawbackPolicyAdopted
      ? "A clawback policy is marked as adopted (Rule 10D-1 style recovery of erroneously awarded incentive pay)."
      : "No clawback policy is marked as adopted.",
  );
  if (input.restatementLastThreeYears) {
    findings.push(
      clawbackExposureUsd > 0
        ? `Restatement flag is on; modeled clawback exposure ${round(clawbackExposureUsd, 0)} USD of incentive pay.`
        : "Restatement flag is on, but no adopted clawback policy is available to recover incentive pay in this model.",
    );
  }
  findings.push(
    input.independentChair
      ? "Independent chair is in place."
      : "Chair independence is not in place.",
  );
  if (input.interlockingCompCommittee) {
    findings.push("Compensation committee interlock flag is raised.");
  }

  let score = 100;
  if (!withinCap) score -= Math.min(40, (payRatio / input.capMultiple - 1) * 40);
  if (!input.clawbackPolicyAdopted) score -= 15;
  if (input.restatementLastThreeYears && !input.clawbackPolicyAdopted) score -= 15;
  if (!input.independentChair) score -= 10;
  if (input.interlockingCompCommittee) score -= 15;
  score = round(Math.max(0, score), 1);

  const markdown = [
    "# Independent Audit & Pay-Cap Ruleset",
    "",
    `- CEO / median worker ratio: ${round(payRatio, 2)}x`,
    `- Cap: ${input.capMultiple}x = ${round(capUsd, 0)} USD`,
    `- Governance score: ${score} / 100`,
    "",
    ...findings.map((finding) => `- ${finding}`),
    "",
    "_Educational ruleset. Not a compensation consultant opinion or legal advice._",
    "",
  ].join("\n");

  return {
    payRatio: round(payRatio, 3),
    capUsd: round(capUsd, 2),
    excessUsd: round(excessUsd, 2),
    withinCap,
    clawbackExposureUsd: round(clawbackExposureUsd, 2),
    findings,
    score,
    markdown,
  };
}

export const PAY_CAP_PRESETS: Record<string, PayCapInput> = {
  "illustrative-bloated": {
    ceoTotalCompUsd: 18_500_000,
    medianWorkerCompUsd: 32_400,
    capMultiple: 50,
    clawbackPolicyAdopted: true,
    restatementLastThreeYears: false,
    incentiveCompReceivedUsd: 9_200_000,
    independentChair: false,
    interlockingCompCommittee: true,
  },
  "illustrative-disciplined": {
    ceoTotalCompUsd: 1_450_000,
    medianWorkerCompUsd: 48_000,
    capMultiple: 50,
    clawbackPolicyAdopted: true,
    restatementLastThreeYears: false,
    incentiveCompReceivedUsd: 400_000,
    independentChair: true,
    interlockingCompCommittee: false,
  },
};
