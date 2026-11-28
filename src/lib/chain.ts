import { createPublicClient, createWalletClient, custom, encodeAbiParameters, encodePacked, fallback, http, keccak256, type Address, type EIP1193Provider, type Hex } from "viem";
import { mainnet } from "viem/chains";
import { ERC20_ABI, IMD_TOKEN, INTAKE_API, PICKS_ABI, RPC_URLS } from "./config";

export type Deployment = { address: Address | null; deployBlock: number | null };

export async function loadDeployment(): Promise<Deployment> {
  try {
    const r = await fetch("./deployment.json", { cache: "no-store" });
    if (!r.ok) return { address: null, deployBlock: null };
    const d = await r.json();
    return {
      address: typeof d.address === "string" && /^0x[0-9a-fA-F]{40}$/.test(d.address) ? (d.address as Address) : null,
      deployBlock: d.deployBlock ?? null,
    };
  } catch {
    return { address: null, deployBlock: null };
  }
}

export const reader = createPublicClient({ chain: mainnet, transport: fallback(RPC_URLS.map((u) => http(u))) });
export const writer = (p: EIP1193Provider, account: Address) => createWalletClient({ chain: mainnet, transport: custom(p), account });

export type SlipGame = { league: number; eventId: string; competitionId: string };
const gameKey = (g: SlipGame) => keccak256(encodePacked(["uint8", "uint64", "uint64"], [g.league, BigInt(g.eventId), BigInt(g.competitionId)]));

export function slipKeyOf<T extends SlipGame>(games: T[]) {
  const sorted = games.map((g) => ({ ...g, key: gameKey(g) })).sort((a, b) => (BigInt(a.key) < BigInt(b.key) ? -1 : 1));
  const slipKey = keccak256(encodeAbiParameters(sorted.map(() => ({ type: "bytes32" })), sorted.map((g) => g.key)));
  return { sorted, slipKey };
}

export type Purchase = { id: Hex; buyer: Address; paidAt: number; status: number; gameCount: number; slipKey: Hex; resultHash: Hex; uri: string };

export async function readPurchase(c: Address, id: Hex): Promise<Purchase> {
  const p = await reader.readContract({ address: c, abi: PICKS_ABI, functionName: "purchase", args: [id] });
  return { id, buyer: p.buyer, paidAt: Number(p.paidAt), status: p.status, gameCount: p.gameCount, slipKey: p.slipKey, resultHash: p.resultHash, uri: p.uri };
}

export async function readGames(c: Address, id: Hex): Promise<SlipGame[]> {
  const g = await reader.readContract({ address: c, abi: PICKS_ABI, functionName: "gamesOf", args: [id] });
  return g.map((x) => ({ league: x.league, eventId: x.eventId.toString(), competitionId: x.competitionId.toString() }));
}

export async function readBuyerState(c: Address, who: Address, slipKey: Hex) {
  const [balance, allowance, excl, slots, prior] = await Promise.all([
    reader.readContract({ address: IMD_TOKEN, abi: ERC20_ABI, functionName: "balanceOf", args: [who] }),
    reader.readContract({ address: IMD_TOKEN, abi: ERC20_ABI, functionName: "allowance", args: [who, c] }),
    reader.readContract({ address: c, abi: PICKS_ABI, functionName: "excludedUntil", args: [who] }),
    reader.readContract({ address: c, abi: PICKS_ABI, functionName: "openSlots" }),
    reader.readContract({ address: c, abi: PICKS_ABI, functionName: "requestOf", args: [who, slipKey] }),
  ]);
  return { balance, allowance, excludedUntil: Number(excl), slots, prior };
}
export type BuyerState = Awaited<ReturnType<typeof readBuyerState>>;
export const ZERO_HASH = ("0x" + "0".repeat(64)) as Hex;

export type Budget = { ok: boolean; intakePrice: bigint | null; contractShare: bigint | null; note: string };

/** Confirms the 0.5 IMD Swarm share still covers the Intake's live job price before payment opens. */
export async function checkBudget(c: Address | null): Promise<Budget> {
  let intakePrice: bigint | null = null;
  try {
    const caps = await (await fetch(`${INTAKE_API}/requests/capabilities`, { cache: "no-store" })).json();
    const a = caps.actions?.find((x: { action: string; version: string }) => x.action === "job.open" && x.version === "job-1");
    if (a?.payment && a.payment.network === "eip155:1" && a.payment.asset.toLowerCase() === IMD_TOKEN.toLowerCase()) intakePrice = BigInt(a.payment.amount);
  } catch {}
  let contractShare: bigint | null = null;
  if (c) {
    try {
      contractShare = await reader.readContract({ address: c, abi: PICKS_ABI, functionName: "SWARM_SHARE" });
    } catch {}
  }
  if (intakePrice === null) return { ok: false, intakePrice, contractShare, note: "The IMD Intake price could not be read right now, so payment is paused." };
  if (c && contractShare === null) return { ok: false, intakePrice, contractShare, note: "The contract's Swarm share could not be read right now." };
  if (contractShare !== null && contractShare < intakePrice) return { ok: false, intakePrice, contractShare, note: "The Intake now charges more than the contract forwards, so payment is paused." };
  return { ok: true, intakePrice, contractShare, note: "Verified: the 0.5 IMD Swarm share covers the Intake's live job.open price." };
}
