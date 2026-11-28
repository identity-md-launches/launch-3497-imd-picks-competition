/**
 * Strength of Competition model.
 *
 * Every competitor is placed on one rating scale (Elo points, 1500 = an average competitor in the
 * sport's elite league). A record only counts as much as the opposition behind it was good, a step up
 * in league costs the league gap, and newcomers carry a debut penalty measured by the backtest.
 * League gaps, age curves and factor weights are priors, written down here so they can be argued
 * with and re-estimated; they are not facts.
 */
import type { Sport } from "../lib/config";

export type Level = { id: string; name: string; gap: number };

/** League ladders. gap: Elo points below the sport's elite league (prior). */
export const LADDERS: Record<Sport, Level[]> = {
  UFC: [
    { id: "ufc", name: "UFC", gap: 0 },
    { id: "pfl", name: "PFL or Bellator", gap: 140 },
    { id: "one", name: "ONE Championship", gap: 170 },
    { id: "cw", name: "Cage Warriors, KSW, Rizin", gap: 220 },
    { id: "dwcs", name: "Contender Series winners", gap: 200 },
    { id: "lfa", name: "LFA and top regional", gap: 290 },
    { id: "reg", name: "Small regional promotions", gap: 380 },
  ],
  Soccer: [
    { id: "big", name: "Premier League", gap: 0 },
    { id: "esp", name: "LaLiga", gap: 20 },
    { id: "ger", name: "Bundesliga or Serie A", gap: 40 },
    { id: "fra", name: "Ligue 1", gap: 80 },
    { id: "por", name: "Portugal or Netherlands top flight", gap: 180 },
    { id: "champ", name: "EFL Championship or other second tier", gap: 300 },
    { id: "mls", name: "MLS", gap: 320 },
    { id: "low", name: "Third tier or smaller league", gap: 480 },
  ],
  NBA: [
    { id: "nba", name: "NBA", gap: 0 },
    { id: "euro", name: "EuroLeague", gap: 220 },
    { id: "ncaa", name: "NCAA Division I", gap: 330 },
    { id: "g", name: "G League", gap: 280 },
    { id: "intl", name: "Other international league", gap: 380 },
  ],
  NFL: [
    { id: "nfl", name: "NFL", gap: 0 },
    { id: "p4", name: "NCAA power conference", gap: 300 },
    { id: "g5", name: "NCAA other FBS", gap: 380 },
    { id: "fcs", name: "NCAA FCS or smaller", gap: 460 },
  ],
  NHL: [
    { id: "nhl", name: "NHL", gap: 0 },
    { id: "khl", name: "KHL or SHL", gap: 210 },
    { id: "ahl", name: "AHL", gap: 260 },
    { id: "jr", name: "Junior or NCAA", gap: 380 },
  ],
  MLB: [
    { id: "mlb", name: "MLB", gap: 0 },
    { id: "npb", name: "NPB or KBO", gap: 180 },
    { id: "aaa", name: "Triple-A", gap: 240 },
    { id: "aa", name: "Double-A or lower", gap: 340 },
  ],
  Tennis: [
    { id: "top", name: "Top 100 tour level", gap: 0 },
    { id: "chall", name: "Challenger or WTA 125", gap: 160 },
    { id: "itf", name: "ITF tour", gap: 300 },
    { id: "junior", name: "Juniors or college", gap: 380 },
  ],
};

/** Age at which decline starts to be priced, per sport (prior). */
export const DECLINE_AGE: Record<Sport, number> = { UFC: 33, Soccer: 31, NBA: 31, NFL: 30, NHL: 31, MLB: 32, Tennis: 30 };

export const WEAKNESSES = ["Takedown defense", "Defense under pressure", "Late-game fade", "Chin or durability", "Set pieces or special teams", "Travel and schedule load"] as const;
export const SKILLS = ["Elite wrestling or grappling", "High-pressure pace", "Power", "Depth and conditioning", "Elite athleticism", "Big-game experience"] as const;
export type Weakness = (typeof WEAKNESSES)[number];
export type Skill = (typeof SKILLS)[number];
/** Which of the opponent's skills exploit which weakness: the stylistic matchup. */
export const EXPLOITS: Record<Weakness, Skill> = {
  "Takedown defense": "Elite wrestling or grappling",
  "Defense under pressure": "High-pressure pace",
  "Late-game fade": "Depth and conditioning",
  "Chin or durability": "Power",
  "Set pieces or special teams": "Elite athleticism",
  "Travel and schedule load": "Depth and conditioning",
};

