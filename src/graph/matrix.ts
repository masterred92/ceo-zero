import type { CompanyTier, EconomicClass, GraphDataset, GraphNode } from "../types";

export type MatrixSortKey = "label" | "redundancy" | "consumer" | "shareholder" | "startup" | "midmarket" | "sp500";

export interface MatrixRow {
  id: string;
  label: string;
  replacement: string;
  tags: string[];
  economicClass?: EconomicClass;
  startup: number;
  midmarket: number;
  sp500: number;
  redundancy: number;
  consumerImpact: number;
  shareholderImpact: number;
  captureLinked: boolean;
}

function impact(node: GraphNode, kind: "consumer" | "shareholder"): number {
  const tags = new Set(node.tags);
  let score = node.tiers.sp500.redundancyScore * 0.45;
  if (kind === "consumer") {
    if (tags.has("consumer")) score += 28;
    if (tags.has("approvals")) score += 10;
    if (tags.has("operations")) score += 8;
    if (tags.has("pay") || tags.has("overhead")) score += 12;
    if (tags.has("m&a")) score += 6;
  } else {
    if (tags.has("capital")) score += 22;
    if (tags.has("pay")) score += 16;
    if (tags.has("m&a")) score += 18;
    if (tags.has("disclosure")) score += 12;
    if (tags.has("board")) score += 10;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function buildRedundancyMatrix(graph: GraphDataset): MatrixRow[] {
  const captureTargets = new Set(
    graph.edges.filter((edge) => edge.capture).flatMap((edge) => [edge.source, edge.target]),
  );
  return graph.nodes
    .filter((node) => node.layer === "duty")
    .map((node) => {
      const startup = node.tiers.startup.redundancyScore;
      const midmarket = node.tiers.midmarket.redundancyScore;
      const sp500 = node.tiers.sp500.redundancyScore;
      return {
        id: node.id,
        label: node.label,
        replacement: node.replacementModuleId ?? "",
        tags: node.tags,
        economicClass: node.economicClass,
        startup,
        midmarket,
        sp500,
        redundancy: Math.round((startup + midmarket + sp500) / 3),
        consumerImpact: impact(node, "consumer"),
        shareholderImpact: impact(node, "shareholder"),
        captureLinked: captureTargets.has(node.id) || node.tags.includes("board") || node.tags.includes("pay"),
      };
    });
}

export function sortMatrix(rows: MatrixRow[], key: MatrixSortKey, direction: "asc" | "desc"): MatrixRow[] {
  const sorted = [...rows].sort((a, b) => {
    if (key === "label") return a.label.localeCompare(b.label);
    const read = (row: MatrixRow): number => {
      if (key === "consumer") return row.consumerImpact;
      if (key === "shareholder") return row.shareholderImpact;
      return row[key];
    };
    return read(a) - read(b);
  });
  return direction === "desc" ? sorted.reverse() : sorted;
}

export function filterMatrix(
  rows: MatrixRow[],
  query: string,
  captureOnly: boolean,
  economicClass: EconomicClass | "all" = "all",
): MatrixRow[] {
  const needle = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (captureOnly && !row.captureLinked) return false;
    if (economicClass !== "all" && row.economicClass !== economicClass) return false;
    if (!needle) return true;
    return row.label.toLowerCase().includes(needle) || row.tags.some((tag) => tag.includes(needle));
  });
}

export function heatColor(score: number): string {
  const t = Math.max(0, Math.min(1, score / 100));
  if (t < 0.5) {
    const u = t / 0.5;
    return `rgb(${Math.round(40 + u * 180)}, ${Math.round(70 + u * 90)}, ${Math.round(90 - u * 40)})`;
  }
  const u = (t - 0.5) / 0.5;
  return `rgb(${Math.round(220 + u * 35)}, ${Math.round(160 - u * 110)}, ${Math.round(50 - u * 20)})`;
}

export function tierScore(row: MatrixRow, tier: CompanyTier): number {
  return row[tier];
}
