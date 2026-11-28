/**
 * Backtests of the newcomer and veteran hypotheses on ESPN history (public/data/history.json).
 * Every number here is computed in the browser from the committed data, so anyone can rerun it.
 */
import { brier, buckets, logLoss, wilson, type Bucket, type Scored } from "./calibration";

export type History = {
  source: { ufc: string; dob?: string; soccer: string; fetchedAt: string; dobFetchedAt?: string; note: string };
  /** dob: fighter id to ESPN birth date (YYYY-MM-DD); fighters ESPN lists without one are absent. */
  ufc: { names: Record<string, string>; fights: [string, string, string, number, string][]; dob?: Record<string, string> };
  soccer: { league: string; name: string; season: number; teams: [string, string, number, number, number, number][] }[];
};

export type Rate = { label: string; wins: number; n: number; rate: number; ci: [number, number] };
const rateOf = (label: string, wins: number, n: number): Rate => ({ label, wins, n, rate: n ? wins / n : 0, ci: wilson(wins, n) });

const BURN_IN = "2017-01-01";
const TEST_FROM = "2022-01-01";
const YEAR_MS = 365.2425 * 864e5;
/** Age in years on the bout date, or null when ESPN has no birth date. */
export const ageAt = (dob: string | undefined, date: string) => (dob ? (Date.parse(date) - Date.parse(dob)) / YEAR_MS : null);
type Fighter = { fights: number; results: boolean[]; elo: number; first: string };

/** Runs a chronological Elo pass. Debutants start at 1500 + offset. Returns test-period forecasts. */
function eloPass(h: History, offset: number, from: string, to: string) {
  const f = new Map<string, Fighter>();
  const out: (Scored & { debut: boolean })[] = [];
  for (const [d, a, b, w] of h.ufc.fights) {
    const A = f.get(a) ?? { fights: 0, results: [], elo: 1500 + (d >= BURN_IN ? offset : 0), first: d };
    const B = f.get(b) ?? { fights: 0, results: [], elo: 1500 + (d >= BURN_IN ? offset : 0), first: d };
    f.set(a, A);
    f.set(b, B);
    if (w === -1) continue;
    const pa = 1 / (1 + 10 ** ((B.elo - A.elo) / 400));
    if (d >= from && d < to) {
      const debut = (A.fights === 0) !== (B.fights === 0);
      out.push({ p: pa, won: w === 0, debut });
    }
    const k = 40;
    A.elo += k * ((w === 0 ? 1 : 0) - pa);
    B.elo += k * ((w === 1 ? 1 : 0) - (1 - pa));
    A.fights++;
    B.fights++;
  }
  return out;
}

export type UfcResult = {
  fights: number; evaluated: number; from: string; to: string;
  debutVsVeteran: Rate; debutVsMid: Rate; debutVsDebut: Rate; vetSlideVsYounger: Rate; vetVsDebut: Rate;
  debutWinnerNext: Rate; debutLoserNext: Rate; byExpGap: Rate[];
  /** Debutant against a veteran (5+ UFC fights), split by the debutant's age minus the veteran's. */
  byAgeGap: Rate[]; ageKnown: number; dobCoverage: { known: number; fighters: number };
  /** Veteran (5+ UFC fights) against a debutant, split by the veteran's age. */
  vetByAge: Rate[];
  fit: { offset: number; trainLogLoss: number; grid: { offset: number; logLoss: number }[] };
  test: { n: number; brierFitted: number; brierZero: number; brierCoin: number; logFitted: number; logZero: number; buckets: Bucket[]; debutBuckets: Bucket[] };
};