export type Profile = {
  name: string;
  level: string;
  wins: number;
  losses: number;
  /** 0 to 100: how good the opponents behind the record were, as a percentile of the elite league. */
  oppQuality: number;
  /** Fights, games or seasons already played at the elite level. */
  eliteExp: number;
  age: number;
  /** Wins in the last five outings. */
  recentWins: number;
  /** Times stopped, finished or heavily beaten. */
  stoppageLosses: number;
  /** 0 to 100: late-round or late-game output. */
  cardio: number;
  /** 0 to 100: results in title fights, playoffs and must-win games. */
  pressure: number;
  /** Wins after being hurt, trailing or behind. */
  adversityWins: number;
  weaknesses: Weakness[];
  skills: Skill[];
};

export type Part = { label: string; points: number };
export type Tag = "Exceptional prospect" | "Inflated record" | "Declining veteran" | "Established elite" | "Unproven" | "Solid";
export type Rated = { rating: number; parts: Part[]; tags: Tag[]; reliability: number; rawRecord: number; adjRecord: number };

const logit = (p: number) => Math.log10(p / (1 - p)) * 400;
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/**
 * @param debutPenalty Elo points a competitor with no elite experience gives away beyond the league gap.
 *   The default is replaced by the value fitted on UFC history when the backtest has loaded.
 */
export function rate(sport: Sport, p: Profile, opp: Profile | null, debutPenalty = 60): Rated {
  const lvl = LADDERS[sport].find((l) => l.id === p.level) ?? LADDERS[sport][0];
  const n = Math.max(0, p.wins) + Math.max(0, p.losses);
  const wr = (p.wins + 3) / (n + 6); // shrunk toward .500
  const reliability = n / (n + 8);
  const rawRecord = logit(wr) * reliability * 0.6;
  const oq = clamp(p.oppQuality, 0, 100) / 100;
  const adjRecord = rawRecord * oq;
  const transfer = Math.min(0.5, p.skills.length * 0.15);
  const gap = -lvl.gap * (1 - transfer);
  const newcomer = -debutPenalty * Math.exp(-p.eliteExp / 4);
  const declineAge = DECLINE_AGE[sport];
  const age = p.age > declineAge ? -14 * (p.age - declineAge) ** 1.3 : p.age < 22 ? -8 * (22 - p.age) : 0;
  const form = (p.recentWins - 2.5) * 14;
  const durability = -Math.min(100, p.stoppageLosses * 18 * (p.age > declineAge ? 1.5 : 1));
  const cardio = (clamp(p.cardio, 0, 100) - 50) * 1.0;
  const pressure = (clamp(p.pressure, 0, 100) - 50) * 0.7;
  const adversity = Math.min(40, p.adversityWins * 8);
  const weak = -p.weaknesses.length * 15;
  const exploited = opp ? -p.weaknesses.filter((w) => opp.skills.includes(EXPLOITS[w])).length * 35 : 0;
  const skills = p.skills.length * 12;
  const parts: Part[] = [
    { label: `Record, weighted by opponent quality (${p.wins}-${p.losses})`, points: adjRecord },
    { label: `League step from ${lvl.name}`, points: gap },
    { label: "Newcomer penalty at elite level", points: newcomer },
    { label: `Age ${p.age}`, points: age },
    { label: "Recent form", points: form },
    { label: "Durability", points: durability },
    { label: "Cardio", points: cardio },
    { label: "Pressure record", points: pressure },
    { label: "Adversity wins", points: adversity },
    { label: "Technical weaknesses", points: weak },
    { label: "Weaknesses this opponent exploits", points: exploited },
    { label: "Transferable skills", points: skills },
  ].filter((x) => Math.round(x.points) !== 0);
  const rating = 1500 + parts.reduce((s, x) => s + x.points, 0);

  const tags: Tag[] = [];
  const rawWr = n ? p.wins / n : 0;
  if (rawWr >= 0.8 && n >= 6 && (oq < 0.5 || lvl.gap >= 200) && rawRecord - adjRecord > 40) tags.push("Inflated record");
  if (p.eliteExp < 3 && rating >= 1500 && oq >= 0.6 && p.skills.length >= 1) tags.push("Exceptional prospect");
  if (p.age > declineAge && (p.stoppageLosses >= 2 || p.recentWins <= 2 || p.cardio < 45)) tags.push("Declining veteran");
  if (!tags.length) tags.push(p.eliteExp >= 5 && rating >= 1450 ? "Established elite" : p.eliteExp < 3 ? "Unproven" : "Solid");
  return { rating, parts, tags, reliability, rawRecord, adjRecord };
}

