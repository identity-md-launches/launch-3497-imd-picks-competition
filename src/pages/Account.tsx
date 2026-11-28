import { useEffect, useState } from "react";
import { CHAIN_ID, LEAGUES, PICKS_ABI, REFUND_AFTER_S } from "../lib/config";
import { reader, readPurchase, writer, type Deployment, type Purchase } from "../lib/chain";
import { walletError } from "../lib/format";
import { getLimits, savedSlip, setLimits, usedToday } from "../lib/store";
import { activeProvider, useWallet } from "../lib/wallet";

const STATUS = ["", "Swarm working", "Report ready", "Failed: refund available", "Refunded"];

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p className="muted">{text}</p>
      <a className="btn primary" href="#/">Select games</a>
    </div>
  );
}

export function History({ deployment }: { deployment: Deployment }) {
  const { address } = useWallet();
  const [list, setList] = useState<Purchase[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const c = deployment.address;
  useEffect(() => {
    setList(null);
    if (!c || !address) return;
    reader.readContract({ address: c, abi: PICKS_ABI, functionName: "purchasesOf", args: [address] })
      .then((ids) => Promise.all([...ids].reverse().map((id) => readPurchase(c, id))))
      .then(setList)
      .catch((e) => setErr(walletError(e)));
  }, [c, address]);
  if (!c) return <Empty title="No slips yet" text="The IMD PICKS contract is not deployed yet, so nothing can be bought. Your slips will be listed here, read from Ethereum, once it is." />;
  if (!address) return <Empty title="Connect to see your slips" text="History is tied to the wallet that paid. Connect it to read your slips from the contract." />;
  if (err) return <p className="note err">{err}</p>;
  if (!list) return <p className="muted pad" role="status">Reading your slips from Ethereum…</p>;
  if (!list.length) return <Empty title="No slips yet" text="Select games and pay 1 IMD. Every report is saved here, tied to this wallet." />;
  return (
    <ol className="history">
      {list.map((p) => {
        const s = savedSlip(p.id);
        const late = p.status === 1 && Date.now() / 1000 > p.paidAt + REFUND_AFTER_S;
        return (
          <li key={p.id}>
            <a className="hist-row" href={`#/research/${p.id}`}>
              <span className={`badge s${late ? 3 : p.status}`}>{late ? "Late: refund available" : STATUS[p.status]}</span>
              <span className="hist-main">
                <span className="tname">{s ? s.games.map((g) => g.label).join(" · ") : `${p.gameCount} game slip`}</span>
                <span className="fine">{p.gameCount} game{p.gameCount === 1 ? "" : "s"} · {s ? [...new Set(s.games.map((g) => LEAGUES[g.league]?.sport))].join(", ") + " · " : ""}paid {new Date(p.paidAt * 1000).toLocaleDateString()}</span>
              </span>
              <span className="add">Open</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}

const BREAKS = [{ d: 1, t: "24 hours" }, { d: 7, t: "7 days" }, { d: 30, t: "30 days" }, { d: 365, t: "1 year" }];

export function PlaySafe({ deployment }: { deployment: Deployment }) {
  const { address, chainId } = useWallet();
  const [limits, setL] = useState(getLimits());
  const [until, setUntil] = useState<number | null>(null);
  const [days, setDays] = useState(7);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const c = deployment.address;
  useEffect(() => {
    if (!c || !address) return;
    reader.readContract({ address: c, abi: PICKS_ABI, functionName: "excludedUntil", args: [address] }).then((v) => setUntil(Number(v))).catch(() => setUntil(null));
  }, [c, address, busy]);
  async function exclude() {
    const p = activeProvider();
    if (!p || !address || !c) return;
    setBusy(true); setMsg(null);
    try {
      const h = await writer(p, address).writeContract({ address: c, abi: PICKS_ABI, functionName: "selfExclude", args: [BigInt(days * 86400)] });
      await reader.waitForTransactionReceipt({ hash: h });
      setMsg("Done. This wallet cannot pay for slips until the period ends, and it cannot be shortened.");
    } catch (e) { setMsg(walletError(e)); } finally { setBusy(false); }
  }
  return (
    <section className="stack">
      <div className="card">
        <h1 className="page-h">Play safe</h1>
        <p>IMD PICKS sells research, not bets, and it never guarantees winnings. Sports are uncertain: even a strong edge loses often. Bet only money you can afford to lose, and only where betting is legal for you.</p>
        <ul className="facts">
          <li>United States: call or text 1-800-GAMBLER, or visit <a href="https://www.ncpgambling.org/help-treatment/" target="_blank" rel="noreferrer">ncpgambling.org</a>.</li>
          <li>United Kingdom: National Gambling Helpline 0808 8020 133, or <a href="https://www.begambleaware.org/" target="_blank" rel="noreferrer">begambleaware.org</a>.</li>
          <li>Elsewhere: <a href="https://www.gamblingtherapy.org/" target="_blank" rel="noreferrer">gamblingtherapy.org</a> offers free support in many languages.</li>
        </ul>
      </div>
      <div className="card">
        <h2>Daily limit</h2>
        <p className="muted">The most slips this browser will let you pay for in 24 hours. Used now: {usedToday(limits)}.</p>
        <label className="field">
          <span>Slips per 24 hours</span>
          <select value={limits.dailyMax} onChange={(e) => { const n = { ...limits, dailyMax: Number(e.target.value) }; setL(n); setLimits(n); }}>
            {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <div className="card">
        <h2>Take a break</h2>
        <p className="muted">Self-exclusion is enforced by the contract on Ethereum for this wallet. Once set it cannot be shortened, by you or anyone.</p>
        {until !== null && until * 1000 > Date.now() && <p className="callout ok">This wallet is excluded until {new Date(until * 1000).toLocaleString()}.</p>}
        <label className="field">
          <span>Exclude this wallet for</span>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>{BREAKS.map((b) => <option key={b.d} value={b.d}>{b.t}</option>)}</select>
        </label>
        <div className="actions">
          <button className="btn primary" disabled={!c || !address || chainId !== CHAIN_ID || busy} onClick={() => void exclude()}>{busy ? "Confirm in wallet…" : "Exclude this wallet"}</button>
          {!c ? <span className="fine">Available once the contract is deployed.</span> : !address ? <span className="fine">Connect the wallet to exclude.</span> : null}
        </div>
        {msg && <p className="note" role="status">{msg}</p>}
      </div>
    </section>
  );
}
