import { useEffect, useState } from "react";
import type { Address, Hex } from "viem";
import { LEAGUES, PICKS_ABI, REFUND_AFTER_S } from "../lib/config";
import { readGames, readPurchase, reader, writer, type Purchase, type SlipGame } from "../lib/chain";
import { num, pct, signed, walletError } from "../lib/format";
import { americanImplied, bestBet, independentLegs, loadDelivered, type Delivered, type GameReport, type Market } from "../lib/report";
import { savedSlip } from "../lib/store";
import { activeProvider, useWallet } from "../lib/wallet";

const POLL = 20000;
const AGENTS = ["Competition analyst", "Upset investigator", "Underdog advocate", "Winner analyst", "Spread analyst", "Totals analyst", "Props analyst", "Challenger", "Consensus"];
const odds = (v: unknown) => (num(v) === null ? "n/a" : `${(v as number) > 0 ? "+" : ""}${v}`);
const prob = (v: unknown) => (num(v) === null ? "n/a" : pct(v as number));

function Bar({ m }: { m: Market }) {
  const p = num(m.probability), lo = num(m.low), hi = num(m.high);
  const mk = num(m.impliedProbability) ?? americanImplied(m.americanOdds);
  if (p === null) return <span className="fine">No probability given</span>;
  return (
    <span className="pbar" role="img" aria-label={`Swarm ${pct(p)}${lo !== null && hi !== null ? `, range ${pct(lo)} to ${pct(hi)}` : ""}${mk !== null ? `, market implies ${pct(mk)}` : ""}`}>
      {lo !== null && hi !== null && <span className="band" style={{ insetInlineStart: pct(lo), width: pct(Math.max(0, hi - lo)) }} />}
      <span className="fill" style={{ width: pct(p) }} />
      {mk !== null && <span className="tick" style={{ insetInlineStart: pct(mk) }} />}
    </span>
  );
}

