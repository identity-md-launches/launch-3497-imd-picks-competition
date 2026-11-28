import { useEffect, useMemo, useRef, useState } from "react";
import { decodeEventLog, formatUnits, type Hex } from "viem";
import { CHAIN_ID, ERC20_ABI, GAS, IMD_TOKEN, LEAGUES, MAX_GAMES, PICKS_ABI, PRICE, SPLIT } from "../lib/config";
import { checkBudget, readBuyerState, reader, slipKeyOf, writer, ZERO_HASH, type Budget, type BuyerState, type Deployment } from "../lib/chain";
import { dateTime, imd, walletError } from "../lib/format";
import { clearSlip, getLimits, getPending, logPurchase, removeGame, saveSlip, setLimits, setPending, staleGames, usedToday, useSlip } from "../lib/store";
import { activeProvider, useWallet } from "../lib/wallet";

export function Slip({ onCheckout }: { onCheckout: () => void }) {
  const slip = useSlip();
  const stale = new Set(staleGames(slip).map((g) => g.key));
  return (
    <div className="slip">
      <div className="slip-head"><h2>Your slip</h2><span className="slip-count">{slip.length} of {MAX_GAMES}</span></div>
      <div className="meter" aria-hidden="true"><span style={{ width: `${(slip.length / MAX_GAMES) * 100}%` }} /></div>
      {slip.length === 0 ? (
        <p className="muted">Add upcoming games from any sport. You choose games only. The Swarm decides what, if anything, is worth betting.</p>
      ) : (
        <ol className="slip-list">
          {slip.map((g) => (
            <li key={g.key} className={stale.has(g.key) ? "stale" : undefined}>
              <span className="slip-game">
                <span className="tname">{g.label}</span>
                <span className="fine">{LEAGUES[g.league].name} · {dateTime(g.start)}{stale.has(g.key) ? " · starts too soon, remove it" : ""}</span>
              </span>
              <button className="x" aria-label={`Remove ${g.label}`} onClick={() => removeGame(g.key)}>×</button>
            </li>
          ))}
        </ol>
      )}
      <dl className="price">
        <div><dt>Swarm research · 50%</dt><dd>{SPLIT.swarm}</dd></div>
        <div><dt>Developer · 25%</dt><dd>{SPLIT.developer}</dd></div>
        <div><dt>Burned for good · 25%</dt><dd>{SPLIT.burn}</dd></div>
        <div className="total"><dt>Total for the whole slip</dt><dd>1 IMD</dd></div>
      </dl>
      <button className="btn primary block" disabled={slip.length === 0 || stale.size > 0} onClick={onCheckout}>
        {slip.length === 0 ? "Add a game to start" : `Review and pay for ${slip.length} game${slip.length > 1 ? "s" : ""}`}
      </button>
      {slip.length > 0 && <button className="btn ghost block" onClick={clearSlip}>Clear slip</button>}
      <p className="fine">Limits: 1 to {MAX_GAMES} games per slip, each starting at least 3 hours after payment. The slip is saved in this browser.</p>
    </div>
  );
}