export function backtestUfc(h: History): UfcResult {
  const f = new Map<string, Fighter>();
  const c = { dv: [0, 0], dm: [0, 0], dd: [0, 0], vs: [0, 0], vd: [0, 0], dwn: [0, 0], dln: [0, 0] };
  const gapBins = [
    { label: "Same experience (gap 0 to 2)", lo: 0, hi: 2, k: 0, n: 0 },
    { label: "More experienced by 3 to 7", lo: 3, hi: 7, k: 0, n: 0 },
    { label: "More experienced by 8 to 15", lo: 8, hi: 15, k: 0, n: 0 },
    { label: "More experienced by 16 or more", lo: 16, hi: 999, k: 0, n: 0 },
  ];
  const ageBins = [
    { label: "Debutant 6 or more years younger", lo: -99, hi: -6, k: 0, n: 0 },
    { label: "Debutant 2 to 6 years younger", lo: -6, hi: -2, k: 0, n: 0 },
    { label: "Within 2 years of each other", lo: -2, hi: 2, k: 0, n: 0 },
    { label: "Debutant 2 or more years older", lo: 2, hi: 99, k: 0, n: 0 },
  ];
  const vetAgeBins = [
    { label: "Veteran under 30 against a debutant", lo: 0, hi: 30, k: 0, n: 0 },
    { label: "Veteran 30 to 34 against a debutant", lo: 30, hi: 35, k: 0, n: 0 },
    { label: "Veteran 35 or older against a debutant", lo: 35, hi: 99, k: 0, n: 0 },
  ];
  // Half-open bins [lo, hi) so a gap of exactly 2 or -6 years lands in one bin only.
  const inBin = (x: number, g: { lo: number; hi: number }) => x >= g.lo && x < g.hi;
  const dob = h.ufc.dob ?? {};
  let ageKnown = 0;
  const debutResult = new Map<string, boolean>();
  let evaluated = 0;
  const fights = h.ufc.fights;
  for (const [d, a, b, w] of fights) {
    const A = f.get(a) ?? { fights: 0, results: [], elo: 1500, first: d };
    const B = f.get(b) ?? { fights: 0, results: [], elo: 1500, first: d };
    f.set(a, A);
    f.set(b, B);
    if (w !== -1 && d >= BURN_IN) {
      evaluated++;
      const sides: [Fighter, Fighter, boolean, string][] = [[A, B, w === 0, a], [B, A, w === 1, b]];
      for (const [X, Y, won, id] of sides) {
        const xDebut = X.fights === 0 && X.first >= BURN_IN;
        const yDebut = Y.fights === 0 && Y.first >= BURN_IN;
        if (xDebut && Y.fights >= 5) {
          c.dv[1]++;
          if (won) c.dv[0]++;
          const ax = ageAt(dob[id], d);
          const ay = ageAt(dob[id === a ? b : a], d);
          if (ax !== null && ay !== null) {
            ageKnown++;
            for (const g of ageBins) if (inBin(ax - ay, g)) { g.n++; if (won) g.k++; }
            for (const g of vetAgeBins) if (inBin(ay, g)) { g.n++; if (!won) g.k++; }
          }
        }
        if (xDebut && Y.fights >= 1 && Y.fights <= 4) { c.dm[1]++; if (won) c.dm[0]++; }
        if (xDebut && yDebut && id === a) { c.dd[1]++; if (won) c.dd[0]++; }
        if (X.fights >= 10 && yDebut) { c.vd[1]++; if (won) c.vd[0]++; }
        const last3 = X.results.slice(-3);
        if (X.fights >= 12 && last3.length === 3 && last3.filter((r) => !r).length >= 2 && Y.fights <= 6) { c.vs[1]++; if (won) c.vs[0]++; }
        if (X.fights === 1 && debutResult.has(id)) {
          const t = debutResult.get(id) ? c.dwn : c.dln;
          t[1]++;
          if (won) t[0]++;
        }
        if (xDebut) debutResult.set(id, won);
      }
      // The more experienced side (side A when level) and whether it won.
      const gap = Math.abs(A.fights - B.fights);
      const moreWon = A.fights >= B.fights ? w === 0 : w === 1;
      for (const g of gapBins) if (gap >= g.lo && gap <= g.hi) { g.n++; if (moreWon) g.k++; }
    }
    if (w !== -1) {
      A.results.push(w === 0);
      B.results.push(w === 1);
    }
    A.fights++;
    B.fights++;
  }

  const to = "9999";
  const grid = [-150, -125, -100, -75, -50, -25, 0, 25, 50].map((offset) => ({ offset, logLoss: logLoss(eloPass(h, offset, BURN_IN, TEST_FROM)) ?? 1 }));
  const best = grid.reduce((x, y) => (y.logLoss < x.logLoss ? y : x));
  const fitted = eloPass(h, best.offset, TEST_FROM, to);
  const zero = eloPass(h, 0, TEST_FROM, to);
  const coin = fitted.map((x) => ({ p: 0.5, won: x.won }));
  // Forecasts are symmetric; fold to the favourite's side so the buckets read 50% to 100%.
  const fold = (xs: Scored[]) => xs.map((x) => (x.p >= 0.5 ? x : { p: 1 - x.p, won: !x.won }));
  return {
    fights: fights.length, evaluated, from: fights[0]?.[0] ?? "", to: fights.at(-1)?.[0] ?? "",
    debutVsVeteran: rateOf("Debutant against a UFC veteran (5 or more UFC fights)", c.dv[0], c.dv[1]),
    debutVsMid: rateOf("Debutant against an opponent with 1 to 4 UFC fights", c.dm[0], c.dm[1]),
    debutVsDebut: rateOf("Debutant against another debutant (control, should be near 50%)", c.dd[0], c.dd[1]),
    vetVsDebut: rateOf("Veteran with 10 or more UFC fights against a debutant", c.vd[0], c.vd[1]),
    vetSlideVsYounger: rateOf("Veteran (12+ UFC fights, lost 2 of last 3) against an opponent with 6 or fewer", c.vs[0], c.vs[1]),
    debutWinnerNext: rateOf("Won their debut: second UFC fight", c.dwn[0], c.dwn[1]),
    debutLoserNext: rateOf("Lost their debut: second UFC fight", c.dln[0], c.dln[1]),
    byExpGap: gapBins.map((g) => rateOf(g.label, g.k, g.n)),
    byAgeGap: ageBins.map((g) => rateOf(g.label, g.k, g.n)),
    vetByAge: vetAgeBins.map((g) => rateOf(g.label, g.k, g.n)),
    ageKnown,
    dobCoverage: { known: Object.keys(h.ufc.names).filter((id) => dob[id]).length, fighters: Object.keys(h.ufc.names).length },
    fit: { offset: best.offset, trainLogLoss: best.logLoss, grid },
    test: {
      n: fitted.length,
      brierFitted: brier(fitted)!, brierZero: brier(zero)!, brierCoin: brier(coin)!,
      logFitted: logLoss(fitted)!, logZero: logLoss(zero)!,
      buckets: buckets(fold(fitted), [0.5, 0.55, 0.6, 0.65, 0.7, 0.8, 1.0001]),
      debutBuckets: buckets(fold(fitted.filter((x) => x.debut)), [0.5, 0.6, 0.7, 1.0001]),
    },
  };
}