export const winProb = (ra: number, rb: number) => 1 / (1 + 10 ** (-(ra - rb) / 400));

export type Matchup = {
  a: Rated; b: Rated; p: number; low: number; high: number;
  favorite: "a" | "b"; favoriteCouldLose: string[]; underdogCouldWin: string[];
};

/** The independent probability. It never reads bookmaker odds. */
export function matchup(sport: Sport, A: Profile, B: Profile, debutPenalty?: number): Matchup {
  const a = rate(sport, A, B, debutPenalty);
  const b = rate(sport, B, A, debutPenalty);
  const p = winProb(a.rating, b.rating);
  const sd = 55 + 130 * (1 - (a.reliability + b.reliability) / 2) + 20 * (Math.exp(-A.eliteExp / 4) + Math.exp(-B.eliteExp / 4));
  const low = winProb(a.rating - sd, b.rating);
  const high = winProb(a.rating + sd, b.rating);
  const favorite = p >= 0.5 ? "a" : "b";
  const [F, D, fr, dr] = favorite === "a" ? [A, B, a, b] : [B, A, b, a];
  return { a, b, p, low, high, favorite, ...cases(sport, F, D, fr, dr, favorite === "a" ? 1 - p : p) };
}

/** The two independent investigations every call must answer before odds are compared. */
function cases(sport: Sport, F: Profile, D: Profile, fr: Rated, dr: Rated, upset: number) {
  const lose: string[] = [];
  const win: string[] = [];
  if (fr.tags.includes("Inflated record")) lose.push(`${F.name}'s ${F.wins}-${F.losses} record came against weak opposition (quality ${F.oppQuality} of 100), so it overstates them.`);
  if (F.eliteExp < 3) lose.push(`${F.name} has ${F.eliteExp} outings at the elite level. Newcomers face a jump in competition that a record from a smaller league does not show.`);
  if (fr.tags.includes("Declining veteran")) lose.push(`${F.name} is ${F.age}, past the usual decline age of ${DECLINE_AGE[sport]} in this sport, with signs of wear.`);
  if (F.stoppageLosses >= 2) lose.push(`${F.name} has been stopped or heavily beaten ${F.stoppageLosses} times. Durability rarely improves with age.`);
  for (const w of F.weaknesses) {
    const s = EXPLOITS[w];
    if (D.skills.includes(s)) lose.push(`Style: ${F.name}'s weakness (${w.toLowerCase()}) meets ${D.name}'s strength (${s.toLowerCase()}).`);
  }
  if (D.cardio - F.cardio >= 15) win.push(`${D.name} holds up better late (${D.cardio} against ${F.cardio}), which matters if it goes long.`);
  if (D.pressure - F.pressure >= 15) win.push(`${D.name} has the better record in big moments (${D.pressure} against ${F.pressure}).`);
  if (D.adversityWins > F.adversityWins) win.push(`${D.name} has won from behind ${D.adversityWins} times; they do not fold when hurt or trailing.`);
  if (D.recentWins > F.recentWins) win.push(`${D.name} is in better recent form (${D.recentWins} of 5 against ${F.recentWins} of 5).`);
  if (dr.tags.includes("Exceptional prospect")) win.push(`${D.name} profiles as a genuine prospect: quality opposition and skills that transfer to elite level.`);
  if (D.skills.length > F.skills.length) win.push(`${D.name} brings more transferable skills: ${D.skills.join(", ").toLowerCase()}.`);
  win.push(`Variance alone: the model still gives the underdog ${Math.round(upset * 100)}% in a single contest.`);
  if (!lose.length) lose.push(`No structural flaw found for ${F.name}. The main risk is ordinary variance and information the profile does not hold.`);
  return { favoriteCouldLose: lose, underdogCouldWin: win };
}

/** Compares the independent probability with the bookmaker's de-vigged one. Never the other way round. */
export function verdict(p: number, low: number, high: number, implied: number, decimalOdds: number) {
  const edge = p - implied;
  const ev = p * decimalOdds - 1;
  const inside = implied >= low && implied <= high;
  const bet = ev >= 0.03 && !inside;
  return { edge, ev, bet, reason: bet ? "The edge clears 3% expected value and the market price sits outside the model's range." : inside ? "The market price sits inside the model's uncertainty range, so the difference is not trustworthy." : "Expected value is under 3% per unit." };
}
