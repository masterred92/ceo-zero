export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function sum(values: number[]): number {
  return values.reduce((acc, value) => acc + value, 0);
}

export function npv(rate: number, cashFlows: number[], initialOutlay = 0): number {
  const discounted = cashFlows.reduce((acc, cashFlow, index) => {
    return acc + cashFlow / (1 + rate) ** (index + 1);
  }, 0);
  return discounted - initialOutlay;
}

export function paybackYears(initialOutlay: number, cashFlows: number[]): number | null {
  if (initialOutlay <= 0) return 0;
  let cumulative = 0;
  for (let i = 0; i < cashFlows.length; i += 1) {
    const previous = cumulative;
    cumulative += cashFlows[i] ?? 0;
    if (cumulative >= initialOutlay) {
      const remaining = initialOutlay - previous;
      const yearFlow = cashFlows[i] ?? 0;
      const fraction = yearFlow === 0 ? 0 : remaining / yearFlow;
      return round(i + fraction, 2);
    }
  }
  return null;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return sum(values) / values.length;
}

export function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const variance = mean(values.map((value) => (value - avg) ** 2));
  return Math.sqrt(variance);
}

export function wordCount(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .map((token) => token.replace(/^[^A-Za-z0-9$]+|[^A-Za-z0-9%]+$/g, ""))
    .filter((token) => token.length > 0).length;
}

export function assertFinite(value: number, label: string): number {
  if (!Number.isFinite(value)) throw new Error(`${label} must be a finite number.`);
  return value;
}

export function assertMoney(value: number, label: string, allowZero = true): number {
  assertFinite(value, label);
  if (value < 0 || (!allowZero && value === 0)) {
    throw new Error(`${label} must be a finite ${allowZero ? "non-negative" : "positive"} amount.`);
  }
  return value;
}

export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return "n/a";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${sign}$${round(abs / 1_000_000_000, 2)}B`;
  if (abs >= 1_000_000) return `${sign}$${round(abs / 1_000_000, 2)}M`;
  if (abs >= 10_000) return `${sign}$${round(abs / 1_000, 1)}K`;
  if (abs >= 100) return `${sign}$${round(abs, 0)}`;
  if (abs >= 1) return `${sign}$${round(abs, 2)}`;
  if (abs === 0) return "$0";
  return `${sign}$${round(abs, 4)}`;
}

export function formatPct(value: number, digits = 1): string {
  return `${round(value, digits)}%`;
}