export type SoccerRow = { league: string; seasons: number; promoted: number; ppgPromoted: number; ppgOthers: number; relegated: number; topHalf: number };
export type SoccerResult = {
  rows: SoccerRow[]; total: SoccerRow; relegationRate: Rate; topHalfRate: Rate;
  secondSeason: { n: number; ppgFirst: number; ppgSecond: number; relegatedSecond: Rate };
};

export function backtestSoccer(h: History): SoccerResult {
  const by = new Map<string, Map<number, History["soccer"][number]>>();
  for (const t of h.soccer) {
    if (!by.has(t.league)) by.set(t.league, new Map());
    by.get(t.league)!.set(t.season, t);
  }
  const rows: SoccerRow[] = [];
  const tot = { seasons: 0, promoted: 0, pp: 0, ppN: 0, po: 0, poN: 0, rel: 0, top: 0 };
  const second = { n: 0, a: 0, b: 0, rel: 0 };
  for (const [code, seasons] of by) {
    const r = { seasons: 0, promoted: 0, pp: 0, po: 0, poN: 0, rel: 0, top: 0, name: "" };
    for (const [s, table] of seasons) {
      const prev = seasons.get(s - 1);
      if (!prev) continue;
      r.name = table.name;
      r.seasons++;
      const before = new Set(prev.teams.map((x) => x[0]));
      const size = table.teams.length;
      const next = seasons.get(s + 1);
      for (const [id, , rank, gp, pts] of table.teams) {
        const ppg = gp ? pts / gp : 0;
        if (!before.has(id)) {
          r.promoted++;
          r.pp += ppg;
          if (rank > size - 3) r.rel++;
          if (rank <= size / 2) r.top++;
          const n = next?.teams.find((x) => x[0] === id);
          if (next && rank <= size - 3) {
            second.n++;
            second.a += ppg;
            if (n) { second.b += n[3] ? n[4] / n[3] : 0; if (n[2] > next.teams.length - 3) second.rel++; }
            else second.rel++;
          }
        } else {
          r.po += ppg;
          r.poN++;
        }
      }
    }
    rows.push({ league: r.name || code, seasons: r.seasons, promoted: r.promoted, ppgPromoted: r.pp / (r.promoted || 1), ppgOthers: r.po / (r.poN || 1), relegated: r.rel, topHalf: r.top });
    tot.seasons += r.seasons; tot.promoted += r.promoted; tot.pp += r.pp; tot.po += r.po; tot.poN += r.poN; tot.rel += r.rel; tot.top += r.top;
  }
  return {
    rows,
    total: { league: "All five leagues", seasons: tot.seasons, promoted: tot.promoted, ppgPromoted: tot.pp / (tot.promoted || 1), ppgOthers: tot.po / (tot.poN || 1), relegated: tot.rel, topHalf: tot.top },
    relegationRate: rateOf("Promoted clubs finishing in the bottom three", tot.rel, tot.promoted),
    topHalfRate: rateOf("Promoted clubs finishing in the top half", tot.top, tot.promoted),
    secondSeason: { n: second.n, ppgFirst: second.a / (second.n || 1), ppgSecond: second.b / (second.n || 1), relegatedSecond: rateOf("Survivors relegated or missing the next season", second.rel, second.n) },
  };
}