function Competition({ c }: { c: NonNullable<GameReport["competition"]> }) {
  return (
    <details open>
      <summary>Strength of competition</summary>
      {c.sides?.length ? (
        <dl className="factors">
          {c.sides.map((s, i) => (
            <div key={i}>
              <dt>{s.name ?? `Side ${i + 1}`}{num(s.rating) !== null ? ` · rating ${Math.round(s.rating!)}` : ""}</dt>
              <dd>{[s.tags?.join(", "), s.leagueLevel, num(s.opponentQuality) !== null ? `opponent quality ${s.opponentQuality} of 100` : null, num(s.eliteExperience) !== null ? `${s.eliteExperience} elite outings` : null, s.notes].filter(Boolean).join(" · ")}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {num(c.independentProbability) !== null && <p><b>Independent probability, set before odds.</b> {pct(c.independentProbability!)}{num(c.independentLow) !== null && num(c.independentHigh) !== null ? `, range ${pct(c.independentLow!)} to ${pct(c.independentHigh!)}` : ""}.</p>}
      {c.favoriteCouldLose?.length ? <><h4>Why the favorite could lose</h4><ul className="facts">{c.favoriteCouldLose.map((x, i) => <li key={i}>{x}</li>)}</ul></> : null}
      {c.underdogCouldWin?.length ? <><h4>Why the underdog could win</h4><ul className="facts">{c.underdogCouldWin.map((x, i) => <li key={i}>{x}</li>)}</ul></> : null}
      {c.historicalBase && <p className="fine">Historical base rate: {c.historicalBase}</p>}
    </details>
  );
}

function GamePanel({ g }: { g: GameReport }) {
  const [open, setOpen] = useState<number | null>(null);
  const best = bestBet(g);
  return (
    <div className="game-report">
      <div className="verdict">
        <span className={`badge ${best ? "bet" : "nobet"}`}>{best ? "Bet" : "No bet"}</span>
        <div><h3>{g.matchup ?? "Game"}</h3><p className="fine">{g.league ?? ""}{g.start ? ` · ${new Date(g.start).toLocaleString()}` : ""} · Uncertainty {g.uncertainty ?? "n/a"}</p></div>
      </div>
      {best && <p className="best">{best.market}: <strong>{best.selection}</strong>{num(best.line) !== null ? ` ${best.line}` : ""} at {odds(best.americanOdds)} · EV {num(best.expectedValue) === null ? "n/a" : `${signed(best.expectedValue!)} per unit`}</p>}
      {g.summary && <p>{g.summary}</p>}
      <div className="markets" role="list">
        {(g.markets ?? []).map((m, i) => (
          <div role="listitem" className="market" key={i}>
            <button className="market-row" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              <span className="mk">{m.market ?? "market"}</span>
              <span className="tname">{m.selection ?? "n/a"}{num(m.line) !== null ? ` ${m.line}` : ""}</span>
              <Bar m={m} />
              <span className="num">{prob(m.probability)}</span>
              <span className="num">{odds(m.americanOdds)}</span>
              <span className={`num ${num(m.expectedValue) !== null && m.expectedValue! > 0 ? "pos" : ""}`}>{num(m.expectedValue) === null ? "n/a" : signed(m.expectedValue!)}</span>
              <span className={`badge ${(m.verdict ?? "").toLowerCase() === "bet" ? "bet" : "nobet"}`}>{(m.verdict ?? "").toLowerCase() === "bet" ? "Bet" : "No bet"}</span>
            </button>
            {open === i && <p className="reason">{m.reasoning ?? "No reasoning given."}{m.bookmaker ? ` Odds from ${m.bookmaker}.` : ""}{num(m.low) !== null && num(m.high) !== null ? ` Range ${pct(m.low!)} to ${pct(m.high!)}.` : ""}</p>}
          </div>
        ))}
      </div>
      <p className="fine">Bar: Swarm probability, shaded range, tick at the market's implied probability. Tap a market for its reasoning.</p>
      {g.competition && <Competition c={g.competition} />}
      {g.factors && (
        <details>
          <summary>Research factors</summary>
          <dl className="factors">{Object.entries(g.factors).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v ?? "Not found. The Swarm leaves gaps empty rather than guess."}</dd></div>)}</dl>
        </details>
      )}
      {(g.agents?.length || g.challenges?.length || g.consensus) && (
        <details>
          <summary>Agents, challenges and consensus</summary>
          <dl className="factors">{(g.agents ?? []).map((a, i) => <div key={i}><dt>{a.role}</dt><dd>{a.conclusion}</dd></div>)}</dl>
          {g.challenges?.length ? <ul className="facts">{g.challenges.map((c, i) => <li key={i}>{c}</li>)}</ul> : null}
          {g.consensus && <p><b>Consensus.</b> {g.consensus}</p>}
        </details>
      )}
      {g.sources?.length ? (
        <details>
          <summary>Sources ({g.sources.length})</summary>
          <ul className="sources">
            {g.sources.map((s, i) => {
              const url = typeof s === "string" ? s : s.url ?? "";
              const safe = /^https?:\/\//i.test(url) ? url : undefined;
              const title = typeof s === "string" ? url : s.title ?? url;
              return <li key={i}>{safe ? <a href={safe} target="_blank" rel="noreferrer noopener">{title}</a> : title}{typeof s !== "string" && s.retrievedAt ? <span className="fine"> · read {s.retrievedAt}</span> : null}</li>;
            })}
          </ul>
        </details>
      ) : <p className="fine">No sources were cited for this game, so treat it with extra caution.</p>}
    </div>
  );
}

function ReportView({ d }: { d: Delivered }) {
  const [tab, setTab] = useState(0);
  const r = d.report;
  if (!r) return <p className="muted">The Swarm delivered no structured report. Read the full analysis below.</p>;
  const games = r.games ?? [];
  const c = r.combined ?? {};
  const ind = independentLegs(r);
  const g = games[Math.min(tab, games.length - 1)];
  return (
    <div className="report">
      <section className="combined" aria-labelledby="comb-h">
        <h3 id="comb-h">Whole slip</h3>
        <dl className="nums">
          <div><dt>Combined probability</dt><dd>{prob(c.probability)}{num(c.low) !== null && num(c.high) !== null ? <span className="fine"> {pct(c.low!)} to {pct(c.high!)}</span> : null}</dd></div>
          <div><dt>If independent</dt><dd>{ind.probability === null ? "n/a" : pct(ind.probability)}<span className="fine"> {ind.legs} bet{ind.legs === 1 ? "" : "s"}</span></dd></div>
          <div><dt>Risk</dt><dd>{c.risk ?? "n/a"}</dd></div>
        </dl>
        {c.correlation && <p><b>Correlation.</b> {c.correlation}</p>}
        {c.correlatedPairs?.length ? <ul className="facts">{c.correlatedPairs.map((x, i) => <li key={i}>{x.a} and {x.b}: {x.note}</li>)}</ul> : null}
        {c.riskNotes && <p><b>Risk.</b> {c.riskNotes}</p>}
        {c.recommendation && <p className="callout">{c.recommendation}</p>}
      </section>
      {games.length > 0 && (
        <>
          <div className="tabs" role="tablist" aria-label="Games in this report">
            {games.map((x, i) => <button key={i} role="tab" id={`tab-${i}`} aria-selected={i === tab} aria-controls="game-panel" className="chip" onClick={() => setTab(i)}>{x.matchup ?? `Game ${i + 1}`}{bestBet(x) ? "" : " · No bet"}</button>)}
          </div>
          <div id="game-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>{g && <GamePanel g={g} />}</div>
        </>
      )}
    </div>
  );
}

const ago = (s: number) => { const m = Math.floor(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

export function Research({ id, contract }: { id: Hex; contract: Address | null }) {
  const { address } = useWallet();
  const [p, setP] = useState<Purchase | null>(null);
  const [games, setGames] = useState<SlipGame[]>([]);
  const [d, setD] = useState<Delivered | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [checked, setChecked] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [refunding, setRefunding] = useState(false);
  const saved = savedSlip(id);
  const load = async () => {
    if (!contract) return;
    try {
      const x = await readPurchase(contract, id);
      setP(x); setChecked(Date.now()); setErr(null);
      if (!games.length) setGames(await readGames(contract, id));
      if (x.status === 2 && !d) setD(await loadDelivered(x.uri, x.resultHash));
    } catch (e) { setErr(walletError(e)); }
  };
  useEffect(() => { void load(); }, [contract, id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (p && p.status !== 1 && p.status !== 0) return;
    const t = setInterval(() => void load(), POLL);
    return () => clearInterval(t);
  }, [p?.status, contract, id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  async function refund() {
    const w = activeProvider();
    if (!w || !address || !contract) return;
    setRefunding(true);
    try {
      const h = await writer(w, address).writeContract({ address: contract, abi: PICKS_ABI, functionName: "claimRefund", args: [id] });
      await reader.waitForTransactionReceipt({ hash: h });
      await load();
    } catch (e) { setErr(walletError(e)); } finally { setRefunding(false); }
  }
  if (!contract) return <div className="empty"><h2>Research center</h2><p className="muted">No contract is deployed yet, so there is no paid research to follow.</p></div>;
  const st = p?.status ?? 0;
  const working = st === 1;
  const late = working && now / 1000 > (p?.paidAt ?? 0) + REFUND_AFTER_S;
  const mine = p && address && p.buyer.toLowerCase() === address.toLowerCase();
  const labels = saved?.games.map((g) => `${LEAGUES[g.league]?.name ?? ""}: ${g.label}`) ?? games.map((g) => `${LEAGUES[g.league]?.name ?? "Game"} event ${g.eventId}`);
  const stages = [
    { label: "Payment confirmed onchain", state: p && st > 0 ? "done" : "active", detail: p ? `Paid ${new Date(p.paidAt * 1000).toLocaleString()}` : undefined },
    { label: "Swarm job opened at the IMD Intake", state: p && st > 0 ? "done" : "todo", detail: p ? `Request ${p.id.slice(0, 10)}…` : undefined },
    { label: "Agents researching", state: working ? (late ? "failed" : "active") : st >= 2 ? (st === 2 ? "done" : "failed") : "todo", detail: working && p ? `${ago(now / 1000 - p.paidAt)} since payment` : st === 3 ? "The Swarm reported a failure" : st === 4 ? "Refunded" : undefined },
    { label: "Result written onchain", state: st === 2 ? "done" : "todo" },
    { label: "Report hash verified", state: d ? (d.verified ? "done" : "failed") : st === 2 ? "active" : "todo", detail: d ? (d.verified ? "keccak-256 matches the onchain hash" : "Hash mismatch: treat this report as untrusted") : undefined },
  ];
  return (
    <section className="research" aria-labelledby="rc-h">
      <div className="rc-head">
        <h1 id="rc-h">Research center</h1>
        <p className="muted">{labels.length} game{labels.length === 1 ? "" : "s"} · request {id.slice(0, 10)}…{saved?.tx ? <> · <a href={`https://etherscan.io/tx/${saved.tx}`} target="_blank" rel="noreferrer">payment</a></> : null}</p>
      </div>
      <div className="rc-grid">
        <ol className="stages" aria-label="Progress">
          {stages.map((s) => (
            <li key={s.label} className={`stage ${s.state}`}>
              <span className="pip" aria-hidden="true" />
              <span><b>{s.label}</b><span className="sr"> ({s.state === "done" ? "done" : s.state === "active" ? "in progress" : s.state === "failed" ? "failed" : "waiting"})</span>{s.detail ? <span className="fine block">{s.detail}</span> : null}</span>
            </li>
          ))}
        </ol>
        <div className={`agents ${working && !late ? "live" : ""}`}>
          <h2>Agents on this job</h2>
          <ul>
            {AGENTS.map((a) => {
              const seen = d?.report?.games?.some((g) => g.agents?.some((x) => (x.role ?? "").toLowerCase().includes(a.split(" ")[0].toLowerCase())));
              return <li key={a}><span className="lane" aria-hidden="true" /><span>{a}</span><span className="fine">{d ? (seen ? "Reported" : "Not in report") : working ? "Assigned" : "Waiting"}</span></li>;
            })}
          </ul>
          <p className="fine" role="status">{working ? `Checked Ethereum at ${checked ? new Date(checked).toLocaleTimeString() : "…"}. Next check in ${Math.max(0, Math.ceil(((checked ?? now) + POLL - now) / 1000))} s. Reports usually take hours.` : p ? "No longer polling." : "Reading the contract…"}</p>
        </div>
      </div>
      <ul className="slip-list compact">{labels.map((l) => <li key={l}><span className="tname">{l}</span></li>)}</ul>
      {err && <p className="note err">{err}</p>}
      {(st === 3 || late) && mine && (
        <div className="callout">
          <p>{late ? "No report after 14 days." : "The Swarm could not finish this report."} Claim the full 1 IMD back.</p>
          <button className="btn primary" disabled={refunding} onClick={() => void refund()}>{refunding ? "Refunding…" : "Claim 1 IMD refund"}</button>
        </div>
      )}
      {st === 2 && !mine && <p className="note">Connect the wallet that paid for this slip to open its report.</p>}
      {d && mine && (
        <>
          <ReportView d={d} />
          {d.analysis && <details><summary>Full written analysis</summary><div className="prose">{d.analysis.split(/\n{2,}/).map((x, i) => <p key={i}>{x.replace(/^#+\s*/, "")}</p>)}</div></details>}
          {d.jobId && <p className="fine"><a href={`https://explorer.imd.fun/jobs/${d.jobId}`} target="_blank" rel="noreferrer">Swarm job on the IMD explorer</a></p>}
          <p className="fine">Analysis, not a guarantee. Bet only what you can afford to lose. Help: 1-800-GAMBLER.</p>
        </>
      )}
    </section>
  );
}
