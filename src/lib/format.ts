import { formatUnits } from "viem";

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
export const imd = (v: bigint) => `${Number(formatUnits(v, 18)).toLocaleString(undefined, { maximumFractionDigits: 3 })} IMD`;
export const pct = (p: number) => `${Math.round(p * 100)}%`;
export const signed = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}`;
export const dateTime = (s: string) => new Date(s).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const dayLabel = (s: string) => new Date(s).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
export const timeLabel = (s: string) => new Date(s).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function walletError(e: unknown): string {
  const x = e as { shortMessage?: string; message?: string };
  const m = x?.shortMessage ?? x?.message ?? String(e);
  return /reject|denied|4001/i.test(m) ? "Request declined in the wallet." : m.split("\n")[0].slice(0, 180);
}
