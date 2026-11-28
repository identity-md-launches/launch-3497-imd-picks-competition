import { useEffect, useState } from "react";
import { CHAIN_ID, CHAIN_NAME } from "../lib/config";
import { short } from "../lib/format";
import { clearWalletError, connect, disconnect, ICONS, svgData, switchToMainnet, useWallet } from "../lib/wallet";

const OPEN_IN = [
  { id: "metamask", name: "MetaMask", href: (u: string) => `https://link.metamask.io/dapp/${u.replace(/^https?:\/\//, "")}` },
  { id: "coinbase", name: "Coinbase Wallet", href: (u: string) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(u)}` },
  { id: "rabby", name: "Rabby", href: () => "https://rabby.io/" },
  { id: "phantom", name: "Phantom", href: (u: string) => `https://phantom.app/ul/browse/${encodeURIComponent(u)}?ref=${encodeURIComponent(new URL(u).origin)}` },
];
const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) && !(window as unknown as { ethereum?: unknown }).ethereum;

/** One connect control: EIP-6963 browser wallets, "Open in" links on phones, and Coinbase Smart Wallet. */
export function ConnectButton() {
  const phone = isPhone();
  const { options, address, chainId, pending, error } = useWallet();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [open]);
  useEffect(() => {
    if (address) setOpen(false);
  }, [address]);

  if (address && chainId !== CHAIN_ID)
    return <button className="btn primary" onClick={() => void switchToMainnet()}>Switch to {CHAIN_NAME}</button>;
  if (address)
    return (
      <div className="acct">
        <button className="btn ghost" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>{short(address)}</button>
        {menu && <button className="btn ghost small" onClick={() => { setMenu(false); disconnect(); }}>Disconnect</button>}
      </div>
    );
  const rows = options.filter((o) => !phone || o.kind !== "injected");
  return (
    <>
      <button className="btn primary" onClick={() => { clearWalletError(); setOpen(true); }}>Connect</button>
      {open && (
        <div className="sheet-bg" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Connect a wallet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <h2>Connect a wallet</h2>
              <button className="x" aria-label="Close" autoFocus onClick={() => setOpen(false)}>×</button>
            </div>
            {phone && OPEN_IN.map((w) => (
              <a key={w.id} className="row" href={w.href(location.href)}>
                <span className="ic"><img width={28} height={28} src={svgData(ICONS[w.id] ?? ICONS.coinbase)} alt="" /></span>
                <span>Open in {w.name}</span>
              </a>
            ))}
            {rows.map((o) => (
              <button key={o.id} className="row" onClick={() => void connect(o)} disabled={pending !== null}>
                <span className="ic"><img width={28} height={28} src={o.icon ?? svgData(ICONS.metamask)} alt="" /></span>
                <span>{o.kind === "coinbase" && phone ? "Coinbase Smart Wallet" : o.name}{pending === o.id ? " · opening…" : ""}</span>
              </button>
            ))}
            {error && <p className="note" role="status">{error}</p>}
            <p className="fine">MetaMask and Rabby appear here by name when installed. No account or relay needed.</p>
          </div>
        </div>
      )}
    </>
  );
}
