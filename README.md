# ASTRA — Full-Spectrum Astrology (v1.5)

ASTRA is a production-grade astrology web application that unifies **Western and Vedic** traditions in one workspace: natal charts with 21 house systems, five-level Vimśottarī daśā, Yogini daśā (BPHS ch.46 with Bhayat–Bhabhog birth balance), Chara daśā (BPHS ch.51), Tribhāgī, Ashtakavarga, transits, progressions, synastry, horary, electional astrology, Astro*Carto*Graphy, harmonics, fixed stars, Uranian points, rectification, ephemeris tables, and print/PDF report generation.

Built with **Next.js 16 (App Router) + TypeScript (strict) + Tailwind CSS 4 + shadcn/ui (New York)** on **Prisma/SQLite**, powered by the **astronomy-engine** ephemeris core. Package manager: **bun**.

## Feature map

| Area | Highlights |
| --- | --- |
| Western natal | Reconciled zodiac, 21 house systems (Placidus, Whole Sign, Koch, Regiomontanus, Campanus, ...), aspect grids, midpoints, Uranian points |
| Vedic | Lahiri ayanamsa (sidereal), North & South chart styles, Vimśottarī daśā (mahā → pratyantar → śūkṣma → prāṇa → deha), Yogini daśā, Chara daśā, Tribhāgī, Ashtakavarga, Shadbala, arudhās, upagrahas, special lagnas, Muhūrta |
| Time-lords | Zodiacal releasing, firdaria, decennials, profections, circumambulations |
| Forecast | Transits, secondary progressions, graphic ephemeris ribbons, ephemeris tables (sidereal + heliocentric) |
| Synastry | Bi-wheel, synastry grid, composite, coalescent, Davison |
| Places | ACG world map, paran lines, local space |
| Divination | Horary, electional timing |
| Report | Structured natal report with PDF export |
| Learn | Built-in reference lessons |
| Famous charts | Pre-loaded charts (e.g. `gandhi`) for regression testing |

## Quickstart

```bash
bun install          # lockfile intentionally not tracked; bun regenerates it
bun run db:push      # create the local SQLite db (db/custom.db is not tracked)
bun run dev          # dev server on http://localhost:3000
bun run lint         # ESLint (expected to pass clean)
```

The single user-visible route is `src/app/page.tsx` (App Router). All astrological computation lives in `src/lib/astro/*` — pure TypeScript, no native dependencies beyond `astronomy-engine`.

## Project structure

```
src/
  app/                    # App Router: page.tsx (single route), layout, api routes
  components/astro/       # Feature views & panels (western, vedic, vedic-advanced, ...)
  components/ui/          # shadcn/ui (New York) component set
  hooks/                  # use-mobile, use-toast
  lib/astro/              # ~13.8k lines of astrological computation
    vedic.ts              # Vedic core (~2.7k lines): daśās, yoga, ayanamsa math
    chart.ts houses.ts bodies.ts time.ts ephemeris.ts ...
    interpret.ts learn-data.ts famous-charts.ts ...
  lib/db.ts               # Prisma client singleton
prisma/schema.prisma
verify/                   # Regression scripts (*.ts tracked) — see HANDOFF.md
```

## Accuracy audit (v1.5)

v1.5 ships the results of a 2026 precision audit of the Vedic time-lord engines. Key fixes, all browser-verified against the pre-loaded Gandhi chart (1869-10-02, Porbandar):

- **Yogini daśā** rewritten per BPHS ch.46: starting yoga = `(nakshatra + 3) mod 8`, strictly forward sequencing, Bhayat / Bhabhog birth balance (`balanceYears`) with a dedicated UI card.
- **Tribhāgī** 40-year wheel now repeats full cycles within the lifetime, so eras stay live for historical charts in 2026.
- **Vimśottarī solar year** fixed at **365.25 days** (`VIMSHOTTARI_YEAR_DAYS`), replacing the 365.2425 value.
- **Chara antardaśā** confirmed correct (equal 1/12 sign divisions, BPHS ch.51 v.5–6).
- **Muhūrta** now discloses local-apparent-time treatment for historical births.

Regression evidence: Vimśottarī five-level "now" chain lands exactly on 2026-12-02; Yogini balance 0.621y; Tribhāgī Budha 2024-12-19 → 2030-08-20 RUNNING; zero console errors; `bun run lint` clean.

See [HANDOFF.md](./HANDOFF.md) for the full operational handoff.
