# Validation: IMD PICKS intelligence upgrade

## 1. Scope and assumptions

- **Starting point.** The repository was empty. The source was rebuilt from the live export at https://imd-picks-you-select-the-games-t.imd.site/ (its bundle, CSS, `deployment.json`, favicon and `og.png`). Constants were kept exactly: IMD token `0xD34a…63B7`, developer wallet `0x8302…41B0`, Ethereum mainnet, contract ABI, `MAX_GAMES` 14, 1 IMD price, 50/25/25 split, 3-hour lead, 14-day refund. The original stylesheet is line 1 of `src/styles.css`, unchanged.
- **Swap.** The live export has no swap feature: no swap strings, router or pool in the bundle. Nothing was removed and nothing was invented. If a swap is expected, the requester needs to say which one.
- **Deployment.** `public/deployment.json` still has `address: null`, as on the live site, so payment, history and the track record stay in their documented "not deployed" states.
- **Swarm.** The Swarm runs off-chain at the IMD Intake. The site publishes the protocol (`public/swarm-protocol.json`), describes it at checkout, lists the new agents, and renders `games[].competition` when a report contains it. The site cannot force the Intake's job template to use the protocol.
- **Matchup lab inputs.** The example inputs are hypothetical ("Unbeaten newcomer" 15-0, "UFC veteran" 22-9), labelled as such in the source, and editable. League gaps, age curves and factor weights are documented priors in `src/intel/soc.ts`. The debut penalty in the lab is measured: it is read from the backtest's debutant-vs-veteran win rate (`penaltyFrom`, `src/pages/Intel.tsx`).
- **History data.** `public/data/history.json` comes from ESPN's public endpoints via `scripts/fetch-history.mjs`. ESPN's UFC `records` field is the fighter's current record, not the record at fight time: on 432 consecutive fight pairs it never changed. So it is not used, and experience is counted from bouts in the data. There are no historical odds or ages in this data; the page says so.

## 2. Backtest results (computed from the committed data, also asserted in `tests/intel.test.ts`)

| Situation (UFC, bouts from 2017) | Won | 95% range | Bouts |
| --- | --- | --- | --- |
| Debutant against a veteran with 5+ UFC fights | 40% | 33% to 46% | 202 |
| Debutant against an opponent with 1 to 4 | 42% | 37% to 47% | 365 |
| Debutant against debutant (control) | 50% | 45% to 54% | 421 |
| Veteran with 10+ fights against a debutant | 68% | 54% to 79% | 50 |
| Veteran, 12+ fights, lost 2 of last 3, against an opponent with ≤6 | 46% | 40% to 53% | 239 |
| Won debut: second fight | 58% | 54% to 62% | 553 |
| Lost debut: second fight | 44% | 39% to 49% | 393 |
| More experienced by 16+ fights | 39% | 30% to 50% | 84 |

- **Out of sample (2022 onward, 2,239 bouts):** Brier score 0.2419 for the fitted Elo, 0.2432 with the debut at the pool average, and 0.2500 for a coin flip.
- **Soccer:** promoted clubs averaged 0.90 points per game in the Premier League, against 1.47 for the rest of the league. The same pattern holds in all five leagues.

## 3. Coverage of the six Better Interface domains

There was no browser tool, and the taste probe could not launch Chromium, so this is a source review plus jsdom interaction tests. Rendered checks are listed as unperformed.

| Domain | Status | Evidence | Unperformed |
| --- | --- | --- | --- |
| Accessibility | Checked (source) | Native buttons, links, inputs, selects and fieldsets with legends. Every lab input has a visible label (`Side`, `src/pages/Intel.tsx`). Chips use `aria-pressed`. Dialogs use `aria-modal`, autofocus the close button and close on Escape. There is a skip link and a global `:focus-visible` ring. Reduced motion stops all animation. One polite live region holds the probability. | Rendered focus visibility, screen reader, 200% zoom |
| Layout | Checked (source) | Product and action first: hero (headline + one line), filters, grid, slip. Controls sit above what they change: odds inputs come before the comparison, and sport chips before the lab. | Rendered overflow at 320, 390 and 1440 |
| Writing | Checked (source) | Verb-first buttons (Add to slip, Review and pay, Exclude this wallet). Errors say how to fix. Empty states point forward. No em dashes or emoji in interface text. | None |
| Typography | Checked (source) | Five sizes from existing tokens, three weights, one family. Tabular numbers in every table. | Rendered wrapping |
| Colors | Checked (source) | Only the existing tokens. Status is never colour alone: badges carry words. | Measured contrast pairs |
| UI | Checked (source) | No card inside a card (lab sides are borderless fieldsets). No border + shadow pairs. No `transition: all`. Endless animations stop under reduced motion. | Screenshots |

