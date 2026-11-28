import { useEffect, useMemo, useState } from "react";
import { SPORTS, type Sport } from "../lib/config";
import { pct, signed } from "../lib/format";
import { backtestSoccer, backtestUfc, type History, type Rate, type SoccerResult, type UfcResult } from "../intel/backtest";
import { devig, impliedFromOdds } from "../intel/calibration";
import { LADDERS, matchup, SKILLS, verdict, WEAKNESSES, type Profile, type Skill, type Weakness } from "../intel/soc";

/** Hypothetical example inputs matching the brief's case. Not real athletes. */
export const EXAMPLE: { sport: Sport; a: Profile; b: Profile } = {
  sport: "UFC",
  a: { name: "Unbeaten newcomer", level: "reg", wins: 15, losses: 0, oppQuality: 30, eliteExp: 0, age: 26, recentWins: 5, stoppageLosses: 0, cardio: 55, pressure: 45, adversityWins: 0, weaknesses: ["Takedown defense"], skills: ["Power"] },
  b: { name: "UFC veteran", level: "ufc", wins: 22, losses: 9, oppQuality: 70, eliteExp: 14, age: 31, recentWins: 3, stoppageLosses: 1, cardio: 65, pressure: 60, adversityWins: 3, weaknesses: [], skills: ["Elite wrestling or grappling", "Big-game experience"] },
};

/** Debut penalty in rating points, read off the measured debutant-vs-veteran win rate. */
export const penaltyFrom = (r: Rate) => Math.round(400 * Math.log10((1 - r.rate) / r.rate));

/**
 * A number input that keeps the typed text, so clearing a field and typing "34" is not clamped
 * on the first keystroke. The model only sees whole numbers inside [lo, hi]; on blur the field
 * shows the value the model is using.
 */
export function NumField({ label, lo, hi, value, onValue }: { label: string; lo: number; hi: number; value: number; onValue: (v: number) => void }) {
  const [raw, setRaw] = useState(String(value));
  useEffect(() => { if (Number(raw) !== value || raw === "") setRaw(String(value)); }, [value]);
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" inputMode="numeric" min={lo} max={hi} step={1} value={raw}
        onChange={(e) => {
          const t = e.target.value;
          setRaw(t);
          const v = Number(t);
          if (t.trim() !== "" && Number.isInteger(v) && v >= lo && v <= hi) onValue(v);
        }}
        onBlur={() => setRaw(String(value))} />
    </label>
  );
}

function Side({ sport, p, set, title }: { sport: Sport; p: Profile; set: (p: Profile) => void; title: string }) {
  const n = (k: keyof Profile, lo: number, hi: number, label: string) => (
    <NumField key={k} label={label} lo={lo} hi={hi} value={p[k] as number} onValue={(v) => set({ ...p, [k]: v })} />
  );
  const toggle = <T extends string>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <fieldset className="side">
      <legend>{title}</legend>
      <label className="field"><span>Name</span><input value={p.name} maxLength={40} onChange={(e) => set({ ...p, name: e.target.value })} /></label>
      <label className="field">
        <span>Where the record was built</span>
        <select value={p.level} onChange={(e) => set({ ...p, level: e.target.value })}>{LADDERS[sport].map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
      </label>
      <div className="pair">{n("wins", 0, 200, "Wins")}{n("losses", 0, 200, "Losses")}</div>
      <div className="pair">{n("oppQuality", 0, 100, "Opponent quality, 0 to 100")}{n("eliteExp", 0, 100, "Elite-level outings")}</div>
      <div className="pair">{n("age", 15, 50, "Age")}{n("recentWins", 0, 5, "Wins in last 5")}</div>
      <div className="pair">{n("stoppageLosses", 0, 30, "Times stopped or routed")}{n("adversityWins", 0, 30, "Wins from behind")}</div>
      <div className="pair">{n("cardio", 0, 100, "Cardio, 0 to 100")}{n("pressure", 0, 100, "Big-game record, 0 to 100")}</div>
      <div className="flags" role="group" aria-label={`${title} technical weaknesses`}>
        <span className="fine">Technical weaknesses</span>
        {WEAKNESSES.map((w) => <button type="button" key={w} className="chip" aria-pressed={p.weaknesses.includes(w)} onClick={() => set({ ...p, weaknesses: toggle<Weakness>(p.weaknesses, w) })}>{w}</button>)}
      </div>
      <div className="flags" role="group" aria-label={`${title} transferable skills`}>
        <span className="fine">Transferable skills</span>
        {SKILLS.map((s) => <button type="button" key={s} className="chip" aria-pressed={p.skills.includes(s)} onClick={() => set({ ...p, skills: toggle<Skill>(p.skills, s) })}>{s}</button>)}
      </div>
    </fieldset>
  );
}

