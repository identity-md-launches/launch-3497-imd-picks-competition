import { useEffect, useState } from "react";
import { formatUnits } from "viem";
import { LEAGUES, PICKS_ABI } from "../lib/config";
import { readGames, readPurchase, reader, type Deployment } from "../lib/chain";
import { findResult } from "../lib/espn";
import { num, pct, signed, walletError } from "../lib/format";
import { americanImplied, bestBet, grade, loadDelivered, type Graded } from "../lib/report";
import { brier, buckets, type Scored } from "../intel/calibration";

export type Row = Graded & { id: string; label: string; selection: string; verified: boolean; swarmP: number | null; bookP: number | null; reasoning?: string };

export function summarize(rows: Row[]) {
  const g = rows.filter((r) => r.outcome === "win" || r.outcome === "loss");
  const wins = g.filter((r) => r.outcome === "win").length;
  const profit = g.reduce((s, r) => s + r.profit, 0);
  const both = g.filter((r) => r.swarmP !== null && r.bookP !== null);
  const sw: Scored[] = both.map((r) => ({ p: r.swarmP!, won: r.outcome === "win" }));
  const bk: Scored[] = both.map((r) => ({ p: r.bookP!, won: r.outcome === "win" }));
  return {
    graded: g.length, wins, losses: g.length - wins, hitRate: g.length ? wins / g.length : null, roi: g.length ? profit / g.length : null,
    noBets: rows.filter((r) => r.outcome === "no-bet").length, compared: both.length,
    swarmBrier: brier(sw), bookBrier: brier(bk), swarmBuckets: buckets(sw), bookBuckets: buckets(bk),
    failures: g.filter((r) => r.outcome === "loss").sort((a, b) => (b.swarmP ?? 0) - (a.swarmP ?? 0)).slice(0, 10),
  };
}

export function Record({ deployment }: { deployment: Deployment }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [burned, setBurned] = useState<bigint | null>(null);
  const c = deployment.address;
  useEffect(() => {
    if (!c) return;
    reader.readContract({ address: c, abi: PICKS_ABI, functionName: "totalBurned" }).then(setBurned, () => setBurned(null));
    (async () => {
      const n = await reader.readContract({ address: c, abi: PICKS_ABI, functionName: "purchaseCount" });
      const ids = await reader.readContract({ address: c, abi: PICKS_ABI, functionName: "purchaseIds", args: [n > 200n ? n - 200n : 0n, 200n] });
      const done = (await Promise.all(ids.map((id) => readPurchase(c, id)))).filter((p) => p.status === 2);
      const out: Row[] = [];
      for (const p of done) {
        try {
          const d = await loadDelivered(p.uri, p.resultHash);
          if (!d.report?.games) continue;
          const games = await readGames(c, p.id);
          for (const [i, g] of d.report.games.entries()) {
            const sg = games[i];
            if (!sg) continue;
            const res = await findResult(LEAGUES[sg.league], sg.eventId, sg.competitionId, g.start ?? new Date(p.paidAt * 1000).toISOString()).catch(() => null);
            const m = bestBet(g);
            const r = grade(m, res);
            if (r.outcome === "open") continue;
            out.push({ id: `${p.id}-${i}`, label: res?.label ?? g.matchup ?? `ESPN event ${sg.eventId}`, selection: m?.selection ?? "No bet", ...r, verified: d.verified, swarmP: num(m?.probability), bookP: num(m?.impliedProbability) ?? americanImplied(m?.americanOdds), reasoning: m?.reasoning });
          }
        } catch {}
      }
      setRows(out.filter((r) => r.verified));
    })().catch((e) => setErr(walletError(e)));
  }, [c]);
  const s = summarize(rows ?? []);
  const f3 = (x: number | null) => (x === null ? "n/a" : x.toFixed(3));
  return (
    <section className="stack">
      <div className="card">
        <h1 className="page-h">Track record</h1>
        <p className="muted">Every winner-market call in a delivered report is graded against ESPN's final result once the game ends. Spread, total and prop calls are not graded yet. Only reports whose result hash matches the one written onchain by the IMD Intake are counted. Nothing is edited or removed by hand.</p>
        <dl className="nums big">
          <div><dt>Graded calls</dt><dd>{rows ? s.graded : c ? "…" : "0"}</dd></div>
          <div><dt>Hit rate</dt><dd>{s.hitRate === null ? "n/a" : pct(s.hitRate)}</dd></div>
          <div><dt>Return per unit</dt><dd>{s.roi === null ? "n/a" : signed(s.roi)}</dd></div>
          <div><dt>IMD burned</dt><dd>{burned === null ? (c ? "…" : "0") : formatUnits(burned, 18)}</dd></div>
        </dl>
        {!c && <p className="note">No contract is deployed yet, so there are no graded calls. This page fills in from Ethereum as games settle.</p>}
        {err && <p className="note err">{err}</p>}
        <p className="fine">Past results do not predict future ones. Small samples mean little.</p>
      </div>
      <div className="card">
        <h2>Swarm against the bookmaker</h2>
        <p className="muted">The same graded calls scored twice: once with the Swarm's probability, once with the probability implied by the odds it was offered. Lower Brier score is better; 0.25 is a coin flip.</p>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th scope="col">Measure</th><th scope="col">Swarm</th><th scope="col">Bookmaker</th></tr></thead>
            <tbody>
              <tr><th scope="row">Brier score</th><td className="num">{f3(s.swarmBrier)}</td><td className="num">{f3(s.bookBrier)}</td></tr>
              <tr><th scope="row">Calls with both probabilities</th><td className="num">{s.compared}</td><td className="num">{s.compared}</td></tr>
              {s.swarmBuckets.map((b, i) => (
                <tr key={i}><th scope="row">Said {pct(b.lo)} to {pct(b.hi)}</th><td className="num">{pct(b.actual)} won of {b.n}</td><td className="num">{s.bookBuckets[i] ? `${pct(s.bookBuckets[i].actual)} won of ${s.bookBuckets[i].n}` : "n/a"}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {s.compared === 0 && <p className="fine">No graded call has both probabilities yet, so nothing is compared.</p>}
      </div>
      <div className="card">
        <h2>Failure review</h2>
        <p className="muted">The most confident calls that lost, first.</p>
        {s.failures.length ? (
          <ol className="ledger">{s.failures.map((r) => <li key={r.id}><span>{r.label}</span><span>{r.selection} at {r.swarmP === null ? "n/a" : pct(r.swarmP)}</span><span className="badge loss">Lost</span></li>)}</ol>
        ) : <p className="fine">No losing graded calls yet.</p>}
      </div>
      {rows && rows.length > 0 && (
        <ol className="ledger">
          {rows.map((r) => <li key={r.id}><span>{r.label}</span><span>{r.selection}</span><span className={`badge ${r.outcome}`}>{r.outcome === "no-bet" ? "No bet" : r.outcome === "win" ? `Won ${signed(r.profit)}` : "Lost -1.00"}</span></li>)}
        </ol>
      )}
    </section>
  );
}
