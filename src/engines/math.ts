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
    .filter((token) => token.length > 0).length;
}

export function formatUsd(value: number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${sign}$${round(abs / 1_000_000_000, 2)}B`;
  if (abs >= 1_000_000) return `${sign}$${round(abs / 1_000_000, 2)}M`;
  if (abs >= 1_000) return `${sign}$${round(abs / 1_000, 1)}K`;
  return `${sign}$${round(abs, 0)}`;
}

export function formatPct(value: number, digits = 1): string {
  return `${round(value, digits)}%`;
}