function Lab({ penalty }: { penalty: number | null }) {
  const [sport, setSport] = useState<Sport>(EXAMPLE.sport);
  const [a, setA] = useState<Profile>(EXAMPLE.a);
  const [b, setB] = useState<Profile>(EXAMPLE.b);
  const [oa, setOa] = useState("");
  const [ob, setOb] = useState("");
  const [fmt, setFmt] = useState<"american" | "decimal">("american");
  const m = useMemo(() => matchup(sport, a, b, penalty ?? undefined), [sport, a, b, penalty]);
  const changeSport = (s: Sport) => {
    setSport(s);
    const top = LADDERS[s][0].id, low = LADDERS[s].at(-1)!.id;
    setA({ ...a, level: low });
    setB({ ...b, level: top });
  };
  const ia = impliedFromOdds(Number(oa), fmt), ib = impliedFromOdds(Number(ob), fmt);
  const market = ia !== null && ib !== null ? devig(ia, ib) : null;
  const decA = fmt === "decimal" ? Number(oa) : Number(oa) > 0 ? 1 + Number(oa) / 100 : 1 + 100 / Math.abs(Number(oa));
  const v = market ? verdict(m.p, m.low, m.high, market.a, decA) : null;
  const vb = market ? verdict(1 - m.p, 1 - m.high, 1 - m.low, market.b, fmt === "decimal" ? Number(ob) : Number(ob) > 0 ? 1 + Number(ob) / 100 : 1 + 100 / Math.abs(Number(ob))) : null;
  const fav = m.favorite === "a" ? a.name : b.name;
  const dog = m.favorite === "a" ? b.name : a.name;
  return (
    <section className="card" aria-labelledby="lab-h">
      <h2 id="lab-h">Rate a matchup</h2>
      <p className="muted">Enter both sides. The model rates each on one scale, then sets its own probability. Bookmaker odds are read only in step 3.</p>
      <div className="chips" role="group" aria-label="Sport">
        {SPORTS.map((s) => <button key={s} className="chip" aria-pressed={sport === s} onClick={() => changeSport(s)}>{s}</button>)}
      </div>
      <div className="lab">
        <Side sport={sport} p={a} set={setA} title="Side A" />
        <Side sport={sport} p={b} set={setB} title="Side B" />
      </div>
      <div className="lab-out">
        <h3>1. Strength of competition</h3>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th scope="col">Side</th><th scope="col">Rating</th><th scope="col">Profile</th></tr></thead>
            <tbody>
              {[{ p: a, r: m.a }, { p: b, r: m.b }].map(({ p, r }) => (
                <tr key={p.name + r.rating}><th scope="row">{p.name}</th><td className="num">{Math.round(r.rating)}</td><td>{r.tags.join(", ")}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <details>
          <summary>How each rating was built</summary>
          <div className="lab">
            {[{ p: a, r: m.a }, { p: b, r: m.b }].map(({ p, r }) => (
              <dl className="factors" key={p.name}>
                <div><dt>{p.name}</dt><dd>Starts at 1500, the elite-league average.</dd></div>
                {r.parts.map((x) => <div key={x.label}><dt>{x.label}</dt><dd className="num">{x.points > 0 ? "+" : ""}{Math.round(x.points)}</dd></div>)}
              </dl>
            ))}
          </div>
        </details>
        <h3>2. Independent probability</h3>
        <p className="big-p" aria-live="polite"><b>{a.name} {pct(m.p)}</b> · {b.name} {pct(1 - m.p)}</p>
        <p className="fine">Range for {a.name}: {pct(m.low)} to {pct(m.high)}. The range widens with small samples and little elite experience.</p>
        <div className="lab">
          <div>
            <h4>Why {fav} could lose</h4>
            <ul className="facts">{m.favoriteCouldLose.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
          <div>
            <h4>Why {dog} could win</h4>
            <ul className="facts">{m.underdogCouldWin.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </div>
        <h3>3. Compare with the bookmaker</h3>
        <div className="pair odds">
          <label className="field"><span>Odds format</span><select value={fmt} onChange={(e) => setFmt(e.target.value as "american" | "decimal")}><option value="american">American, like -150</option><option value="decimal">Decimal, like 2.50</option></select></label>
          <label className="field"><span>{a.name} odds</span><input inputMode="decimal" placeholder={fmt === "american" ? "+240" : "3.40"} value={oa} onChange={(e) => setOa(e.target.value)} /></label>
          <label className="field"><span>{b.name} odds</span><input inputMode="decimal" placeholder={fmt === "american" ? "-300" : "1.33"} value={ob} onChange={(e) => setOb(e.target.value)} /></label>
        </div>
        {market && v && vb ? (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th scope="col">Side</th><th scope="col">Model</th><th scope="col">Market, margin removed</th><th scope="col">Edge</th><th scope="col">EV per unit</th><th scope="col">Verdict</th></tr></thead>
              <tbody>
                <tr><th scope="row">{a.name}</th><td className="num">{pct(m.p)}</td><td className="num">{pct(market.a)}</td><td className="num">{signed(v.edge * 100)} pts</td><td className="num">{signed(v.ev)}</td><td><span className={`badge ${v.bet ? "bet" : "nobet"}`}>{v.bet ? "Bet" : "No bet"}</span></td></tr>
                <tr><th scope="row">{b.name}</th><td className="num">{pct(1 - m.p)}</td><td className="num">{pct(market.b)}</td><td className="num">{signed(vb.edge * 100)} pts</td><td className="num">{signed(vb.ev)}</td><td><span className={`badge ${vb.bet ? "bet" : "nobet"}`}>{vb.bet ? "Bet" : "No bet"}</span></td></tr>
              </tbody>
            </table>
          </div>
        ) : <p className="fine">Enter both prices to compare. Leave them empty to keep the call independent.</p>}
        {market && <p className="fine">Bookmaker margin: {pct(market.margin)}. {v?.reason}</p>}
      </div>
    </section>
  );
}

const RateRow = ({ r }: { r: Rate }) => (
  <tr><th scope="row">{r.label}</th><td className="num">{pct(r.rate)}</td><td className="num">{pct(r.ci[0])} to {pct(r.ci[1])}</td><td className="num">{r.n}</td></tr>
);

function UfcTable({ u }: { u: UfcResult }) {
  return (
    <>
      <h3>UFC: newcomers against veterans</h3>
      <p className="muted">{u.fights.toLocaleString()} completed UFC bouts on ESPN from {u.from} to {u.to}. Bouts from 2017 on are scored ({u.evaluated.toLocaleString()} with a winner); 2014 to 2016 only builds experience counts, so a debutant is a fighter first seen in 2017 or later.</p>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th scope="col">Situation</th><th scope="col">Won</th><th scope="col">95% range</th><th scope="col">Bouts</th></tr></thead>
          <tbody>
            {[u.debutVsVeteran, u.debutVsMid, u.debutVsDebut, u.vetVsDebut, u.vetSlideVsYounger, u.debutWinnerNext, u.debutLoserNext].map((r) => <RateRow key={r.label} r={r} />)}
          </tbody>
        </table>
      </div>
      <h4>Debutant against a veteran, by age gap</h4>
      <p className="muted">The same debutant-against-veteran bouts, split by the debutant's age minus the veteran's on fight night. Ages come from ESPN birth dates ({u.dobCoverage.known.toLocaleString()} of {u.dobCoverage.fighters.toLocaleString()} fighters); {u.ageKnown.toLocaleString()} of {u.debutVsVeteran.n.toLocaleString()} bouts have both.</p>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th scope="col">Situation</th><th scope="col">Won</th><th scope="col">95% range</th><th scope="col">Bouts</th></tr></thead>
          <tbody>{u.byAgeGap.map((r) => <RateRow key={r.label} r={r} />)}</tbody>
        </table>
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th scope="col">Veteran's age</th><th scope="col">Veteran won</th><th scope="col">95% range</th><th scope="col">Bouts</th></tr></thead>
          <tbody>{u.vetByAge.map((r) => <RateRow key={r.label} r={r} />)}</tbody>
        </table>
      </div>
      <h4>Does more UFC experience win?</h4>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th scope="col">Experience gap</th><th scope="col">More experienced side won</th><th scope="col">95% range</th><th scope="col">Bouts</th></tr></thead>
          <tbody>{u.byExpGap.map((r) => <RateRow key={r.label} r={r} />)}</tbody>
        </table>
      </div>
      <h4>Out-of-sample check</h4>
      <p className="muted">An Elo rating fitted on 2017 to 2021 picked a debut rating of {u.fit.offset >= 0 ? "+" : ""}{u.fit.offset} points against the pool. Scored on {u.test.n.toLocaleString()} bouts from 2022 on, which the fit never saw:</p>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th scope="col">Forecast</th><th scope="col">Brier score</th><th scope="col">Log loss</th></tr></thead>
          <tbody>
            <tr><th scope="row">Coin flip</th><td className="num">{u.test.brierCoin.toFixed(4)}</td><td className="num">0.6931</td></tr>
            <tr><th scope="row">Elo, debut at the pool average</th><td className="num">{u.test.brierZero.toFixed(4)}</td><td className="num">{u.test.logZero.toFixed(4)}</td></tr>
            <tr><th scope="row">Elo, fitted debut rating</th><td className="num">{u.test.brierFitted.toFixed(4)}</td><td className="num">{u.test.logFitted.toFixed(4)}</td></tr>
          </tbody>
        </table>
      </div>
      <h4>Calibration on the test bouts</h4>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th scope="col">Favorite's forecast</th><th scope="col">Forecast mean</th><th scope="col">Favorite won</th><th scope="col">Bouts</th></tr></thead>
          <tbody>{u.test.buckets.map((b) => <tr key={b.lo}><th scope="row">{pct(b.lo)} to {pct(b.hi)}</th><td className="num">{pct(b.predicted)}</td><td className="num">{pct(b.actual)}</td><td className="num">{b.n}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

function SoccerTable({ s }: { s: SoccerResult }) {
  const ppg = (x: number) => x.toFixed(2);
  return (
    <>
      <h3>Soccer: promoted clubs</h3>
      <p className="muted">Final ESPN tables, seasons 2015-16 to 2024-25. A club is promoted when it was not in the previous season's table.</p>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th scope="col">League</th><th scope="col">Promoted clubs</th><th scope="col">Points per game, promoted</th><th scope="col">Points per game, others</th><th scope="col">Bottom three</th><th scope="col">Top half</th></tr></thead>
          <tbody>
            {[...s.rows, s.total].map((r) => <tr key={r.league}><th scope="row">{r.league}</th><td className="num">{r.promoted}</td><td className="num">{ppg(r.ppgPromoted)}</td><td className="num">{ppg(r.ppgOthers)}</td><td className="num">{r.relegated}</td><td className="num">{r.topHalf}</td></tr>)}
          </tbody>
        </table>
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th scope="col">Situation</th><th scope="col">Rate</th><th scope="col">95% range</th><th scope="col">Clubs</th></tr></thead>
          <tbody>
            <RateRow r={s.relegationRate} /><RateRow r={s.topHalfRate} /><RateRow r={s.secondSeason.relegatedSecond} />
          </tbody>
        </table>
      </div>
      <p className="fine">Clubs that survived: {ppg(s.secondSeason.ppgFirst)} points per game in their first season, {ppg(s.secondSeason.ppgSecond)} in the next ({s.secondSeason.n} clubs).</p>
    </>
  );
}

export function Intel() {
  const [h, setH] = useState<History | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    fetch("./data/history.json").then((r) => (r.ok ? r.json() : Promise.reject(new Error(`history.json: ${r.status}`)))).then(setH).catch((e) => setErr(String(e)));
  }, []);
  const ufc = useMemo(() => (h ? backtestUfc(h) : null), [h]);
  const soccer = useMemo(() => (h ? backtestSoccer(h) : null), [h]);
  const penalty = ufc ? penaltyFrom(ufc.debutVsVeteran) : null;
  return (
    <section className="stack">
      <div className="card">
        <h1 className="page-h">Swarm intelligence</h1>
        <p>A 15-0 record from a small promotion is not a 22-9 UFC record. Each Swarm job is pointed to a protocol that rates opponent quality, league level and elite experience before reading a price, and has two agents argue the upset case first.</p>
        <ol className="facts">
          <li><b>Rate strength of competition.</b> Record weighted by opponent quality, the step up in league, elite experience, age, durability, cardio, pressure, adversity, technical weaknesses and transferable skills.</li>
          <li><b>Argue the upset.</b> One agent investigates why the favorite could lose, another why the underdog could win, without seeing each other.</li>
          <li><b>Price it blind.</b> The independent probability and its range are written down before bookmaker odds are opened.</li>
          <li><b>Compare and decide.</b> Bet only when expected value clears 3% and the market price sits outside the model's range. Otherwise No bet.</li>
          <li><b>Grade and recalibrate.</b> Every settled call is scored against the bookmaker on the <a href="#/record">track record</a>; the most confident misses are reviewed first.</li>
        </ol>
        <p className="fine">The protocol each job points the Swarm to is published as <a href="./swarm-protocol.json">swarm-protocol.json</a>. Historical tendencies set priors; none of them is treated as a rule.</p>
      </div>
      <Lab penalty={penalty} />
      <div className="card">
        <h2>Backtest on verified history</h2>
        <p className="muted">Computed in your browser from <a href="./data/history.json">history.json</a>, which is ESPN's public record of every bout and final table, unedited. {penalty !== null && ufc ? `The lab above prices a debut at ${penalty} rating points, read from the ${pct(ufc.debutVsVeteran.rate)} debutant win rate against veterans.` : ""}</p>
        {err && <p className="note err">History could not load: {err}</p>}
        {!h && !err && <p className="muted" role="status">Loading history…</p>}
        {ufc && <UfcTable u={ufc} />}
        {soccer && <SoccerTable s={soccer} />}
        <h3>What this data cannot show</h3>
        <ul className="facts">
          <li>Closing odds are not in ESPN's historical bout data, so these tables do not adjust for them. Opponent quality is adjusted only through the Elo pass. Age is split out only for debutants against veterans, and bouts where ESPN lists no birth date are left out of those two tables.</li>
          <li>A fighter returning after three or more years away is counted as a debutant.</li>
          <li>Ranges are 95% Wilson intervals. Where a range crosses 50%, the tendency is not established.</li>
        </ul>
      </div>
    </section>
  );
}
