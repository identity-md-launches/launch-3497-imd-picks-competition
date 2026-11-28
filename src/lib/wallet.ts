import { useSyncExternalStore } from "react";
import { getAddress, type Address, type EIP1193Provider } from "viem";
import { APP_NAME, CHAIN_ID } from "./config";

export const ICONS: Record<string, string> = {
  coinbase: '<svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="28" height="28" fill="#2C5FF6"/><path fill-rule="evenodd" clip-rule="evenodd" d="M14 23.8C19.4124 23.8 23.8 19.4124 23.8 14C23.8 8.58761 19.4124 4.2 14 4.2C8.58761 4.2 4.2 8.58761 4.2 14C4.2 19.4124 8.58761 23.8 14 23.8ZM11.55 10.8C11.1358 10.8 10.8 11.1358 10.8 11.55V16.45C10.8 16.8642 11.1358 17.2 11.55 17.2H16.45C16.8642 17.2 17.2 16.8642 17.2 16.45V11.55C17.2 11.1358 16.8642 10.8 16.45 10.8H11.55Z" fill="white"/></svg>',
  metamask: '<svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg"><rect width="28" height="28" fill="#FFF5EB"/><path d="M22.5 5.5 15.3 10.8l1.3-3.1 5.9-2.2Z" fill="#E2761B"/><path d="m5.5 5.5 7.1 5.4-1.2-3.2-5.9-2.2Zm14.4 12.6-1.9 2.9 4.1 1.1 1.2-3.9-3.4-.1Zm-15.2.1 1.2 3.9 4.1-1.1-1.9-2.9-3.4.1Z" fill="#E4761B"/><path d="m9.8 13.3-1.1 1.7 4 .2-.1-4.3-2.8 2.4Zm8.4 0-2.9-2.5-.1 4.4 4-.2-1-1.7Zm-8.2 7.7 2.4-1.2-2.1-1.6-.3 2.8Zm5.6-1.2 2.4 1.2-.3-2.8-2.1 1.6Z" fill="#E4761B"/><path d="m18.4 21-2.4-1.2.2 1.6v.7l2.2-1.100Zm-8.8 0 2.2 1.1v-.7l.2-1.6-2.4 1.2Z" fill="#D7C1B3"/><path d="m11.9 17.1-2-.6 1.4-.6.6 1.2Zm4.2 0 .6-1.2 1.4.6-2 .6Z" fill="#233447"/></svg>',
  rabby: '<svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg"><rect width="28" height="28" fill="#7084FF"/><path d="M6 17.5C6 13 9.6 10 14.2 10c1.3 0 2.4.2 3.4.6-1.5-1.3-3.9-2.4-6.2-3 .8-.7 3.2-.9 5.6.5 2.9 1.7 5.5 5 5 7.3-.3 1.1-1.4 1.5-2.6 1.4.2.4.3.8.3 1.2 0 2.300-2.4 3.900-6.3 3.900H8.8C7.2 21.9 6 20.1 6 17.5Z" fill="#fff"/><circle cx="17.6" cy="15.4" r="1.1" fill="#7084FF"/></svg>',
  phantom: '<svg width="28" height="28" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg"><rect width="28" height="28" fill="#AB9FF2"/><path d="M6.2 18.7c1.8 0 3.2-1.5 4-2.7-.1.3-.2.6-.2.9 0 .8.5 1.4 1.4 1.4 1.3 0 2.6-1.1 3.3-2.3l-.1.5c0 .6.4 1 1 1 1.900 0 3.900-3.400 3.900-6.300 0-2.3-1.2-4.4-4.1-4.4-5.2 0-10.8 6.3-10.8 10.4 0 1.6.9 1.5 1.6 1.5Zm10.5-8.4c0-.6.3-1 .8-1s.8.4.8 1-.3 1.1-.8 1.1-.8-.5-.8-1.1Zm2.6 0c0-.6.3-1 .8-1s.8.4.8 1-.3 1.1-.8 1.1-.8-.5-.8-1.1Z" fill="#FFFDF8"/></svg>',
};
export const svgData = (s: string) => `data:image/svg+xml;utf8,${encodeURIComponent(s)}`;

