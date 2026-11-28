# IMD PICKS: competition level and intelligence upgrade

You select up to 14 upcoming UFC, NHL, NFL, NBA, MLB, soccer and tennis games. For 1 IMD in total, the IMD Swarm researches every game on the slip. The 1 IMD splits 50% to the Swarm job, 25% to the developer wallet and 25% burned, all in the same transaction.

This release rebuilds the live site's source (the repository was empty) and adds the intelligence upgrade:

- **Strength of Competition model** (`src/intel/soc.ts`). Rates both sides on one Elo-style scale. It weights a record by opponent quality and prices the step up in league with a per-sport ladder (UFC and smaller promotions, promoted soccer clubs, rookies from college, international transfers). It also covers elite experience, the age curve, durability, cardio, pressure, adversity, technical weaknesses that the opponent's skills exploit, and transferable skills. Each side gets a tag: Exceptional prospect, Inflated record, Declining veteran, Established elite, Unproven or Solid.
- **Independent before the market.** `matchup()` never reads odds. It returns a probability with a range, plus two separate arguments: why the favorite could lose and why the underdog could win. `verdict()` then compares against the de-vigged bookmaker price. It says Bet only when expected value is at least 3% and the market sits outside the model's range.
- **Backtest on verified history** (`src/intel/backtest.ts`, data in `public/data/history.json`). This covers 6,401 UFC bouts from ESPN (2014 to 2025) and 55 final tables from Europe's top five leagues (2014-15 to 2024-25). It measures debutants against veterans, sliding veterans, second fights, the experience gap, and how promoted clubs do. Ratings are fitted on 2017 to 2021 and scored out of sample on 2022 onward. Ranges are Wilson 95% intervals; no tendency is treated as a rule.
- **Swarm vs bookmaker record** (`src/pages/Record.tsx`). Graded calls get a Brier score for both the Swarm and the bookmaker, calibration bands, and a failure review that lists the most confident losses first.
- **Swarm protocol** (`public/swarm-protocol.json`). The agent steps and the `games[].competition` report fields. The research center shows these fields when a report includes them.

Unchanged: the design tokens and components, the 14-game slip, the 1 IMD price and 50/25/25 split, the IMD token and developer wallet addresses, the contract ABI, EIP-6963 + "Open in" + Coinbase Smart Wallet connection, play-safe limits, history, the research center and refunds. The live export has no swap feature, so there was nothing to keep there (see `artifacts/validation.md`).

## Install, preview, rebuild

```sh
npm ci                 # install from package-lock.json
npm run dev            # local dev server
npm run build          # tsc --noEmit, then vite build into dist/
npm run preview        # serve the built dist/
npm test               # vitest: model, backtest and interaction tests
npm run fetch-history  # optional: re-download public/data/history.json from ESPN
```

`dist/` is committed. Vite's `base` is `./`, so every asset URL is relative and the export works on IPFS gateways and ENS names. Routing uses the hash (`#/`, `#/intel`, `#/history`, `#/record`, `#/safe`, `#/research/<id>`).

Payments stay closed while `public/deployment.json` has `"address": null`. Set the deployed contract address and block there and rebuild.

## Checks run for this release

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | passed, no errors |
| `npm run build` | passed; `dist/index.html`, JS 555 kB (177 kB gzip), CSS 20 kB |
| `npx vitest run tests` | 15 of 15 passed (`tests/intel.test.ts`, `tests/ui.test.tsx`) |
| `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | did not run: Chromium could not start on the build machine (`libnspr4.so` missing) |

The interaction tests cover:

- filtering by sport and searching;
- adding games until the 14-game cap, with its message;
- blocking games that start in under 3 hours;
- the slip total and pay button;
- the matchup lab giving its own probability first, and comparing odds only once both prices are entered;
- live recalculation when an input changes;
- Swarm vs bookmaker Brier scoring.

No browser rendering, screenshots or contrast measurements were made. Details and limitations are in `artifacts/validation.md`.
