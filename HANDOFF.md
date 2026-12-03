# ASTRA v1.5 — Operational Handoff

This document is the complete handoff for continuing development of ASTRA (astrology web app v1.5) in a fresh AI session or on a fresh machine.

## 1. Identity

- **App**: ASTRA — full-spectrum astrology (Western + Vedic), version 1.5
- **Built in**: cloud sandbox at `/home/z/my-project` (Z.ai environment)
- **Repo**: `gxmotiv/Celestia-V1.-5-` (branch `main`, release branch `v1.5`)

## 2. Non-negotiable house rules (sandbox)

1. **Framework**: Next.js 16 App Router + TypeScript strict. Never migrate.
2. **Single route**: the only user-visible route is `src/app/page.tsx`. Do not create other pages.
3. **Package manager**: `bun` only. Dev server: `bun run dev` (port 3000, must run in background, avoid duplicate instances).
4. **Never run `bun run build`** in the sandbox.
5. **Lint**: `bun run lint` — must stay clean.
6. **Dev log**: read `/home/z/my-project/dev.log` (recent tail only) after coding to catch runtime errors.
7. **Database**: Prisma + SQLite. Edit `prisma/schema.prisma` → `bun run db:push` → use `import { db } from '@/lib/db'`. DB file lives in `db/` (not tracked).
8. **Backend AI**: `z-ai-web-dev-sdk` is **backend-only** (API routes under `src/app/api/*`). Never import it client-side.
9. **APIs**: use route handlers (`src/app/api/*/route.ts`), not server actions.
10. **UI**: shadcn/ui New York style from `src/components/ui/*` (all components already exist). Lucide icons. Tailwind CSS 4. No indigo/blue unless requested. Sticky footer pattern: root `min-h-screen flex flex-col`, footer `mt-auto`.
11. **Gateway**: one external port. Cross-service requests use relative URLs with `?XTransformPort=<port>` (see `Caddyfile`). Never hardcode `localhost:<port>` in fetch/socket URLs.
12. **Realtime**: socket.io only, as a mini service under `mini-services/` with its own fixed port, frontend connects `io("/?XTransformPort=<port>")` with path `/`.
13. **No test framework**: verification is done with the `verify/*.ts` scripts and browser walkthroughs.

## 3. v1.5 accuracy audit — what changed (2026-12)

All fixes are in `src/lib/astro/vedic.ts` (with types in `vedic-types.ts`, UI in `src/components/astro/vedic.tsx` + `vedic-advanced.tsx`):

1. **Yogini daśā — rewritten per BPHS ch.46**
   - Starting yoga = `(birthNakshatra + 3) mod 8` (Māgha start rule).
   - Sequence is **always forward** through the 8 yoginis.
   - Birth balance computed from Bhayat (Moon longitude within nakshatra fraction) and Bhabhog (remaining fraction); surfaced as `balanceYears` and a dedicated "birth balance" UI card.
2. **Tribhāgī** — the 40-year wheel now repeats whole cycles within the lifetime, so historical charts still have live/current eras in 2026.
3. **Vimśottarī year length** — `VIMSHOTTARI_YEAR_DAYS = 365.25` (was 365.2425). All level boundaries derive from this constant.
4. **Chara antardaśā** — verified already correct (equal 1/12 sign division per BPHS ch.51 v.5–6); note text updated with the citation.
5. **Muhūrta** — added disclosure that historical births use local apparent time (LMT), with birthplace local-time note in UI.

## 4. Module map (`src/lib/astro/`)

- **Core math**: `constants.ts`, `types.ts`, `time.ts`, `bodies.ts`, `ephemeris.ts`, `houses.ts` (21 systems), `sidereal.ts` (Lahiri), `nodes-apsides.ts`, `helio.ts`, `chart.ts`
- **Vedic**: `vedic.ts` (~2.7k lines — daśās, yoga, balance), `vedic-types.ts`, `vedic-data.ts`, UI: `vedic-view.tsx`, `vedic-panels.tsx`, `vedic-advanced.tsx`, `vedic-wheel.tsx`, `vedic-reference.tsx`
- **Western techniques**: `interpret.ts`, `techniques.ts`, `advanced.ts`, `hellenistic.ts`, `classical-extra.ts`, `astrodynes.ts`, `uranian.ts`, `harmonics.ts`, `fixedstars.ts`, `sabian.ts`, `midpoints` (in `derivatives.ts`)
- **Timing**: `timelords.ts` (ZR/firdaria/decennials/profections), `forecast.ts`, `horary.ts`, `electional.ts`, `rectify.ts`
- **Geography**: `acg.ts`, `mundane.ts`, UI `acg-map.tsx`, `places-view.tsx`
- **Data**: `learn-data.ts`, `famous-charts.ts` (use `gandhi` for regression), `exports.ts`, `synastry.ts`, `heliacal.ts`, `index.ts` (barrel)
- **Frontend plumbing**: `src/lib/store.ts` (Zustand), `src/lib/db.ts` (Prisma), `src/lib/utils.ts`

## 5. Verification recipes

- `verify/vedic-2026-check.ts`, `verify/chara-check.ts`, `verify/saturn-check.ts` — computational spot-checks (run with `bun verify/<file>.ts`).
- `verify/websearch.ts`, `verify/pageread.ts` — network research helpers used during the audit.
- Browser walkthrough (the authoritative check): load Famous chart **`gandhi`** (1869-10-02, Porbandar) → Vedic tab → *Vedic Foundation* and *Advanced Vedic* sub-tabs → Cast natal chart. Expected on any "today" around 2026-12-02:
  - Vimśottari 5-level "now" chain lands on the current date exactly.
  - Yogini birth-balance card shows ≈ **0.621 y**.
  - Tribhāgī shows **Budha 2024-12-19 → 2030-08-20 RUNNING**.
  - Console clean, zero runtime errors, `bun run lint` clean.
- Screenshot artifacts referenced during the audit were intentionally **not** tracked (gitignored).

## 6. What is intentionally NOT in the repo

| Item | Why / how to restore |
| --- | --- |
| `db/custom.db` | Binary SQLite; recreate with `bun run db:push` |
| `bun.lock` | Regenerate with `bun install` |
| `verify/*.png`, `verify/*.pdf` | Screenshots / reference PDF, gitignored |
| `tool-results/`, `upload/`, `download/`, `agent-ctx/` | Sandbox working dirs |
| `examples/`, `tests/` | Scaffold demo files, not app code |
| `node_modules`, `.next` | Standard build artifacts |

## 7. Suggested next work

- Continue the 2026 audit on remaining Vedic modules (Upagrahas, special lagnas — already implemented, re-verify). 
- Consider CI: `bun run lint` + `verify/vedic-2026-check.ts` as a minimal pipeline.
