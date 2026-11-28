# IMD PICKS design

A dark sports-research product. The games grid is the product. The slip sits beside it on wide screens and in a sheet on phones. The one visual idea is line drawings of each sport's playing surface, faint behind every game card. Emerald marks the actions, cyan marks data, and gold marks counts and No bet. Values below are taken from `src/styles.css` (line 1 is the original system, kept as is; lines 2 to 25 add the intelligence components using the same tokens).

## Tokens

| Role | Token | Value |
| --- | --- | --- |
| Page background | `--bg` | `#070b10` |
| Surface, raised 1 to 3 | `--surface`, `--surface-2`, `--surface-3` | `#0d141b`, `#131d26`, `#1a2833` |
| Divider, strong divider | `--line`, `--line-2` | `#233340`, `#33495a` |
| Text, secondary text | `--text`, `--muted` | `#e9f1f3`, `#9db0ba` |
| Primary action, its ink | `--emerald`, `--emerald-ink` | `#2ee6a0`, `#03140d` |
| Links, data accent | `--cyan` | `#46cdf2` |
| Counts, No bet, market tick | `--gold` | `#f2c14e` |
| Errors, losses | `--bad` | `#ff8a80` |
| Radius | `--radius`, `--radius-s` | 14px, 10px |
| Spacing | `--s1` to `--s7` | 4, 8, 12, 16, 24, 32, 48px |
| Easing | `--ease` | `cubic-bezier(.2,.7,.2,1)` |

Status badges use tinted dark grounds: bet or win `#0c2a20` on emerald, loss `#2c1515` on `--bad`, No bet `#2a2310` on gold, working `#0d2430` on cyan. `color-scheme: dark`, with two faint radial glows (cyan and emerald) on the body.

## Typography

One family: `Inter, ui-sans-serif, system-ui, …`. Five sizes:

| Token | Size | Use |
| --- | --- | --- |
| `--t-xs` | 13px | fine print, badges, table cells, field labels, chip counts |
| `--t-s` | 15px | body (line-height 1.5), `h4`, day headings |
| `--t-m` | 17px | `h3`, lede, team names, wordmark |
| `--t-l` | 22px | `h2`, big numbers, the lab's probability line |
| `--t-xl` | 30px, 44px from 900px | `h1`, letter-spacing −0.02em |

Weights are 400, 600 and 700. Headings use `text-wrap: balance` and paragraphs use `pretty` with a 70ch measure. Numbers use `font-variant-numeric: tabular-nums` (`.num`). The wordmark tracks at +0.04em.

## Components

- **Header** (`.top`): sticky, blurred `#070b10e0`, 60px high. Logo at the left; the nav (from 900px), the Slip button (until 1100px) and Connect at the right. Under 900px a scrolling pill nav (`.mnav`) sits below it. Nav: Games, Intelligence, History, Track record, Play safe.
- **Buttons** (`.btn`): 44px high, `primary` is emerald, `ghost` is transparent, `small` is 36px, `block` is full width. Disabled buttons drop to 55% opacity.
- **Chips** (`.chip`): 40px pills, `aria-pressed` turns them to text-on-background. Used for sport filters, report tabs, and the lab's weakness and skill toggles (36px, 13px there).
- **Game card** (`.game`): a whole-card toggle button with the field art at 9% opacity, league and time, competitors with logos, and a footer (venue or line, plus Add to slip / On your slip / Starts too soon). Selected cards get an emerald border on `#0c1f1a`.
- **Slip** (`.slip`): count "n of 14", gradient meter, list with remove buttons, the 50/25/25 price list, and "Review and pay".
- **Sheet** (`.sheet`): a bottom sheet on phones, centred dialog from 640px, `aria-modal`, closes on Escape and on the backdrop. Used for wallet connect, the slip and payment review.
- **Card** (`.card`): surface, 1px line, 24px padding. A single-column grid (`minmax(0,1fr)`) so tables cannot widen it.
- **Table** (`.tbl`): 13px, rows divided by `--line`, numeric cells right-aligned and tabular. It scrolls inside itself (`display:block; overflow-x:auto`) instead of widening the page.
- **Matchup lab** (`.lab`, `.side`, `.pair`, `.flags`, `.lab-out`): two borderless fieldsets of labelled number, select and toggle inputs. Output in three numbered steps: competition table, independent probability (`.big-p`, a polite live region) with the two arguments, then the bookmaker comparison.
- **Probability bar** (`.pbar`): Swarm fill in an emerald-to-cyan gradient, a translucent cyan range band, and a gold tick at the market's implied probability.
- **Stages and agents**: research progress pips (done, active pulse, failed) and agent lanes that scan while a job runs.
- **Notes** (`.note`, `.note.err`, `.callout`, `.callout.ok`) for status, error and confirmation text.

## Responsive behavior

- Under 640px: one-column game grid, chips scroll sideways, sheets rise from the bottom, `.factors` are one column.
- From 640px: two-column grid and centred dialogs.
- From 760px: the lab's two sides sit side by side.
- From 900px: the desktop nav appears, the hero gains the four field drawings, filters sit beside the search box, and `h1` grows to 44px.
- From 1100px: the slip is a sticky 340px aside and the Slip button hides.
- From 1440px: three-column game grid.
- Under 360px: the wordmark hides and header padding tightens.
- `prefers-reduced-motion: reduce` turns off every animation and transition.
