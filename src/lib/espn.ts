import { LEAGUES, type League } from "./config";

const BASE = "https://site.api.espn.com/apis/site/v2/sports";
const ymd = (d: Date) => d.toISOString().slice(0, 10).replaceAll("-", "");
const range = (d: Date, days: number) => `${ymd(d)}-${ymd(new Date(d.getTime() + days * 864e5))}`;

export type Competitor = { name: string; short: string; logo?: string; homeAway?: string; winner: boolean; record?: string };
export type GameEvent = {
  key: string; league: League; eventId: string; competitionId: string; title: string; label: string; start: string;
  state: string; completed: boolean; competitors: Competitor[]; venue?: string; odds?: string;
};

/** Labels go onchain, so they are reduced to a safe character set. */
export const cleanLabel = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9 .,'&\-()/:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);

type Raw = Record<string, any>; // ESPN's payloads are untyped JSON.
function competitor(c: Raw): Competitor {
  const name = c.team?.displayName ?? c.athlete?.displayName ?? c.athlete?.fullName ?? c.displayName ?? "TBD";
  return {
    name,
    short: c.team?.abbreviation ?? c.athlete?.shortName ?? name,
    logo: c.team?.logo ?? c.athlete?.flag?.href,
    homeAway: c.homeAway,
    winner: c.winner === true,
    record: c.records?.[0]?.summary,
  };
}
const u64 = (v: unknown) => /^\d{1,20}$/.test(String(v)) && BigInt(String(v)) < 2n ** 64n;

export function parseScoreboard(d: Raw, lg: League): GameEvent[] {
  const out: GameEvent[] = [];
  for (const e of d.events ?? []) {
    const comps = [...(e.competitions ?? []), ...(e.groupings ?? []).flatMap((g: Raw) => g.competitions ?? [])];
    for (const c of comps) {
      const cs = (c.competitors ?? []).map(competitor);
      if (cs.length < 2 || cs.some((x: Competitor) => x.name === "TBD")) continue;
      const ordered = lg.teams ? [...cs].sort((x) => (x.homeAway === "away" ? -1 : 1)) : cs;
      const label = cleanLabel(lg.teams ? `${ordered[0].name} at ${ordered[1].name}` : `${ordered[0].name} vs ${ordered[1].name}`);
      const st = c.status?.type ?? e.status?.type ?? {};
      const competitionId = String(c.id ?? e.id);
      const eventId = u64(e.id) ? String(e.id) : competitionId;
      if (!u64(eventId) || !u64(competitionId)) continue;
      out.push({
        key: `${lg.id}:${eventId}:${competitionId}`, league: lg, eventId, competitionId,
        title: lg.teams ? lg.name : String(e.name ?? e.shortName ?? lg.name), label, start: String(c.date ?? c.startDate ?? e.date),
        state: st.state ?? "pre", completed: st.completed === true, competitors: ordered,
        venue: c.venue?.fullName ?? e.venue?.fullName ?? undefined, odds: c.odds?.[0]?.details ?? undefined,
      });
    }
  }
  return out;
}

async function board(lg: League, dates: string, signal?: AbortSignal) {
  const r = await fetch(`${BASE}/${lg.path}/scoreboard?dates=${dates}&limit=300`, { signal });
  if (r.status === 400) return null;
  if (!r.ok) throw new Error(`ESPN ${lg.name}: ${r.status}`);
  return parseScoreboard(await r.json(), lg);
}

async function upcoming(lg: League, now = new Date(), days = 7, signal?: AbortSignal) {
  let list = await board(lg, range(now, days), signal);
  if (!list) list = (await Promise.all(Array.from({ length: days }, (_, i) => board(lg, ymd(new Date(now.getTime() + i * 864e5)), signal).then((x) => x ?? [])))).flat();
  const seen = new Set<string>();
  return list
    .filter((e) => e.state === "pre" && new Date(e.start).getTime() > now.getTime() && !seen.has(e.key) && (seen.add(e.key), true))
    .sort((a, b) => a.start.localeCompare(b.start));
}

export async function loadUpcoming(signal?: AbortSignal) {
  const res = await Promise.allSettled(LEAGUES.map((l) => upcoming(l, new Date(), l.teams ? 7 : 30, signal)));
  const events: GameEvent[] = [];
  const failed: string[] = [];
  res.forEach((r, i) => (r.status === "fulfilled" ? events.push(...r.value) : failed.push(LEAGUES[i].name)));
  return { events: events.sort((a, b) => a.start.localeCompare(b.start)), failed };
}

/** Finds a game's final result around its start date, for grading reports. */
export async function findResult(lg: League, eventId: string, competitionId: string, start?: string) {
  const s = start ? new Date(start) : new Date();
  const from = new Date(s.getTime() - 864e5);
  const days = await Promise.all([0, 1, 2].map((i) => board(lg, ymd(new Date(from.getTime() + i * 864e5))).catch(() => null)));
  return days.flatMap((d) => d ?? []).find((e) => e.eventId === eventId && e.competitionId === competitionId) ?? null;
}
