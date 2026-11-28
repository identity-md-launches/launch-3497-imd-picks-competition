import { useEffect, useMemo, useState } from "react";
import { MAX_GAMES, MIN_LEAD_MS, SPORTS, type Sport } from "../lib/config";
import { loadUpcoming, type GameEvent } from "../lib/espn";
import { dayLabel, timeLabel } from "../lib/format";
import { toggleGame, useSlip } from "../lib/store";
import { FieldArt } from "./Art";

export function Games({ initial }: { initial?: { events: GameEvent[]; failed: string[] } }) {
  const [events, setEvents] = useState<GameEvent[] | null>(initial?.events ?? null);
  const [failed, setFailed] = useState<string[]>(initial?.failed ?? []);
  const [error, setError] = useState<string | null>(null);
  const [sport, setSport] = useState<"All" | Sport>("All");
  const [q, setQ] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const slip = useSlip();
  const onSlip = useMemo(() => new Set(slip.map((g) => g.key)), [slip]);

  useEffect(() => {
    if (initial) return;
    const ac = new AbortController();
    loadUpcoming(ac.signal)
      .then((r) => { setEvents(r.events); setFailed(r.failed); })
      .catch((e) => !ac.signal.aborted && setError(String(e)));
    return () => ac.abort();
  }, [initial]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (events ?? []).filter((e) => (sport === "All" || e.league.sport === sport) && (!s || `${e.label} ${e.title} ${e.league.name}`.toLowerCase().includes(s))).slice(0, 120);
  }, [events, sport, q]);
  const counts = useMemo(() => Object.fromEntries(SPORTS.map((s) => [s, (events ?? []).filter((e) => e.league.sport === s).length])), [events]);

  const tap = (e: GameEvent) => {
    const r = toggleGame(e);
    setHint(r === "full" ? `A slip holds at most ${MAX_GAMES} games. Remove one to add this game.` : r === "too-soon" ? "This game starts in under 3 hours, too soon for the Swarm to research it." : null);
  };

  let lastDay = "";
  return (
    <section aria-labelledby="games-h" className="games">
      <h2 id="games-h" className="sr">Upcoming games</h2>
      <div className="filters">
        <div className="chips" role="group" aria-label="Filter by sport">
          {(["All", ...SPORTS] as const).map((s) => (
            <button key={s} className="chip" aria-pressed={sport === s} onClick={() => setSport(s)}>
              {s}{events && s !== "All" ? <span className="count">{counts[s]}</span> : null}
            </button>
          ))}
        </div>
        <label className="search">
          <span className="sr">Search teams, fighters or players</span>
          <input type="search" placeholder="Search teams, fighters, players" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      <p className="hint" role="status">{hint ?? `Tap a game to add it to your slip. Up to ${MAX_GAMES} games, 1 IMD in total.`}</p>
      {error && <p className="note err">Games could not load: {error}</p>}
      {!events && !error && <ul className="grid" aria-hidden="true">{[0, 1, 2, 3].map((i) => <li key={i} className="game skeleton" />)}</ul>}
      {events && events.length === 0 && failed.length > 0 && <p className="note err">Schedules did not load from ESPN for: {failed.join(", ")}. Reload the page to try again.</p>}
      {events && shown.length === 0 && !(events.length === 0 && failed.length > 0) && (
        <p className="muted pad">No upcoming {sport === "All" ? "" : `${sport} `}games{q ? " match that search" : " on the schedule right now"}. Team sports show the next 7 days, UFC and tennis the next 30.</p>
      )}
      <ul className="grid">
        {shown.map((e) => {
          const day = dayLabel(e.start);
          const header = day !== lastDay ? ((lastDay = day), <li key={`d-${day}`} className="day"><h3>{day}</h3></li>) : null;
          const on = onSlip.has(e.key);
          const soon = new Date(e.start).getTime() - Date.now() < MIN_LEAD_MS;
          return [
            header,
            <li key={e.key}>
              <button className="game" aria-pressed={on} onClick={() => tap(e)} disabled={soon && !on}>
                <FieldArt sport={e.league.sport} className="game-art" />
                <span className="game-meta"><span className="league">{e.league.name}</span><span>{timeLabel(e.start)}</span></span>
                <span className="teams">
                  {e.competitors.map((c) => (
                    <span key={c.name} className="team">
                      {c.logo ? <img src={c.logo} alt="" width={28} height={28} loading="lazy" /> : <span className="dot" aria-hidden="true" />}
                      <span className="tname">{c.name}</span>
                    </span>
                  ))}
                </span>
                <span className="game-foot">
                  <span className="fine">{e.league.teams ? e.venue ?? "" : e.title}{e.odds ? ` · Line ${e.odds}` : ""}</span>
                  <span className="add">{soon && !on ? "Starts too soon" : on ? "On your slip" : "Add to slip"}</span>
                </span>
              </button>
            </li>,
          ];
        })}
      </ul>
      {failed.length > 0 && (events?.length ?? 0) > 0 && <p className="fine pad">Not loaded right now: {failed.join(", ")}.</p>}
      <p className="fine pad">Schedules and lines from ESPN's public scoreboard. Browsing and building a slip are free.</p>
    </section>
  );
}
