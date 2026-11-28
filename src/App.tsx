import { useEffect, useState } from "react";
import type { Hex } from "viem";
import { DEV_WALLET, IMD_TOKEN, MAX_GAMES } from "./lib/config";
import { loadDeployment, type Deployment } from "./lib/chain";
import { short } from "./lib/format";
import { useSlip } from "./lib/store";
import { startDiscovery } from "./lib/wallet";
import { FieldArt, Logo } from "./components/Art";
import { PaySheet, Slip } from "./components/Checkout";
import { Games } from "./components/Games";
import { ConnectButton } from "./components/Wallet";
import { History, PlaySafe } from "./pages/Account";
import { Intel } from "./pages/Intel";
import { Record } from "./pages/Record";
import { Research } from "./pages/Research";

export const NAV = [
  { hash: "#/", label: "Games" },
  { hash: "#/intel", label: "Intelligence" },
  { hash: "#/history", label: "History" },
  { hash: "#/record", label: "Track record" },
  { hash: "#/safe", label: "Play safe" },
];

function useHash() {
  const [h, setH] = useState(location.hash || "#/");
  useEffect(() => {
    const f = () => { setH(location.hash || "#/"); scrollTo(0, 0); };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return h;
}

export function App() {
  const hash = useHash();
  const slip = useSlip();
  const [dep, setDep] = useState<Deployment>({ address: null, deployBlock: null });
  const [slipOpen, setSlipOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  useEffect(() => { startDiscovery(); loadDeployment().then(setDep); }, []);
  useEffect(() => {
    if (!slipOpen) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setSlipOpen(false);
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [slipOpen]);
  const research = /^#\/research\/(0x[0-9a-fA-F]{64})$/.exec(hash)?.[1] as Hex | undefined;
  const h = hash === "#/picks" ? "#/history" : hash;
  const page = research ? "research" : NAV.find((n) => n.hash === h)?.hash ?? "#/";
  const checkout = () => { setSlipOpen(false); setPayOpen(true); };
  const links = NAV.map((n) => <a key={n.hash} href={n.hash} aria-current={page === n.hash ? "page" : undefined}>{n.label}</a>);
  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <a className="brand" href="#/" aria-label="IMD PICKS home"><Logo /></a>
        <nav aria-label="Main" className="nav">{links}</nav>
        <button className="btn ghost slip-btn" aria-label={`Slip, ${slip.length} of ${MAX_GAMES} games`} onClick={() => setSlipOpen(true)}>Slip <span className="pill-n">{slip.length}</span></button>
        <ConnectButton />
      </header>
      <nav aria-label="Sections" className="mnav">{links}</nav>
      <main id="main" className="wrap">
        {page === "#/" && (
          <div className="layout">
            <div>
              <div className="hero">
                <div className="hero-copy">
                  <h1>You select the games. <span className="accent">The Swarm does the thinking.</span></h1>
                  <p className="lede">The IMD Swarm rates who each side has really beaten, prices every game before reading the odds, and tells you where the value is, or that there is none.</p>
                </div>
                <div className="hero-art" aria-hidden="true"><FieldArt sport="NBA" /><FieldArt sport="Soccer" /><FieldArt sport="NHL" /><FieldArt sport="Tennis" /></div>
              </div>
              <Games />
            </div>
            <aside className="aside" aria-label="Selection builder"><Slip onCheckout={checkout} /></aside>
          </div>
        )}
        {page === "#/intel" && <Intel />}
        {page === "#/history" && (<><h1 className="page-h">History</h1><p className="muted">Slips paid from the connected wallet, read from Ethereum.</p><History deployment={dep} /></>)}
        {page === "#/record" && <Record deployment={dep} />}
        {page === "#/safe" && <PlaySafe deployment={dep} />}
        {page === "research" && research && <Research id={research} contract={dep.address} />}
      </main>
      <footer className="foot wrap">
        <p>Research only. No result is guaranteed and No bet is often the right call. 18+ or the legal age where you live. Help: 1-800-GAMBLER.</p>
        <p>Payments in the original <a href={`https://etherscan.io/token/${IMD_TOKEN}`} target="_blank" rel="noreferrer">IMD token</a> on Ethereum, split 50% Swarm, 25% developer, 25% burned. Developer wallet <a href={`https://etherscan.io/address/${DEV_WALLET}`} target="_blank" rel="noreferrer">{short(DEV_WALLET)}</a>.{dep.address ? <> Contract <a href={`https://etherscan.io/address/${dep.address}`} target="_blank" rel="noreferrer">{short(dep.address)}</a>.</> : " Contract not deployed yet."}</p>
        <p className="fine">© IMD PICKS · imd-picks.imd.site</p>
      </footer>
      {slipOpen && (
        <div className="sheet-bg" onClick={() => setSlipOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Your slip" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head"><span className="fine">Saved in this browser</span><button className="x" aria-label="Close" autoFocus onClick={() => setSlipOpen(false)}>×</button></div>
            <Slip onCheckout={checkout} />
          </div>
        </div>
      )}
      {payOpen && <PaySheet deployment={dep} onClose={() => setPayOpen(false)} onPaid={(id) => { setPayOpen(false); location.hash = `#/research/${id}`; }} />}
    </>
  );
}
