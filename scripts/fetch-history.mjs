// Rebuilds public/data/history.json from ESPN's public endpoints.
// Usage: node scripts/fetch-history.mjs
// UFC: every completed bout on ESPN's UFC scoreboard, 2014 to 2025.
// Soccer: final league tables of the five largest European leagues, seasons 2014-15 to 2024-25.
import { writeFile } from "node:fs/promises";

const SITE = "https://site.api.espn.com/apis/site/v2/sports";
const STAND = "https://site.api.espn.com/apis/v2/sports";

async function json(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { accept: "application/json" } });
      if (r.ok) return await r.json();
      if (r.status === 400 || r.status === 404) return null;
    } catch {}
    await new Promise((r) => setTimeout(r, 800 * (i + 1)));
  }
  return null;
}

async function ufc() {
  const names = {};
  const fights = [];
  for (let y = 2014; y <= 2025; y++) {
    const d = await json(`${SITE}/mma/ufc/scoreboard?dates=${y}0101-${y}1231&limit=1000`);
    for (const e of d?.events ?? []) {
      for (const c of e.competitions ?? []) {
        if (!c.status?.type?.completed) continue;
        const [a, b] = c.competitors ?? [];
        if (!a || !b) continue;
        const w = a.winner === true ? 0 : b.winner === true ? 1 : -1; // -1: draw or no contest
        for (const x of [a, b]) names[x.id] = x.athlete?.displayName ?? x.id;
        fights.push([c.date.slice(0, 10), a.id, b.id, w, c.type?.abbreviation ?? ""]);
      }
    }
    console.log("ufc", y, fights.length);
  }
  fights.sort((p, q) => p[0].localeCompare(q[0]));
  return { names, fights };
}

const LEAGUES = [
  ["eng.1", "Premier League"],
  ["esp.1", "LaLiga"],
  ["ger.1", "Bundesliga"],
  ["ita.1", "Serie A"],
  ["fra.1", "Ligue 1"],
];

async function soccer() {
  const out = [];
  for (const [code, name] of LEAGUES) {
    for (let s = 2014; s <= 2024; s++) {
      const d = await json(`${STAND}/soccer/${code}/standings?season=${s}`);
      const entries = d?.children?.[0]?.standings?.entries ?? [];
      if (!entries.length) continue;
      const stat = (e, k) => e.stats.find((x) => x.name === k)?.value ?? null;
      const rows = entries.map((e) => ({
        id: e.team.id,
        team: e.team.displayName,
        gp: stat(e, "gamesPlayed"),
        pts: stat(e, "points"),
        gd: stat(e, "pointDifferential"),
      }));
      rows.sort((a, b) => b.pts - a.pts || b.gd - a.gd);
      out.push({ league: code, name, season: s, teams: rows.map((r, i) => [r.id, r.team, i + 1, r.gp, r.pts, r.gd]) });
    }
    console.log("soccer", code, out.length);
  }
  return out;
}

const [u, s] = await Promise.all([ufc(), soccer()]);
const data = {
  source: {
    ufc: `${SITE}/mma/ufc/scoreboard?dates=YYYY0101-YYYY1231`,
    soccer: `${STAND}/soccer/{league}/standings?season=YYYY`,
    fetchedAt: new Date().toISOString(),
    note: "ESPN public endpoints. Fight rows: [date, fighterA, fighterB, winner index (0, 1, or -1 for draw/no contest), weight class]. Table rows: [teamId, team, rank, played, points, goal difference].",
  },
  ufc: u,
  soccer: s,
};
await writeFile(new URL("../public/data/history.json", import.meta.url), JSON.stringify(data));
console.log("fights", u.fights.length, "fighters", Object.keys(u.names).length, "tables", s.length);
