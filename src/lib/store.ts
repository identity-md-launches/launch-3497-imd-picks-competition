import { useSyncExternalStore } from "react";
import { LEAGUES, MAX_GAMES, MIN_LEAD_MS } from "./config";
import type { GameEvent } from "./espn";

/* Play-safe limits, kept in this browser. */
const LIMITS = "imd-picks:limits";
export type Limits = { dailyMax: number; log: number[]; adult: boolean };
export function getLimits(): Limits {
  try {
    const t = JSON.parse(localStorage.getItem(LIMITS) ?? "{}");
    return { dailyMax: t.dailyMax ?? 3, log: t.log ?? [], adult: t.adult ?? false };
  } catch {
    return { dailyMax: 3, log: [], adult: false };
  }
}
export const setLimits = (l: Limits) => localStorage.setItem(LIMITS, JSON.stringify(l));
export const usedToday = (l: Limits, now = Date.now()) => l.log.filter((t) => now - t < 864e5).length;
export function logPurchase() {
  const l = getLimits();
  setLimits({ ...l, log: [...l.log.filter((t) => Date.now() - t < 864e5), Date.now()] });
}

/* Labels of paid slips, so History can show names instead of ids. */
const SLIPS = "imd-picks:slips";
export type SavedSlip = { games: { label: string; league: number; start: string }[]; tx: string };
const allSlips = (): Record<string, SavedSlip> => {
  try {
    return JSON.parse(localStorage.getItem(SLIPS) ?? "{}");
  } catch {
    return {};
  }
};
export function saveSlip(id: string, s: SavedSlip) {
  const a = allSlips();
  a[id.toLowerCase()] = s;
  localStorage.setItem(SLIPS, JSON.stringify(a));
}
export const savedSlip = (id: string): SavedSlip | undefined => allSlips()[id.toLowerCase()];

const PENDING = "imd-picks:pending";
export type Pending = { slipKey: string; hash: string; at: number };
export function getPending(): Pending | null {
  try {
    return JSON.parse(localStorage.getItem(PENDING) ?? "null");
  } catch {
    return null;
  }
}
export const setPending = (p: Pending | null) => (p ? localStorage.setItem(PENDING, JSON.stringify(p)) : localStorage.removeItem(PENDING));

/* The slip: up to 14 games for 1 IMD in total. */
export type SlipItem = { key: string; league: number; eventId: string; competitionId: string; label: string; start: string; title: string; logos: (string | undefined)[] };
const SLIP = "imd-picks:slip";
const validIds = (g: SlipItem) => [g.eventId, g.competitionId].every((v) => /^\d{1,20}$/.test(String(v)) && BigInt(String(v)) < 2n ** 64n);
function loadSlip(): SlipItem[] {
  try {
    const t = JSON.parse(localStorage.getItem(SLIP) ?? "[]");
    return Array.isArray(t) ? t.filter((g) => g && LEAGUES[g.league] && validIds(g)) : [];
  } catch {
    return [];
  }
}
let slip: SlipItem[] = typeof localStorage === "undefined" ? [] : loadSlip();
const subs = new Set<() => void>();
function setSlip(next: SlipItem[]) {
  slip = next;
  try {
    localStorage.setItem(SLIP, JSON.stringify(next));
  } catch {}
  subs.forEach((f) => f());
}
if (typeof window !== "undefined")
  addEventListener("storage", (e) => {
    if (e.key === SLIP) {
      slip = loadSlip();
      subs.forEach((f) => f());
    }
  });

const toItem = (e: GameEvent): SlipItem => ({ key: e.key, league: e.league.id, eventId: e.eventId, competitionId: e.competitionId, label: e.label, start: e.start, title: e.title, logos: e.competitors.map((c) => c.logo) });

export type ToggleResult = "added" | "removed" | "full" | "too-soon";
export function toggleGame(e: GameEvent, now = Date.now()): ToggleResult {
  if (slip.some((g) => g.key === e.key)) {
    setSlip(slip.filter((g) => g.key !== e.key));
    return "removed";
  }
  if (slip.length >= MAX_GAMES) return "full";
  if (new Date(e.start).getTime() - now < MIN_LEAD_MS) return "too-soon";
  setSlip([...slip, toItem(e)]);
  return "added";
}
export const removeGame = (key: string) => setSlip(slip.filter((g) => g.key !== key));
export const clearSlip = () => setSlip([]);
export const staleGames = (s: SlipItem[], now = Date.now()) => s.filter((g) => new Date(g.start).getTime() - now < MIN_LEAD_MS);
export function useSlip() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => slip,
    () => slip,
  );
}
