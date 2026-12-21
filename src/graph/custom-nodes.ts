import type { GraphDataset, GraphEdge, GraphNode, WorkbenchToolId } from "../types";
import { allTiers } from "../data/helpers";

export interface CustomDutyRecord {
  id: string;
  label: string;
  replacementModuleId: string;
  redundancyScore: number;
}

const SOFTWARE_TOOLS: Record<string, WorkbenchToolId> = {
  "sw-capital-allocator": "capital-allocator",
  "sw-kpi-router": "decision-router",
  "sw-pricing-sim": "savings-simulator",
  "sw-proxy-forge": "proxy-forge",
  "sw-ma-scorer": "ma-scorer",
  "sw-ledger": "ledger-synthesizer",
  "sw-raci": "raci-protocol",
  "sw-audit-pay": "audit-pay-cap",
};

export function slugifyDuty(label: string): string {
  const slug = label
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "");
  return slug || "custom-duty";
}

export function buildCustomDuty(record: CustomDutyRecord): { node: GraphNode; edges: GraphEdge[] } {
  const score = Math.min(100, Math.max(0, record.redundancyScore));
  const tool = SOFTWARE_TOOLS[record.replacementModuleId] ?? "decision-router";
  const node: GraphNode = {
    id: record.id,
    label: record.label,
    shortLabel: record.label.slice(0, 14),
    layer: "duty",
    summary: "Operator-added duty injected into the live spiderweb.",
    currentPractice: "This duty was added by the operator for a company-specific executive bottleneck.",
    bloatReason: "Custom duties participate in redundancy scoring once they are marked replaced.",
    replacementModuleId: record.replacementModuleId,
    workbenchToolId: tool,
    legalPath: "Treat as an internal delegation item unless counsel maps it to a filing or bylaw.",
    fiduciaryGuardrail: "A human board or council still owns exceptions and legal stops.",
    tags: ["custom"],
    economicClass: "coasean",
    tiers: allTiers([score, score, score], [0, 0, 0], [1, 1, 1]),
  };
  const edges: GraphEdge[] = [
    {
      id: `ceo->${record.id}:owns`,
      source: "ceo",
      target: record.id,
      kind: "owns",
      label: "owns duty",
    },
    {
      id: `${record.id}->${record.replacementModuleId}:replaces`,
      source: record.id,
      target: record.replacementModuleId,
      kind: "replaces",
      label: "replaced by",
    },
  ];
  return { node, edges };
}

export function applyCustomDuties(base: GraphDataset, records: CustomDutyRecord[]): GraphDataset {
  const nodes = [...base.nodes];
  const edges = [...base.edges];
  const ids = new Set(nodes.map((node) => node.id));
  for (const record of records) {
    if (ids.has(record.id)) continue;
    if (!ids.has(record.replacementModuleId) && !base.nodes.some((node) => node.id === record.replacementModuleId)) {
      continue;
    }
    const built = buildCustomDuty(record);
    nodes.push(built.node);
    edges.push(...built.edges);
    ids.add(record.id);
  }
  return { nodes, edges };
}

export function nextCustomDutyId(label: string, existing: Iterable<string>): string {
  const used = new Set(existing);
  const base = `custom-${slugifyDuty(label)}`;
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}
