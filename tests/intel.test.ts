import { describe, expect, test } from "vitest";
import h from "../public/data/history.json";
import { ageAt, backtestSoccer, backtestUfc, type History } from "../src/intel/backtest";
import { brier, devig, impliedFromOdds, wilson } from "../src/intel/calibration";
import { matchup, rate, verdict } from "../src/intel/soc";
import { EXAMPLE, penaltyFrom } from "../src/pages/Intel";

describe("strength of competition", () => {
  test("a 15-0 regional record does not outrate a 22-9 UFC veteran", () => {
    const m = matchup("UFC", EXAMPLE.a, EXAMPLE.b, 70);
    expect(m.p).toBeLessThan(0.5);
    expect(m.a.tags).toContain("Inflated record");
    expect(m.favorite).toBe("b");
    expect(m.favoriteCouldLose.length).toBeGreaterThan(0);
    expect(m.underdogCouldWin.length).toBeGreaterThan(0);
    expect(m.low).toBeLessThan(m.p);
    expect(m.high).toBeGreaterThan(m.p);
  });
  test("an unbeaten newcomer against strong opposition with transferable skills is a prospect", () => {
    const r = rate("UFC", { ...EXAMPLE.a, level: "pfl", oppQuality: 80, skills: ["Elite wrestling or grappling", "Depth and conditioning", "Power"], weaknesses: [] }, EXAMPLE.b, 70);
    expect(r.tags).toContain("Exceptional prospect");
  });
  test("an old, often-stopped veteran is flagged as declining", () => {
    const r = rate("UFC", { ...EXAMPLE.b, age: 37, stoppageLosses: 3, recentWins: 1 }, null);
    expect(r.tags).toContain("Declining veteran");
  });
  test("a promoted soccer club is priced below an established side", () => {
    const promoted = { ...EXAMPLE.a, name: "Promoted", level: "champ", wins: 28, losses: 6, oppQuality: 35, skills: [], weaknesses: [] };
    const est = { ...EXAMPLE.b, name: "Established", level: "big", wins: 15, losses: 13, oppQuality: 75, eliteExp: 10 };
    expect(matchup("Soccer", promoted, est).p).toBeLessThan(0.5);
  });
});

describe("odds and calibration", () => {
  test("american and decimal odds convert and de-vig to 1", () => {
    expect(impliedFromOdds(-150, "american")).toBeCloseTo(0.6, 5);
    expect(impliedFromOdds(2.5, "decimal")).toBeCloseTo(0.4, 5);
    const d = devig(0.6, 0.45);
    expect(d.a + d.b).toBeCloseTo(1, 9);
    expect(d.margin).toBeCloseTo(0.05, 9);
  });
  test("verdict refuses a price inside the model range", () => {
    expect(verdict(0.55, 0.45, 0.65, 0.5, 2).bet).toBe(false);
    expect(verdict(0.7, 0.62, 0.78, 0.5, 2).bet).toBe(true);
  });
  test("brier and wilson", () => {
    expect(brier([{ p: 0.5, won: true }])).toBeCloseTo(0.25);
    const [lo, hi] = wilson(40, 100);
    expect(lo).toBeLessThan(0.4);
    expect(hi).toBeGreaterThan(0.4);
  });
});

describe("backtest on committed ESPN history", () => {
  const u = backtestUfc(h as unknown as History);
  const s = backtestSoccer(h as unknown as History);
  test("covers thousands of bouts and keeps the control near 50%", () => {
    expect(u.fights).toBeGreaterThan(5000);
    expect(u.debutVsDebut.ci[0]).toBeLessThan(0.5);
    expect(u.debutVsDebut.ci[1]).toBeGreaterThan(0.5);
  });
  test("the fitted Elo beats a coin flip out of sample", () => {
    expect(u.test.brierFitted).toBeLessThan(u.test.brierCoin);
  });
  test("debut penalty is read from the measured rate", () => {
    expect(penaltyFrom(u.debutVsVeteran)).toBeGreaterThan(0);
  });
  test("age split covers the debutant-vs-veteran bouts that have both birth dates", () => {
    expect(u.dobCoverage.known).toBeGreaterThan(0.9 * u.dobCoverage.fighters);
    expect(u.ageKnown).toBeGreaterThan(0.8 * u.debutVsVeteran.n);
    expect(u.ageKnown).toBeLessThanOrEqual(u.debutVsVeteran.n);
    // Half-open bins: every bout with both ages lands in exactly one bin of each split.
    expect(u.byAgeGap.reduce((t, r) => t + r.n, 0)).toBe(u.ageKnown);
    expect(u.vetByAge.reduce((t, r) => t + r.n, 0)).toBe(u.ageKnown);
  });
  test("age at fight time is measured from the ESPN birth date", () => {
    expect(ageAt("1982-03-20", "2017-03-20")).toBeCloseTo(35, 1);
    expect(ageAt(undefined, "2017-03-20")).toBeNull();
  });
  test("promoted clubs score fewer points per game", () => {
    expect(s.total.promoted).toBeGreaterThan(100);
    expect(s.total.ppgPromoted).toBeLessThan(s.total.ppgOthers);
  });
});