export type WalletOption = { id: string; name: string; icon?: string; kind: "injected" | "coinbase"; provider?: EIP1193Provider };
type State = { options: WalletOption[]; address: Address | null; chainId: number | null; walletId: string | null; pending: string | null; error: string | null };
let state: State = { options: [], address: null, chainId: null, walletId: null, pending: null, error: null };
const subs = new Set<() => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
let active: EIP1193Provider | null = null;
const LAST = "imd-picks:wallet";
type Eth = EIP1193Provider & { on?: (e: string, f: (x: unknown) => void) => void };
const injectedEth = () => (window as unknown as { ethereum?: Eth }).ethereum;

function publish(found: Map<string, WalletOption>) {
  const list = [...found.values()];
  const eth = injectedEth();
  const injected: WalletOption[] = list.length ? list : eth ? [{ id: "injected", name: "Browser wallet", kind: "injected", provider: eth }] : [];
  set({ options: [...injected, { id: "coinbaseWalletSDK", name: "Coinbase Wallet", icon: svgData(ICONS.coinbase), kind: "coinbase" }] });
}

let started = false;
/** EIP-6963 discovery: every installed extension announces itself by name and icon. */
export function startDiscovery() {
  if (started || typeof window === "undefined") return;
  started = true;
  const found = new Map<string, WalletOption>();
  window.addEventListener("eip6963:announceProvider", ((e: CustomEvent) => {
    const { info, provider } = e.detail;
    found.set(info.rdns || info.uuid, { id: info.rdns || info.uuid, name: info.name, icon: info.icon, kind: "injected", provider });
    publish(found);
    void reconnect();
  }) as EventListener);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  publish(found);
  setTimeout(() => void reconnect(), 400);
}

async function coinbaseProvider(): Promise<EIP1193Provider> {
  const { createCoinbaseWalletSDK } = await import("@coinbase/wallet-sdk");
  return createCoinbaseWalletSDK({ appName: APP_NAME, appLogoUrl: new URL("./favicon.svg", location.href).href, appChainIds: [CHAIN_ID] }).getProvider() as unknown as EIP1193Provider;
}

function attach(p: Eth, id: string) {
  active = p;
  p.on?.("accountsChanged", (a) => {
    const list = a as string[];
    if (list?.length) set({ address: getAddress(list[0]) });
    else disconnect();
  });
  p.on?.("chainChanged", (c) => set({ chainId: Number(c) }));
  localStorage.setItem(LAST, id);
}
const chainOf = async (p: EIP1193Provider) => Number(await p.request({ method: "eth_chainId" }));

let reconnecting = false;
async function reconnect() {
  const id = localStorage.getItem(LAST);
  if (!id || state.address || reconnecting) return;
  const o = state.options.find((x) => x.id === id);
  if (!o || o.kind !== "injected" || !o.provider) return;
  reconnecting = true;
  try {
    const a = (await o.provider.request({ method: "eth_accounts" })) as string[];
    if (a?.length) {
      attach(o.provider as Eth, id);
      set({ address: getAddress(a[0]), chainId: await chainOf(o.provider), walletId: id });
    }
  } catch {
  } finally {
    reconnecting = false;
  }
}

export async function connect(o: WalletOption) {
  set({ pending: o.id, error: null });
  try {
    const p = o.kind === "coinbase" ? await coinbaseProvider() : o.provider!;
    const a = (await p.request({ method: "eth_requestAccounts" })) as string[];
    attach(p as Eth, o.id);
    set({ address: getAddress(a[0]), chainId: await chainOf(p), walletId: o.id, pending: null });
  } catch (e) {
    set({ pending: null, error: (e as { code?: number }).code === 4001 ? "Request declined in the wallet." : "The wallet did not connect. Try again." });
  }
}
export function disconnect() {
  localStorage.removeItem(LAST);
  active = null;
  set({ address: null, chainId: null, walletId: null });
}
export async function switchToMainnet() {
  if (!active) return;
  try {
    await active.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x1" }] });
  } catch (e) {
    if ((e as { code?: number }).code === 4902)
      await active.request({ method: "wallet_addEthereumChain", params: [{ chainId: "0x1", chainName: "Ethereum", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://ethereum-rpc.publicnode.com"], blockExplorerUrls: ["https://etherscan.io"] }] });
  }
  set({ chainId: await chainOf(active) });
}
export const activeProvider = () => active;
export const clearWalletError = () => set({ error: null });
export function useWallet() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => state,
    () => state,
  );
}