## 4. Findings and fixes

| # | Severity | Location | Finding | Fix | Recheck |
| --- | --- | --- | --- | --- | --- |
| 1 | High | `src/styles.css:10-11` | Wide backtest and comparison tables (4 to 6 columns) inside grid cards would widen the card past 320 to 390px viewports. A grid item's min-content width grows the track, so the page would scroll sideways. | Cards use `grid-template-columns:minmax(0,1fr)`; `.tbl` scrolls inside itself. | Source; not rendered |
| 2 | Medium | `src/pages/Intel.tsx:105` | The whole lab output was one `aria-live` region, which would re-announce tables and lists on every keystroke. | Live region moved to the probability line only. | Source |
| 3 | Medium | `src/components/Checkout.tsx:158`, `src/pages/Research.tsx:11` | Checkout and the agent roster described the old Swarm, with no competition, upset or underdog steps. | Copy and roster updated to the new protocol. | Tests and source |
| 4 | Low | `src/styles.css:22` | Lab toggle chips would wrap to many lines at 40px. | 36px high and 13px text; still above the 24px target minimum. | Source |
| 5 | Low | `index.html:14` | The og:image pointed at another host (`imd-picks.imd.site/og.png`). | Now `./og.png`, which is shipped in `dist/`. | `dist/index.html` |

Kept on purpose:

- The hero headline "You select the games. The Swarm does the thinking." has more than six words. It is the existing design the brief says to preserve.
- The wordmark's +0.04em tracking is at the probe's limit, not over it.

## 5. Verification

| Command | Outcome |
| --- | --- |
| `npx tsc --noEmit` | exit 0 |
| `npm run build` (tsc + vite build) | exit 0. `dist/index.html` plus `assets/index-*.js` (555 kB, 177 kB gzip), `assets/dist-*.js` (Coinbase SDK, loaded on demand), `assets/index-*.css` (20 kB), `data/history.json` (433 kB), `swarm-protocol.json`, `deployment.json`, `favicon.svg`, `og.png`. All URLs relative (`./assets/…`, `./favicon.svg`). |
| `npx vitest run tests` | 15 of 15 passed |
| `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | First run: Playwright not found. I installed Playwright 1 outside the repo; Chromium headless shell then failed to launch with `libnspr4.so: cannot open shared object file`. The probe did not run, and no screenshots exist. |

Interaction tests (`tests/ui.test.tsx`, jsdom):

1. The sport filter shows only NBA games.
2. Search narrows to one game.
3. Fifteen add clicks stop at "14 of 14" with "A slip holds at most 14 games".
4. The pay button reads "Review and pay for 14 games", and the total shows 1 IMD.
5. A game starting in 1 hour is disabled with "Starts too soon".
6. The Intelligence page loads history and renders the backtest tables and the "why the favorite could lose" argument. "Enter both prices to compare" shows until both odds are given, then the bookmaker margin appears.
7. Changing wins recalculates the ratings.
8. Swarm and bookmaker Brier scores and the failure ordering are correct.

Not run:

- Wallet connection, signing and transactions (no wallet, and no deployed contract).
- Live ESPN loading in a browser.
- Chromium or WebKit rendering at 320, 390 and 1440.

## 6. Completion

**Incomplete** for the rendered review: the taste probe and every browser check could not run on this machine, because of the missing system library. The build, typecheck, interaction tests and source review are complete for the stated scope. Remaining limitations:

- There are no rendered or contrast measurements.
- No historical odds or age data were available for the backtest.
- The Swarm's use of the published protocol depends on the IMD Intake.
- Payments stay closed until a contract address is set in `deployment.json`.
