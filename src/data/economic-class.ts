import type { EconomicClass, GraphNode } from "../types";

export const ECONOMIC_CLASS_LABEL: Record<EconomicClass, string> = {
  smithian: "Smithian routine",
  coasean: "Coasean hybrid",
  knightian: "Knightian irreducible",
};

const SMITHIAN = [
  "capital-allocation",
  "budget-approval",
  "okr-cascading",
  "earnings-theater",
  "board-reporting",
  "vendor-procurement",
  "dividend-policy",
  "buyback-authorization",
  "debt-issuance",
  "pricing-exceptions",
  "quarterly-guidance",
  "supply-chain-signoff",
] as const;

const KNIGHTIAN = [
  "crisis-escalation",
  "geographic-expansion",
  "succession-planning",
  "related-party-approval",
] as const;

const CLASS_BY_DUTY: Record<string, EconomicClass> = {};
for (const id of SMITHIAN) CLASS_BY_DUTY[id] = "smithian";
for (const id of KNIGHTIAN) CLASS_BY_DUTY[id] = "knightian";

export function economicClassForDuty(id: string): EconomicClass | undefined {
  return CLASS_BY_DUTY[id];
}

export function withEconomicClasses(nodes: GraphNode[]): GraphNode[] {
  return nodes.map((node) => {
    if (node.layer !== "duty") return node;
    const economicClass = CLASS_BY_DUTY[node.id] ?? "coasean";
    return { ...node, economicClass };
  });
}

export function knightianDutyIds(nodes: GraphNode[]): string[] {
  return nodes.filter((node) => node.economicClass === "knightian").map((node) => node.id);
}
