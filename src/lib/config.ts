import type { Abi } from "viem";

export const APP_NAME = "IMD PICKS";
export const CHAIN_ID = 1;
export const CHAIN_NAME = "Ethereum";
/** The original IMD token on Ethereum. */
export const IMD_TOKEN = "0xD34a99Bc0f67aE1bbd63C660e6d0b0dd03E263B7" as const;
export const DEV_WALLET = "0x83027AD9d0D5374335086c539dADD1db983441B0" as const;
export const INTAKE_API = "https://api.imd.fun";
export const RPC_URLS = ["https://ethereum-rpc.publicnode.com", "https://eth.llamarpc.com", "https://cloudflare-eth.com"];
export const GAS = { approve: 46000n, buyBase: 470000n, buyPerGame: 60000n };
/** 1 IMD buys the whole slip. */
export const PRICE = 10n ** 18n;
export const SPLIT = { swarm: "0.5 IMD", developer: "0.25 IMD", burn: "0.25 IMD" };
export const MAX_GAMES = 14;
export const MIN_LEAD_MS = 3 * 36e5;
export const REFUND_AFTER_S = 14 * 86400;

const GAME = [
  { name: "league", type: "uint8" },
  { name: "eventId", type: "uint64" },
  { name: "competitionId", type: "uint64" },
] as const;

export const PICKS_ABI = [
  { type: "function", name: "buy", stateMutability: "nonpayable", inputs: [{ name: "games", type: "tuple[]", components: [...GAME, { name: "label", type: "string" }] }], outputs: [{ name: "requestId", type: "bytes32" }] },
  { type: "function", name: "claimRefund", stateMutability: "nonpayable", inputs: [{ name: "requestId", type: "bytes32" }], outputs: [] },
  { type: "function", name: "selfExclude", stateMutability: "nonpayable", inputs: [{ name: "duration", type: "uint64" }], outputs: [] },
  { type: "function", name: "requestOf", stateMutability: "view", inputs: [{ name: "buyer", type: "address" }, { name: "slipKey", type: "bytes32" }], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "excludedUntil", stateMutability: "view", inputs: [{ name: "buyer", type: "address" }], outputs: [{ type: "uint64" }] },
  { type: "function", name: "openSlots", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "SWARM_SHARE", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "totalBurned", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "burnVault", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "MAX_GAMES", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "purchaseCount", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "purchaseIds", stateMutability: "view", inputs: [{ name: "offset", type: "uint256" }, { name: "limit", type: "uint256" }], outputs: [{ type: "bytes32[]" }] },
  { type: "function", name: "purchasesOf", stateMutability: "view", inputs: [{ name: "buyer", type: "address" }], outputs: [{ type: "bytes32[]" }] },
  { type: "function", name: "gamesOf", stateMutability: "view", inputs: [{ name: "requestId", type: "bytes32" }], outputs: [{ type: "tuple[]", components: GAME }] },
  {
    type: "function", name: "purchase", stateMutability: "view", inputs: [{ name: "requestId", type: "bytes32" }],
    outputs: [{ type: "tuple", components: [
      { name: "buyer", type: "address" }, { name: "paidAt", type: "uint64" }, { name: "status", type: "uint8" }, { name: "gameCount", type: "uint8" },
      { name: "slipKey", type: "bytes32" }, { name: "resultHash", type: "bytes32" }, { name: "uri", type: "string" },
    ] }],
  },
  { type: "event", name: "Purchased", inputs: [{ name: "buyer", type: "address", indexed: true }, { name: "requestId", type: "bytes32", indexed: true }, { name: "slipKey", type: "bytes32", indexed: true }, { name: "gameCount", type: "uint8", indexed: false }] },
] as const satisfies Abi;

export const ERC20_ABI = [
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "a", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "allowance", stateMutability: "view", inputs: [{ name: "o", type: "address" }, { name: "s", type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "s", type: "address" }, { name: "v", type: "uint256" }], outputs: [{ type: "bool" }] },
] as const satisfies Abi;

export type League = { id: number; sport: Sport; name: string; path: string; teams: boolean };
export type Sport = "UFC" | "NHL" | "NFL" | "NBA" | "MLB" | "Soccer" | "Tennis";
export const LEAGUES: League[] = [
  { id: 0, sport: "UFC", name: "UFC", path: "mma/ufc", teams: false },
  { id: 1, sport: "NHL", name: "NHL", path: "hockey/nhl", teams: true },
  { id: 2, sport: "NFL", name: "NFL", path: "football/nfl", teams: true },
  { id: 3, sport: "NBA", name: "NBA", path: "basketball/nba", teams: true },
  { id: 4, sport: "MLB", name: "MLB", path: "baseball/mlb", teams: true },
  { id: 5, sport: "Soccer", name: "Premier League", path: "soccer/eng.1", teams: true },
  { id: 6, sport: "Soccer", name: "LaLiga", path: "soccer/esp.1", teams: true },
  { id: 7, sport: "Soccer", name: "UEFA Champions League", path: "soccer/uefa.champions", teams: true },
  { id: 8, sport: "Soccer", name: "MLS", path: "soccer/usa.1", teams: true },
  { id: 9, sport: "Tennis", name: "ATP tennis", path: "tennis/atp", teams: false },
  { id: 10, sport: "Tennis", name: "WTA tennis", path: "tennis/wta", teams: false },
];
export const SPORTS: Sport[] = ["UFC", "NHL", "NFL", "NBA", "MLB", "Soccer", "Tennis"];
