import type { LayoutMode, TierFilter } from "../types";
import type { CustomDutyRecord } from "./custom-nodes";

export interface HudTuning {
  revenueUsd: number;
  overheadPoolUsd: number;
  captureIntensity: number;
  consumerSplit: number;
  execEquityShare: number;
}

export interface SandboxUrlState {
  tier: TierFilter;
  layout: LayoutMode;
  replaced: string[];
  hud: HudTuning;
  customDuties: CustomDutyRecord[];
}

export const DEFAULT_HUD: HudTuning = {
  revenueUsd: 42_000_000_000,
  overheadPoolUsd: 55_000_000,
  captureIntensity: 0.72,
  consumerSplit: 0.55,
  execEquityShare: 0.015,
};

const TIERS: TierFilter[] = ["all", "sp500", "midmarket", "startup"];
const LAYOUTS: LayoutMode[] = ["force", "radial", "layered"];

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(text: string): string {
  const padded = text.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((text.length + 3) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeSandboxHash(state: SandboxUrlState): string {
  return `#s=${toBase64Url(JSON.stringify(state))}`;
}

export function decodeSandboxHash(hash: string): SandboxUrlState | null {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  const payload = raw.startsWith("s=") ? raw.slice(2) : raw;
  if (!payload) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(payload)) as Partial<SandboxUrlState>;
    if (!parsed || typeof parsed !== "object") return null;
    const tier = TIERS.includes(parsed.tier as TierFilter) ? (parsed.tier as TierFilter) : "all";
    const layout = LAYOUTS.includes(parsed.layout as LayoutMode) ? (parsed.layout as LayoutMode) : "force";
    const replaced = Array.isArray(parsed.replaced) ? parsed.replaced.filter((id) => typeof id === "string") : [];
    const hud = {
      revenueUsd: readNumber(parsed.hud?.revenueUsd, DEFAULT_HUD.revenueUsd, 0, 1_000_000_000_000),
      overheadPoolUsd: readNumber(parsed.hud?.overheadPoolUsd, DEFAULT_HUD.overheadPoolUsd, 0, 1_000_000_000_000),
      captureIntensity: readNumber(parsed.hud?.captureIntensity, DEFAULT_HUD.captureIntensity, 0, 1),
      consumerSplit: readNumber(parsed.hud?.consumerSplit, DEFAULT_HUD.consumerSplit, 0, 1),
      execEquityShare: readNumber(parsed.hud?.execEquityShare, DEFAULT_HUD.execEquityShare, 0, 1),
    };
    const customDuties = Array.isArray(parsed.customDuties) ? parsed.customDuties.filter(isCustomDuty) : [];
    return { tier, layout, replaced, hud, customDuties };
  } catch {
    return null;
  }
}

function readNumber(value: unknown, fallback: number, min?: number, max?: number): number {
  const numeric = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : Number.NaN;
  if (!Number.isFinite(numeric)) return fallback;
  let next = numeric;
  if (min !== undefined) next = Math.max(min, next);
  if (max !== undefined) next = Math.min(max, next);
  return next;
}

function isCustomDuty(item: unknown): item is CustomDutyRecord {
  if (!item || typeof item !== "object") return false;
  const row = item as Partial<CustomDutyRecord>;
  return (
    typeof row.id === "string" &&
    row.id.trim().length > 0 &&
    row.id.length <= 80 &&
    typeof row.label === "string" &&
    row.label.trim().length > 0 &&
    row.label.length <= 120 &&
    typeof row.replacementModuleId === "string" &&
    row.replacementModuleId.trim().length > 0 &&
    typeof row.redundancyScore === "number" &&
    Number.isFinite(row.redundancyScore) &&
    row.redundancyScore >= 0 &&
    row.redundancyScore <= 100
  );
}