export function PaySheet({ deployment, onClose, onPaid }: { deployment: Deployment; onClose: () => void; onPaid: (id: Hex) => void }) {
  const { address, chainId } = useWallet();
  const slip = useSlip();
  const [buyer, setBuyer] = useState<BuyerState | null>(null);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [gasPrice, setGasPrice] = useState<bigint | null>(null);
  const [adult, setAdult] = useState(getLimits().adult);
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState<"approve" | "buy" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const lock = useRef(false);
  const c = deployment.address;
  const { sorted, slipKey } = useMemo(() => slipKeyOf(slip), [slip]);
  const pending = getPending();

  const refresh = async () => {
    if (!c || !address) return setBuyer(null);
    try { setBuyer(await readBuyerState(c, address, slipKey)); } catch (e) { setErr(walletError(e)); }
  };
  useEffect(() => { void refresh(); }, [c, address, slipKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    checkBudget(c).then(setBudget);
    reader.getGasPrice().then(setGasPrice).catch(() => setGasPrice(null));
  }, [c]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);

  const limits = getLimits();
  const capped = usedToday(limits) >= limits.dailyMax;
  const paidBefore = !!buyer && buyer.prior !== ZERO_HASH;
  const excluded = !!buyer && buyer.excludedUntil * 1000 > Date.now();
  const stale = staleGames(slip);
  const inFlight = pending && pending.slipKey === slipKey && Date.now() - pending.at < 36e5;
  const blocker =
    slip.length === 0 ? "Your slip is empty."
    : slip.length > MAX_GAMES ? `A slip holds at most ${MAX_GAMES} games.`
    : stale.length ? "Remove games that start in under 3 hours."
    : !c ? "Payments open once the IMD PICKS contract is deployed on Ethereum. Building a slip stays free."
    : !budget ? "Verifying the Swarm execution budget…"
    : !budget.ok ? budget.note
    : !address ? "Connect a wallet to pay."
    : chainId !== CHAIN_ID ? "Switch your wallet to Ethereum."
    : !buyer ? "Reading your wallet…"
    : paidBefore ? null
    : inFlight ? "A payment for this slip is already on its way. Wait for it to confirm."
    : excluded ? `Your wallet is self-excluded until ${new Date(buyer.excludedUntil * 1000).toLocaleDateString()}.`
    : buyer.slots === 0n ? "The refund reserve is fully committed right now, so new slips are paused until open reports finish."
    : buyer.balance < PRICE ? `You hold ${imd(buyer.balance)}. A slip costs 1 IMD.`
    : capped ? `You reached your limit of ${limits.dailyMax} slips in 24 hours. Change it under Play safe.`
    : !adult ? "Confirm you are of legal age where you live."
    : !understood ? "Confirm you understand the report is analysis, not a guarantee."
    : null;
  const buyGas = GAS.buyBase + GAS.buyPerGame * BigInt(slip.length);
  const eth = (g: bigint) => (gasPrice ? ` (about ${Number(formatUnits(g * gasPrice, 18)).toFixed(5)} ETH)` : "");
  const needsApproval = buyer ? buyer.allowance < PRICE : true;

  async function approve() {
    const p = activeProvider();
    if (!p || !address || !c || lock.current) return;
    lock.current = true; setBusy("approve"); setErr(null);
    try {
      const h = await writer(p, address).writeContract({ address: IMD_TOKEN, abi: ERC20_ABI, functionName: "approve", args: [c, PRICE] });
      await reader.waitForTransactionReceipt({ hash: h });
      await refresh();
    } catch (e) { setErr(walletError(e)); } finally { setBusy(null); lock.current = false; }
  }

  async function pay() {
    const p = activeProvider();
    if (!p || !address || !c || lock.current || blocker) return;
    lock.current = true; setBusy("buy"); setErr(null);
    try {
      const now = await readBuyerState(c, address, slipKey);
      if (now.prior !== ZERO_HASH) { setBuyer(now); return; }
      const args = [sorted.map((g) => ({ league: g.league, eventId: BigInt(g.eventId), competitionId: BigInt(g.competitionId), label: g.label }))] as const;
      await reader.simulateContract({ address: c, abi: PICKS_ABI, functionName: "buy", args, account: address });
      const hash = await writer(p, address).writeContract({ address: c, abi: PICKS_ABI, functionName: "buy", args });
      setPending({ slipKey, hash, at: Date.now() });
      const rc = await reader.waitForTransactionReceipt({ hash });
      setPending(null);
      if (rc.status !== "success") throw new Error("The payment transaction reverted. Nothing was charged.");
      let id: Hex | null = null;
      for (const l of rc.logs) {
        try {
          const ev = decodeEventLog({ abi: PICKS_ABI, data: l.data, topics: l.topics });
          if (ev.eventName === "Purchased") id = ev.args.requestId;
        } catch {}
      }
      if (!id) throw new Error("Paid, but the request id was not found in the receipt. Open History.");
      saveSlip(id, { games: slip.map((g) => ({ label: g.label, league: g.league, start: g.start })), tx: hash });
      logPurchase();
      clearSlip();
      onPaid(id);
    } catch (e) { setErr(walletError(e)); } finally { setBusy(null); lock.current = false; }
  }

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet wide" role="dialog" aria-modal="true" aria-labelledby="pay-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 id="pay-title">Review your slip</h2>
          <button className="x" aria-label="Close" autoFocus onClick={onClose}>×</button>
        </div>
        <ol className="slip-list compact">
          {slip.map((g) => <li key={g.key}><span className="slip-game"><span className="tname">{g.label}</span><span className="fine">{LEAGUES[g.league].name}</span></span></li>)}
        </ol>
        <ul className="facts">
          <li><b>You pay 1 IMD for all {slip.length} game{slip.length === 1 ? "" : "s"}.</b> 0.5 IMD (50%) funds the Swarm job, 0.25 IMD (25%) goes to the developer wallet and 0.25 IMD (25%) is burned permanently, in the same transaction. No other fee, plus network gas.</li>
          <li><b>Budget check.</b> {budget ? budget.note : "Reading the IMD Intake's live price…"}</li>
          <li><b>What the Swarm does.</b> Rates each side's strength of competition first: opponent quality, league level, elite experience, age, durability, cardio, pressure and style. Separate agents argue why the favorite could lose and why the underdog could win, and an independent probability is set before any bookmaker odds are read. A challenger tests each call and a consensus agent signs off.</li>
          <li><b>What you get.</b> Per game: probabilities with ranges, odds, expected value, reasoning and sources. For the slip: combined probability, correlation and risk. No bet is a valid answer.</li>
          <li><b>Limits.</b> At most {MAX_GAMES} games, each starting 3 or more hours after payment. One payment per slip per wallet: buying the same games again is refused onchain.</li>
          <li><b>Refunds.</b> If the Swarm fails, or no report arrives within 14 days, claim the full 1 IMD back from the funded reserve in History.</li>
          <li><b>Gas.</b> Approve about {GAS.approve.toLocaleString()} gas{eth(GAS.approve)}, then pay about {buyGas.toLocaleString()} gas{eth(buyGas)}.</li>
        </ul>
        {paidBefore ? (
          <>
            <div className="callout ok">You already paid for this exact slip. It will not be charged again.</div>
            <div className="actions"><button className="btn primary" onClick={() => onPaid(buyer!.prior)}>Open its research center</button></div>
          </>
        ) : (
          <>
            <label className="check">
              <input type="checkbox" checked={adult} onChange={(e) => { setAdult(e.target.checked); setLimits({ ...getLimits(), adult: e.target.checked }); }} />
              <span>I am of legal age to bet where I live.</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
              <span>I understand this is research, not a guarantee, and I bet only what I can afford to lose.</span>
            </label>
            {blocker && <p className="note" role="status">{blocker}</p>}
            {err && <p className="note err" role="alert">{err}</p>}
            <div className="actions">
              {needsApproval ? (
                <button className="btn primary" disabled={!!blocker || busy !== null} onClick={() => void approve()}>{busy === "approve" ? "Approving 1 IMD…" : "Step 1 of 2: approve 1 IMD"}</button>
              ) : (
                <button className="btn primary" disabled={!!blocker || busy !== null} onClick={() => void pay()}>{busy === "buy" ? "Confirm in your wallet…" : "Step 2 of 2: pay 1 IMD"}</button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
