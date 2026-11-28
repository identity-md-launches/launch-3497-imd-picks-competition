import { keccak256 } from "viem";
import { INTAKE_API } from "./config";
import type { GameEvent } from "./espn";
import { num } from "./format";
import { impliedFromOdds } from "../intel/calibration";

export type Market = {
  market?: string; selection?: string; line?: number; probability?: number; low?: number; high?: number;
  americanOdds?: number; impliedProbability?: number; expectedValue?: number; verdict?: string; reasoning?: string; bookmaker?: string;
};
/** Strength-of-competition block the upgraded Swarm protocol asks for (public/swarm-protocol.json). */
export type CompetitionBlock = {
  sides?: { name?: string; rating?: number; tags?: string[]; leagueLevel?: string; opponentQuality?: number; eliteExperience?: number; notes?: string }[];
  independentProbability?: number; independentLow?: number; independentHigh?: number;
  favoriteCouldLose?: string[]; underdogCouldWin?: string[]; historicalBase?: string;
};
export type GameReport = {
  matchup?: string; league?: string; start?: string; uncertainty?: string; recommendation?: string; bestMarket?: string; summary?: string;
  markets?: Market[]; factors?: Record<string, string | null>; agents?: { role?: string; conclusion?: string }[]; challenges?: string[]; consensus?: string;
  sources?: (string | { url?: string; title?: string; retrievedAt?: string })[]; competition?: CompetitionBlock;
};
export type Report = {
  games?: GameReport[];
  combined?: { probability?: number; low?: number; high?: number; risk?: string; correlation?: string; correlatedPairs?: { a: string; b: string; note: string }[]; riskNotes?: string; recommendation?: string };
};

const gateways = (uri: string) =>
  uri.startsWith("ipfs://") ? [`https://ipfs.io/ipfs/${uri.slice(7)}`, `https://dweb.link/ipfs/${uri.slice(7)}`, `https://cloudflare-ipfs.com/ipfs/${uri.slice(7)}`] : uri.startsWith("/") ? [`${INTAKE_API}${uri}`] : [uri];
async function firstOk(urls: string[]) {
  let err: unknown = new Error("no URL");
  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (r.ok) return new Uint8Array(await r.arrayBuffer());
      err = new Error(`${u}: ${r.status}`);
    } catch (e) { err = e; }
  }
  throw err;
}

export type Delivered = { verified: boolean; jobId?: string; report: Report | null; analysis: string | null };
/** Loads the result manifest and checks its keccak-256 against the hash written onchain. */
export async function loadDelivered(uri: string, hash: string): Promise<Delivered> {
  const bytes = await firstOk(gateways(uri));
  const verified = keccak256(bytes).toLowerCase() === hash.toLowerCase();
  const m = JSON.parse(new TextDecoder().decode(bytes));
  const files: { name?: string; path?: string; url?: string }[] = m.files ?? [];
  const get = async (name: string, ext: string) => {
    const f = files.find((x) => x.name === name || x.path?.endsWith(`/report.${ext}`));
    const u = f?.url ?? (f && m.jobId ? `${INTAKE_API}/jobs/${m.jobId}/result` : null);
    return u ? new TextDecoder().decode(await firstOk([u])) : null;
  };
  const [rj, md] = await Promise.all([get("report", "json").catch(() => null), get("analysis", "md").catch(() => null)]);
  let report: Report | null = null;
  try { const r = rj ? JSON.parse(rj) : null; report = r && Array.isArray(r.games) ? r : null; } catch {}
  return { verified, jobId: m.jobId, report, analysis: md };
}

export function bestBet(g: GameReport): Market | null {
  if ((g.recommendation ?? "").toLowerCase() !== "bet") return null;
  const ms = g.markets ?? [];
  return ms.find((m) => (m.market ?? "").toLowerCase() === (g.bestMarket ?? "").toLowerCase() && (m.verdict ?? "").toLowerCase() === "bet") ?? ms.find((m) => (m.verdict ?? "").toLowerCase() === "bet") ?? null;
}
export const americanImplied = (o: unknown) => { const a = num(o); return a === null ? null : impliedFromOdds(a, "american"); };
export function independentLegs(r: Report) {
  const ps = (r.games ?? []).map(bestBet).filter((m): m is Market => m !== null).map((m) => num(m.probability));
  return !ps.length || ps.some((p) => p === null) ? { probability: null, legs: ps.length } : { probability: (ps as number[]).reduce((a, b) => a * b, 1), legs: ps.length };
}

export type Graded = { outcome: "win" | "loss" | "no-bet" | "open"; profit: number };
export function grade(m: Market | null, result: GameEvent | null): Graded {
  if (!m) return { outcome: "no-bet", profit: 0 };
  if ((m.market ?? "winner").toLowerCase() !== "winner") return { outcome: "open", profit: 0 };
  const sel = (m.selection ?? "").trim().toLowerCase();
  if (!sel || sel === "no bet") return { outcome: "no-bet", profit: 0 };
  if (!result || !result.completed) return { outcome: "open", profit: 0 };
  const winner = result.competitors.find((c) => c.winner);
  const won = winner ? winner.name.toLowerCase() === sel : sel === "draw";
  const o = Number(m.americanOdds);
  const payout = Number.isFinite(o) && o !== 0 ? (o > 0 ? o / 100 : 100 / Math.abs(o)) : 1;
  return won ? { outcome: "win", profit: payout } : { outcome: "loss", profit: -1 };
}
