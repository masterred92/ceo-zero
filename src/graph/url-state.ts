import type { LayoutMode, TierFilter } from "../types";
import type { CustomDutyRecord } from "./custom-nodes";

export interface HudTuning {
  revenueUsd: number;
  overheadPoolUsd: number;
  captureIntensity: number;
  consumerSplit: number;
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
      revenueUsd: Number(parsed.hud?.revenueUsd) || DEFAULT_HUD.revenueUsd,
      overheadPoolUsd: Number(parsed.hud?.overheadPoolUsd) || DEFAULT_HUD.overheadPoolUsd,
      captureIntensity: clamp01(Number(parsed.hud?.captureIntensity) || DEFAULT_HUD.captureIntensity),
      consumerSplit: clamp01(Number(parsed.hud?.consumerSplit) || DEFAULT_HUD.consumerSplit),
    };
    const customDuties = Array.isArray(parsed.customDuties)
      ? parsed.customDuties.filter(
          (item): item is CustomDutyRecord =>
            Boolean(item) && typeof item.id === "string" && typeof item.label === "string",
        )
      : [];
    return { tier, layout, replaced, hud, customDuties };
  } catch {
    return null;
  }
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}
