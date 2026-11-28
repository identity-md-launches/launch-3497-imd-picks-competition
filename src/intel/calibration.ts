/** Probability scoring shared by the backtest and the public Swarm vs bookmaker record. */
export type Scored = { p: number; won: boolean };

export function brier(xs: Scored[]): number | null {
  if (!xs.length) return null;
  return xs.reduce((s, x) => s + (x.p - (x.won ? 1 : 0)) ** 2, 0) / xs.length;
}

export function logLoss(xs: Scored[]): number | null {
  if (!xs.length) return null;
  const c = (p: number) => Math.min(1 - 1e-6, Math.max(1e-6, p));
  return -xs.reduce((s, x) => s + Math.log(x.won ? c(x.p) : 1 - c(x.p)), 0) / xs.length;
}

export type Bucket = { lo: number; hi: number; n: number; predicted: number; actual: number };
/** Groups predictions into probability bands and compares the mean forecast with the observed rate. */
export function buckets(xs: Scored[], edges = [0, 0.3, 0.4, 0.5, 0.6, 0.7, 1.0001]): Bucket[] {
  const out: Bucket[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const inB = xs.filter((x) => x.p >= edges[i] && x.p < edges[i + 1]);
    if (!inB.length) continue;
    out.push({
      lo: edges[i], hi: Math.min(1, edges[i + 1]), n: inB.length,
      predicted: inB.reduce((s, x) => s + x.p, 0) / inB.length,
      actual: inB.filter((x) => x.won).length / inB.length,
    });
  }
  return out;
}

/** Wilson score interval, 95%. */
export function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 1];
  const z = 1.96, p = k / n;
  const d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n);
  const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}

/** Converts American or decimal odds to an implied probability (still including the bookmaker margin). */
export function impliedFromOdds(odds: number, format: "american" | "decimal"): number | null {
  if (!Number.isFinite(odds)) return null;
  if (format === "decimal") return odds > 1 ? 1 / odds : null;
  if (odds === 0 || Math.abs(odds) < 100) return null;
  return odds > 0 ? 100 / (odds + 100) : -odds / (-odds + 100);
}

/** Removes the margin proportionally so the two sides sum to 1. */
export function devig(a: number, b: number): { a: number; b: number; margin: number } {
  const s = a + b;
  return { a: a / s, b: b / s, margin: s - 1 };
}
