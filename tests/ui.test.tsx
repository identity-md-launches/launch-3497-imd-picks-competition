import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LEAGUES } from "../src/lib/config";
import type { GameEvent } from "../src/lib/espn";
import { clearSlip } from "../src/lib/store";
import { Games } from "../src/components/Games";
import { Slip } from "../src/components/Checkout";
import { Intel, NumField } from "../src/pages/Intel";
import { summarize, type Row } from "../src/pages/Record";
import history from "../public/data/history.json";

const ev = (i: number, league = 0, hours = 48): GameEvent => ({
  key: `${league}:${1000 + i}:${2000 + i}`, league: LEAGUES[league], eventId: String(1000 + i), competitionId: String(2000 + i),
  title: "UFC Fight Night", label: `Fighter ${i}a vs Fighter ${i}b`, start: new Date(Date.now() + hours * 36e5).toISOString(),
  state: "pre", completed: false, competitors: [{ name: `Fighter ${i}a`, short: "A", winner: false }, { name: `Fighter ${i}b`, short: "B", winner: false }],
});

beforeEach(() => { localStorage.clear(); clearSlip(); });
afterEach(cleanup);

describe("game selection", () => {
  test("filters by sport and search, adds to the slip, and caps it at 14", () => {
    const events = [...Array.from({ length: 15 }, (_, i) => ev(i)), ev(99, 3)];
    render(<><Games initial={{ events, failed: [] }} /><Slip onCheckout={() => {}} /></>);
    const chips = within(screen.getByRole("group", { name: "Filter by sport" }));
    fireEvent.click(chips.getByRole("button", { name: /^NBA/ }));
    expect(screen.getAllByText(/Fighter 99a/).length).toBe(1);
    expect(screen.queryByText("Fighter 1a")).toBeNull();
    fireEvent.click(chips.getByRole("button", { name: /^All/ }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "fighter 3a" } });
    expect(screen.getAllByRole("button", { name: /Add to slip/ }).length).toBe(1);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    const adds = screen.getAllByRole("button", { name: /Add to slip/ });
    adds.slice(0, 15).forEach((b) => fireEvent.click(b));
    expect(screen.getByText("14 of 14")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/at most 14 games/);
    expect(screen.getByRole("button", { name: "Review and pay for 14 games" })).toBeTruthy();
    expect(screen.getByText("1 IMD")).toBeTruthy();
  });
  test("games starting in under 3 hours cannot be added", () => {
    render(<Games initial={{ events: [ev(1, 0, 1)], failed: [] }} />);
    const b = screen.getByRole("button", { name: /Starts too soon/ }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
  });
});

describe("intelligence page", () => {
  test("rates the example matchup, then compares odds only when both prices are given", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(history))));
    render(<Intel />);
    await waitFor(() => expect(screen.getByText(/UFC: newcomers against veterans/)).toBeTruthy(), { timeout: 20000 });
    expect(screen.getByText(/Why UFC veteran could lose/)).toBeTruthy();
    expect(screen.getByText(/Enter both prices to compare/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Unbeaten newcomer odds"), { target: { value: "+240" } });
    fireEvent.change(screen.getByLabelText("UFC veteran odds"), { target: { value: "-300" } });
    expect(screen.getByText(/Bookmaker margin/)).toBeTruthy();
    fireEvent.change(screen.getAllByLabelText("Wins")[0], { target: { value: "3" } });
    expect(screen.getAllByText(/3-0/).length).toBeGreaterThan(0);
    vi.unstubAllGlobals();
  }, 30000);
});

describe("lab number fields", () => {
  test("clearing and typing a new age is not clamped on each keystroke", () => {
    const onValue = vi.fn();
    render(<NumField label="Age" lo={15} hi={50} value={31} onValue={onValue} />);
    const input = screen.getByLabelText("Age") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "" } });
    expect(input.value).toBe("");
    fireEvent.change(input, { target: { value: "3" } });
    expect(input.value).toBe("3");
    expect(onValue).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "34" } });
    expect(input.value).toBe("34");
    expect(onValue).toHaveBeenLastCalledWith(34);
    fireEvent.change(input, { target: { value: "340" } });
    expect(onValue).toHaveBeenCalledTimes(1);
  });
  test("leaving a field with an out-of-range entry shows the value in use", () => {
    render(<NumField label="Wins in last 5" lo={0} hi={5} value={3} onValue={() => {}} />);
    const input = screen.getByLabelText("Wins in last 5") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "12" } });
    fireEvent.blur(input);
    expect(input.value).toBe("3");
  });
});

describe("public record", () => {
  test("scores Swarm and bookmaker on the same calls", () => {
    const rows: Row[] = [
      { id: "1", label: "A at B", selection: "A", outcome: "win", profit: 1, verified: true, swarmP: 0.6, bookP: 0.5 },
      { id: "2", label: "C at D", selection: "C", outcome: "loss", profit: -1, verified: true, swarmP: 0.7, bookP: 0.55 },
      { id: "3", label: "E at F", selection: "No bet", outcome: "no-bet", profit: 0, verified: true, swarmP: null, bookP: null },
    ];
    const s = summarize(rows);
    expect(s.graded).toBe(2);
    expect(s.noBets).toBe(1);
    expect(s.swarmBrier).toBeCloseTo((0.16 + 0.49) / 2);
    expect(s.bookBrier).toBeCloseTo((0.25 + 0.3025) / 2);
    expect(s.failures[0].id).toBe("2");
  });
});
