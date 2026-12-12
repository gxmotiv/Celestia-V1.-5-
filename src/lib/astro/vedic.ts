// ── Vedic (Jyotisha) engine — sidereal chart, dashas, vargas, strengths ──────
//
// Computation conventions (all verified against the BPHS Sanskrit + the
// Ranjan/Santhanam English (jyotishvidya ch.25-29 & 66-68) during this build):
//   · Sidereal zodiac, Lahiri (Chitrapaksha) ayanamsa by default.
//   · Whole-sign (rasi) houses counted from the lagna.
//   · Rahu = mean lunar node; Ketu = Rahu + 180°.
//   · Dashā years of 365.25 days — the classical sāvana/solar year used by the
//     mainstream Jyotisha software (JHora, Parashara's Light, DrikPanchang).
//   · Panchanga limbs computed at the birth instant (Vara runs sunrise→sunrise).
//   · Shadbala per BPHS ch27 (Santhanam): chesta 27.18/24-25 (sighrochha
//     formula, mean longitudes from JPL Keplerian mean elements), yuddha 27.20,
//     ayana 27.15-17 (Moon/Saturn add 3 rasis in Tula-adi, converse for the
//     Sun-group, Budha always adds); the Moon's paksha bala and the Sun's
//     ayana bala are DOUBLED per the mainstream reading (JHora/PyJHora/Astrosoft).

import type {
  ChartInput, BodyPosition,
} from './types'
import type {
  VedicChart, VedicAyanamsa, GrahaKey, VedicGraha, PanchangaInfo,
  VimshottariReport, MahaDasha, DashaSpan, VargaChart, VargaPosition,
  AshtakavargaReport, BAVRow, ShadbalaRow, VedicYoga, JaiminiReport,
  CharaKaraka, ArudhaPada, UpagrahaRow, GocharaRow, DoshaReport,
  VarshaLagna, MuhurtaDay, RemedyRow, PrashnaResult, YoginiReport, YoginiSpan, YoginiAntar,
  AshtottariReport, AshtottariSpan, SahamRow,
  KPReport, KPRow, SpecialLagnaRow, ArgalaRow, DinacharyaReport, HoraSpan, ChoghadiyaSpan,
  AshtakootaReport, KootaRow,
  AvasthaReport, AvasthaDetail, VimshopakaReport, VimshopakaRow, VimshopakaVargaDetail,
  BhavaBalaRow, DrishtiRow, DrishtiTarget, TribhagiReport, TribhagiMaha, MarakaReport, MaitriRow,
} from './vedic-types'
import {
  GRAHA_META, RASHI_META, NAKSHATRAS, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS, VIMSHOTTARI_TOTAL,
  TITHI_NAMES, NITYA_YOGAS, NITYA_YOGA_BAD, KARANA_MOVABLE, KARANA_FIXED, VISHTI_KARANA_INDEX,
  VARA_NAMES, VARA_LORDS, EXALT_POINT, DEBIL_POINT, MOOLATRIKONA, OWN_SIGNS, MAITRI,
  COMBUST_ORB, COMBUST_ORB_RETRO, AKV_TABLES, LAGNA_AKV, AKV_EXPECTED_TOTALS,
  NAISARGIKA, SHADBALA_REQUIRED, SAPTAVARGAJA, GOCHARA_BENEFIC,
  RAHU_KALA, YAMAGANDA, GULIKA_KALA, REMEDIES, VARGA_DEFS, CHARA_KARAKA_ROLES,
  TAJIKA_DEEPTAMSA,
} from './vedic-data'
import { eclipticPositionWithSpeed } from './bodies'
import { computeHouses } from './houses'
import { ayanamsa } from './sidereal'
import {
  localToUTC, jdFromDate, dateFromJD, julianCenturies, trueObliquity, lstDeg,
  wrap360, angDiff, fmtDeg, fmtClock, zonedParts, eclToEquatorial, DEG,
} from './time'
import { AYANAMSA_META } from './sidereal'

const NAK_SPAN = 360 / 27            // 13°20′
const PADA_SPAN = NAK_SPAN / 4       // 3°20′

const SIGN_LORDS: GrahaKey[] = ['mars', 'venus', 'mercury', 'moon', 'sun', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'saturn', 'jupiter']

function nakOf(lon: number): { index: number; pada: number; frac: number } {
  const index = Math.floor(wrap360(lon) / NAK_SPAN) % 27
  const within = wrap360(lon) - index * NAK_SPAN
  const pada = Math.min(4, Math.floor(within / PADA_SPAN) + 1)
  return { index, pada, frac: within / NAK_SPAN }
}

function degStringOf(lon: number): string {
  return fmtDeg(wrap360(lon))
}

// ── Solar rise / set / noon (same math as the western day-hour module) ───────
export interface RiseSet { rise: number | null; set: number | null; noon: number }

export function riseSet(jdUT: number, latDeg: number, lonEast: number): RiseSet {
  const T = julianCenturies(jdUT)
  const eps = trueObliquity(T)
  const sun = eclipticPositionWithSpeed('sun', jdUT)
  const sunDecl = Math.asin(Math.sin(eps * DEG) * Math.sin(sun.lon * DEG)) / DEG
  const phi = latDeg * DEG
  const cosH0 = (Math.sin(-0.8333 * DEG) - Math.sin(phi) * Math.sin(sunDecl * DEG)) / (Math.cos(phi) * Math.cos(sunDecl * DEG))
  const vec = eclToEquatorial(sun.lon, 0, eps)
  const raSun = wrap360(Math.atan2(vec[1], vec[0]) / DEG)
  const wrapSigned = (x: number) => { let d = x % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return d }
  let jdNoon = jdUT + wrapSigned(raSun - lstDeg(jdUT, lonEast)) / 360.98564
  jdNoon = jdNoon + wrapSigned(raSun - lstDeg(jdNoon, lonEast)) / 360.98564
  if (cosH0 < -1 || cosH0 > 1) return { rise: null, set: null, noon: jdNoon } // polar day/night
  const H0 = Math.acos(cosH0) / DEG
  return { rise: jdNoon - H0 / 360.98564, set: jdNoon + H0 / 360.98564, noon: jdNoon }
}

// ── Panchadha maitri: natural + temporary friendship combined ────────────────
function combinedRelation(planet: GrahaKey, other: GrahaKey, positionsBySign: Record<string, number>): 'Great friend' | 'Friend' | 'Neutral' | 'Enemy' | 'Great enemy' {
  const nat = MAITRI[planet]
  const natural: 'Friend' | 'Neutral' | 'Enemy' =
    nat.friends.includes(other) ? 'Friend' : nat.enemies.includes(other) ? 'Enemy' : 'Neutral'
  // Temporary friendship: the other in 2,3,4,10,11,12 houses from the planet.
  const d = positionsBySign[planet] !== undefined && positionsBySign[other] !== undefined
    ? ((positionsBySign[other] - positionsBySign[planet] + 12) % 12) + 1
    : 7
  const tempFriend = [2, 3, 4, 10, 11, 12].includes(d)
  if (natural === 'Friend') return tempFriend ? 'Great friend' : 'Friend'
  if (natural === 'Neutral') return tempFriend ? 'Friend' : 'Enemy'
  return tempFriend ? 'Enemy' : 'Great enemy'
}

// ── Dignity of a graha in a given (sidereal) sign ────────────────────────────
// Order per BPHS: the moolatrikona degree-range of the MT sign comes first
// (Moon Taurus 3°–30° is MT, not exalted; Sun Leo 0°–20° MT, Leo 20°–30° own).
// The rest of an exaltation sign reads as exalted — for Mercury: Virgo 15°–20°
// is MT (BPHS), Virgo 0°–15° exalted (his exaltation sign, deep point 15°),
// Virgo 20°–30° own — matching the mainstream JHora / Parashara's Light reading.
function dignityIn(planet: GrahaKey, sign: number, degInSign: number, positionsBySign: Record<string, number>): string {
  const mt = MOOLATRIKONA[planet]
  if (mt && sign === mt.sign && degInSign >= mt.start && degInSign <= mt.end) return 'Moolatrikona'
  if (planet === 'mercury' && sign === 5) return degInSign >= 15 && degInSign <= 20 ? 'Moolatrikona' : degInSign < 15 ? 'Exalted' : 'Own'
  const ex = EXALT_POINT[planet]
  if (ex && sign === ex.sign) return 'Exalted'
  const db = DEBIL_POINT[planet]
  if (db && sign === db.sign) return 'Debilitated'
  if (OWN_SIGNS[planet]?.includes(sign)) return 'Own'
  return combinedRelation(planet, SIGN_LORDS[sign], positionsBySign)
}

// Sign-only dignity for the divisional (varga) placements — saptavargaja reads
// dignity by whole sign in each varga, so the rasi degree-range of MT does not
// apply outside D-1 (a varga "sign" has no meaningful degree within it).
function dignityInVarga(planet: GrahaKey, sign: number, positionsBySign: Record<string, number>): string {
  if (MOOLATRIKONA[planet]?.sign === sign) return 'Moolatrikona'
  if (planet === 'mercury' && sign === 5) return 'Moolatrikona'
  const ex = EXALT_POINT[planet]
  if (ex && sign === ex.sign) return 'Exalted'
  const db = DEBIL_POINT[planet]
  if (db && sign === db.sign) return 'Debilitated'
  if (OWN_SIGNS[planet]?.includes(sign)) return 'Own'
  return combinedRelation(planet, SIGN_LORDS[sign], positionsBySign)
}

// ── Varga (divisional) sign computation — Parashari formulas ─────────────────
function vargaSign(planetLon: number, d: number): number {
  const lon = wrap360(planetLon)
  const sign = Math.floor(lon / 30)
  const deg = lon % 30
  const odd = sign % 2 === 0          // Aries, Gemini, ... = odd signs
  const movable = sign % 3 === 0
  const fixed = sign % 3 === 1
  const dual = sign % 3 === 2
  const element = Math.floor(sign / 3) // fire, earth, air, water
  const startByEl = [0, 9, 6, 3]       // fire→Aries, earth→Capricorn, air→Libra, water→Cancer
  switch (d) {
    case 2: return odd ? (deg < 15 ? 4 : 3) : (deg < 15 ? 3 : 4)
    case 3: return (sign + Math.floor(deg / 10) * 4) % 12
    case 4: return (sign + Math.floor(deg / 7.5) * 3) % 12
    case 7: return ((odd ? sign : sign + 6) + Math.floor(deg / (30 / 7))) % 12
    case 9: return (startByEl[element] + Math.floor(deg / (10 / 3))) % 12
    case 10: return ((odd ? sign : sign + 8) + Math.floor(deg / 3)) % 12
    case 12: return (sign + Math.floor(deg / 2.5)) % 12
    case 16: return ((movable ? 0 : fixed ? 4 : 8) + Math.floor(deg / (30 / 16))) % 12
    case 20: return ((movable ? 0 : fixed ? 8 : 4) + Math.floor(deg / (30 / 20))) % 12
    case 24: return ((odd ? 4 : 3) + Math.floor(deg / (30 / 24))) % 12
    case 27: {
      // Saptavimshamsa (BPHS ch.6): the 27 parts run from Aries for fiery,
      // Cancer for earthy, Libra for airy, Capricorn for watery signs — and
      // the count runs BACKWARDS in even signs.
      const starts27 = [0, 3, 6, 9]
      const k = Math.floor(deg / (30 / 27))
      return odd ? (starts27[element] + k) % 12 : (starts27[element] - k + 36) % 12
    }
    case 30: {
      if (odd) {
        if (deg < 5) return 0        // Mars → Aries
        if (deg < 10) return 10      // Saturn → Aquarius
        if (deg < 18) return 8       // Jupiter → Sagittarius
        if (deg < 25) return 2       // Mercury → Gemini
        return 6                     // Venus → Libra
      }
      if (deg < 5) return 1          // Venus → Taurus
      if (deg < 12) return 5         // Mercury → Virgo
      if (deg < 20) return 11        // Jupiter → Pisces
      if (deg < 25) return 9         // Saturn → Capricorn
      return 7                       // Mars → Scorpio
    }
    case 40: return ((odd ? 0 : 6) + Math.floor(deg / (30 / 40))) % 12
    case 45: return ((movable ? 0 : fixed ? 4 : 8) + Math.floor(deg / (30 / 45))) % 12
    case 60: {
      // BPHS ch.6 Shashtiamsa: multiply the degrees within the sign by 2, then
      // count that many signs FROM the sign itself — forward in odd signs,
      // BACKWARD in even signs.
      const k = Math.min(59, Math.floor(deg * 2))
      return odd ? (sign + k) % 12 : (((sign - k) % 12) + 12) % 12
    }
    default: return sign
  }
}

const VARGA_D_LIST = VARGA_DEFS.map(v => v.d)

// ── Vimshottari dasha ────────────────────────────────────────────────────────
export const VIMSHOTTARI_YEAR_DAYS = 365.25

/**
 * The nine sub-periods of any Vimshottari daśā span (BPHS ch. 46–47 recursion):
 * children begin with the parent's own lord and cycle through the standard
 * Vimshottari order, each child lasting parent × child lord's years ÷ 120.
 * Valid at every level: mahā → antar → pratyantar → sūkṣma → prāṇa.
 */
export function vimshottariChildren(lord: GrahaKey, startJD: number, endJD: number, nowJD: number): DashaSpan[] {
  const years = (endJD - startJD) / VIMSHOTTARI_YEAR_DAYS
  const idx = VIMSHOTTARI_ORDER.indexOf(lord)
  const out: DashaSpan[] = []
  let cur = startJD
  for (let i = 0; i < 9; i++) {
    const l = VIMSHOTTARI_ORDER[(idx + i) % 9]
    const end = cur + years * (VIMSHOTTARI_YEARS[l] / VIMSHOTTARI_TOTAL) * VIMSHOTTARI_YEAR_DAYS
    out.push({
      lord: l, start: dateFromJD(cur), end: dateFromJD(end),
      startJD: cur, endJD: end, current: nowJD >= cur && nowJD < end,
    })
    cur = end
  }
  return out
}

function computeVimshottari(moonLon: number, birthJD: number, now: Date): VimshottariReport {
  const nak = nakOf(moonLon)
  const lord = NAKSHATRAS[nak.index].lord
  const startIdx = VIMSHOTTARI_ORDER.indexOf(lord)
  const YEAR = VIMSHOTTARI_YEAR_DAYS
  const firstLord = VIMSHOTTARI_ORDER[startIdx]
  const firstYears = VIMSHOTTARI_YEARS[firstLord]
  const elapsed = firstYears * nak.frac
  const balance = firstYears - elapsed
  const nowJD = jdFromDate(now.getTime())

  const mahaDashas: MahaDasha[] = []
  let cursorJD = birthJD
  const pushMaha = (lordK: GrahaKey, sJD: number, eJD: number) => {
    mahaDashas.push({
      lord: lordK, startJD: sJD, endJD: eJD,
      start: dateFromJD(sJD), end: dateFromJD(eJD),
      current: nowJD >= sJD && nowJD < eJD,
      antardashas: vimshottariChildren(lordK, sJD, eJD, nowJD).map(d => ({ ...d, parentLord: lordK })),
    })
  }
  // first (partial) mahadasha: its TRUE span began `elapsed` years BEFORE the
  // birth (the Moon had already traversed that part of the nakshatra), so the
  // antardasha tree must be built over the full period — only the balance runs
  // after birth. This makes the antardasha running at birth match standard
  // software (it is NOT a fresh first antardasha of the lord).
  const firstStart = birthJD - elapsed * YEAR
  const firstEnd = firstStart + firstYears * YEAR   // = birthJD + balance × YEAR
  pushMaha(firstLord, firstStart, firstEnd)
  cursorJD = firstEnd
  // forward mahadashas (about 13 more to exceed 120 years from birth)
  for (let i = 1; i <= 13; i++) {
    const l = VIMSHOTTARI_ORDER[(startIdx + i) % 9]
    const end = cursorJD + VIMSHOTTARI_YEARS[l] * YEAR
    pushMaha(l, cursorJD, end)
    cursorJD = end
  }

  // the "running now" chain, computed down to the fifth level (prāṇa)
  const currentMaha = mahaDashas.find(m => m.current) ?? null
  const currentAntar = currentMaha?.antardashas.find(a => a.current) ?? null
  const prats = currentAntar
    ? vimshottariChildren(currentAntar.lord, currentAntar.startJD, currentAntar.endJD, nowJD)
    : []
  if (currentAntar) currentAntar.pratyantardashas = prats
  const currentPratyantar = prats.find(p => p.current) ?? null
  const suks = currentPratyantar
    ? vimshottariChildren(currentPratyantar.lord, currentPratyantar.startJD, currentPratyantar.endJD, nowJD)
    : []
  const currentSukshma = suks.find(p => p.current) ?? null
  const pranas = currentSukshma
    ? vimshottariChildren(currentSukshma.lord, currentSukshma.startJD, currentSukshma.endJD, nowJD)
    : []
  const currentPrana = pranas.find(p => p.current) ?? null

  return {
    birthNakshatra: NAKSHATRAS[nak.index].name,
    nakshatraLord: lord,
    cycleStartLord: firstLord,
    elapsedInFirstDasha: elapsed,
    balanceAtBirth: balance,
    mahaDashas,
    currentMaha,
    currentAntar,
    currentPratyantar,
    currentSukshma,
    currentPrana,
    note: `Moon in ${NAKSHATRAS[nak.index].name} (lord ${GRAHA_META[lord].sanskrit}) — ${nak.pada === 1 ? '1st' : nak.pada === 2 ? '2nd' : nak.pada === 3 ? '3rd' : '4th'} pada. ${(100 - nak.frac * 100).toFixed(1)}% of the first ${GRAHA_META[firstLord].sanskrit} mahadasha remained at birth; its true start lies ${(elapsed).toFixed(2)} years before the birth (the antardasha tree follows the full-period arithmetic, so the antardasha running at birth is the standard one). All five levels (mahā → antar → pratyantar → sūkṣma → prāṇa) follow one BPHS recursion: each period divides into nine sub-periods starting from its own lord, each child lasting parent × child lord's years ÷ 120. Year length 365.25 days; timestamps UTC.`,
  }
}

// ── Ashtakavarga (BPHS ch66-68: prastara → BAV → trikona → ekadhipatya → SAV) ─
function computeAshtakavarga(signs: Record<GrahaKey, number>, lagnaSign: number, occupied: Set<number>): AshtakavargaReport {
  const refs: ('sun' | 'moon' | 'mars' | 'mercury' | 'jupiter' | 'venus' | 'saturn' | 'lagna')[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'lagna']
  const planetKeys = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'] as const
  // Prastara (per planet): prastara[planet][ref][sign] = 1 when ref donates a bindu to sign s in planet's BAV
  const prastara: Record<string, Record<string, number[]>> = {}
  const bav: BAVRow[] = planetKeys.map(p => {
    const prastaraP: Record<string, number[]> = {}
    const raw = Array.from({ length: 12 }, (_, s) => {
      let count = 0
      for (const ref of refs) {
        const refSign = ref === 'lagna' ? lagnaSign : signs[ref as GrahaKey]
        const house = ((s - refSign + 12) % 12) + 1
        const row = ref === 'lagna' ? AKV_TABLES[p].lagna : AKV_TABLES[p][ref]
        const b = row.includes(house) ? 1 : 0
        ;(prastaraP[ref] ??= Array(12).fill(0))[s] = b
        count += b
      }
      return count
    })
    prastara[p] = prastaraP
    let bindus = [...raw]
    // Trikona shodhana: trine groups fire/earth/air/water — subtract the group
    // minimum; and per the classical clause (implemented in Astrosoft, BPHS ch.67
    // tradition), when two of the three trine signs carry zero bindus the third
    // is also made zero.
    for (const base of [0, 1, 2, 3]) {
      const group = [base, base + 4, base + 8]
      const m = Math.min(...group.map(g => bindus[g]))
      if (m > 0) for (const g of group) bindus[g] -= m
      if (group.filter(g => bindus[g] === 0).length >= 2) for (const g of group) bindus[g] = 0
    }
    // Ekadhipatya shodhana: pairs of signs owned by one lord (BPHS ch.67, as
    // implemented identically by PyJHora & Astrosoft):
    //   · either bindu zero → untouched
    //   · both unoccupied: unequal → both equalised to the lesser; EQUAL → BOTH ZERO
    //   · one occupied: the unoccupied sign → its bindus if greater are reduced
    //     TO the occupied one's count; if ≤ the occupied one's, to zero
    //   · both occupied → untouched
    const pairs: [number, number][] = [[0, 7], [1, 6], [2, 5], [8, 11], [9, 10]]
    for (const [a, b] of pairs) {
      if (bindus[a] > 0 && bindus[b] > 0) {
        const aOcc = occupied.has(a), bOcc = occupied.has(b)
        if (!aOcc && !bOcc) {
          if (bindus[a] !== bindus[b]) { const m = Math.min(bindus[a], bindus[b]); bindus[a] = m; bindus[b] = m }
          else { bindus[a] = 0; bindus[b] = 0 }
        }
        else if (aOcc && !bOcc) bindus[b] = bindus[b] > bindus[a] ? bindus[a] : 0
        else if (!aOcc && bOcc) bindus[a] = bindus[a] > bindus[b] ? bindus[b] : 0
        // both occupied → untouched
      }
    }
    return { planet: p as GrahaKey, bindus, total: bindus.reduce((a, b) => a + b, 0), rawBindus: raw }
  })
  // Self-verification: the unreduced prastara totals must equal the canonical
  // BPHS ch.66 totals (Sun 48 · Moon 49 · Mars 39 · Mercury 54 · Jupiter 56 ·
  // Venus 52 · Saturn 39) — the tables are static, so this guards them.
  const rawTotals = bav.map(r => r.rawBindus.reduce((a, b) => a + b, 0))
  const canonOK = bav.every(r => r.rawBindus.reduce((a, b) => a + b, 0) === AKV_EXPECTED_TOTALS[r.planet])
  const lagnaRaw = Array.from({ length: 12 }, (_, s) => refs.reduce((acc, ref) => acc + ((ref === 'lagna' ? LAGNA_AKV.lagna : LAGNA_AKV[ref]).includes(((s - (ref === 'lagna' ? lagnaSign : signs[ref as GrahaKey])) + 12) % 12 + 1) ? 1 : 0), 0))
  // SAV per the mainstream convention (PyJHora & Astrosoft): the sum of the
  // UNREDUCED BAVs — the canonical 337 — so the classical "28+ bindus support a
  // transit" rule of thumb (337 ÷ 12 ≈ 28.08) stays meaningful. The reduced
  // BAVs above serve the classical BAV display and the shodhana pindas.
  const sav = Array.from({ length: 12 }, (_, s) => bav.reduce((acc, r) => acc + r.rawBindus[s], 0))
  const savTotal = sav.reduce((a, b) => a + b, 0)
  const strongest = sav.indexOf(Math.max(...sav))
  const weakest = sav.indexOf(Math.min(...sav))
  return {
    bav, lagnaBAV: { bindus: lagnaRaw, total: lagnaRaw.reduce((a, b) => a + b, 0) },
    sav, savTotal, prastara,
    strongestSign: strongest, weakestSign: weakest,
    transitBindus: [],
    note: `Prastara → Bhinnashtakavarga → Trikona shodhana (each trine group reduced by its minimum; two zero bindus in a trine zero the third) → Ekadhipatya shodhana (dual-lord pairs: equal unoccupied pair → both zero; one sign occupied → the other reduced to the occupied one's count or zeroed) → Sarvashtakavarga. Verification: this chart's unreduced prastara totals are ${rawTotals.join(' / ')} against the canonical Sun 48 · Moon 49 · Mars 39 · Mercury 54 · Jupiter 56 · Venus 52 · Saturn 39 — ${canonOK ? 'exact match, tables verified' : 'DEVIATION — the AKV tables must be re-checked'}. SAV is the unreduced sum (canonical 337); a sign at 28+ bindus supports transits, below 28 it drains them.`,
  }
}

// ── Mean longitudes (BPHS 27.24 chesta-kendra input) ─────────────────────────
// Mean longitude in the ecliptic OF DATE from the JPL/Standish Keplerian mean
// elements (Table 1, valid 1800-2050; error < 0.01° in mean longitude): L at
// J2000.0 plus its rate per Julian century, precessed by the accumulated
// general precession in longitude P(T) = 5028.796195″·T + 1.105489″·T². The
// Sun's geocentric mean longitude is the Earth's mean heliocentric one + 180°.
const MEAN_LONG_ELEMENTS: Record<string, { L0: number; rate: number }> = {
  mercury: { L0: 252.25032350, rate: 149472.67411175 },
  venus: { L0: 181.97973, rate: 58517.815387029 },
  earth: { L0: 100.46457166, rate: 35999.37244981 },
  mars: { L0: -4.55343205, rate: 19140.30268499 },
  jupiter: { L0: 34.39644051, rate: 3034.74612775 },
  saturn: { L0: 49.95424423, rate: 1222.49362201 },
}

function wrapSigned(x: number): number {
  let d = ((x + 180) % 360 + 360) % 360 - 180
  if (d === 180) d = -180
  return d
}

/** Mean (madhya) longitude in the SIDEREAL zodiac — the sighrochha/madhya
 *  terms of the BPHS chesta kendra, consistently sidereal like the true longitudes. */
function meanLongitudeSidereal(key: GrahaKey | 'sun', jdUT: number, ayanVal: number): number {
  const el = MEAN_LONG_ELEMENTS[key === 'sun' ? 'earth' : key]
  const T = julianCenturies(jdUT)
  const P = (5028.796195 * T + 1.105489 * T * T) / 3600   // accumulated precession in longitude
  const L = el.L0 + el.rate * T + P
  return wrap360((key === 'sun' ? L + 180 : L) - ayanVal)
}

// ── Shadbala (BPHS ch27) ─────────────────────────────────────────────────────
function computeShadbala(
  grahas: VedicGraha[], lagnaSign: number, lagnaLonSidereal: number, mcTropical: number, ascTropical: number,
  elong: number, riseJD: number | null, setJD: number | null, birthJD: number,
  ayanVal: number, tz: string, yMo: number, yD: number, knownTime: boolean, nowSpeedOK: boolean,
  vedicWeekday: number, latitudes: Record<string, number>,
): ShadbalaRow[] {
  const byKey = new Map(grahas.map(g => [g.key, g]))
  const SEVEN: GrahaKey[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn']
  const signOfLords = new Map<GrahaKey, number>(SEVEN.map(k => [k, byKey.get(k)!.sign]))
  const rows: ShadbalaRow[] = []
  // weekday lord — the VEDIC weekday (the sunrise that opened the running day)
  const weekday = vedicWeekday
  const dinaLord = VARA_LORDS[weekday]
  // planetary hour lord (reuse the western chaldean table logic inline)
  const CHALDEAN: GrahaKey[] = ['sun', 'venus', 'mercury', 'moon', 'saturn', 'jupiter', 'mars'] // Chaldean order: Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon — sequence starting from the day lord
  const chaldeanSeq = ['sun', 'venus', 'mercury', 'moon', 'saturn', 'jupiter', 'mars'] as GrahaKey[]
  let horaLord: GrahaKey = 'sun'
  if (riseJD && setJD && knownTime) {
    const dayIdx = chaldeanSeq.indexOf(dinaLord)
    const inDay = birthJD >= riseJD && birthJD < setJD
    let hourIndex = 0
    if (inDay) hourIndex = Math.floor(((birthJD - riseJD) / (setJD - riseJD)) * 12)
    else if (birthJD < riseJD) {
      // pre-dawn: the running vedic day opened at the PREVIOUS sunrise; its
      // night horas run from the previous sunset to this sunrise.
      const prevSunset = setJD - 1
      hourIndex = 12 + Math.floor(((birthJD - prevSunset) / (riseJD - prevSunset)) * 12)
    }
    else hourIndex = 12 + Math.floor(((birthJD - setJD) / ((riseJD + 1) - setJD)) * 12)
    hourIndex = Math.min(23, Math.max(0, hourIndex))
    horaLord = chaldeanSeq[(dayIdx + hourIndex) % 7]
  }
  // Kala bala year/month lords per BPHS 27.41-43: the solar month began when
  // the Sun entered its current (sidereal) sign; at that ingress moment the Sun
  // occupied the current sign (year lord) and the Moon occupied another sign
  // (month lord = its lord, 30 virupas).
  const sunDegIn = byKey.get('sun')!.lon % 30
  const daysSinceIngress = sunDegIn / byKey.get('sun')!.speed   // Sun never retrograde
  const moonLonAtIngress = wrap360(byKey.get('moon')!.lon - byKey.get('moon')!.speed * daysSinceIngress)
  const varshaLord = SIGN_LORDS[byKey.get('sun')!.sign]
  const masaLord = SIGN_LORDS[Math.floor(moonLonAtIngress / 30)]

  // local clock hour of birth (0-24h from midnight) for nathonnatha bala
  const birthDate = dateFromJD(birthJD)
  const zp = zonedParts(birthDate, tz)
  const hoursFromMidnight = zp.h + zp.mi / 60
  const h = hoursFromMidnight
  const unnataGhatis = Math.min(h, 24 - h) * 2.5   // ghatis to the nearest midnight (0-30)
  const natha = 30 - unnataGhatis

  const beneficSet: Set<GrahaKey> = new Set(['moon', 'mercury', 'jupiter', 'venus'])
  const maleficSet: Set<GrahaKey> = new Set(['sun', 'mars', 'saturn'])
  for (const key of SEVEN) {
    const g = byKey.get(key)!
    // ── Sthana bala ──
    const deb = DEBIL_POINT[key]!
    let dist = wrap360(g.lon - (deb.sign * 30 + deb.deg))
    if (dist > 180) dist = 360 - dist
    const uchcha = dist / 3
    // Saptavargaja across 7 vargas (D1, D2, D3, D7, D9, D12, D30) — dignity by
    // whole sign in each varga; only D-1 applies the degree-ranged MT.
    const vargaDs = [1, 2, 3, 7, 9, 12, 30]
    let saptavargaja = 0
    for (const d of vargaDs) {
      const vs = d === 1 ? g.sign : vargaSign(g.lon, d)
      const dign = d === 1
        ? dignityIn(key, vs, g.degInSign, Object.fromEntries(signOfLords))
        : dignityInVarga(key, vs, Object.fromEntries(signOfLords))
      saptavargaja += SAPTAVARGAJA[dign] ?? 0
    }
    // Ojayugma: Venus & Moon gain in EVEN signs/navamsas; others in ODD.
    const evenSign = g.sign % 2 === 1   // index 1,3,5... = Taurus... = even signs
    const navSign = vargaSign(g.lon, 9)
    const evenNav = navSign % 2 === 1
    const wantsEven = key === 'venus' || key === 'moon'
    const ojayugma = ((wantsEven ? evenSign : !evenSign) ? 15 : 0) + ((wantsEven ? evenNav : !evenNav) ? 15 : 0)
    // Kendradi: kendra 60 / panapara 30 / apoklima 15 (whole-sign house from lagna)
    const hMod = (g.house - 1) % 3
    const kendradi = hMod === 0 ? 60 : hMod === 1 ? 30 : 15
    // Drekkana bala (BPHS 27.6): male grahas (Sun, Mars, Jupiter) strong in the
    // 1st decanate, female (Moon, Venus) in the 2nd, neuter (Mercury, Saturn) in
    // the 3rd — genders per BPHS 3.19.
    const drek = Math.floor(g.degInSign / 10)
    const isMale = key === 'sun' || key === 'mars' || key === 'jupiter'
    const isFemale = key === 'moon' || key === 'venus'
    const isNeuter = key === 'mercury' || key === 'saturn'
    const drekkana = (isMale && drek === 0) || (isFemale && drek === 1) || (isNeuter && drek === 2) ? 15 : 0
    const sthanaTotal = uchcha + saptavargaja + ojayugma + kendradi + drekkana
    // ── Dig bala (BPHS 27.7): measured from each graha's WEAKEST direction —
    // Sun & Mars from the nadir (4th-house point, MC + 180°), Jupiter & Mercury
    // from the descendant, Moon & Venus from the meridian, Saturn from the ascendant.
    let digBase: number
    if (key === 'sun' || key === 'mars') digBase = wrap360(mcTropical + 180)      // nadir (opposite the MC)
    else if (key === 'jupiter' || key === 'mercury') digBase = wrap360(ascTropical + 180) // descendant
    else if (key === 'venus' || key === 'moon') digBase = mcTropical            // meridian
    else digBase = ascTropical                                                  // ascendant
    let digDist = wrap360((g.lon + ayanVal) - digBase)
    if (digDist > 180) digDist = 360 - digDist
    const dig = digDist / 3
    // ── Kala bala ──
    let nathonnatha: number
    if (key === 'moon' || key === 'mars' || key === 'saturn') nathonnatha = 2 * natha
    else if (key === 'sun' || key === 'jupiter' || key === 'venus') nathonnatha = 2 * unnataGhatis
    else nathonnatha = 60
    const beneficPaksha = (() => { const e = wrap360(byKey.get('moon')!.lon - byKey.get('sun')!.lon); return (e > 180 ? 360 - e : e) / 3 })()
    let paksha = beneficSet.has(key) ? beneficPaksha : 60 - beneficPaksha
    // BPHS ch.27 mainstream reading (JHora, PyJHora, Astrosoft): the Moon's
    // paksha bala is DOUBLED. (The Ranjan/Santhanam text omits the doubling
    // clause; totals there run lower for the Moon.)
    if (key === 'moon') paksha *= 2
    // Tribhaga: thirds of day/night
    let tribhaga = 0
    if (key === 'jupiter') tribhaga = 60
    else if (riseJD && setJD && knownTime) {
      const inDay = birthJD >= riseJD && birthJD < setJD
      const spanStart = inDay ? riseJD : (birthJD < riseJD ? setJD - 1 : setJD)
      const spanEnd = inDay ? setJD : riseJD
      const seg = (birthJD - spanStart) / (spanEnd - spanStart)
      const third = seg < 1 / 3 ? 0 : seg < 2 / 3 ? 1 : 2
      if (inDay) tribhaga = (key === 'mercury' && third === 0) || (key === 'sun' && third === 1) || (key === 'saturn' && third === 2) ? 60 : 0
      else tribhaga = (key === 'moon' && third === 0) || (key === 'venus' && third === 1) || (key === 'mars' && third === 2) ? 60 : 0
    }
    const varsha = key === varshaLord ? 15 : 0
    const masa = key === masaLord ? 30 : 0
    const dina = key === dinaLord ? 45 : 0
    const hora = key === horaLord ? 60 : 0
    // Ayana bala (BPHS 27.15-17): from the sayana longitude take the bhuja as
    // the distance from the NEARER equinox (folded 0–90°) and run it through
    // the three khandas (0–30° → 0–45, 30–60° → 45–78, 60–90° → 78–90).
    // Moon & Saturn add in Tula→Meena and deduct in Mesha→Kanya; the Sun, Mars,
    // Jupiter and Venus the reverse; Mercury always adds. Divide by three.
    const trop = wrap360(g.lon + ayanVal)
    const halfArc = trop % 180
    const bhuja = Math.min(halfArc, 180 - halfArc)
    let v: number
    if (bhuja <= 30) v = 45 * bhuja / 30
    else if (bhuja <= 60) v = 45 + 33 * (bhuja - 30) / 30
    else v = 78 + 12 * (bhuja - 60) / 30
    const northern = trop < 180                 // Mesha→Kanya (Aries→Virgo)
    let ayanaRaw: number
    if (key === 'mercury') ayanaRaw = 90 + v
    else if (key === 'moon' || key === 'saturn') ayanaRaw = northern ? 90 - v : 90 + v
    else ayanaRaw = northern ? 90 + v : 90 - v
    let ayana = ayanaRaw / 3
    // BPHS ch.27 mainstream reading: the Sun's ayana bala is DOUBLED (JHora,
    // PyJHora, Astrosoft). Chesta of the Sun (his ayana) then inherits it.
    if (key === 'sun') ayana *= 2
    const kalaTotal = nathonnatha + paksha + tribhaga + varsha + masa + dina + hora + ayana
    // ── Chesta bala ──
    // BPHS 27.18: the Sun's chesta IS his ayana bala, the Moon's her paksha
    // bala. BPHS 27.24-25 for Mars..Saturn: chesta kendra = the sighrochha
    // less HALF THE SUM of the mean and the true longitude, reduced past six
    // signs (folded to 0-180°) and divided by three. The sighrochha of the
    // outer grahas (Mars, Jupiter, Saturn) is the mean Sun; that of the inner
    // grahas (Mercury, Venus) is their own mean (heliocentric) longitude,
    // while their "mean longitude" term in the half-sum is the mean Sun's.
    let chesta: number
    // Mean daily motions for the descriptive eight-motion state (deg/day):
    // Mercury ≈ 1.383, Venus ≈ 0.599, Mars ≈ 0.524, Jupiter ≈ 0.083, Saturn ≈ 0.034.
    const MEAN_SPEED: Record<string, number> = { mercury: 1.383, venus: 0.599, mars: 0.524, jupiter: 0.083, saturn: 0.034 }
    if (key === 'sun') chesta = ayana
    else if (key === 'moon') chesta = paksha
    else {
      const inner = key === 'mercury' || key === 'venus'
      const meanSid = wrap360(meanLongitudeSidereal(key, birthJD, ayanVal))
      const sunMeanSid = wrap360(meanLongitudeSidereal('sun', birthJD, ayanVal))
      const sighrochha = inner ? meanSid : sunMeanSid
      const madhya = inner ? sunMeanSid : meanSid
      const half = wrap360(madhya + wrapSigned(g.lon - madhya) / 2)   // (mean + true)/2 along the shorter arc
      let kendra = wrap360(sighrochha - half)
      if (kendra > 180) kendra = 360 - kendra                        // BPHS: reduced past six signs
      chesta = kendra / 3
    }
    // Descriptive eight-motion state (BPHS 27.21-23 — the classical values are
    // Vakra 60, Anuvakra 30, Vikala 15, Manda 30, Mandatara 15, Sama 7.5,
    // Chara 45, Atichara 30; the pinda above uses the 27.24-25 formula).
    const motionClass = g.retro ? 'Vakra (retrograde)' : Math.abs(g.speed) < 0.005 ? 'Vikala (stationary)'
      : key === 'sun' || key === 'moon' ? 'normal'
      : g.speed < (MEAN_SPEED[key] ?? 1) * 0.5 ? 'Manda (slow)' : g.speed > (MEAN_SPEED[key] ?? 1) * 1.5 ? 'Chara (fast)' : 'Sama (average)'
    // ── Drik bala (BPHS ch26 slabs: {3,10}=1/4, {5,9}=1/2, {4,8}=3/4, 7th=full) ──
    // Strength RECEIVED: iterate over each potential aspector; its drishti set
    // (7th for all, Mars 4th/8th, Jupiter 5th/9th, Saturn 3rd/10th) is checked
    // against this planet. Benefic aspectors add, malefics subtract — and
    // Mercury & Jupiter's drishti is SUPER-ADDED (counted twice), per BPHS ch27.
    let drik = 0
    for (const t of grahas) {
      if (t.key === key || !SEVEN.includes(t.key)) continue
      const aspects: number[] = [180]
      if (t.key === 'mars') aspects.push(90, 210)
      if (t.key === 'jupiter') aspects.push(120, 240)
      if (t.key === 'saturn') aspects.push(60, 270)
      const sep = angDiff(wrap360(g.lon - t.lon), 0)
      for (const E of aspects) {
        const diff = Math.abs(sep - E) > 180 ? 360 - Math.abs(sep - E) : Math.abs(sep - E)
        if (diff <= 30) {
          const base = E === 180 ? 60 : [90, 210].includes(E) ? 45 : [120, 240].includes(E) ? 30 : 15
          const value = base * (1 - diff / 30)
          if (t.key === 'mercury' || t.key === 'jupiter') drik += 2 * value   // super-added
          else drik += (beneficSet.has(t.key) ? 1 : -1) * value
        }
      }
    }
    const total = sthanaTotal + dig + kalaTotal + chesta + NAISARGIKA[key] + drik
    const required = SHADBALA_REQUIRED[key]
    rows.push({
      key, name: GRAHA_META[key].name,
      sthana: { uchcha, saptavargaja, ojayugma, kendradi, drekkana, total: sthanaTotal },
      dig, kala: { nathonnatha, paksha, tribhaga, varsha, masa, dina, hora, ayana, total: kalaTotal },
      chesta, naisargika: NAISARGIKA[key], drik, yuddha: 0,
      totalVirupas: total, totalRupas: total / 60, requiredVirupas: required, strong: total >= required,
      ishta: Math.sqrt(Math.max(0, uchcha * chesta)), kashta: Math.sqrt(Math.max(0, (60 - uchcha) * (60 - chesta))),
      motionClass,
    })
  }
  // ── Yuddha bala (BPHS 27.20): grahas at war — the FIVE taragrahas only
  // (Mars…Saturn; the Sun and Moon are classically excluded from graha yuddha).
  // Within one degree of each other the NORTHERN one (greater ecliptic
  // latitude) wins: the victor gains the difference of the two shadbalas, the
  // vanquished loses it. ──
  const warDelta: Record<string, number> = {}
  const FIVE_WAR: GrahaKey[] = ['mars', 'mercury', 'jupiter', 'venus', 'saturn']
  for (let i = 0; i < FIVE_WAR.length; i++) {
    for (let j = i + 1; j < FIVE_WAR.length; j++) {
      const a = FIVE_WAR[i], b = FIVE_WAR[j]
      if (Math.abs(angDiff(wrap360(byKey.get(a)!.lon - byKey.get(b)!.lon), 0)) >= 1) continue
      const latA = latitudes[a] ?? 0, latB = latitudes[b] ?? 0
      if (latA === latB) continue
      const ta = rows.find(r => r.key === a)!, tb = rows.find(r => r.key === b)!
      const delta = Math.abs(ta.totalVirupas - tb.totalVirupas)
      const victor = latA > latB ? a : b
      const vanquished = victor === a ? b : a
      warDelta[victor] = (warDelta[victor] ?? 0) + delta
      warDelta[vanquished] = (warDelta[vanquished] ?? 0) - delta
    }
  }
  for (const r of rows) {
    const dw = warDelta[r.key] ?? 0
    r.yuddha = dw
    r.totalVirupas += dw
    r.totalRupas = r.totalVirupas / 60
    r.strong = r.totalVirupas >= r.requiredVirupas
  }
  void lagnaSign; void lagnaLonSidereal; void yMo; void yD; void nowSpeedOK; void CHALDEAN
  return rows
}

// ── Yogas ────────────────────────────────────────────────────────────────────
function detectYogas(grahas: VedicGraha[], lagnaSign: number, moonSign: number, lagnaLonSidereal: number): VedicYoga[] {
  const out: VedicYoga[] = []
  const byKey = new Map(grahas.map(g => [g.key, g]))
  const houseFromLagna = (sign: number) => ((sign - lagnaSign + 12) % 12) + 1
  const kendraFromLagna = (sign: number) => [1, 4, 7, 10].includes(houseFromLagna(sign))
  const signOf = new Map(grahas.map(g => [g.key, g.sign]))
  const kendraFromMoon = (sign: number) => [1, 4, 7, 10].includes(((sign - moonSign + 12) % 12) + 1)

  // Pancha Mahapurusha
  const pmp: [GrahaKey, string][] = [['mars', 'Ruchaka'], ['mercury', 'Bhadra'], ['jupiter', 'Hamsa'], ['venus', 'Malavya'], ['saturn', 'Sasa']]
  for (const [k, name] of pmp) {
    const g = byKey.get(k)!
    if ((g.dignity === 'Exalted' || g.dignity === 'Own' || g.dignity === 'Moolatrikona') && kendraFromLagna(g.sign)) {
      out.push({ name, sanskrit: name, kind: 'auspicious', detail: `${GRAHA_META[k].sanskrit} in ${g.dignity.toLowerCase()} ${RASHI_META[g.sign].vedic} in the ${ordinal(houseFromLagna(g.sign))} house from the lagna — one of the five Mahapurusha yogas: stature, virtue and lasting capability in the areas this graha rules.`, members: [k] })
    }
  }
  // Gajakesari: Jupiter in kendra from the Moon
  if (kendraFromMoon(byKey.get('jupiter')!.sign)) {
    out.push({ name: 'Gajakesari Yoga', sanskrit: 'Gajakesari', kind: 'auspicious', detail: 'Jupiter in a kendra from the Moon — the elephant-lion yoga: reputation, wisdom that earns respect, steady rise through knowledge.', members: ['jupiter', 'moon'] })
  }
  // Chandra-Mangala
  {
    const moon = byKey.get('moon')!, mars = byKey.get('mars')!
    const sep = Math.abs(angDiff(wrap360(mars.lon - moon.lon), 0))
    const conj = sep < 15
    const opp = Math.abs(sep - 180) < 15
    if (conj || opp) out.push({ name: 'Chandra-Mangala Yoga', sanskrit: 'Chandra-Mangala', kind: 'auspicious', detail: 'Moon and Mars joined (conjunction or opposition) — earning capacity, drive applied to real-world gain; sometimes a restless, competitive temperament.', members: ['moon', 'mars'] })
  }
  // Sunapha / Anapha / Durudhara / Kemadruma (from the Moon, excluding Sun & nodes)
  const planetOthers: GrahaKey[] = ['mars', 'mercury', 'jupiter', 'venus', 'saturn']
  const secondFromMoon = planetOthers.filter(k => ((signOf.get(k)! - moonSign + 12) % 12) + 1 === 2)
  const twelfthFromMoon = planetOthers.filter(k => ((signOf.get(k)! - moonSign + 12) % 12) + 1 === 12)
  if (secondFromMoon.length && twelfthFromMoon.length) out.push({ name: 'Durudhara Yoga', sanskrit: 'Durudhara', kind: 'auspicious', detail: `Planets flank the Moon on both sides (${secondFromMoon.concat(twelfthFromMoon).map(k => GRAHA_META[k].sanskrit).join(', ')}) — resources, vehicles, generous comforts and a balanced mind.`, members: [...secondFromMoon, ...twelfthFromMoon, 'moon'] })
  else if (secondFromMoon.length) out.push({ name: 'Sunapha Yoga', sanskrit: 'Sunapha', kind: 'auspicious', detail: `Planets in the 2nd from the Moon (${secondFromMoon.map(k => GRAHA_META[k].sanskrit).join(', ')}) — self-earned wealth and rising competence.`, members: [...secondFromMoon, 'moon'] })
  else if (twelfthFromMoon.length) out.push({ name: 'Anapha Yoga', sanskrit: 'Anapha', kind: 'auspicious', detail: `Planets in the 12th from the Moon (${twelfthFromMoon.map(k => GRAHA_META[k].sanskrit).join(', ')}) — health, character, and a magnetic public presence.`, members: [...twelfthFromMoon, 'moon'] })
  else if (!planetOthers.some(k => signOf.get(k) === moonSign)) out.push({ name: 'Kemadruma Yoga', sanskrit: 'Kemadruma', kind: 'challenging', detail: 'No planets in the 2nd or 12th from the Moon and none conjunct it (the Sun does not count as a companion) — periods of loneliness or resource dips; classical cancellation applies when the Moon is in a kendra from the lagna or receives benefic aspects — check the full chart before weighing this.', members: ['moon'] })
  // Vesi / Vosi / Ubhayachari (from the Sun, excluding Moon & nodes)
  const sunSecond = planetOthers.filter(k => ((signOf.get(k)! - signOf.get('sun')! + 12) % 12) + 1 === 2)
  const sunTwelfth = planetOthers.filter(k => ((signOf.get(k)! - signOf.get('sun')! + 12) % 12) + 1 === 12)
  if (sunSecond.length && sunTwelfth.length) out.push({ name: 'Ubhayachari Yoga', sanskrit: 'Ubhayachari', kind: 'auspicious', detail: `Planets on both sides of the Sun (${sunSecond.concat(sunTwelfth).map(k => GRAHA_META[k].sanskrit).join(', ')}) — balanced personality, sociable and prosperous.`, members: [...sunSecond, ...sunTwelfth, 'sun'] })
  else if (sunSecond.length) out.push({ name: 'Vesi Yoga', sanskrit: 'Vesi', kind: 'auspicious', detail: `Planets in the 2nd from the Sun (${sunSecond.map(k => GRAHA_META[k].sanskrit).join(', ')}) — truthful, balanced, well-off.`, members: [...sunSecond, 'sun'] })
  else if (sunTwelfth.length) out.push({ name: 'Vosi Yoga', sanskrit: 'Vosi', kind: 'auspicious', detail: `Planets in the 12th from the Sun (${sunTwelfth.map(k => GRAHA_META[k].sanskrit).join(', ')}) — skilful, learned, charitable.`, members: [...sunTwelfth, 'sun'] })
  // Budha-Aditya
  if (Math.abs(angDiff(wrap360(byKey.get('mercury')!.lon - byKey.get('sun')!.lon), 0)) < 14) {
    out.push({ name: 'Budha-Aditya Yoga', sanskrit: 'Budha-Aditya', kind: 'auspicious', detail: 'Sun and Mercury conjunct within 14° — sharp intelligence joined to authority; excellence in study, speech and administration (weakest when Mercury is combust).', members: ['sun', 'mercury'] })
  }
  // Raja & Dhana yogas via lord association
  const lordOf = (house: number) => SIGN_LORDS[(lagnaSign + house - 1) % 12]
  const assoc = (a: GrahaKey, b: GrahaKey) => {
    const ga = byKey.get(a)!, gb = byKey.get(b)!
    if (ga.sign === gb.sign) return true
    // Parivartana (exchange): each planet occupies a sign the OTHER owns.
    if (SIGN_LORDS[ga.sign] === gb.key && SIGN_LORDS[gb.sign] === ga.key) return true
    // Mutual aspect: each in the other's 7th sign (full Parashari drishti).
    if (((ga.sign - gb.sign + 12) % 12) === 6) return true
    return false
  }
  if (assoc(lordOf(9), lordOf(10))) out.push({ name: 'Dharma-Karmadhipati Yoga', sanskrit: 'Raja Yoga (9-10)', kind: 'auspicious', detail: `The 9th lord (${GRAHA_META[lordOf(9)].sanskrit}) and 10th lord (${GRAHA_META[lordOf(10)].sanskrit}) join or exchange — fortune fused with action: the classical Raja yoga of rise through righteous work.`, members: [lordOf(9), lordOf(10)] })
  if (assoc(lordOf(5), lordOf(9))) out.push({ name: 'Raja Yoga (5-9)', sanskrit: 'Raja Yoga', kind: 'auspicious', detail: `The 5th lord (${GRAHA_META[lordOf(5)].sanskrit}) and 9th lord (${GRAHA_META[lordOf(9)].sanskrit}) join or exchange — the trine lords uniting: luck, intelligence and grace reinforce each other.`, members: [lordOf(5), lordOf(9)] })
  if (assoc(lordOf(2), lordOf(11))) out.push({ name: 'Dhana Yoga (2-11)', sanskrit: 'Dhana Yoga', kind: 'auspicious', detail: `The 2nd lord (${GRAHA_META[lordOf(2)].sanskrit}) and 11th lord (${GRAHA_META[lordOf(11)].sanskrit}) join or exchange — accumulated wealth and gains linked into one stream.`, members: [lordOf(2), lordOf(11)] })
  if (assoc(lordOf(1), lordOf(5))) out.push({ name: 'Raja Yoga (1-5)', sanskrit: 'Raja Yoga', kind: 'auspicious', detail: `The lagna lord (${GRAHA_META[lordOf(1)].sanskrit}) and 5th lord (${GRAHA_META[lordOf(5)].sanskrit}) join or exchange — self and creative fortune fused: authority earned through one's own intelligence.`, members: [lordOf(1), lordOf(5)] })
  if (assoc(lordOf(1), lordOf(9))) out.push({ name: 'Raja Yoga (1-9)', sanskrit: 'Raja Yoga', kind: 'auspicious', detail: `The lagna lord (${GRAHA_META[lordOf(1)].sanskrit}) and 9th lord (${GRAHA_META[lordOf(9)].sanskrit}) join or exchange — the self joined to dharma and fortune.`, members: [lordOf(1), lordOf(9)] })
  if (assoc(lordOf(1), lordOf(10))) out.push({ name: 'Raja Yoga (1-10)', sanskrit: 'Raja Yoga', kind: 'auspicious', detail: `The lagna lord (${GRAHA_META[lordOf(1)].sanskrit}) and 10th lord (${GRAHA_META[lordOf(10)].sanskrit}) join or exchange — self and career fused into authority.`, members: [lordOf(1), lordOf(10)] })
  if (assoc(lordOf(2), lordOf(5))) out.push({ name: 'Dhana Yoga (2-5)', sanskrit: 'Dhana Yoga', kind: 'auspicious', detail: `The 2nd lord (${GRAHA_META[lordOf(2)].sanskrit}) and 5th lord (${GRAHA_META[lordOf(5)].sanskrit}) join or exchange — wealth through intelligence, speculation and creative work.`, members: [lordOf(2), lordOf(5)] })
  if (assoc(lordOf(9), lordOf(11))) out.push({ name: 'Dhana Yoga (9-11)', sanskrit: 'Dhana Yoga', kind: 'auspicious', detail: `The 9th lord (${GRAHA_META[lordOf(9)].sanskrit}) and 11th lord (${GRAHA_META[lordOf(11)].sanskrit}) join or exchange — fortune flowing into gains.`, members: [lordOf(9), lordOf(11)] })
  if (assoc(lordOf(5), lordOf(10))) out.push({ name: 'Raja Yoga (5-10)', sanskrit: 'Raja Yoga', kind: 'auspicious', detail: `The 5th lord (${GRAHA_META[lordOf(5)].sanskrit}) and 10th lord (${GRAHA_META[lordOf(10)].sanskrit}) join or exchange — intelligence crowned by position.`, members: [lordOf(5), lordOf(10)] })

  // ── Vargottama: the same rasi sign in D-1 and D-9 ──
  const SEVEN: GrahaKey[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn']
  const vargottama = SEVEN.filter(k => vargaSign(byKey.get(k)!.lon, 9) === byKey.get(k)!.sign)
  if (vargottama.length) out.push({ name: 'Vargottama Yoga', sanskrit: 'Vargottama', kind: 'auspicious', detail: `${vargottama.map(k => GRAHA_META[k].sanskrit).join(', ')} occupy the same sign in the rāśi and the navāṁśa — vargottama strength nearly doubles the graha's promise.`, members: vargottama })
  if (vargaSign(lagnaLonSidereal, 9) === Math.floor(wrap360(lagnaLonSidereal) / 30)) {
    out.push({ name: 'Vargottama Lagna', sanskrit: 'Vargottama Lagna', kind: 'auspicious', detail: `The ascendant falls in the same sign in the rāśi and the navāṁśa — the body and the dharma-chart agree, steadying the whole life-arc.`, members: [] })
  }

  // ── Amala: a clean natural benefic in the 10th from the lagna or the Moon ──
  const cleanBenefics: GrahaKey[] = ['mercury', 'jupiter', 'venus']
  for (const [frame, base] of [['from the lagna', lagnaSign], ['from the Moon', moonSign]] as [string, number][]) {
    const tenthSign = (base + 9) % 12
    const b = grahas.find(g => g.sign === tenthSign && cleanBenefics.includes(g.key) && !g.combust)
    if (b) out.push({ name: 'Amala Yoga', sanskrit: 'Amala', kind: 'auspicious', detail: `${GRAHA_META[b.key].sanskrit} — an unafflicted benefic — occupies the 10th ${frame}: spotless reputation and lasting goodwill in public life.`, members: [b.key] })
  }

  // ── Adhi yoga: benefics in the 6th, 7th AND 8th from the Moon ──
  const adhiHouses = cleanBenefics.map(k => ((signOf.get(k)! - moonSign + 12) % 12) + 1)
  if ([6, 7, 8].every(h => adhiHouses.includes(h))) {
    out.push({ name: 'Adhi Yoga', sanskrit: 'Adhi', kind: 'auspicious', detail: 'Benefics occupy the 6th, 7th and 8th from the Moon — the classical Adhi yoga: health, prosperity, victory over opponents and a life of comfort.', members: cleanBenefics })
  }

  // ── Saraswati: Budha, Guru & Shukra in kendra/trikona/2nd, Jupiter dignified ──
  const sarasHouseOK = (k: GrahaKey) => [1, 4, 5, 7, 9, 10, 2].includes(((signOf.get(k)! - lagnaSign + 12) % 12) + 1)
  const jupDignity = byKey.get('jupiter')!.dignity
  if (cleanBenefics.every(k => sarasHouseOK(k)) && ['Exalted', 'Moolatrikona', 'Own'].includes(jupDignity)) {
    out.push({ name: 'Saraswati Yoga', sanskrit: 'Saraswati', kind: 'auspicious', detail: `Mercury, Jupiter and Venus all stand in a kendra, trikona or the 2nd, with Jupiter dignified (${jupDignity.toLowerCase()}) — learning, eloquence, creative mastery and the blessing of the goddess of wisdom.`, members: cleanBenefics })
  }

  // ── Afflicting conjunctions with the nodes & Saturn ──
  if (signOf.get('jupiter') === signOf.get('rahu')) {
    out.push({ name: 'Guru-Chandala Yoga', sanskrit: 'Guru-Chandala', kind: 'challenging', detail: 'Jupiter conjunct Rahu — wisdom joined to obsession: unorthodox brilliance that can drift into arrogance or misuse of trust; classical counsel is humility and ethical study.', members: ['jupiter', 'rahu'] })
  }
  if (signOf.get('mars') === signOf.get('rahu')) {
    out.push({ name: 'Angaraka Yoga', sanskrit: 'Angaraka', kind: 'challenging', detail: 'Mars conjunct Rahu — amplified drive and temper: sudden bursts of force, accident-prone risk-taking; disciplined outlets (sport, engineering, service) channel it.', members: ['mars', 'rahu'] })
  }
  if (signOf.get('moon') === signOf.get('saturn')) {
    out.push({ name: 'Chandra-Shani Yoga (Punarphoo)', sanskrit: 'Chandra-Shani', kind: 'challenging', detail: 'Moon conjunct Saturn — the emotional field carries Saturn\'s weight: gravity, melancholy and delay, maturing into dependable depth; some schools call the combination Punarphoo (delays in marriage matters).', members: ['moon', 'saturn'] })
  }

  // ── Shakata: Moon in the 6th, 8th or 12th from Jupiter ──
  const moonFromJup = ((moonSign - signOf.get('jupiter')! + 12) % 12) + 1
  if ([6, 8, 12].includes(moonFromJup)) {
    out.push({ name: 'Shakata Yoga', sanskrit: 'Shakata', kind: 'challenging', detail: `The Moon sits in the ${ordinal(moonFromJup)} from Jupiter — the cart-yoga: fortunes rise and fall in cycles; classical cancellation applies when the Moon is in a kendra from the lagna.`, members: ['moon', 'jupiter'] })
  }

  // ── Daridra: the 11th lord in a dusthana ──
  if ([6, 8, 12].includes(houseFromLagna(signOf.get(lordOf(11))!))) {
    out.push({ name: 'Daridra Yoga', sanskrit: 'Daridra', kind: 'challenging', detail: `The 11th lord (${GRAHA_META[lordOf(11)].sanskrit}) occupies a dusthana (6/8/12) — gains leak through debt, dispute or expenditure; disciplined saving and service restore the flow.`, members: [lordOf(11)] })
  }

  // ── Nabhasa yogas — Ashraya trio: all seven grahas in one modality ──
  const modes = SEVEN.map(k => signOf.get(k)! % 3)
  let nabhasaTaken = false
  if (modes.every(m => m === 0)) { out.push({ name: 'Rajju Yoga (Ashraya)', sanskrit: 'Rajju', kind: 'informational', detail: 'All seven grahas in movable signs — the rope: constant motion, travel and restless initiative across the whole life. Ashraya Nabhasa yoga — per BPHS ch.32, when several Nabhasa yogas arise together only the strongest (Ashraya, then Dala, then Akriti/Sankhya) is read.', members: [] }); nabhasaTaken = true }
  else if (modes.every(m => m === 1)) { out.push({ name: 'Musala Yoga (Ashraya)', sanskrit: 'Musala', kind: 'informational', detail: 'All seven grahas in fixed signs — the mace: firm will, enduring wealth and unshaken honour. Ashraya Nabhasa yoga — per BPHS ch.32, when several Nabhasa yogas arise together only the strongest (Ashraya, then Dala, then Akriti/Sankhya) is read.', members: [] }); nabhasaTaken = true }
  else if (modes.every(m => m === 2)) { out.push({ name: 'Nala Yoga (Ashraya)', sanskrit: 'Nala', kind: 'informational', detail: 'All seven grahas in dual signs — the reed: versatility, adaptability, a life of many skills and turns. Ashraya Nabhasa yoga — per BPHS ch.32, when several Nabhasa yogas arise together only the strongest (Ashraya, then Dala, then Akriti/Sankhya) is read.', members: [] }); nabhasaTaken = true }

  // ── Nabhasa Dala: Mala — all seven grahas in the kendras ──
  if (!nabhasaTaken && SEVEN.every(k => kendraFromLagna(signOf.get(k)!))) {
    out.push({ name: 'Mala Yoga (Dala)', sanskrit: 'Mala', kind: 'auspicious', detail: 'All seven grahas occupy kendras (1/4/7/10) — the garland: righteous conduct, lasting comfort and renown; the Dala Nabhasa yoga of honour.', members: [] })
    nabhasaTaken = true
  }

  // ── Nabhasa Akriti/Sankhya ladder by the number of DISTINCT signs occupied ──
  // BPHS ch.32: 4+ distinct signs → the four Sankhya yogas; 3 or fewer → the
  // Akriti forms Gola / Yuga / Sula take over (the Sankhya does not arise).
  if (!nabhasaTaken) {
    const distinct = new Set(SEVEN.map(k => signOf.get(k)!)).size
    const ladder: [number, string, string, 'auspicious' | 'challenging' | 'informational', string][] = [
      [7, 'Vallaki Yoga (Sankhya)', 'Vallaki', 'auspicious', 'The veena: artistry, learning and cultured fame — all seven grahas spread across seven distinct signs.'],
      [6, 'Dama Yoga (Sankhya)', 'Dama', 'auspicious', 'The garland of six: prosperity across six distinct signs — wealth, kin and comforts multiply.'],
      [5, 'Kedara Yoga (Sankhya)', 'Kedara', 'auspicious', 'The field: labour that yields — all grahas across five distinct signs bless steady agrarian-style accumulation and honest work.'],
      [4, 'Pasha Yoga (Sankhya)', 'Pasha', 'challenging', 'The noose: all grahas across four distinct signs — talent entangled in attachments; material gains with moral tests, loosened by discipline.'],
      [3, 'Sula Yoga (Akriti)', 'Sula', 'challenging', 'The trident: all grahas in three distinct signs — sharp, combative focus; intensity of purpose that can wound as easily as it wins.'],
      [2, 'Yuga Yoga (Akriti)', 'Yuga', 'informational', 'The pair: all grahas in two distinct signs — a life of measured duality; piety joined to prudent action.'],
      [1, 'Gola Yoga (Akriti)', 'Gola', 'informational', 'The sphere: every graha in one sign — all energies fused; powerful concentration of the whole nature into one signification.'],
    ]
    const hit = ladder.find(l => l[0] === distinct)
    if (hit) out.push({ name: hit[1], sanskrit: hit[2], kind: hit[3], detail: `${hit[4]} (the seven grahas occupy ${distinct} distinct sign${distinct === 1 ? '' : 's'}).`, members: [] })
  }
  return out
}

// ── Jaimini: chara karakas, karakamsa, arudha padas, chara dasha ─────────────
function computeJaimini(grahas: VedicGraha[], lagnaSign: number, birthJD: number, now: Date): JaiminiReport {
  const seven: GrahaKey[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn']
  const byKey = new Map(grahas.map(g => [g.key, g]))
  const ranked = seven
    .map(k => ({ key: k, degree: byKey.get(k)!.degInSign }))
    .sort((a, b) => b.degree - a.degree)
  const karakas: CharaKaraka[] = ranked.map((r, i) => ({
    key: r.key, degree: r.degree,
    name: CHARA_KARAKA_ROLES[i].name, role: CHARA_KARAKA_ROLES[i].role,
    sign: byKey.get(r.key)!.sign,
  }))
  const ak = karakas[0]
  const akNavamsa = vargaSign(byKey.get(ak.key)!.lon, 9)
  // Arudha padas (BPHS ch29 with the same-sign → 10th, 7th → 4th exceptions)
  const arudhas: ArudhaPada[] = []
  for (let h = 1; h <= 12; h++) {
    const hSign = (lagnaSign + h - 1) % 12
    const lord = SIGN_LORDS[hSign]
    const lordSign = byKey.get(lord)!.sign
    const dist = ((lordSign - hSign + 12) % 12) + 1   // house-distance from house to its lord
    let padaSign = (lordSign + dist - 1) % 12
    if (padaSign === hSign) padaSign = (hSign + 9) % 12             // same sign → 10th therefrom
    else if (padaSign === (hSign + 6) % 12) padaSign = (hSign + 3) % 12  // 7th → 4th from the house
    arudhas.push({ label: h === 1 ? 'AL (A1)' : `A${h}`, house: h, sign: padaSign, degString: RASHI_META[padaSign].vedic })
  }
  const al = arudhas[0]
  // Upapada (UL) is the arudha pada of the 12th house (BPHS ch29 / Jaimini sutras;
  // A7 is the Darapada, a different point).
  const ul = { ...arudhas[11], label: 'UL (A12)' }
  // Chara dasha (K.N. Rao method, disclosed)
  const coLords: Record<number, GrahaKey[]> = { 7: ['mars', 'ketu'], 10: ['saturn', 'rahu'] }
  const lordOfSign = (sign: number): GrahaKey => {
    if (coLords[sign]) {
      const pair = coLords[sign]
      // K.N. Rao co-lord rule: if exactly ONE co-lord occupies the dasha sign,
      // count from the one OUTSIDE it; otherwise (both inside or both outside)
      // use the stronger — the higher degree within its own sign.
      const placedIn = pair.filter(p => byKey.get(p)!.sign === sign)
      if (placedIn.length === 1) {
        return pair.find(p => !placedIn.includes(p))!
      }
      return [...pair].sort((a, b) => byKey.get(b)!.degInSign - byKey.get(a)!.degInSign)[0]
    }
    return SIGN_LORDS[sign]
  }
  const year = VIMSHOTTARI_YEAR_DAYS
  const nowJD = jdFromDate(now.getTime())
  const charaDasha: JaiminiReport['charaDasha'] = []
  // K.N. Rao progression rule: the twelve dashas run zodiacally from the lagna
  // unless the 9th sign from the lagna is EVEN-FOOTED (Cancer, Leo, Virgo,
  // Capricorn, Aquarius, Pisces — the Jaimini yugma-pada set), in which case
  // the whole sequence runs in reverse.
  const EVEN_FOOTED = new Set([3, 4, 5, 9, 10, 11])
  const reverseProgression = EVEN_FOOTED.has((lagnaSign + 8) % 12)
  // Dashas repeat in cycles until the present moment is covered.
  let cursor = birthJD
  let cycle = 0
  while (cursor < nowJD + 5 * year && cycle < 12) {
    const order = Array.from({ length: 12 }, (_, i) => reverseProgression ? (lagnaSign - i + 12) % 12 : (lagnaSign + i) % 12)
    for (const sign of order) {
      const lord = lordOfSign(sign)
      const lordGraha = byKey.get(lord)!
      const lordSign = lordGraha.sign
      let years: number
      if (lordSign === sign) years = 12
      else {
        const direct = sign % 2 === 0
        const count = direct ? ((lordSign - sign + 12) % 12) + 1 : ((sign - lordSign + 12) % 12) + 1
        years = Math.max(1, count - 1)
      }
      // K.N. Rao strength adjustment: +1 year when the dasha lord is exalted,
      // −1 when debilitated.
      if (lordGraha.dignity === 'Exalted') years += 1
      else if (lordGraha.dignity === 'Debilitated') years = Math.max(1, years - 1)
      const start = cursor, end = cursor + years * year
      const antars: JaiminiReport['charaDasha'][number]['antars'] = []
      const evenSign = sign % 2 === 1
      let aCur = start
      for (let i = 0; i < 12; i++) {
        const aSign = evenSign ? (sign - i + 12) % 12 : (sign + i) % 12
        const aEnd = aCur + (years * year) / 12
        antars.push({ sign: aSign, signName: RASHI_META[aSign].vedic, start: dateFromJD(aCur), end: dateFromJD(aEnd), current: nowJD >= aCur && nowJD < aEnd })
        aCur = aEnd
      }
      charaDasha.push({ sign, signName: RASHI_META[sign].vedic, start: dateFromJD(start), end: dateFromJD(end), current: nowJD >= start && nowJD < end, antars })
      cursor = end
    }
    cycle++
  }
  const currentChara = charaDasha.find(d => d.current) ?? null
  return {
    karakas, karakamsa: akNavamsa,
    atmakarakaSign: ak.sign, atmakarakaNavamsaSign: akNavamsa,
    arudhas, al, ul, charaDasha, currentChara,
    note: 'Chara karakas ranked by degree within sign (7-karaka Parashari scheme, Sun–Saturn; some schools add Rahu with reversed degrees as the 8th). Chara dasha follows the K.N. Rao method: the twelve dashas run from the lagna zodiacally, or in reverse when the 9th sign from the lagna is even-footed (Cancer, Leo, Virgo, Capricorn, Aquarius, Pisces); dasha years = the count from the sign to its lord (direct for odd signs, reverse for even) minus one — 12 years when the lord is in its own sign, +1 when the lord is exalted, −1 when debilitated. Antardashas start from the dasha sign itself, run in the same direction the dasha sign counts (zodiacal for odd signs, anti-zodiacal for even), and are EQUAL: each spans 1/12 of the dasha years, per BPHS ch.51 v.5-6 ("the Antardasas of rasis is worked out by dividing their Dasa years by 12… in the onwards order if the Dasa rasi is odd, in the reverse order if it is even"; the BPHS worked example gives every antardasha of an 8-year dasa exactly 8 months). Dual-lord signs (Scorpio, Aquarius) use the stronger co-lord rule.',
  }
}

// ── Yogini dasha — the classical 36-year cycle of eight yogas ────────────────
// Rules verified against BPHS ch.46 (Yogini Dasa "as described by Lord
// Mahadeva") and the mainstream implementations (JHora, DrikPanchang,
// vedicastro.com):
//   · Table: Mangala 1y (Chandra), Pingala 2y (Surya), Dhanya 3y (Guru),
//     Bhramari 4y (Mangala), Bhadrika 5y (Budha), Ulka 6y (Shani), Siddha 7y
//     (Shukra), Sankata 8y (Rahu) — total 36 years, cycling.
//   · Starting yoga: add 3 to the janma nakshatra number and divide by 8; the
//     remainder (0 → Sankata) names the yoga running at birth (BPHS:
//     "Add 3 to the Janma nakshatra and divide it by 8. The remainder 1 etc.
//     will indicate the Yogini Dasa of Mangala etc." — worked example:
//     Mrigashira 5 → 5+3 = 8 → remainder 0 → Sankata).
//   · The sequence always runs FORWARD in the fixed order Mangala → Sankata →
//     Mangala … (no classical reversal; the cycle simply continues).
//   · Balance at birth (BPHS: "The balance of Dasa at birth should be worked
//     out from the Bhayat and Bhabhog"): the Moon's traversed fraction of the
//     janma nakshatra × the opening yoga's own years is ELAPSED, so the first
//     yoga's true span opens before birth and only its balance runs after it.
//   · Bhuktis: within each mahayogini the eight yogas run in the natural
//     cyclic order opening with the mahayogini itself, each lasting
//     mahaYears × bhuktiYears ÷ 36 — and the bhuktis of the opening yoga span
//     its FULL true period (so the bhukti running at birth is the standard one).
const YOGINI_TABLE: { name: string; lord: GrahaKey; years: number }[] = [
  { name: 'Mangala', lord: 'moon', years: 1 },
  { name: 'Pingala', lord: 'sun', years: 2 },
  { name: 'Dhanya', lord: 'jupiter', years: 3 },
  { name: 'Bhramari', lord: 'mars', years: 4 },
  { name: 'Bhadrika', lord: 'mercury', years: 5 },
  { name: 'Ulka', lord: 'saturn', years: 6 },
  { name: 'Siddha', lord: 'venus', years: 7 },
  { name: 'Sankata', lord: 'rahu', years: 8 },
]

function computeYogini(moonLon: number, birthJD: number, now: Date): YoginiReport {
  const nak = nakOf(moonLon)
  const nakNumber = nak.index + 1                       // 1-27
  // BPHS: (nakshatra number + 3) ÷ 8 — remainder r (1-8, 0 read as 8) names the
  // yoga running at birth; as a 0-based index that is (nak + 3 − 1) % 8.
  const startAt = (nakNumber + 2) % 8
  const nowJD = jdFromDate(now.getTime())
  const YEAR = VIMSHOTTARI_YEAR_DAYS
  // Balance at birth (Bhayat/Bhabhog rule, same structure as Vimshottari):
  // the fraction of the nakshatra already traversed × the opening yoga's own
  // years had elapsed when the native was born.
  const firstYoga = YOGINI_TABLE[startAt]
  const elapsedFirst = nak.frac * firstYoga.years
  const balanceFirst = firstYoga.years - elapsedFirst
  const firstStart = birthJD - elapsedFirst * YEAR      // true start of the opening yoga
  const spans: YoginiSpan[] = []
  let cursor = firstStart
  let cycle = 0
  while (cursor < nowJD + 5 * YEAR && cycle < 8) {
    for (let i = 0; i < 8; i++) {
      const mIdx = (startAt + i) % 8
      const t = YOGINI_TABLE[mIdx]
      const end = cursor + t.years * YEAR
      // bhuktis: the eight yogas in the NATURAL cyclic order opening with the
      // mahayogini itself; each = mahaYears × bhuktiYears ÷ 36
      const antars: YoginiAntar[] = []
      let bCur = cursor
      for (let k = 0; k < 8; k++) {
        const bt = YOGINI_TABLE[(mIdx + k) % 8]
        const bEnd = bCur + (t.years * bt.years / 36) * YEAR
        antars.push({
          name: bt.name, lord: bt.lord, years: t.years * bt.years / 36,
          start: dateFromJD(bCur), end: dateFromJD(bEnd), startJD: bCur, endJD: bEnd,
          current: nowJD >= bCur && nowJD < bEnd,
        })
        bCur = bEnd
      }
      spans.push({
        name: t.name, lord: t.lord, years: t.years,
        start: dateFromJD(cursor), end: dateFromJD(end),
        startJD: cursor, endJD: end,
        current: nowJD >= cursor && nowJD < end,
        antars,
      })
      cursor = end
    }
    cycle++
  }
  const current = spans.find(s => s.current) ?? null
  const order = Array.from({ length: 8 }, (_, i) => YOGINI_TABLE[(startAt + i) % 8].name)
  return {
    spans, current, order, balanceYears: balanceFirst,
    note: `Yogini daśā — the 36-year cycle of eight yogas (BPHS ch.46). The starting yoga comes from the Moon's nakshatra per BPHS: ${NAKSHATRAS[nak.index].name} is nakshatra no. ${nakNumber}; ${nakNumber} + 3 = ${nakNumber + 3}, and ${(nakNumber + 3) % 8 === 0 ? '8' : (nakNumber + 3) % 8} ÷ 8 leaves ${(nakNumber + 3) % 8 === 0 ? '0 → the 8th yoga' : `${(nakNumber + 3) % 8}`} → ${YOGINI_TABLE[startAt].name} runs at birth. The sequence always runs forward in the fixed order Mangala → Sankata → Mangala. Balance at birth: ${(balanceFirst).toFixed(3)} of the ${firstYoga.years}-year ${firstYoga.name} remained (the Moon had crossed ${(nak.frac * 100).toFixed(1)}% of ${NAKSHATRAS[nak.index].name}); its true start lies ${(elapsedFirst).toFixed(3)} y before birth and its bhuktis span the full period, so the bhukti running at birth is the standard one. Lords: Mangala = Chandra, Pingala = Surya, Dhanya = Guru, Bhramari = Mangala, Bhadrika = Budha, Ulka = Shani, Siddha = Shukra, Sankata = Rahu; the cycle repeats every 36 years. Each mahayogini divides into eight bhuktis in the natural cyclic order opening with its own yoga, each lasting mahayears × bhuktiyears ÷ 36.`,
  }
}

// ── Aṣṭottarī daśā (BPHS Sarga 47 v.17-22) — the 108-year cycle, Ketu excluded ─
// Mahādaśā order: Rāhu 12 → Śukra 21 → Sūrya 6 → Chandra 15 → Maṅgala 8 →
// Budha 17 → Śani 10 → Guru 19 (total 108). Nakṣatra blocks from Aśvinī:
// Rāhu 2 (Aśvinī, Bharaṇī), Śukra 3 (Krittikā, Rohiṇī, Mṛgaśīrṣa), Sūrya 4
// (Ārdrā…Āśleṣā), Chandra 3 (Maghā…U.Phalgunī), Maṅgala 4 (Hastā…Viśākhā),
// Budha 3 (Anurādhā…Mūla), Śani 4 (P.Āṣāḍhā…Dhaniṣṭhā), Guru 3
// (Śatabhiṣaj…U.Bhādrapadā), then Revatī returns to Rāhu.
// Bhabhoga per nakṣatra: benefic lord → ⅓ of its years, malefic → ¼
// (cross-checked: Bharaṇī→Rāhu 3.00 = 12/4, Krittikā→Śukra 7.00 = 21/3).
// Applicability (BPHS 47.17): Rahu in a kendra or trikona from the lagna
// lord — and per the mainstream reading, not in the lagna itself.
const ASHTOTTARI_ORDER: GrahaKey[] = ['rahu', 'venus', 'sun', 'moon', 'mars', 'mercury', 'saturn', 'jupiter']
const ASHTOTTARI_YEARS: Record<GrahaKey, number> = { rahu: 12, venus: 21, sun: 6, moon: 15, mars: 8, mercury: 17, saturn: 10, jupiter: 19, ketu: 0 }
const ASHTOTTARI_TOTAL = 108
const ASHTOTTARI_NAK_LORD: GrahaKey[] = [
  'rahu', 'rahu',                                       // Aśvinī, Bharaṇī
  'venus', 'venus', 'venus',                            // Krittikā, Rohiṇī, Mṛgaśīrṣa
  'sun', 'sun', 'sun', 'sun',                           // Ārdrā, Punarvasū, Puṣya, Āśleṣā
  'moon', 'moon', 'moon',                               // Maghā, P.Phalgunī, U.Phalgunī
  'mars', 'mars', 'mars', 'mars',                       // Hastā, Chitrā, Svātī, Viśākhā
  'mercury', 'mercury', 'mercury',                      // Anurādhā, Jyeṣṭhā, Mūla
  'saturn', 'saturn', 'saturn', 'saturn',               // P.Āṣāḍhā, U.Āṣāḍhā, Śravaṇa, Dhaniṣṭhā
  'jupiter', 'jupiter', 'jupiter',                      // Śatabhiṣaj, P.Bhādrapadā, U.Bhādrapadā
  'rahu',                                               // Revatī
]

export function computeAshtottari(
  moonLon: number, birthJD: number, now: Date,
  rahuSign: number, lagnaSign: number, lagnaLordSign: number, paksha: 'Shukla' | 'Krishna', isDayBirth: boolean,
): AshtottariReport {
  const YEAR = VIMSHOTTARI_YEAR_DAYS
  const nowJD = jdFromDate(now.getTime())
  const nak = nakOf(moonLon)
  const lord = ASHTOTTARI_NAK_LORD[nak.index]
  const startIdx = ASHTOTTARI_ORDER.indexOf(lord)
  const lordYears = ASHTOTTARI_YEARS[lord]
  const beneficLord = lord === 'moon' || lord === 'mercury' || lord === 'jupiter' || lord === 'venus'
  const bhabhoga = beneficLord ? lordYears / 3 : lordYears / 4

  // Elapsed fraction of the janma nakṣatra — with the classical Uttarāṣāḍhā /
  // Abhijit / Śravaṇa adjustments (BPHS 47.21-22).
  const NAK_DEG = 80 / 3
  const deg = nak.frac * NAK_DEG
  const ABHIJIT_SPAN = NAK_DEG / 4 + NAK_DEG / 15   // U.Āṣāḍhā 4th pada + 1/15 of Śravaṇa
  let frac = nak.frac
  let bhoga = bhabhoga
  let segNote = ''
  if (nak.index === 20 && deg < NAK_DEG * 3 / 4) {
    // Uttarāṣāḍhā padas 1-3: the whole bhabhoga is carried by the first three padas
    frac = deg / (NAK_DEG * 3 / 4)
    segNote = 'Uttarāṣāḍhā: its first three padas carry the whole bhabhoga'
  } else if (nak.index === 20) {
    // U.Āṣāḍhā 4th pada — the opening stretch of Abhijit
    frac = (deg - NAK_DEG * 3 / 4) / ABHIJIT_SPAN
    bhoga = bhabhoga * (NAK_DEG / 4) / (NAK_DEG * 3 / 4) + bhabhoga / 15
    segNote = 'the 4th pada of Uttarāṣāḍhā opens the Abhijit span'
  } else if (nak.index === 21 && deg < NAK_DEG / 15) {
    // Śravaṇa's first 1/15 — the closing stretch of Abhijit
    frac = (NAK_DEG / 4 + deg) / ABHIJIT_SPAN
    bhoga = bhabhoga * (NAK_DEG / 4) / (NAK_DEG * 3 / 4) + bhabhoga / 15
    segNote = 'the opening 1/15 of Śravaṇa closes the Abhijit span'
  } else if (nak.index === 21) {
    // Śravaṇa remainder: bhabhoga reduced by the 1/15 given to Abhijit
    frac = (deg - NAK_DEG / 15) / (NAK_DEG - NAK_DEG / 15)
    bhoga = bhabhoga - bhabhoga / 15
    segNote = 'Śravaṇa: bhabhoga reduced by the 1/15 allotted to Abhijit'
  }
  const elapsed = bhoga * frac
  const balance = bhoga - elapsed
  const firstStart = birthJD - elapsed * YEAR

  const mahas: AshtottariSpan[] = []
  let cursor = firstStart
  let cycle = 0
  while (cursor < nowJD + 3 * YEAR && cycle < 4) {
    for (let i = 0; i < 8; i++) {
      const idx = (startIdx + i) % 8
      const l = ASHTOTTARI_ORDER[idx]
      const y = ASHTOTTARI_YEARS[l]
      const end = cursor + y * YEAR
      // antardaśās: eight bhuktis in the cyclic order opening with the lord,
      // each = mahā × bhukti-years ÷ 108
      const antars: AshtottariSpan[] = []
      let aCur = cursor
      for (let k = 0; k < 8; k++) {
        const ai = (idx + k) % 8
        const al = ASHTOTTARI_ORDER[ai]
        const ay = ASHTOTTARI_YEARS[al]
        const aEnd = aCur + (y * ay / ASHTOTTARI_TOTAL) * YEAR
        antars.push({
          lord: al, years: y * ay / ASHTOTTARI_TOTAL,
          start: dateFromJD(aCur), end: dateFromJD(aEnd), startJD: aCur, endJD: aEnd,
          current: nowJD >= aCur && nowJD < aEnd,
          antars: [],
        })
        aCur = aEnd
      }
      mahas.push({
        lord: l, years: y, start: dateFromJD(cursor), end: dateFromJD(end),
        startJD: cursor, endJD: end, current: nowJD >= cursor && nowJD < end, antars,
      })
      cursor = end
    }
    cycle++
  }
  const currentMaha = mahas.find(m => m.current) ?? null
  const currentAntar = currentMaha?.antars.find(a => a.current) ?? null

  const houseFromLagnaLord = ((rahuSign - lagnaLordSign + 12) % 12) + 1
  const kendraTrikona = [1, 4, 7, 10, 5, 9].includes(houseFromLagnaLord)
  const applies = rahuSign !== lagnaSign && kendraTrikona
  const applicability = `Rāhu occupies the ${houseFromLagnaLord}${houseFromLagnaLord === 1 ? 'st' : houseFromLagnaLord === 2 ? 'nd' : houseFromLagnaLord === 3 ? 'rd' : 'th'} from the lagna lord's sign — ${kendraTrikona ? 'a kendra/trikona, so the BPHS condition HOLDS' : 'not a kendra/trikona, so the BPHS condition FAILS'}${rahuSign === lagnaSign ? ' (Rāhu is in the lagna itself, which the mainstream reading excludes)' : ''}. The parallel Rudrayāmala rule takes Aṣṭottarī for day births in Kṛṣṇa pakṣa and night births in Śukla pakṣa — this birth is ${isDayBirth ? 'day' : 'night'} in ${paksha} pakṣa.`

  const note = `Aṣṭottarī daśā — the 108-year cycle (Ketu excluded; eight lords: ${ASHTOTTARI_ORDER.map(l => `${GRAHA_META[l].sanskrit} ${ASHTOTTARI_YEARS[l]}`).join(', ')}). The janma nakṣatra ${NAKSHATRAS[nak.index].name} belongs to ${GRAHA_META[lord].sanskrit} in this scheme (bhabhoga ${bhoga.toFixed(3)} y${segNote ? `; ${segNote}` : ''}); ${(elapsed).toFixed(3)} y had elapsed at birth, leaving ${(balance).toFixed(3)} y. Antardaśās: eight bhuktis per mahādaśā in the cyclic order opening with its own lord, each mahā × bhukti-years ÷ 108. Timestamps UTC.`

  return {
    applies, applicability,
    startLord: lord,
    bhabhogaYears: bhoga, elapsedYears: elapsed, balanceYears: balance,
    mahas, currentMaha, currentAntar, note,
  }
}

// ── Classical Tajika sahams — A − B + Lagna, reversed for night birth, ────────
// with the 30° addition when the Lagna falls outside the arc from the
// subtrahend to the minuend (Neelakantha's rule; day formulas per JHora).
export function computeSahams(
  grahas: VedicGraha[], lagnaLon: number, isDayBirth: boolean, houseOfSign: (s: number) => number,
): SahamRow[] {
  const lonOf = (k: GrahaKey) => grahas.find(g => g.key === k)?.lon ?? 0
  const sun = lonOf('sun'); const moon = lonOf('moon'); const mars = lonOf('mars')
  const mercury = lonOf('mercury'); const jupiter = lonOf('jupiter'); const venus = lonOf('venus'); const saturn = lonOf('saturn')
  const L = lagnaLon
  const rows: SahamRow[] = []
  const add = (name: string, meaning: string, dayA: number, dayB: number, nightA?: number, nightB?: number, formulaDay?: string) => {
    const A = isDayBirth ? dayA : (nightA ?? dayB)   // night birth reverses A and B
    const B = isDayBirth ? dayB : (nightB ?? dayA)
    const span = wrap360(A - B)
    const pos = wrap360(L - B)
    const between = span < 1e-9 ? true : pos < span
    const adjusted = !between
    const lon = wrap360(A - B + L + (adjusted ? 30 : 0))
    const sign = Math.floor(lon / 30)
    rows.push({
      name, meaning, lon, sign, degString: degStringOf(lon), house: houseOfSign(sign),
      formula: `${isDayBirth ? 'Day' : 'Night'} birth: ${formulaDay ?? ''}${isDayBirth ? '' : ' (reversed)'}${adjusted ? ' + 30°' : ''}`.trim(),
      adjusted,
    })
  }
  add('Punya', 'fortune & accumulated merit', moon, sun, undefined, undefined, 'Moon − Sun + Lagna')
  const punyaLon = rows[0].lon
  add('Vidya', 'knowledge & education', sun, moon, undefined, undefined, 'Sun − Moon + Lagna')
  add('Yasas', 'fame & reputation', jupiter, punyaLon, punyaLon, jupiter, 'Jupiter − Punya + Lagna')
  add('Karma', 'work & livelihood', mars, mercury, mercury, mars, 'Mars − Mercury + Lagna')
  add('Vivaha', 'marriage & partnership', venus, saturn, saturn, venus, 'Venus − Saturn + Lagna')
  add('Putra', 'children & progeny', jupiter, moon, moon, jupiter, 'Jupiter − Moon + Lagna')
  return rows
}

// ── Upagrahas (BPHS ch25) ────────────────────────────────────────────────────
function computeUpagrahas(sunLon: number, lagnaAt: (jd: number) => number | null, birthJD: number, weekday: number, birthJDday: boolean): UpagrahaRow[] {
  const rows: UpagrahaRow[] = []
  const add = (name: string, lon: number, formula: string) => {
    const L = wrap360(lon)
    rows.push({ name, lon: L, sign: Math.floor(L / 30), degString: degStringOf(L), house: 0, formula })
  }
  const dhuma = sunLon + 133 + 20 / 60  // Sun + 133°20′
  add('Dhuma', dhuma, 'Sun + 133°20′')
  const vyati = 360 - wrap360(dhuma)
  add('Vyatipata', vyati, '360° − Dhuma')
  const parivesha = vyati + 180
  add('Parivesha', parivesha, 'Vyatipata + 180°')
  const chapa = 360 - wrap360(parivesha)
  add('Indra Chapa', chapa, '360° − Parivesha (⇒ Dhuma − 180°)')
  const upaketu = wrap360(chapa) + 30
  add('Upaketu', upaketu, 'Indra Chapa + 30° (⇒ Sun − 16°40′)')
  // Gulika: the sign rising at the START of Saturn's 1/8 portion of the day or night.
  // Day portions: ruled by the weekday lords from the day lord; night portions start from the 5th lord from the day lord.
  void lagnaAt; void birthJD; void weekday; void birthJDday
  return rows
}

// Gulika & Mandi need the rising degree at a moment — computed by the caller
// because it needs the full house machinery. Both rise in Saturn's ⅛ portion:
// Gulika at its START, Mandi at its MIDDLE (the two classical conventions).
function gulikaMandiLon(
  birthJD: number, latDeg: number, lonEast: number, tz: string, weekday: number,
  riseJD: number | null, setJD: number | null, eps: number, mode: 'gulika' | 'mandi',
): number | null {
  if (!riseJD || !setJD) return null
  const inDay = birthJD >= riseJD && birthJD < setJD
  // portion index of Saturn (1-8): day — count from the day lord; night — from the 5th lord from the day lord
  const seq = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'] as GrahaKey[]
  const dayLord = VARA_LORDS[weekday]
  let idx = -1
  if (inDay) {
    const start = seq.indexOf(dayLord)
    idx = ((seq.indexOf('saturn') - start) % 7 + 7) % 7  // 0-based position among the 7 ruled portions
  } else {
    const nightLord = seq[(seq.indexOf(dayLord) + 4) % 7]  // 5th from the day lord
    const start = seq.indexOf(nightLord)
    idx = ((seq.indexOf('saturn') - start) % 7 + 7) % 7
  }
  // The night window must be the one CONTAINING the birth: a pre-dawn birth
  // belongs to the night that opened at the PREVIOUS evening's sunset.
  const preDawn = birthJD < riseJD
  const spanStart = inDay ? riseJD : preDawn ? setJD - 1 : setJD
  const spanEnd = inDay ? setJD : preDawn ? riseJD : riseJD + 1
  const portion = (spanEnd - spanStart) / 8
  const atJD = spanStart + idx * portion + (mode === 'mandi' ? portion / 2 : 0)
  const lst = lstDeg(atJD, lonEast)
  const houses = computeHouses('whole', lst, lst, latDeg, trueObliquity(julianCenturies(atJD)), true)
  return houses.asc
}

// ── Gochara: transits from the natal Moon & lagna ────────────────────────────
function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0])
}

// ── Sade Sati phase dates: scan Saturn's sidereal longitude for the sustained
// (non-retro-dip) entries and exits of a sign. A "sustained" entry must hold
// the sign for 400+ days — Saturn's retrograde dips last under ~150 days, so
// this filters the re-entries that would otherwise blur the phase boundaries.
// The scan covers a full Saturn cycle (~29.5 years) so the NEXT Sade Sati is
// always found; crossings are bisected to the exact ingress/egress moment. ──
const SS_SCAN_STEP = 2.0
const SS_MAX_SCAN_DAYS = 31 * 365.25
const SS_SUSTAIN_DAYS = 400

function saturnSidLonAt(jd: number, ayanSys: VedicAyanamsa): number {
  return wrap360(eclipticPositionWithSpeed('saturn', jd).lon - ayanamsa(jd, ayanSys))
}

function findSustainedSaturnEntry(sign: number, fromJD: number, ayanSys: VedicAyanamsa, dir: 'back' | 'fwd'): number | null {
  const inside = (jd: number) => Math.floor(saturnSidLonAt(jd, ayanSys) / 30) === sign
  let cur = fromJD
  let prev = inside(cur)
  for (let d = 0; d < SS_MAX_SCAN_DAYS / SS_SCAN_STEP; d++) {
    cur += dir === 'back' ? -SS_SCAN_STEP : SS_SCAN_STEP
    const ins = inside(cur)
    // An entry crossing, seen in scan direction:
    //   fwd scan → outside→inside transition;
    //   back scan → inside→outside transition (forward in time that is the entry).
    const isEntry = dir === 'fwd' ? (ins && !prev) : (!ins && prev)
    if (isEntry) {
      // bisect to the exact ingress moment
      const inJd = dir === 'fwd' ? cur : cur + SS_SCAN_STEP
      const outJd = dir === 'fwd' ? cur - SS_SCAN_STEP : cur
      let a = inJd, b = outJd
      for (let i = 0; i < 24; i++) {
        const mid = (a + b) / 2
        if (inside(mid) === inside(inJd)) a = mid; else b = mid
      }
      const entryJD = (a + b) / 2
      let sustained = true
      for (let s = 10; s <= SS_SUSTAIN_DAYS; s += 10) {
        if (!inside(entryJD + s)) { sustained = false; break }
      }
      if (sustained) return entryJD
      // a retrograde dip entry — keep scanning for the sustained one
    }
    prev = ins
  }
  return null
}

function findSustainedSaturnExit(sign: number, fromJD: number, ayanSys: VedicAyanamsa): number | null {
  const inside = (jd: number) => Math.floor(saturnSidLonAt(jd, ayanSys) / 30) === sign
  let cur = fromJD
  let prev = inside(cur)
  for (let d = 0; d < SS_MAX_SCAN_DAYS / SS_SCAN_STEP; d++) {
    cur += SS_SCAN_STEP
    const ins = inside(cur)
    if (!ins && prev) {
      // bisect to the exact egress moment
      let a = cur - SS_SCAN_STEP, b = cur
      for (let i = 0; i < 24; i++) {
        const mid = (a + b) / 2
        if (inside(mid)) a = mid; else b = mid
      }
      const exitJD = (a + b) / 2
      let sustained = true
      for (let s = 10; s <= SS_SUSTAIN_DAYS; s += 10) {
        if (inside(exitJD + s)) { sustained = false; break }
      }
      if (sustained) return exitJD
      // re-entry within the sustain window (retro bounce) — keep scanning
    }
    prev = ins
  }
  return null
}

const isoDay = (jd: number) => dateFromJD(jd).toISOString().slice(0, 10)

function computeGochara(natalMoonSign: number, natalLagnaSign: number, now: Date, ayanSys: VedicAyanamsa, birthJD: number): { rows: GocharaRow[]; sadeSati: DoshaReport['sadeSati'] } {
  const jd = jdFromDate(now.getTime())
  const keys: GrahaKey[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu']
  const rows: GocharaRow[] = []
  const ayan = ayanamsa(jd, ayanSys)
  for (const key of keys) {
    const raw = key === 'rahu'
      ? eclipticPositionWithSpeed('meanNode', jd)
      : key === 'ketu'
        ? (() => { const r = eclipticPositionWithSpeed('meanNode', jd); return { ...r, lon: wrap360(r.lon + 180) } })()
        : eclipticPositionWithSpeed(key as 'sun', jd)
    const lon = wrap360(raw.lon - ayan)
    const sign = Math.floor(lon / 30)
    const fromMoon = ((sign - natalMoonSign + 12) % 12) + 1
    const fromLagna = ((sign - natalLagnaSign + 12) % 12) + 1
    const benefic = GOCHARA_BENEFIC[key].includes(fromMoon)
    let note = ''
    if (key === 'saturn') {
      if (fromMoon === 12 || fromMoon === 1 || fromMoon === 2) {
        note = fromMoon === 1 ? 'First (peak) phase of Sade Sati — Saturn over the natal Moon.' : fromMoon === 12 ? 'Rising phase of Sade Sati — Saturn in the 12th from the Moon.' : 'Setting phase of Sade Sati — Saturn in the 2nd from the Moon.'
      } else if (fromMoon === 4 || fromMoon === 8) {
        note = 'Small Panoti (Dhaiya) — Saturn in the 4th/8th from the Moon.'
      }
    }
    if (key === 'moon' && fromMoon === 8) {
      note = 'Chandrashtama — the Moon transits the 8th from the natal Moon: a classical caution window for health, mood and money decisions.'
    }
    if (key === 'ketu') {
      // Ketu runs opposite Rahu: its gochara house is the mirror of Rahu's.
      note = `Ketu rides opposite Rahu — transiting the ${ordinal(fromMoon)} from the natal Moon (Rahu's mirror).`
    }
    if (!note) note = benefic ? `Transit through the ${ordinal(fromMoon)} from the natal Moon is classically favourable for ${GRAHA_META[key].sanskrit}.` : `Transit through the ${ordinal(fromMoon)} from the natal Moon is a vedha (unfavourable) house for ${GRAHA_META[key].sanskrit}.`
    rows.push({ graha: key, transitSign: sign, transitDegString: degStringOf(lon), houseFromMoon: fromMoon, houseFromLagna: fromLagna, benefic, retro: raw.speed < 0 && key !== 'sun' && key !== 'moon' && key !== 'rahu' && key !== 'ketu', note })
  }
  const sat = rows.find(r => r.graha === 'saturn')!
  const active = [12, 1, 2].includes(sat.houseFromMoon)
  // Sade Sati boundary dates: Saturn's sustained sign entries/exits around the
  // natal Moon (retrograde dips are filtered by the 400-day sustain rule).
  const jdNow = jdFromDate(now.getTime())
  let phaseStart: string | null = null
  let phaseEnd: string | null = null
  let nextStart: string | null = null
  try {
    if (active) {
      const curSign = sat.transitSign
      const st = findSustainedSaturnEntry(curSign, jdNow, ayanSys, 'back')
      phaseStart = st ? isoDay(st) : null
      if (sat.houseFromMoon === 2) {
        const ex = findSustainedSaturnExit(curSign, jdNow, ayanSys)
        phaseEnd = ex ? isoDay(ex) : null
      } else {
        const nextSign = sat.houseFromMoon === 12 ? natalMoonSign : (natalMoonSign + 1) % 12
        const nx = findSustainedSaturnEntry(nextSign, jdNow, ayanSys, 'fwd')
        phaseEnd = nx ? isoDay(nx) : null
      }
    } else {
      const sign12 = (natalMoonSign + 11) % 12
      const nx = findSustainedSaturnEntry(sign12, jdNow, ayanSys, 'fwd')
      nextStart = nx ? isoDay(nx) : null
    }
  } catch { /* polar/ephemeris edge — dates stay null */ }
  const sadeSati: DoshaReport['sadeSati'] = {
    active,
    phase: !active ? 'Not active' : sat.houseFromMoon === 12 ? 'Rising (12th from Moon)' : sat.houseFromMoon === 1 ? 'Peak (over the Moon)' : 'Setting (2nd from Moon)',
    detail: active ? `Sade Sati — the ~7.5-year transit of Saturn through the 12th, 1st and 2nd signs from the natal Moon — is running. Classical counsel: patience, simplicity, service; avoid major impulsive commitments during the peak.` : 'Sade Sati is not active. Saturn is not transiting the 12th, 1st or 2nd from the natal Moon.',
    peak: sat.houseFromMoon === 1,
    dates: { phaseStart, phaseEnd, nextStart },
  }
  void birthJD
  return { rows, sadeSati }
}

// ── Doshas ───────────────────────────────────────────────────────────────────
function detectDoshas(grahas: VedicGraha[], lagnaSign: number, sadeSati: DoshaReport['sadeSati']): DoshaReport {
  const byKey = new Map(grahas.map(g => [g.key, g]))
  const marsHouse = ((byKey.get('mars')!.sign - lagnaSign + 12) % 12) + 1
  const mangalHouses = [1, 2, 4, 7, 8, 12].filter(h => marsHouse === h)
  // Moon- and Venus-based Mangal dosha variants (the classical check is often
  // run from the lagna, the Moon AND Venus — report all three frames).
  const marsSign = byKey.get('mars')!.sign
  const moonFromMars = ((marsSign - byKey.get('moon')!.sign + 12) % 12) + 1
  const venusFromMars = ((marsSign - byKey.get('venus')!.sign + 12) % 12) + 1
  const moonHit = [1, 2, 4, 7, 8, 12].includes(moonFromMars)
  const venusHit = [1, 2, 4, 7, 8, 12].includes(venusFromMars)
  // Kala Sarpa: all 7 planets on one side of the Rahu–Ketu axis
  const rahuLon = byKey.get('rahu')!.lon
  const ketuLon = byKey.get('ketu')!.lon
  const seven: GrahaKey[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn']
  // side 0 = the zodiacal arc Rahu → Ketu; side 1 = the arc Ketu → Rahu.
  // BOTH hemmed arcs count: the Rahu→Ketu arc gives the classic Kala Sarpa,
  // the Ketu→Rahu arc is the same axis hemmed the other way (Kala Amrita in
  // the schools that distinguish them).
  const sideOf = (lon: number) => ((lon - rahuLon + 360) % 360) < 180 ? 0 : 1
  const sides = seven.map(k => sideOf(byKey.get(k)!.lon))
  const allOneSide = sides.every(s => s === sides[0])
  const hemmedFromKetu = allOneSide && sides[0] === 1
  const rahuHouse = ((byKey.get('rahu')!.sign - lagnaSign + 12) % 12) + 1
  const KS_NAMES = ['Anant', 'Kulik', 'Vasuki', 'Shankhapal', 'Padma', 'Mahapadma', 'Takshak', 'Karkotak', 'Shankhachud', 'Ghatak', 'Vishdhar', 'Sheshnag']
  // Kemadruma (basic detection)
  const moonSign = byKey.get('moon')!.sign
  const others: GrahaKey[] = ['mars', 'mercury', 'jupiter', 'venus', 'saturn']
  const signOf = new Map(grahas.map(g => [g.key, g.sign]))
  const none2nd12 = !others.some(k => [2, 12].includes(((signOf.get(k)! - moonSign + 12) % 12) + 1))
  // The Sun does not count as a companion for Kemadruma (mainstream rule).
  const moonAlone = !others.some(k => signOf.get(k) === moonSign)
  const kemadruma = none2nd12 && moonAlone
  const gandantaNames: string[] = []
  for (const g of grahas) {
    const junctionDist = [0, 120, 240].map(j => Math.abs(angDiff(wrap360(g.lon - j), 0))).reduce((a, b) => Math.min(a, b), 180)
    if (junctionDist <= 360 / 27 / 4) gandantaNames.push(`${GRAHA_META[g.key].sanskrit} (within one pada of a water→fire junction)`)
  }
  const combustNames = grahas.filter(g => g.combust).map(g => GRAHA_META[g.key].sanskrit)
  return {
    sadeSati,
    mangalDosha: {
      present: mangalHouses.length > 0,
      houses: mangalHouses,
      detail: mangalHouses.length ? `Mars occupies the ${mangalHouses.map(ordinal).join(', ')} house${mangalHouses.length > 1 ? 's' : ''} from the lagna — Mangal dosha (Kuja/Manglik) per the classical house list (1, 2, 4, 7, 8, 12). From the Moon, Mars is in the ${ordinal(moonFromMars)}${moonHit ? ' — also a dosha position' : ' — clear there'}; from Venus, the ${ordinal(venusFromMars)}${venusHit ? ' — also a dosha position' : ' — clear there'}. Many charts carry this; its weight depends on Mars's dignity, aspects and classical cancellation (e.g. Mars in own sign, or matching dosha in both charts).` : `Mars is not in a dosha house from the lagna — no Mangal dosha. (Moon frame: Mars in the ${ordinal(moonFromMars)}${moonHit ? ' — dosha position from the Moon' : ', clear'}; Venus frame: the ${ordinal(venusFromMars)}${venusHit ? ' — dosha position from Venus' : ', clear'}.)`,
    },
    kalaSarpa: {
      present: allOneSide,
      type: allOneSide ? KS_NAMES[rahuHouse - 1] ?? '' : '',
      detail: allOneSide
        ? `All seven grahas lie on one side of the Rahu–Ketu axis${hemmedFromKetu ? ' (hemmed from Ketu toward Rahu — the reverse arc, called Kala Amrita by the schools that distinguish it)' : ''} — Kala Sarpa yoga of the ${KS_NAMES[rahuHouse - 1] ?? ''} type (Rahu in the ${ordinal(rahuHouse)} house). Life moves in strong arcs of effort and release around the nodal axis.`
        : 'The grahas occupy both sides of the Rahu–Ketu axis — no Kala Sarpa yoga.',
    },
    kemadruma: { present: kemadruma, detail: kemadruma ? 'No planet in the 2nd/12th from the Moon and the Moon unaccompanied — Kemadruma pattern (classical cancellations apply; see the yogas panel).' : 'No Kemadruma pattern.' },
    gandanta: gandantaNames,
    combust: combustNames,
  }
}

// ── Varshaphala (annual / solar-return chart) ────────────────────────────────
function computeVarshaphala(natalSunLon: number, natalLagnaSign: number, birthJD: number, now: Date, latDeg: number, lonEast: number, ayanSys: VedicAyanamsa): VarshaLagna {
  // Most recent sidereal solar return before `now`
  const nowJD = jdFromDate(now.getTime())
  let approx = nowJD - (wrap360(eclipticPositionWithSpeed('sun', nowJD).lon - ayanamsa(nowJD, ayanSys) - natalSunLon) / 360) * VIMSHOTTARI_YEAR_DAYS
  let lo = approx - 3, hi = nowJD + 0.5
  const sunSid = (jd: number) => wrap360(eclipticPositionWithSpeed('sun', jd).lon - ayanamsa(jd, ayanSys))
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    const diff = wrap360(sunSid(mid) - natalSunLon)
    if (diff < 180) hi = mid; else lo = mid
    if (hi - lo < 1 / 86400) break
  }
  const returnJD = hi
  const T = julianCenturies(returnJD)
  const eps = trueObliquity(T)
  const lst = lstDeg(returnJD, lonEast)
  const houses = computeHouses('whole', lst, lst, latDeg, eps, true)
  const lagnaSid = wrap360(houses.asc - ayanamsa(returnJD, ayanSys))
  const lagnaSign = Math.floor(lagnaSid / 30)
  const age = (nowJD - birthJD) / VIMSHOTTARI_YEAR_DAYS
  const munthaSign = (natalLagnaSign + Math.floor(age)) % 12
  // Muntha advances continuously: the fractional year maps onto 30° of its sign.
  const munthaDeg = (age - Math.floor(age)) * 30
  const yearLord = SIGN_LORDS[munthaSign]
  const keys: GrahaKey[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu']
  const positions: VargaPosition[] = keys.map(k => {
    const raw = k === 'rahu' ? eclipticPositionWithSpeed('meanNode', returnJD) : k === 'ketu' ? (() => { const r = eclipticPositionWithSpeed('meanNode', returnJD); return { ...r, lon: wrap360(r.lon + 180) } })() : eclipticPositionWithSpeed(k as 'sun', returnJD)
    const lon = wrap360(raw.lon - ayanamsa(returnJD, ayanSys))
    return { key: k, lon, sign: Math.floor(lon / 30), degString: degStringOf(lon) }
  })
  // Tajika aspects (shad-drishti) with a 15° orb: 1,4,7,10 full; 3,5,9,11 half; 2,12 quarter
  const lagnaPos: VargaPosition = { key: 'lagna', lon: lagnaSid, sign: lagnaSign, degString: degStringOf(lagnaSid) }
  const bodies: (VargaPosition & { speed: number })[] = [
    ...positions.map(p => ({ ...p, speed: p.key === 'ketu' ? 0 : 0 })),
    { ...lagnaPos, speed: 0 },
  ]
  const tajikaAspects: VarshaLagna['tajikaAspects'] = []
  const ASPECT_KINDS: Record<number, string> = {
    0: 'conjunction (1-1)', 180: 'opposition (1-7)', 90: 'square (1-10/4)', 270: 'square (1-4/10)',
    120: 'trine (1-5)', 240: 'trine (1-9)', 60: 'sextile (1-3)', 300: 'sextile (1-11)',
    30: 'semi-sextile (1-2)', 330: 'semi-sextile (1-12)',
  }
  // Tajika aspect formation uses the classical per-planet deeptamsa orbs
  // (Neelakantha): the aspect holds while the pair is within the LARGER of
  // their two deeptamsas — Sun 15°, Moon 12°, Mars 8°, Mercury 7°, Jupiter 9°,
  // Venus 7°, Saturn 9° (lagna taken as 15°).
  const orbOf = (k: GrahaKey | 'lagna') => (k === 'lagna' ? 15 : TAJIKA_DEEPTAMSA[k])
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j]
      const sep = wrap360(b.lon - a.lon)
      for (const angle of [0, 30, 60, 90, 120, 180, 240, 270, 300, 330]) {
        const diff = Math.abs(angDiff(wrap360(sep - angle), 0))
        if (diff <= Math.max(orbOf(a.key), orbOf(b.key))) {
          const kind = ASPECT_KINDS[angle] ?? `${angle}°`
          const strength = [0, 90, 180, 270].includes(angle) ? 'full' : [60, 120, 240, 300].includes(angle) ? 'half' : 'quarter'
          tajikaAspects.push({ a: a.key, b: b.key, angle, kind: `${kind} · ${strength}`, applying: false, orb: diff })
          break
        }
      }
    }
  }
  return {
    varshaLagnaSign: lagnaSign,
    munthaSign,
    munthaDeg,
    yearLord,
    age,
    positions: [...positions, lagnaPos],
    tajikaAspects,
    note: `Annual chart (Varshaphala) cast at the most recent sidereal solar return of the Sun (age ${age.toFixed(1)}). Muntha — the progressed lagna advancing one sign (30°) per year — sits in ${RASHI_META[munthaSign].vedic} at ${Math.floor(munthaDeg)}°${String(Math.round((munthaDeg % 1) * 60)).padStart(2, '0')}′ of the year's arc, whose lord ${GRAHA_META[yearLord].sanskrit} is taken as the year lord (simplified Varshesha; the classical method weighs several candidate lords). Tajika aspects use the shad-drishti set (1/4/7/10 full; 3/5/9/11 half; 2/12 quarter) formed within the per-planet deeptāṁśa orbs of Neelakantha's Tajika — the pair stays inside the larger of its two orbs (Sun 15°, Moon 12°, Mars 8°, Mercury 7°, Jupiter 9°, Venus 7°, Saturn 9°).`,
  }
}

// ── Muhurta: next 7 days of panchanga + inauspicious windows ─────────────────
const TARA_NAMES = ['Janma', 'Sampat', 'Vipat', 'Kshema', 'Pratyari', 'Sadhaka', 'Vadha', 'Mitra', 'Ati-mitra']
const TARA_BAD = new Set([2, 4, 6])   // Vipat, Pratyari, Vadha — the three caution taras

function computeMuhurta(now: Date, latDeg: number, lonEast: number, tz: string, jdNow: number, janmaNak: number): MuhurtaDay[] {
  const out: MuhurtaDay[] = []
  const ayan0 = ayanamsa(jdNow, 'lahiri')
  void ayan0
  for (let dOff = 0; dOff < 7; dOff++) {
    const dayStart = new Date(now.getTime() + dOff * 86400000)
    const zp = zonedParts(dayStart, tz)
    const jdNoonLocal = jdFromDate(localToUTC(tz, zp.y, zp.mo, zp.d, 12, 0).getTime())
    const rs = riseSet(jdNoonLocal, latDeg, lonEast)
    const wk = zonedParts(new Date((rs.noon - 2440587.5) * 86400000), tz).weekday
    // Classical panchanga limbs are evaluated at that day's SUNRISE (the
    // vadha convention); fall back to local noon only for polar latitudes.
    const panchaJD = rs.rise ?? jdNoonLocal
    const ayan = ayanamsa(panchaJD, 'lahiri')
    const sun = eclipticPositionWithSpeed('sun', panchaJD)
    const moon = eclipticPositionWithSpeed('moon', panchaJD)
    const sunS = wrap360(sun.lon - ayan), moonS = wrap360(moon.lon - ayan)
    const elong = wrap360(moonS - sunS)
    const tIdx = Math.floor(elong / 12)
    const paksha = tIdx < 15 ? 'Shukla' : 'Krishna'
    const tName = tIdx % 15 === 14 ? (paksha === 'Shukla' ? 'Purnima' : 'Amavasya') : TITHI_NAMES[tIdx % 15]
    const nak = nakOf(moonS)
    const yogaIdx = Math.floor(wrap360(sunS + moonS) / NAK_SPAN) % 27
    const kIdx = Math.floor(elong / 6) % 60
    const karanaName = kIdx === 0 ? KARANA_FIXED[0] : kIdx >= 57 ? KARANA_FIXED[kIdx - 56] : KARANA_MOVABLE[(kIdx - 1) % 7]
    const fmt = (jd: number | null) => jd ? fmtClock(dateFromJD(jd), tz) : null
    const dayLen = rs.rise && rs.set ? rs.set - rs.rise : 0
    const window = (idx: number) => {
      if (!rs.rise || !rs.set) return null
      const s = rs.rise + (idx - 1) * dayLen / 8
      const e = rs.rise + idx * dayLen / 8
      return `${fmtClock(dateFromJD(s), tz)}–${fmtClock(dateFromJD(e), tz)}`
    }
    const abhijit = rs.rise && rs.set ? `${fmtClock(dateFromJD(rs.rise + 7 * dayLen / 15), tz)}–${fmtClock(dateFromJD(rs.rise + 8 * dayLen / 15), tz)}` : null
    // score — Rikta tithis (the 4th, 9th and 14th) carry one combined penalty;
    // bad tara (Vipat/Pratyari/Vadha from the janma nakshatra) another.
    let score = 60
    const rikta = [3, 8, 13].includes(tIdx % 15)
    if (rikta) score -= 15
    if (NITYA_YOGA_BAD.has(yogaIdx)) score -= 15
    if (karanaName === KARANA_MOVABLE[VISHTI_KARANA_INDEX]) score -= 15
    const taraIdx = ((nak.index - janmaNak + 27) % 27) % 9
    const taraBad = TARA_BAD.has(taraIdx)
    if (taraBad) score -= 10
    if (NakBad(nak.index)) score -= 5
    if (score < 0) score = 0
    const baseNote = rikta ? 'Rikta tithi (4th/9th/14th) — prefer other days for beginnings.' : NITYA_YOGA_BAD.has(yogaIdx) ? 'Inauspicious nitya yoga — avoid major launches.' : karanaName === KARANA_MOVABLE[VISHTI_KARANA_INDEX] ? 'Vishti (Bhadra) karana — classical avoid-list for new ventures.' : 'Clean panchanga day — the Abhijit muhurta is a safe universal window.'
    const taraNote = taraBad ? ` ${TARA_NAMES[taraIdx]} tara from the janma nakshatra — classical caution for ventures.` : TARA_NAMES[taraIdx] === 'Janma' ? ' Janma tara — the birth star itself runs the day.' : ` ${TARA_NAMES[taraIdx]} tara — supportive.`
    out.push({
      date: `${zp.y}-${String(zp.mo).padStart(2, '0')}-${String(zp.d).padStart(2, '0')}`,
      weekday: VARA_NAMES[wk],
      sunrise: fmt(rs.rise), sunset: fmt(rs.set),
      tithi: `${paksha} ${tName}`, nakshatra: `${NAKSHATRAS[nak.index].name} (${NAKSHATRAS[nak.index].lord ? GRAHA_META[NAKSHATRAS[nak.index].lord].sanskrit : ''})`,
      tara: TARA_NAMES[taraIdx], taraKind: taraBad ? 'bad' : TARA_NAMES[taraIdx] === 'Janma' ? 'neutral' : 'good',
      yoga: NITYA_YOGAS[yogaIdx], karana: karanaName,
      rahuKala: window(RAHU_KALA[wk]), yamaganda: window(YAMAGANDA[wk]), gulikaKala: window(GULIKA_KALA[wk]),
      abhijit, score, note: `${baseNote}${taraNote}`,
    })
  }
  function NakBad(idx: number): boolean {
    return false // nakshatra-based avoidance varies by purpose; left neutral
  }
  return out
}

// ── Prashna (horary of the moment) ───────────────────────────────────────────
export function computePrashna(jdUT: number, latDeg: number, lonEast: number, ayanSys: VedicAyanamsa): PrashnaResult {
  const T = julianCenturies(jdUT)
  const eps = trueObliquity(T)
  const lst = lstDeg(jdUT, lonEast)
  const houses = computeHouses('whole', lst, lst, latDeg, eps, true)
  const ayan = ayanamsa(jdUT, ayanSys)
  const lagnaSid = wrap360(houses.asc - ayan)
  const lagnaSign = Math.floor(lagnaSid / 30)
  const lagnaLord = SIGN_LORDS[lagnaSign]
  const keys: GrahaKey[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu']
  const signOf = new Map<GrahaKey, number>()
  const positions: VargaPosition[] = keys.map(k => {
    const raw = k === 'rahu' ? eclipticPositionWithSpeed('meanNode', jdUT) : k === 'ketu' ? (() => { const r = eclipticPositionWithSpeed('meanNode', jdUT); return { ...r, lon: wrap360(r.lon + 180) } })() : eclipticPositionWithSpeed(k as 'sun', jdUT)
    const lon = wrap360(raw.lon - ayan)
    signOf.set(k, Math.floor(lon / 30))
    return { key: k, lon, sign: Math.floor(lon / 30), degString: degStringOf(lon) }
  })
  const moonSign = signOf.get('moon')!
  const moonNak = NAKSHATRAS[nakOf(wrap360((eclipticPositionWithSpeed('moon', jdUT).lon - ayan))).index]
  const lordSign = signOf.get(lagnaLord)!
  const lordHouse = ((lordSign - lagnaSign + 12) % 12) + 1
  const moonHouse = ((moonSign - lagnaSign + 12) % 12) + 1
  const judgment: string[] = []
  const lagnaStrong = OWN_SIGNS[lagnaLord]?.includes(lordSign) || MAITRI[lagnaLord].friends.includes(SIGN_LORDS[lordSign]) || [1, 4, 7, 10].includes(lordHouse)
  const connected = lordSign === moonSign || [1, 5, 7, 9, 11].includes(((lordSign - moonSign + 12) % 12) + 1)
  judgment.push(`Prashna lagna rises in ${RASHI_META[lagnaSign].vedic}; its lord ${GRAHA_META[lagnaLord].sanskrit} occupies the ${ordinal(lordHouse)} house of the question chart ${lagnaStrong ? 'in a dignified, supported placement' : 'in a weakened placement'}.`)
  judgment.push(`The Moon — the mind of the question — is in ${RASHI_META[moonSign].vedic} (${moonNak.name} nakshatra, lord ${GRAHA_META[moonNak.lord].sanskrit}) in the ${ordinal(moonHouse)} house.`)
  judgment.push(connected ? `The lagna lord and the Moon are linked (same sign or within the classical sambandha houses 1/5/7/9/11) — the matter has a working channel.` : `The lagna lord and Moon are not in sambandha — the matter lacks a direct channel; expect delay or an indirect route.`)
  const karyasiddhi = lagnaStrong && connected ? 'favourable' : (lagnaStrong || connected) ? 'mixed' : 'unfavourable'
  judgment.push(karyasiddhi === 'favourable' ? 'Karya-siddhi test: lagna lord strong + connected to the Moon → the matter is favourably disposed.' : karyasiddhi === 'mixed' ? 'Karya-siddhi test: partially met — mixed outcome with effort required.' : 'Karya-siddhi test: both conditions fail — the classical reading is unfavourable; wait for a better moment.')
  return { jdUT, moment: dateFromJD(jdUT).toISOString(), lagnaSign, lagnaDegString: degStringOf(lagnaSid), lagnaLord, moonSign, moonNakshatra: moonNak.name, moonLord: moonNak.lord, positions, judgment, karyasiddhi }
}

// ── Remedies ─────────────────────────────────────────────────────────────────
function computeRemedies(shadbala: ShadbalaRow[], grahas: VedicGraha[], sadeSati: DoshaReport['sadeSati']): RemedyRow[] {
  const rows: RemedyRow[] = []
  const weakest = [...shadbala].filter(r => !r.strong).sort((a, b) => a.totalVirupas - b.totalVirupas).slice(0, 2)
  for (const w of weakest) {
    const g = grahas.find(x => x.key === w.key)!
    rows.push({
      graha: w.key, reason: `Shadbala ${w.totalRupas.toFixed(2)} rupas against the required ${(w.requiredVirupas / 60).toFixed(2)} — under-strength${g.dignity === 'Debilitated' ? ' and debilitated' : ''}${g.combust ? ' and combust' : ''}.`,
      ...REMEDIES[w.key],
    })
  }
  for (const g of grahas) {
    if (g.dignity === 'Debilitated' && !rows.some(r => r.graha === g.key)) {
      rows.push({ graha: g.key, reason: `Debilitated in ${RASHI_META[g.sign].vedic} — the classical first target of remedial measures.`, ...REMEDIES[g.key] })
    }
    if (g.combust && !rows.some(r => r.graha === g.key)) {
      rows.push({ graha: g.key, reason: `Combust — burned by proximity to the Sun, its significations need strengthening.`, ...REMEDIES[g.key] })
    }
  }
  if (sadeSati.active && !rows.some(r => r.graha === 'saturn')) {
    rows.push({ graha: 'saturn', reason: `Sade Sati active (${sadeSati.phase}) — Saturn remedies are classically prescribed throughout the transit.`, ...REMEDIES.saturn })
  }
  return rows.slice(0, 4)
}

// ── Krishnamurti Paddhati (KP): star & sub lords ────────────────────────────
// Each nakshatra (13°20′) divides into nine unequal sub-divisions in the
// Vimshottari proportions (years/120 × 13°20′), opening with the nakshatra's
// own lord — the KP star lord & sub lord of any sidereal longitude.
function subLordAt(lon: number): { starLord: GrahaKey; subLord: GrahaKey; nakName: string } {
  const nak = nakOf(lon)
  const starLord = NAKSHATRAS[nak.index].lord
  const within = wrap360(lon) - nak.index * NAK_SPAN
  const idx0 = VIMSHOTTARI_ORDER.indexOf(starLord)
  let cur = 0
  for (let i = 0; i < 9; i++) {
    const l = VIMSHOTTARI_ORDER[(idx0 + i) % 9]
    const w = NAK_SPAN * (VIMSHOTTARI_YEARS[l] / VIMSHOTTARI_TOTAL)
    if (within <= cur + w || i === 8) return { starLord, subLord: l, nakName: NAKSHATRAS[nak.index].name }
    cur += w
  }
  return { starLord, subLord: starLord, nakName: NAKSHATRAS[nak.index].name }
}

function computeKP(
  jdUT: number, lat: number, lonEast: number, eps: number, lst: number, knownTime: boolean,
  grahas: VedicGraha[], ayanLahiri: number,
): KPReport | null {
  if (!knownTime) return null
  const kpAyan = ayanamsa(jdUT, 'kp')
  const hp = computeHouses('placidus', lst, lst, lat, eps, true)
  const cusps: KPRow[] = hp.cusps.map((c, i) => {
    const sid = wrap360(c - kpAyan)
    const sl = subLordAt(sid)
    return { body: `Cusp ${i + 1}`, lon: sid, sign: Math.floor(sid / 30), degString: degStringOf(sid), nakshatra: sl.nakName, starLord: sl.starLord, subLord: sl.subLord }
  })
  const planets: KPRow[] = grahas.map(g => {
    const sid = wrap360(g.lon + ayanLahiri - kpAyan)   // graha lon is sidereal-Lahiri; re-side by the KP ayanamsa
    const sl = subLordAt(sid)
    return { body: GRAHA_META[g.key].sanskrit, lon: sid, sign: Math.floor(sid / 30), degString: degStringOf(sid), nakshatra: sl.nakName, starLord: sl.starLord, subLord: sl.subLord }
  })
  return {
    ayanamsaValue: kpAyan, ayanamsaString: fmtDeg(kpAyan), cusps, planets,
    note: `KP casts the cusps in the Placidus system reduced by the Krishnamurti ayanamsa (${fmtDeg(kpAyan)} here, ≈ 5′34″ less than Lahiri). Every cusp and graha carries its nakshatra (star) lord and its Vimshottari-proportioned sub-lord — the sub-lord of a cusp decides the promise of that house in KP judgement${hp.fallbackNote ? `; note: ${hp.fallbackNote}` : ''}.`,
  }
}

// ── Special lagnas (BPHS ch.26) ─────────────────────────────────────────────
function computeSpecialLagnas(
  lagnaSid: number, moonSid: number, lagnaSign: number, lagnaLordKey: GrahaKey,
  jdUT: number, riseJD: number | null, lat: number, lonEast: number,
): SpecialLagnaRow[] {
  if (riseJD === null) return []
  // hours elapsed since the sunrise that opened the Vedic day of birth; births
  // before sunrise take the PREVIOUS day's sunrise.
  let rise = riseJD
  if (jdUT < rise) rise = riseSet(jdUT - 1, lat, lonEast).rise ?? riseJD
  const elapsedHours = Math.max(0, (jdUT - rise) * 24)
  const houseOf = (sign: number) => ((sign - lagnaSign + 12) % 12) + 1
  const row = (name: string, sanskrit: string, lon: number, rule: string): SpecialLagnaRow => {
    const L = wrap360(lon)
    const sign = Math.floor(L / 30)
    return { name, sanskrit, lon: L, sign, degString: degStringOf(L), house: houseOf(sign), rule }
  }
  const moonSign = Math.floor(moonSid / 30)
  const ninthFromMoon = (moonSign + 8) % 12
  const induLord = SIGN_LORDS[ninthFromMoon]
  const induYears = VIMSHOTTARI_YEARS[induLord]
  const lagnaLordYears = VIMSHOTTARI_YEARS[lagnaLordKey]
  return [
    row('Bhava Lagna', 'Bhava Lagna', lagnaSid + elapsedHours * 15,
      'The lagna longitude plus the elapsed hours since sunrise × 15° (one bhava per two hours — the ascendant-point of wealth & body matters in Jaimini-style judgement)'),
    row('Hora Lagna', 'Hora Lagna', lagnaSid + elapsedHours * 30,
      'The lagna longitude plus the elapsed hours since sunrise × 30° (one rasi per hour) — the wealth lagna used with the Ghati lagna for financial promise'),
    row('Ghati Lagna', 'Ghati Lagna', lagnaSid + elapsedHours * 2.5 * 30,
      'The lagna longitude plus the elapsed ghatis since sunrise × 30° (one rasi per ghati of 24 min) — the power lagna: planets here, especially its lord in strength, give authority'),
    row('Indu Lagna', 'Indu Lagna', moonSid + (moonSid * induYears) / 120,
      `The Moon longitude multiplied by the Vimshottari years of the lord of the 9th from the Moon (${GRAHA_META[induLord].sanskrit}, ${induYears} years), divided by 120, added back to the Moon — the classical wealth-lagna of BPHS 26.7-8`),
    row('Shree Lagna', 'Shree Lagna', lagnaSid + (lagnaSid * lagnaLordYears) / 12,
      `The lagna longitude multiplied by the Vimshottari years of the lagna lord (${GRAHA_META[lagnaLordKey].sanskrit}, ${lagnaLordYears} years), divided by 12, added back to the lagna — BPHS 26.10-11, the lagna of prosperity`),
  ]
}

// ── Argala & viṣArgala (BPHS ch.30) ─────────────────────────────────────────
// Argala (intervention) on a bhava comes from its 2nd, 4th and 11th; the
// counter-intervention (vipreet-argala) from its 12th, 3rd and 10th. The
// stronger side prevails; occupancy by the nodes is counted but flagged.
function computeArgala(grahas: VedicGraha[], lagnaSign: number): ArgalaRow[] {
  const inSign = (sign: number) => grahas.filter(g => g.sign === ((sign % 12) + 12) % 12).map(g => g.key)
  const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`
  return Array.from({ length: 12 }, (_, i) => {
    const h = i + 1
    const argala = ([2, 4, 11] as const).map(off => ({ from: ord(((h + off - 2) % 12) + 1), grahas: inSign(lagnaSign + h - 1 + off - 1) }))
    const vipreet = ([12, 3, 10] as const).map(off => ({ from: ord(((h + off - 2) % 12) + 1), grahas: inSign(lagnaSign + h - 1 + off - 1) }))
    const nA = argala.reduce((a, b) => a + b.grahas.length, 0)
    const nV = vipreet.reduce((a, b) => a + b.grahas.length, 0)
    return { house: h, argala, vipreet, netArgala: nA >= nV }
  })
}

// ── Dinacharya: the horas & choghadiyas of today at the birthplace ──────────
const HORA_ORDER: GrahaKey[] = ['sun', 'venus', 'mercury', 'moon', 'saturn', 'jupiter', 'mars']
const CHOGHADIYA_RING = ['Udveg', 'Chal', 'Labh', 'Amrit', 'Kaal', 'Shubh', 'Rog'] as const
const CHOGHADIYA_QUALITY: Record<string, 'good' | 'neutral' | 'bad'> = { Udveg: 'bad', Chal: 'neutral', Labh: 'good', Amrit: 'good', Kaal: 'bad', Shubh: 'good', Rog: 'bad' }
// first day-choghadiya by weekday (0=Sunday): the choghadiya of the day lord —
// Sun→Udveg, Moon→Shubh, Mars→Rog, Mercury→Labh, Jupiter→Amrit, Venus→Chal, Saturn→Kaal
const CHOGHADIYA_DAY_START = [0, 5, 6, 2, 3, 1, 4]

function computeDinacharya(now: Date, lat: number, lonEast: number, tz: string): DinacharyaReport {
  const z = zonedParts(now, tz)
  const midnight = localToUTC(tz, z.y, z.mo, z.d, 0, 0)
  const jdMid = jdFromDate(midnight.getTime())
  const rs = riseSet(jdMid, lat, lonEast)
  const rsNext = riseSet(jdMid + 1, lat, lonEast)
  const wd = z.weekday
  const dayLord = VARA_LORDS[wd]
  const fmt = (jd: number | null) => (jd ? fmtClock(dateFromJD(jd), tz) : null)
  const horas: HoraSpan[] = []
  const choghadiyas: ChoghadiyaSpan[] = []
  if (rs.rise && rs.set && rsNext.rise) {
    const dayLen = rs.set - rs.rise
    const nightLen = rsNext.rise - rs.set
    const lordIdx0 = HORA_ORDER.indexOf(dayLord)
    for (let i = 0; i < 12; i++) {
      const s = rs.rise + (i * dayLen) / 12, e = rs.rise + ((i + 1) * dayLen) / 12
      horas.push({ start: fmtClock(dateFromJD(s), tz), end: fmtClock(dateFromJD(e), tz), lord: HORA_ORDER[(lordIdx0 + i) % 7], night: false })
    }
    for (let i = 0; i < 12; i++) {
      const s = rs.set + (i * nightLen) / 12, e = rs.set + ((i + 1) * nightLen) / 12
      horas.push({ start: fmtClock(dateFromJD(s), tz), end: fmtClock(dateFromJD(e), tz), lord: HORA_ORDER[(lordIdx0 + 12 + i) % 7], night: true })
    }
    for (let i = 0; i < 8; i++) {
      const s = rs.rise + (i * dayLen) / 8, e = rs.rise + ((i + 1) * dayLen) / 8
      const name = CHOGHADIYA_RING[(CHOGHADIYA_DAY_START[wd] + i) % 7]
      choghadiyas.push({ start: fmtClock(dateFromJD(s), tz), end: fmtClock(dateFromJD(e), tz), name, quality: CHOGHADIYA_QUALITY[name], night: false })
    }
    for (let i = 0; i < 8; i++) {
      const s = rs.set + (i * nightLen) / 8, e = rs.set + ((i + 1) * nightLen) / 8
      const name = CHOGHADIYA_RING[(CHOGHADIYA_DAY_START[(wd + 4) % 7] + i) % 7]
      choghadiyas.push({ start: fmtClock(dateFromJD(s), tz), end: fmtClock(dateFromJD(e), tz), name, quality: CHOGHADIYA_QUALITY[name], night: true })
    }
  }
  return {
    date: `${z.y}-${String(z.mo).padStart(2, '0')}-${String(z.d).padStart(2, '0')}`,
    sunrise: fmt(rs.rise), sunset: fmt(rs.set),
    horas, choghadiyas,
    note: `Today (${VARA_NAMES[wd]}) at the birthplace. Horas: 24 planetary hours from the ${GRAHA_META[dayLord].sanskrit}-ruled sunrise, cycling Sun→Venus→Mercury→Moon→Saturn→Jupiter→Mars. Choghadiya: eight day periods open with the day lord's choghadiya and eight night periods open with that of the fourth weekday ahead; Amrit/Shubh/Labh are auspicious, Chal neutral, Udveg/Rog/Kaal avoided for beginnings.`,
  }
}

// ── Ashtakoota Guna Milan — the classical 36-point match of two Moons ───────
const YONI_MAP: string[] = ['Horse', 'Elephant', 'Sheep', 'Serpent', 'Serpent', 'Dog', 'Cat', 'Sheep', 'Cat', 'Rat', 'Rat', 'Cow', 'Buffalo', 'Tiger', 'Buffalo', 'Tiger', 'Deer', 'Deer', 'Dog', 'Monkey', 'Mongoose', 'Monkey', 'Lion', 'Horse', 'Lion', 'Cow', 'Elephant']
// ^ index 0-26 by nakshatra: Ashwini Horse, Bharani Elephant, Krittika Sheep,
//   Rohini Serpent, Mrigashira Serpent, Ardra Dog, Punarvasu Cat, Pushya Sheep,
//   Aslesha Cat, Magha Rat, PPhalguni Rat, UPhalguni Cow, Hasta Buffalo,
//   Chitra Tiger, Swati Buffalo, Vishakha Tiger, Anuradha Deer, Jyeshtha Deer,
//   Mula Dog, PAshadha Monkey, UAshadha Mongoose, Shravana Monkey, Dhanishta
//   Lion, Shatabhisha Horse, PBhadra Lion, UBhadra Cow, Revati Elephant.
const YONI_HOSTILE: [string, string][] = [
  ['Cow', 'Tiger'], ['Elephant', 'Lion'], ['Serpent', 'Mongoose'], ['Cat', 'Rat'], ['Dog', 'Deer'], ['Horse', 'Buffalo'], ['Sheep', 'Monkey'],
]

function nadiOf(nakIdx: number): 0 | 1 | 2 {
  // Each consecutive triplet of nakshatras carries all three nadis; the run
  // alternates (Adi-Madhya-Antya, then Antya-Madhya-Adi, and so on) — the
  // standard published Ashtakoota nadi table.
  const triplet = Math.floor(nakIdx / 3)
  const pos = nakIdx % 3
  return (triplet % 2 === 0 ? pos : 2 - pos) as 0 | 1 | 2
}

function vashyaOf(sign: number, degInSign: number): 'Manava' | 'Chatushpada' | 'Jalachara' | 'Keeta' {
  switch (sign) {
    case 0: case 1: case 4: return 'Chatushpada'
    case 2: case 5: case 6: return 'Manava'
    case 3: case 11: return 'Jalachara'
    case 7: return 'Keeta'
    case 8: return degInSign < 15 ? 'Manava' : 'Chatushpada'
    case 9: return degInSign < 15 ? 'Chatushpada' : 'Jalachara'
    case 10: return degInSign < 15 ? 'Manava' : 'Chatushpada'
    default: return 'Manava'
  }
}

export function computeAshtakoota(boyMoonSid: number, girlMoonSid: number): AshtakootaReport {
  const b = nakOf(boyMoonSid), g = nakOf(girlMoonSid)
  const bSign = Math.floor(boyMoonSid / 30), gSign = Math.floor(girlMoonSid / 30)
  const rows: KootaRow[] = []
  // Varna (1) — the rasi elements cycle every three signs (fire, earth, air,
  // water, fire…), so the varna rank reads off sign % 4, not sign ÷ 3.
  const varnaRank = (sign: number) => [3, 2, 1, 4][sign % 4]   // fire Kshatriya, earth Vaishya, air Shudra, water Brahmin
  const varnaGot = varnaRank(bSign) >= varnaRank(gSign) ? 1 : 0
  const VARNA_NAME = ['Shudra', 'Vaishya', 'Kshatriya', 'Brahmin']
  rows.push({ koota: 'Varna', sanskrit: 'Varṇa', max: 1, got: varnaGot, verdict: varnaGot ? 'good' : 'bad',
    detail: `Boy's Moon in ${RASHI_META[bSign].vedic} (${VARNA_NAME[varnaRank(bSign) - 1]}), girl's in ${RASHI_META[gSign].vedic} (${VARNA_NAME[varnaRank(gSign) - 1]}) — ${varnaGot ? "the groom's varna is at or above the bride's" : 'the bride\'s varna outranks the groom\'s'} (work-orientation compatibility).` })
  // Vashya (2)
  const vb = vashyaOf(bSign, boyMoonSid % 30), vg = vashyaOf(gSign, girlMoonSid % 30)
  const VASHYA_FRIEND: [string, string][] = [['Manava', 'Chatushpada'], ['Chatushpada', 'Jalachara'], ['Chatushpada', 'Keeta'], ['Jalachara', 'Keeta']]
  const VASHYA_ENEMY: [string, string][] = [['Manava', 'Jalachara'], ['Manava', 'Keeta']]
  const vPair = (a: string, b2: string) => VASHYA_FRIEND.find(p => (p[0] === a && p[1] === b2) || (p[0] === b2 && p[1] === a)) ? 1 : VASHYA_ENEMY.find(p => (p[0] === a && p[1] === b2) || (p[0] === b2 && p[1] === a)) ? 0 : 2
  const vashyaGot = vb === vg ? 2 : vPair(vb, vg)
  rows.push({ koota: 'Vashya', sanskrit: 'Vaśya', max: 2, got: vashyaGot, verdict: vashyaGot >= 1 ? 'good' : 'bad',
    detail: `Boy's Moon vashya group ${vb}, girl's ${vg} — ${vashyaGot === 2 ? 'same group, natural mutual influence' : vashyaGot === 1 ? 'mutually friendly groups' : 'mutually opposing groups'} (capacity to influence and accommodate one another).` })
  // Tara (3)
  const taras = [b, g].map(from => {
    const to = from === b ? g : b
    const c = ((to.index - from.index + 27) % 27) + 1
    return { c, bad: [3, 5, 7].includes(((c - 1) % 9) + 1) }
  })
  const taraGot = taras.every(t => !t.bad) ? 3 : taras.some(t => !t.bad) ? 1.5 : 0
  rows.push({ koota: 'Tara', sanskrit: 'Tārā', max: 3, got: taraGot, verdict: taraGot >= 3 ? 'good' : taraGot > 0 ? 'fair' : 'bad',
    detail: `Count ${taras[0].c} from the boy's nakshatra to the girl's, ${taras[1].c} in reverse — Vipat (3), Pratyari (5) and Vadha (7) counts warn; ${taras.every(t => !t.bad) ? 'both directions clear' : taras.some(t => !t.bad) ? 'one direction clear' : 'both directions cautioned'} (destiny-compatibility of the birth stars).` })
  // Yoni (4)
  const yb = YONI_MAP[b.index], yg = YONI_MAP[g.index]
  const yoniHostile = YONI_HOSTILE.some(p => (p[0] === yb && p[1] === yg) || (p[0] === yg && p[1] === yb))
  const yoniGot = yb === yg ? 4 : yoniHostile ? 0 : 2
  rows.push({ koota: 'Yoni', sanskrit: 'Yoni', max: 4, got: yoniGot, verdict: yoniGot >= 2 ? 'good' : 'bad',
    detail: `Boy's nakshatra yoni ${yb}, girl's ${yg} — ${yb === yg ? 'same yoni, closest instinctive accord' : yoniHostile ? 'classically hostile yonis' : 'neutral-to-friendly yonis'} (physical & instinctive compatibility; scored same 4 · hostile 0 · otherwise 2 — the gradated 14×14 table's poles, since its middle gradations vary by source).` })
  // Graha Maitri (5)
  const lb = SIGN_LORDS[bSign], lg = SIGN_LORDS[gSign]
  const maitriLevel = (a: GrahaKey, b2: GrahaKey) => MAITRI[a].friends.includes(b2) ? 1 : MAITRI[a].enemies.includes(b2) ? -1 : 0
  const m1 = maitriLevel(lb, lg), m2 = maitriLevel(lg, lb)
  const maitriGot = lb === lg ? 5 : m1 === 1 && m2 === 1 ? 5 : (m1 === 1 && m2 === 0) || (m1 === 0 && m2 === 1) ? 2.5 : m1 === 0 && m2 === 0 ? 1 : 0
  rows.push({ koota: 'Graha Maitri', sanskrit: 'Graha Maitrī', max: 5, got: maitriGot, verdict: maitriGot >= 2.5 ? 'good' : maitriGot > 0 ? 'fair' : 'bad',
    detail: `Moon-sign lords ${GRAHA_META[lb].sanskrit} (boy) and ${GRAHA_META[lg].sanskrit} (girl) are ${lb === lg ? 'the same graha' : m1 === 1 && m2 === 1 ? 'mutual friends' : m1 === 0 && m2 === 0 ? 'mutually neutral' : maitriGot === 2.5 ? 'friend–neutral across the pair' : 'mutual enemies'} (mental harmony, psychological rapport).` })
  // Rashi (7)
  const rashiGot = bSign === gSign ? 7 : m1 === 1 && m2 === 1 ? 7 : m1 === -1 || m2 === -1 ? 0 : 5
  rows.push({ koota: 'Rashi', sanskrit: 'Rāśi', max: 7, got: rashiGot, verdict: rashiGot >= 5 ? 'good' : rashiGot > 0 ? 'fair' : 'bad',
    detail: `Boy's Moon ${RASHI_META[bSign].vedic}, girl's ${RASHI_META[gSign].vedic} — ${bSign === gSign ? 'same rasi' : rashiGot === 7 ? 'lords are mutual friends' : rashiGot === 5 ? 'lords neutral (mainstream table grades this 5 of 7)' : 'lords inimical'} (instinctive sameness of outlook; mainstream 7/7/5/0 convention disclosed).` })
  // Gana (6)
  const gb = NAKSHATRAS[b.index].gana, gg = NAKSHATRAS[g.index].gana
  const ganaGot = gb === gg ? 6 : (gb === 'deva' && gg === 'manushya') || (gb === 'manushya' && gg === 'deva') ? 6 : 0
  rows.push({ koota: 'Gana', sanskrit: 'Gaṇa', max: 6, got: ganaGot, verdict: ganaGot >= 6 ? 'good' : 'bad',
    detail: `Boy's nakshatra gana ${gb}, girl's ${gg} — ${ganaGot === 6 ? (gb === gg ? 'same temperament class' : 'deva–manushya, classically harmonious') : 'a rakshasa-temperament mismatch'} (temperament: deva / manushya / rakshasa).` })
  // Nadi (8)
  const nb = nadiOf(b.index), ng = nadiOf(g.index)
  const nadiGot = nb === ng ? 0 : 8
  rows.push({ koota: 'Nadi', sanskrit: 'Nāḍi', max: 8, got: nadiGot, verdict: nadiGot ? 'good' : 'bad',
    detail: `Boy's nadi ${['Adi', 'Madhya', 'Antya'][nb]}, girl's ${['Adi', 'Madhya', 'Antya'][ng]} — ${nb === ng ? 'SAME nadi: the classical Nadi dosha, the heaviest single defect (8 of 8 withheld)' : 'different nadis, full 8 points'} (physiological & progeny compatibility).` })
  const total = rows.reduce((a, r) => a + r.got, 0)
  const hasNadiDosha = nb === ng
  const verdict = total >= 33 ? 'Excellent match — the pair runs at the top of the classical scale.'
    : total >= 25 ? 'Very good match — comfortably above the classical bar.'
    : total >= 18 ? 'Matchable — at or above the classical 18-point minimum; weigh the flagged kootas.'
    : 'Below the classical 18-point minimum — tradition advises caution or remedial measures before match.'
  return {
    boyNakshatra: NAKSHATRAS[b.index].name, boyPada: b.pada,
    girlNakshatra: NAKSHATRAS[g.index].name, girlPada: g.pada,
    boyMoonSign: RASHI_META[bSign].vedic, girlMoonSign: RASHI_META[gSign].vedic,
    rows, total: Math.round(total * 10) / 10, max: 36, hasNadiDosha,
    verdict,
    note: 'Ashtakoota scores the two Moons across the eight kootas (36 points; 18 is the classical minimum). Engine conventions disclosed on each row where the classical sources vary: Yoni uses the same/hostile/other 3-tier reading, Vashya the mainstream group matrix, Rashi/Maitri the mainstream software tables; Tara counts both directions. Gana, Nadi and Varna follow the standard published tables (nadi triplets run Adi-Madhya-Antya, alternating direction each triplet).',
  }
}

// ── Graha dṛṣṭi machinery (BPHS ch.26) ──────────────────────────────────────
// Whole-sign aspects: every graha fully aspects the 7th from itself; Mars adds
// the 4th & 8th, Jupiter the 5th & 9th, Saturn the 3rd & 10th. Aspect values
// in virupas per the classical dṛg-bala table (1/4=15, 1/2=30, 3/4=45, full=60).
const ASPECT_OFFSETS: Record<string, number[]> = {
  sun: [7], moon: [7], mercury: [7], venus: [7],
  mars: [4, 7, 8], jupiter: [5, 7, 9], saturn: [3, 7, 10],
  rahu: [5, 7, 9], ketu: [5, 7, 9],
}
const ASPECT_VIRUPAS: Record<string, Record<number, number>> = {
  sun: { 7: 60 }, moon: { 7: 60 }, mercury: { 7: 60 }, venus: { 7: 60 },
  mars: { 4: 45, 7: 60, 8: 30 }, jupiter: { 5: 30, 7: 60, 9: 45 },
  saturn: { 3: 15, 7: 60, 10: 45 },
  rahu: { 5: 30, 7: 60, 9: 45 }, ketu: { 5: 30, 7: 60, 9: 45 },
}
const ASPECT_LABEL: Record<string, Record<number, string>> = {
  sun: { 7: 'Full' }, moon: { 7: 'Full' }, mercury: { 7: 'Full' }, venus: { 7: 'Full' },
  mars: { 4: '3/4', 7: 'Full', 8: '1/2' }, jupiter: { 5: '1/2', 7: 'Full', 9: '3/4' },
  saturn: { 3: '1/4', 7: 'Full', 10: '3/4' },
  rahu: { 5: '1/2', 7: 'Full', 9: '3/4' }, ketu: { 5: '1/2', 7: 'Full', 9: '3/4' },
}
const KIND_LABEL: Record<string, string> = {
  sun: '7th only', moon: '7th only', mercury: '7th only', venus: '7th only',
  mars: 'special 4-7-8', jupiter: 'special 5-7-9', saturn: 'special 3-7-10',
  rahu: 'nodes: 5-7-9 school', ketu: 'nodes: 5-7-9 school',
}

/** Virupa value of the aspect graha `a` (in sign aSign) throws on target sign, or null. */
function aspectOnSign(a: GrahaKey, aSign: number, targetSign: number): number | null {
  for (const off of ASPECT_OFFSETS[a] ?? [7]) {
    if ((aSign + off - 1) % 12 === targetSign) return ASPECT_VIRUPAS[a]?.[off] ?? 60
  }
  return null
}

// Classical benefic / malefic sets (BPHS ch.27 drig-bala usage: Sun, Mars,
// Saturn malefic; Jupiter, Venus, Mercury benefic; the Moon benefic when
// waxing — elongation 12°→168° past the Sun).
const MALEFIC_KEYS: GrahaKey[] = ['sun', 'mars', 'saturn']
const isMalefic = (g: GrahaKey, elong: number) =>
  MALEFIC_KEYS.includes(g) || g === 'rahu' || g === 'ketu'
    ? true
    : g === 'moon' ? !(elong > 12 && elong < 168) : g === 'mercury' ? false : false
const isBenefic = (g: GrahaKey, elong: number) => g === 'jupiter' || g === 'venus' || (g === 'mercury') || (g === 'moon' && elong > 12 && elong < 168)

// ── Tribhāgī daśā: the Vimshottari 120-year wheel run at ⅓ speed (40 years) ──
function computeTribhagi(moonLon: number, birthJD: number, now: Date): TribhagiReport {
  const nak = nakOf(moonLon)
  const lord = NAKSHATRAS[nak.index].lord
  const startIdx = VIMSHOTTARI_ORDER.indexOf(lord)
  const YEAR = VIMSHOTTARI_YEAR_DAYS
  const nowJD = jdFromDate(now.getTime())
  const firstLord = VIMSHOTTARI_ORDER[startIdx]
  const firstYears = VIMSHOTTARI_YEARS[firstLord] / 3      // ⅓ of the Vimshottari length
  const elapsed = firstYears * nak.frac
  const balance = firstYears - elapsed
  const mahas: TribhagiMaha[] = []
  const pushMaha = (lordK: GrahaKey, sJD: number, eJD: number) => {
    mahas.push({
      lord: lordK, startJD: sJD, endJD: eJD,
      start: dateFromJD(sJD), end: dateFromJD(eJD),
      current: nowJD >= sJD && nowJD < eJD,
      antars: vimshottariChildren(lordK, sJD, eJD, nowJD),
    })
  }
  const firstStart = birthJD - elapsed * YEAR
  const firstEnd = firstStart + firstYears * YEAR
  pushMaha(firstLord, firstStart, firstEnd)
  let cursorJD = firstEnd
  // The 40-year wheel repeats for life — keep generating full cycles until the
  // present moment is comfortably covered (older charts viewed today need
  // several cycles; each cycle ≈ 40 tribhāgī years).
  let cycle = 0
  while (cursorJD < nowJD + 5 * YEAR && cycle < 8) {
    for (let i = 1; i <= 9 && cursorJD < nowJD + 5 * YEAR; i++) {
      const l = VIMSHOTTARI_ORDER[(startIdx + i) % 9]
      const end = cursorJD + (VIMSHOTTARI_YEARS[l] / 3) * YEAR
      pushMaha(l, cursorJD, end)
      cursorJD = end
    }
    cycle++
  }
  const currentMaha = mahas.find(m => m.current) ?? null
  const currentAntar = currentMaha?.antars.find(a => a.current) ?? null
  return {
    birthNakshatra: NAKSHATRAS[nak.index].name,
    nakshatraLord: lord,
    balanceAtBirth: Math.round(balance * 100) / 100,
    mahas, currentMaha, currentAntar,
    note: `Tribhāgī daśā: the same Vimshottari lords and nakshatra anchor, but every period runs at ⅓ length — a 40-year wheel that repeats for life (the whole Vimshottari cycle completes thrice across the normal 120 years, and the wheel keeps turning beyond it). Balance of ${GRAHA_META[firstLord].sanskrit} at birth ${balance.toFixed(2)} tribhāgī years. Antardaśās follow the same nine-fold BPHS recursion. Shown from the true start of the first mahādaśā through the present; the row marked "now" is the mahādaśā running today.`,
  }
}

// ── Vimshopaka bala (BPHS ch.7.17-27) ────────────────────────────────────────
// Shadvarga scheme: Rasi 6, Hora 2, Drekkana 4, Navamsa 5, Dwadasamsa 2,
// Trimsamsa 1 (=20). Shodasavarga scheme: Rasi 3½, Hora 1, Drekkana 1,
// Chaturthamsa ½, Saptamsa ½, Navamsa 3, Dasamsa ½, Dwadasamsa ½, Shodasamsa ½,
// Vimshamsa ½, Chaturvimshamsa ½, Bhamsa ½, Trimsamsa 1, Khavedamsa ½,
// Akshavedamsa ½, Shashtiamsa 4 (=20). Dignity scales each varga (Varga
// Visva): own/exalted 20, great friend 18, friend 15, neutral 10, enemy 7,
// great enemy / debilitated 5 — points = weight × visva ÷ 20.
const VIMSHOPAKA_SHADVARGA: { d: number; w: number }[] = [
  { d: 1, w: 6 }, { d: 2, w: 2 }, { d: 3, w: 4 }, { d: 9, w: 5 }, { d: 12, w: 2 }, { d: 30, w: 1 },
]
const VIMSHOPAKA_SHODASA: { d: number; w: number }[] = [
  { d: 1, w: 3.5 }, { d: 2, w: 1 }, { d: 3, w: 1 }, { d: 4, w: 0.5 }, { d: 7, w: 0.5 }, { d: 9, w: 3 },
  { d: 10, w: 0.5 }, { d: 12, w: 0.5 }, { d: 16, w: 0.5 }, { d: 20, w: 0.5 }, { d: 24, w: 0.5 },
  { d: 27, w: 0.5 }, { d: 30, w: 1 }, { d: 40, w: 0.5 }, { d: 45, w: 0.5 }, { d: 60, w: 4 },
]
function vimshopakaViswa(dignity: string): number {
  switch (dignity) {
    case 'Exalted': case 'Moolatrikona': case 'Own': return 20
    case 'Great friend': return 18
    case 'Friend': return 15
    case 'Neutral': return 10
    case 'Enemy': return 7
    default: return 5            // Great enemy / Debilitated
  }
}
function vimshopakaVerdict(total: number): string {
  if (total < 5) return 'below 5 — incapable of auspicious results (BPHS 7.27)'
  if (total < 10) return '5–10 — yields some good effects'
  if (total < 15) return '10–15 — mediocre effects'
  return 'above 15 — wholly favourable effects'
}
function computeVimshopaka(sids: Record<GrahaKey, number>, signs: Record<GrahaKey, number>): VimshopakaReport {
  const rows: VimshopakaRow[] = []
  for (const k of ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'] as GrahaKey[]) {
    const build = (scheme: { d: number; w: number }[]) => {
      const detail: VimshopakaVargaDetail[] = []
      let total = 0
      for (const { d, w } of scheme) {
        const vs = vargaSign(sids[k], d)
        const dignity = dignityInVarga(k, vs, signs as Record<string, number>)
        const pts = (w * vimshopakaViswa(dignity)) / 20
        total += pts
        detail.push({ d, name: VARGA_DEFS.find(v => v.d === d)?.name ?? `D-${d}`, sign: vs, signName: RASHI_META[vs].vedic, dignity, points: Math.round(pts * 100) / 100, max: w })
      }
      return { detail, total: Math.round(total * 100) / 100 }
    }
    const shad = build(VIMSHOPAKA_SHADVARGA)
    const shodasa = build(VIMSHOPAKA_SHODASA)
    rows.push({ graha: k, shadvarga: shad.total, shodasavarga: shodasa.total, shadvargaDetail: shad.detail, verdict: vimshopakaVerdict(shad.total) })
  }
  return {
    rows,
    note: 'Vimshopaka bala (BPHS ch.7.17-27): a 20-point dignity score across the divisional charts. The shadvarga scheme weighs Rasi 6 · Hora 2 · Drekkana 4 · Navamsa 5 · Dwadasamsa 2 · Trimsamsa 1; the shodasavarga scheme weighs all sixteen divisions (Shashtiamsa 4, Rasi 3½, Navamsa 3 …). Each varga contributes weight × Varga-Visva ÷ 20, where the Visva is 20 in own/exalted vargas, 18 great friend, 15 friend, 10 neutral, 7 enemy, 5 great enemy/debilitated.',
  }
}

// ── Bhava bala (BPHS ch.27.26-31) ────────────────────────────────────────────
// Base: take the bhava-madhya (equal-house cusp = asc + 30°×n); deduct the
// descendant / nadir / ascendant / meridian according to the sign of the
// madhya; if the balance exceeds 6 signs take it from 12; ÷3 = virupas. Then
// ± a quarter per benefic/malefic whole-sign aspect, add Jupiter/Mercury
// aspect values, add the lord's shadbala, apply the occupation and
// rising-sign specials.
const SEERSHODAYA = (sign: number, half: 'first' | 'second') =>
  [2, 4, 5, 6, 10].includes(sign) || (sign === 8 && half === 'first')
const PRISHTODAYA = (sign: number, half: 'first' | 'second') =>
  [0, 1, 3, 9, 11].includes(sign) || (sign === 8 && half === 'second')

function computeBhavaBala(
  ascLon: number, mcLon: number, lagnaSign: number,
  grahas: VedicGraha[], signs: Record<GrahaKey, number>, elong: number,
  shadbala: ShadbalaRow[], dayKind: 'day' | 'night' | 'twilight', knownTime: boolean,
): BhavaBalaRow[] {
  const dsc = wrap360(ascLon + 180)
  const ic = wrap360(mcLon + 180)
  const rows: BhavaBalaRow[] = []
  for (let n = 1; n <= 12; n++) {
    const madhya = wrap360(ascLon + (n - 1) * 30)
    const mSign = Math.floor(madhya / 30)
    const half = madhya % 30 >= 15 ? 'second' : 'first'
    // the reference point per BPHS 27.26 (madhya-sign dependent)
    let ref: number
    if ([5, 2, 6, 10].includes(mSign) || (mSign === 8 && half === 'first')) ref = dsc
    else if ([0, 1, 4].includes(mSign) || (mSign === 9 && half === 'first') || (mSign === 8 && half === 'second')) ref = ic
    else if (mSign === 3 || mSign === 7) ref = ascLon
    else ref = mcLon                      // Capricorn 2nd half, Pisces
    let diff = wrap360(madhya - ref)
    if (diff > 180) diff = 360 - diff
    let base = diff / 3
    const bhavaSign = (lagnaSign + n - 1) % 12
    // aspects on the bhava's whole sign
    let aspectAdj = 0
    for (const g of grahas) {
      if (g.key === 'rahu' || g.key === 'ketu') continue
      const v = aspectOnSign(g.key, g.sign, bhavaSign)
      if (v == null) continue
      if (isBenefic(g.key, elong)) base += base * 0.25
      else if (isMalefic(g.key, elong)) base -= base * 0.25
      if (g.key === 'jupiter' || g.key === 'mercury') aspectAdj += v
    }
    // specials: occupation and the rising-sign bonus
    let special = 0
    for (const g of grahas) {
      if (g.sign !== bhavaSign) continue
      if (g.key === 'jupiter' || g.key === 'mercury') special += 15
      if (g.key === 'saturn' || g.key === 'mars' || g.key === 'sun') special -= 15
    }
    if (knownTime) {
      if (SEERSHODAYA(bhavaSign, half as 'first' | 'second') && dayKind === 'day') special += 15
      else if (PRISHTODAYA(bhavaSign, half as 'first' | 'second') && dayKind === 'night') special += 15
      else if (bhavaSign === 7 && dayKind === 'twilight') special += 15   // ubhayodaya Scorpio
    }
    const lord = SIGN_LORDS[bhavaSign]
    const lordBala = shadbala.find(s => s.key === lord)?.totalVirupas ?? 0
    rows.push({
      house: n, sign: bhavaSign, signName: RASHI_META[bhavaSign].vedic, lord,
      base: Math.round(base * 100) / 100, aspectAdj: Math.round(aspectAdj * 100) / 100,
      lordBala: Math.round(lordBala * 100) / 100, special,
      total: Math.round((base + aspectAdj + special + lordBala) * 100) / 100,
    })
  }
  return rows
}

// ── Graha dṛṣṭi table (whole-sign, BPHS ch.26) ───────────────────────────────
function computeDrishti(grahas: VedicGraha[], lagnaSign: number): DrishtiRow[] {
  return grahas.map(g => {
    const conjunct = grahas.filter(o => o.key !== g.key && o.sign === g.sign).map(o => o.key)
    const targets: DrishtiTarget[] = (ASPECT_OFFSETS[g.key] ?? [7]).map(off => {
      const sign = (g.sign + off) % 12
      const house = ((sign - lagnaSign + 12) % 12) + 1
      return {
        house, sign, signName: RASHI_META[sign].vedic,
        value: ASPECT_LABEL[g.key]?.[off] ?? 'Full',
        occupants: grahas.filter(o => o.sign === sign).map(o => o.key),
      }
    })
    return { graha: g.key, conjunct, targets, kind: KIND_LABEL[g.key] ?? '7th only' }
  })
}

// ── Maraka planets (BPHS ch.44) ──────────────────────────────────────────────
function computeMarakas(
  grahas: VedicGraha[], lagnaSign: number, signs: Record<GrahaKey, number>, elong: number,
  vim: VimshottariReport, gulikaLon: number | null,
): MarakaReport {
  const secondSign = (lagnaSign + 1) % 12
  const seventhSign = (lagnaSign + 6) % 12
  const secondLord = SIGN_LORDS[secondSign]
  const seventhLord = SIGN_LORDS[seventhSign]
  const marakas: { graha: GrahaKey; why: string }[] = []
  const seen = new Set<GrahaKey>()
  const push = (g: GrahaKey, why: string) => { if (!seen.has(g)) { seen.add(g); marakas.push({ graha: g, why }) } }
  push(secondLord, 'lord of the 2nd — the stronger maraka house (BPHS 44.3)')
  push(seventhLord, 'lord of the 7th (BPHS 44.3)')
  for (const g of grahas) {
    if (g.sign === secondSign && isMalefic(g.key, elong)) push(g.key, 'malefic occupying the 2nd (BPHS 44.3)')
    if (g.sign === seventhSign && isMalefic(g.key, elong)) push(g.key, 'malefic occupying the 7th (BPHS 44.3)')
    if ((g.sign === signs[secondLord] || g.sign === signs[seventhLord]) && isMalefic(g.key, elong) && g.key !== secondLord && g.key !== seventhLord)
      push(g.key, 'malefic accompanying a 2nd/7th lord (BPHS 44.3)')
  }
  const eighthLord = SIGN_LORDS[(lagnaSign + 7) % 12]
  const sixthLord = SIGN_LORDS[(lagnaSign + 5) % 12]
  push(eighthLord, '8th lord — death may descend in his daśā (BPHS 44.7)')
  push(sixthLord, '6th lord — death may come in his daśā (BPHS 44.21)')
  for (const g of grahas) {
    if ((g.key === 'rahu' || g.key === 'ketu') && [1, 7, 8, 12].includes(g.house))
      push(g.key, `node in the ${['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th', '11th', '12th'][g.house - 1]} house acquires killing power (BPHS 44.22)`)
  }
  const currentMaha = vim.currentMaha
  const currentAntar = vim.currentAntar
  const mahaMaraka = currentMaha && seen.has(currentMaha.lord)
  const antarMaraka = currentAntar && seen.has(currentAntar.lord)
  const currentDashaRisk = mahaMaraka && antarMaraka
    ? `Both the running mahādaśā (${GRAHA_META[currentMaha!.lord].sanskrit}) and antardaśā (${GRAHA_META[currentAntar!.lord].sanskrit}) belong to classical marakas.`
    : mahaMaraka ? `The running mahādaśā lord ${GRAHA_META[currentMaha!.lord].sanskrit} is a classical maraka.`
    : antarMaraka ? `The running antardaśā lord ${GRAHA_META[currentAntar!.lord].sanskrit} is a classical maraka.`
    : null
  // 3rd-house death circumstances (BPHS 44.25-32)
  const thirdSign = (lagnaSign + 2) % 12
  const in3 = grahas.filter(g => g.sign === thirdSign)
  const aspect3 = grahas.filter(g => g.sign !== thirdSign && aspectOnSign(g.key, g.sign, thirdSign) != null)
  const bits: string[] = []
  const has = (k: GrahaKey, list: VedicGraha[]) => list.some(g => g.key === k)
  if (has('sun', in3)) bits.push('the Sun — through a king / legal punishment')
  if (has('moon', in3)) bits.push('the Moon — through consumption (tuberculosis)')
  if (has('mars', in3)) bits.push('Mars — through wounds, weapons, fire or thirst')
  if (has('saturn', in3) && has('rahu', [...in3, ...aspect3])) bits.push('Saturn with Rahu (occupying or aspecting) — poison, water or fire, falls, confinement')
  if (has('moon', in3) && gulikaLon != null && Math.floor(wrap360(gulikaLon) / 30) === thirdSign) bits.push('the Moon with Gulika on the 3rd — insects or leprosy')
  if (has('mercury', [...in3, ...aspect3])) bits.push('Mercury (occupying or aspecting) — following fever')
  if (has('jupiter', [...in3, ...aspect3])) bits.push('Jupiter (occupying or aspecting) — through swellings or tumours')
  if (has('venus', [...in3, ...aspect3])) bits.push('Venus (occupying or aspecting) — through urinary diseases')
  const placeNote = in3.some(g => isBenefic(g.key, elong)) ? ' a benefic occupies the 3rd — death in an auspicious place'
    : in3.some(g => isMalefic(g.key, elong)) ? ' a malefic occupies the 3rd — death in a sinful place'
    : ''
  const thirdHouseIndication = in3.length === 0 && aspect3.length === 0
    ? `The 3rd house (${RASHI_META[thirdSign].vedic}) is empty and un-aspected — BPHS ch.44 gives no specific circumstance.`
    : `Classical indications for the end (BPHS 44.25-32, 3rd house ${RASHI_META[thirdSign].vedic}): ${[...bits, placeNote].filter(Boolean).join('; ')}.`
  return {
    secondLord, seventhLord, marakas, currentDashaRisk, thirdHouseIndication,
    note: 'Maraka doctrine (BPHS ch.44): the 2nd and 7th are the death-dealing houses; their lords, malefics in them, malefics with their lords, the 8th and 6th lords, and nodes in the 1st/7th/8th/12th acquire maraka power whose mahādaśās/antardaśās can coincide with death or grave difficulty. This is classical doctrine for study — the engine does NOT predict death, and a maraka daśā regularly brings only illness, loss or transformation.',
  }
}

// ── Graha maitri matrix (five-level panchadha maitri) ────────────────────────
function computeMaitri(signs: Record<GrahaKey, number>): MaitriRow[] {
  const SEVEN: GrahaKey[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn']
  return SEVEN.map(g => ({
    graha: g,
    relations: SEVEN.filter(o => o !== g).map(o => ({ other: o, relation: combinedRelation(g, o, signs as Record<string, number>) })),
  }))
}

// ── Katapayadi anka of the native's first syllable (Sayanadi chesta seed) ────
function katapayadiAnka(name: string): number {
  const n = (name || '').trim().toLowerCase()
  if (!n) return 0
  // ordered digraphs first, then single letters — the common Latin rendering
  // of the Katapayadi vargas; vowels and unmapped letters contribute 0.
  const table: [string, number][] = [
    ['kha', 2], ['gha', 4], ['nga', 5], ['nga', 5], ['chha', 7], ['jha', 9], ['nya', 0],
    ['dha', 9], ['kha', 2], ['tha', 7], ['pha', 2], ['bha', 4], ['sha', 5], ['sh', 5],
    ['ka', 1], ['ga', 3], ['gh', 4], ['ng', 5], ['cha', 6], ['chh', 7], ['ch', 6],
    ['ja', 8], ['jh', 9], ['ta', 6], ['tha', 7], ['da', 8], ['dh', 9], ['na', 0],
    ['ta', 1], ['th', 7], ['da', 3], ['dh', 4], ['na', 5], ['pa', 1], ['pha', 2],
    ['ba', 3], ['bha', 4], ['ma', 5], ['ya', 1], ['ra', 2], ['la', 3], ['va', 4],
    ['sha', 5], ['sa', 7], ['ha', 8],
    ['k', 1], ['g', 3], ['ch', 6], ['j', 8], ['t', 6], ['d', 8], ['n', 0],
    ['p', 1], ['b', 3], ['m', 5], ['y', 1], ['r', 2], ['l', 3], ['v', 4],
    ['s', 7], ['h', 8],
  ]
  for (const [letters, val] of table) {
    if (n.startsWith(letters)) return val
  }
  return 0    // vowel-initial or unmapped first letter
}

// ── Sayanadi avastha (BPHS ch.45.30-39) ──────────────────────────────────────
const SAYANADI_STATES = ['Sayana (lying down)', 'Upavesana (sitting)', 'Netrapani (eyes & hands)', 'Prakasana (shining)', 'Gamana (going)', 'Agamana (coming)', 'Sabha (assembly)', 'Agama (approach)', 'Bhojana (eating)', 'Nrityalipsa (longing to dance)', 'Kautuka (eager/curious)', 'Nidra (sleeping)']
const SAYANADI_NUM: Record<GrahaKey, number> = { sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 5, venus: 6, saturn: 7, rahu: 8, ketu: 9 }
const CHESTA_ADDITAMENT: Record<GrahaKey, number> = { sun: 5, moon: 2, mars: 2, mercury: 3, jupiter: 5, venus: 3, saturn: 3, rahu: 4, ketu: 4 }

// Per-planet Sayanadi birth effects, condensed from BPHS 45.40-146 (Santhanam).
const SAYANADI_EFFECTS: Record<GrahaKey, string[]> = {
  sun: [
    'digestive deficiency, many diseases, stoutness of legs, bilious vitiation, heart strokes',
    'poverty, carries loads, litigation, hard-heartedness, loss in undertakings',
    'always happy, wise, helpful to others, prowess and wealth, royal favours',
    'liberal disposition, plenty of wealth, eloquent in assembly, meritorious and strong',
    'life in foreign places, misery, indolence, bereft of intelligence and wealth, short temper',
    'interest in others’ wives, skill in evil deeds, dirtiness, tale-bearing',
    'helps others, wealth and gems, virtuous, lands, new houses and robes, affectionate to friends',
    'distress from enemies, fickleness of mind, emaciation, intoxicated with pride',
    'joint pains, loss of money through others’ women, headaches, untruthfulness, bad ways',
    'honoured by the learned, scholarship, knowledge of poetry, adored by kings',
    'always happy, spiritual knowledge, sacrificial rites, moves amid kings, charming',
    'drowsy eyes, life in distant places, harm to wife, financial destruction',
  ],
  moon: [
    'honour, sluggishness, sexual lust, financial destruction',
    'troubled by diseases, dull wit, negligible wealth, hard-hearted, unworthy acts',
    'great long-lasting diseases, garrulousness, wickedness, bad deeds',
    'world-fame, virtues exposed through royal patronage, surrounded by retinue, shrine visits',
    'waning: sin, cruelty, afflicted sight; waxing: distress due to fear',
    'honour, foot diseases, secret sinful acts, poverty, devoid of intelligence and happiness',
    'eminent among men, honoured by kings of kings, beauty, skill in pleasures, virtue',
    'no distinct effect is stated for the Moon in this avastha in BPHS 45.52-63',
    'waxing: honour, conveyances, attendants, status, wife and daughters; waning: the effects fail',
    'strong Moon: knowledge of songs, a critic of beauty; dark Moon: sinful',
    'kingship, lordship of wealth, skill in pleasures',
    'waxing with Jupiter: eminence; otherwise loss of wealth through females',
  ],
  mars: [
    'troubled by wounds, itch and ulcer',
    'strength, sin, untruthfulness, eminence, wealth, bereft of virtues',
    'in the ascendant: penury; in other houses: rulership of a city',
    'shines with virtues, honoured by the king; in the 5th: loss of children and wife; with Rahu: a severe fall',
    'constant roaming, fear of ulcers, misunderstandings with females, financial decline',
    'virtue, precious gems, majestic gait, destroys enemies, removes his people’s miseries',
    'exalted: masterful in war, righteous, wealthy; in the 5th/9th: bereft of learning; in the 12th: childless; elsewhere: scholar of the royal court, wealthy, charitable',
    'devoid of virtues, diseases, ear-afflictions and gout, timidity, evil company',
    'with strength: sweet food; without strength: base acts and dishonour',
    'wealth through the king, fullness of gold, diamonds and corals',
    'curious disposition, friends and sons; if exalted also: honoured by the king',
    'short temper, devoid of intelligence and wealth, wickedness, disease',
  ],
  mercury: [
    'in the ascendant: lameness, reddish eyes; elsewhere: licentious pleasures, wickedness',
    'in the ascendant: the seven virtues; with malefics: penury; with benefics: financial happiness',
    'devoid of learning, wisdom and satisfaction yet honourable; in the 5th: bereft of wife/son happiness, gains through royal patronage',
    'charitable, merciful, ocean-crossing learning, great discrimination, destroys evil people',
    'visits the courts of kings; Lakshmi dwells in his abode',
    'the same effects as Gamanavastha (BPHS 45.84)',
    'exalted: affluence equal to Kubera, king or minister, devotion to Vishnu and Siva, final emancipation',
    'serves base men and gains thereby, two sons and a fame-bringing daughter',
    'financial loss through litigation, thinning through royal wrath, fickleness, bereft of felicity',
    'honour, conveyances, corals, sons, friends, scholarship; in a malefic sign: addiction to prostitutes',
    'in the ascendant: skill in music; in the 7th/8th: courtesans; in the 9th: merit and a heavenly end',
    'poor sleep, neck and joint ailments, no coborn, litigation with his own men, loss of wealth and honour',
  ],
  jupiter: [
    'strength, whispering speech, tawny complexion, prominent cheeks, fear from enemies',
    'garrulity, great pride, trouble from king and enemies, ulcers on feet, shanks, face and hands',
    'affliction by disease, poverty, fondness for music and dance, libidinousness',
    'virtue, happiness, splendour, holy visits; if exalted: greatness among men equal to Kubera',
    'adventurous spirit, happiness through friends, scholarship, manifold wealth, Vedic learning',
    'a serving force, excellent women, and Lakshmi never leave his abode',
    'godlike speech, superior corals and rubies, elephants, horses, chariots, supreme learning',
    'conveyances, honours, retinue, children, wife, friends, learning; kingly, noble, virtuous',
    'excellent food always, horses, elephants and chariots; Lakshmi never leaves his house',
    'royal honours, wealth, knowledge of dharma and tantra, supreme among the learned, a great grammarian',
    'curiosity, great riches, shining like the Sun, kindness, honoured by kings, scholar of the royal court',
    'foolish undertakings, irredeemable penury, devoid of righteous acts',
  ],
  venus: [
    'dental disease, short temper, poverty, courtesans, licentiousness',
    'a multitude of nine gems and gold ornaments, constant happiness, destroys enemies, kingly honours',
    'in the 1st/7th/10th: loss of wealth through sight afflictions; in other houses: large houses',
    'in own, exaltation or friendly sign: sports like a lofty elephant, kingly, skilled in poetry and music',
    'the mother is not long-lived, separation from his own people, fear from enemies',
    'abundant wealth, visits to superior shrines, enthusiasm, diseases of hand and foot',
    'eminence in the king’s court, virtue, Kubera-like wealth, charity, horsemanship',
    'no advent of wealth, enemy troubles, separation from children and relatives, diseases, lack of marital pleasure',
    'distress of hunger, disease and enemy-fear; in Virgo: very rich, honoured by scholars',
    'skill in literature, intelligence, plays musical instruments, merit, affluence',
    'equality with Indra, greatness in assembly, learning, Lakshmi ever dwelling in his abode',
    'serves others, blames others, heroic, garrulous, wanders the earth',
  ],
  saturn: [
    'troubled by hunger and thirst, boyhood diseases, wealth in later life',
    'greatly troubled by enemies, dangers, ulcers over the body, self-respect, punished by the king',
    'a charming female, wealth, royal favour, knowledge of many arts, eloquence',
    'great virtue, wealth, intelligence, sportiveness, mercy, devotion to Siva',
    'great riches, sons, seizure of enemy lands, scholar at the royal court',
    'foolish like a donkey, bereft of wife and children’s happiness, pitiable roaming without patronage',
    'surprising possessions of precious stones and gold, great judicial knowledge, extreme brilliance',
    'diseases, no skill in winning royal patronage',
    'enjoys tastes of food, weak-sighted, fickle-minded through delusion',
    'righteousness, extreme opulence, kingly honours, bravery, heroism in war',
    'lands and wealth, happiness, pleasures through charming females, learning in poetry and arts',
    'riches, charming virtues, valour, destruction of fierce enemies, skill in pleasures',
  ],
  rahu: [
    'miseries galore; in Taurus, Gemini, Virgo or Aries: wealth and grains',
    'distress from ulcers, royal association, high honour, ever devoid of financial happiness',
    'eye diseases, fear from the wicked, snakes and thieves, financial decline',
    'high position, auspicious acts, financial elevation, virtue, chief in the king’s court, prosperity abroad',
    'numerous children, scholarship, wealth, charity, honour from the king',
    'constant mental distress, fear from enemies and litigation, bereft of his own, financial destruction',
    'no distinct effect is stated for Rahu in this avastha in BPHS 45.123-134',
    'no distinct effect is stated for Rahu in this avastha in BPHS 45.123-134',
    'distress without food, dull wit, lack of boldness, bereft of conjugal and progenic happiness',
    'a great unsubduing disease, afflicted eyes, fear from enemies, financial and righteous decline',
    'devoid of position, interest in others’ females, steals others’ wealth',
    'a repository of virtues, wife and children, boldness, pride, great affluence',
  ],
  ketu: [
    'in Aries, Taurus, Gemini or Virgo: plenty of wealth; in other signs: increased diseases',
    'ulcers, fear from enemies, windy diseases, snakes and thieves',
    'eye diseases, fear from the wicked, snakes, enemies and the royal family',
    'wealth, righteousness, life in foreign places, enthusiasm, service to the king',
    'many sons, abundant wealth, scholarship, virtue, charity, excellence among men',
    'many diseases, loss of wealth, hurting others with teeth, tale-bearing, blaming others',
    'no distinct effect is stated for Ketu in this avastha in BPHS 45.135-146',
    'notorious sin, litigation with relatives, wickedness, trouble from diseases and enemies',
    'constant distress of hunger, penury and disease, roaming all over the earth',
    'distress through disease, a floral mark on the eye, impertinence, wicked plans',
    'seeking dancing women, positional displacement, evil paths, roaming',
    'wealth and corns, virtue, sportive pastimes',
  ],
}

// ── Lajjitadi avastha (BPHS ch.45.11-18) ─────────────────────────────────────
const LAJJITADI_EFFECTS: Record<string, string> = {
  'Lajjita (ashamed)': 'aversion to God, loss of intelligence, loss of child, evil speeches, listlessness in good things',
  'Garvita (proud)': 'happiness through new houses and gardens, regalhood, skill in arts, constant financial gains, business growth',
  'Kshudita (starved)': 'downfall through grief and passion, grief over relatives, physical decline, enemy trouble, financial distress',
  'Trushita (thirsty)': 'diseases through females, wicked deeds, wealth lost through his own men, physical weakness, decline in honour',
  'Mudita (delighted)': 'residences, clothes, ornaments, happiness from lands, wife and relatives, royal palaces, destroys enemies, wisdom',
  'Kshobhita (agitated)': 'acute penury, evil disposition, miseries, financial debacles, distress to the feet, obstructed income',
}

// ── The five avastha families of BPHS ch.45 for the whole chart ──────────────
function computeAvasthas(
  grahas: VedicGraha[], signs: Record<GrahaKey, number>, elong: number,
  birthNakIdx: number, ghatis: number, lagnaAnchorSign: number, anka: number,
): AvasthaReport {
  const rows: AvasthaDetail[] = []
  const notes: string[] = []
  for (const g of grahas) {
    const BALADI_EFFECT = ['quarter results', 'half results', 'full results', 'negligible results', 'no results']
    const baladiEffect = BALADI_EFFECT[['Bala', 'Kumara', 'Yuva', 'Vriddha', 'Mrita'].findIndex(b => g.avastha.baladi.startsWith(b))]
    // Jagradadi per BPHS 45.5-6 (dignity-based, not degree bands)
    const jagradadi = ['Exalted', 'Own', 'Moolatrikona'].includes(g.dignity) ? 'Jagrat (awake)'
      : ['Great friend', 'Friend', 'Neutral'].includes(g.dignity) ? 'Svapna (dreaming)'
      : 'Sushupti (sleeping)'
    const jagradadiEffect = jagradadi.startsWith('Jagrat') ? 'full results' : jagradadi.startsWith('Svapna') ? 'medium results' : 'nil results'
    // Deeptadi per BPHS 45.7-10 (the eight named states)
    const conjunctMalefic = grahas.some(o => o.key !== g.key && o.sign === g.sign && isMalefic(o.key, elong))
    const conjunctBenefic = grahas.some(o => o.key !== g.key && o.sign === g.sign && isBenefic(o.key, elong))
    const aspectedBy = (pred: (a: GrahaKey) => boolean) =>
      grahas.some(o => o.key !== g.key && o.key !== 'rahu' && o.key !== 'ketu' && pred(o.key) && aspectOnSign(o.key, o.sign, g.sign) != null)
    let deeptadi: string, deeptadiReason: string
    if (g.combust) { deeptadi = 'Kopa (enraged)'; deeptadiReason = 'eclipsed by the Sun (BPHS 45.10)' }
    else if (conjunctMalefic) { deeptadi = 'Vikala (distressed)'; deeptadiReason = 'conjoined a malefic (BPHS 45.9)' }
    else if (g.dignity === 'Exalted') { deeptadi = 'Deepta (blazing)'; deeptadiReason = 'in exaltation (BPHS 45.8)' }
    else if (g.dignity === 'Own' || g.dignity === 'Moolatrikona') { deeptadi = 'Swastha (at ease in one’s own)'; deeptadiReason = 'in own / moolatrikona sign (BPHS 45.8)' }
    else if (g.dignity === 'Great friend') { deeptadi = 'Pramudita (rejoicing)'; deeptadiReason = 'in a great friend’s sign (BPHS 45.8)' }
    else if (g.dignity === 'Friend') { deeptadi = 'Santa (peaceful)'; deeptadiReason = 'in a friendly sign (BPHS 45.9)' }
    else if (g.dignity === 'Neutral') { deeptadi = 'Deena (lowly)'; deeptadiReason = 'in a neutral sign (BPHS 45.9)' }
    else { deeptadi = 'Khala (wicked)'; deeptadiReason = 'in an enemy’s sign (BPHS 45.9)' }
    // Lajjitadi per BPHS 45.11-18 (first matching state in the classical order)
    const conj = grahas.filter(o => o.key !== g.key && o.sign === g.sign)
    const enemyRelation = (o: GrahaKey) => ['Enemy', 'Great enemy'].includes(combinedRelation(g.key, o, signs as Record<string, number>))
    const beneficAspects = aspectedBy(a => isBenefic(a, elong))
    const maleficAspects = aspectedBy(a => isMalefic(a, elong))
    const enemyAspects = aspectedBy(a => enemyRelation(a))
    const enemySign = ['Enemy', 'Great enemy'].includes(g.dignity)
    let lajjitadi = '—', lajjitadiEffect = 'no lajjitadi state applies'
    if (g.house === 5 && conj.some(o => ['rahu', 'ketu', 'sun', 'saturn', 'mars'].includes(o.key))) {
      lajjitadi = 'Lajjita (ashamed)'; lajjitadiEffect = LAJJITADI_EFFECTS[lajjitadi]
    } else if (g.dignity === 'Exalted' || g.dignity === 'Moolatrikona') {
      lajjitadi = 'Garvita (proud)'; lajjitadiEffect = LAJJITADI_EFFECTS[lajjitadi]
    } else if (enemySign || conj.some(o => enemyRelation(o.key)) || enemyAspects || conj.some(o => o.key === 'saturn')) {
      lajjitadi = 'Kshudita (starved)'; lajjitadiEffect = LAJJITADI_EFFECTS[lajjitadi]
    } else if ([3, 7, 11].includes(g.sign) && maleficAspects && !beneficAspects) {
      lajjitadi = 'Trushita (thirsty)'; lajjitadiEffect = LAJJITADI_EFFECTS[lajjitadi]
    } else if (['Friend', 'Great friend'].includes(g.dignity) || conjunctBenefic || beneficAspects || conj.some(o => o.key === 'jupiter')) {
      lajjitadi = 'Mudita (delighted)'; lajjitadiEffect = LAJJITADI_EFFECTS[lajjitadi]
    } else if ((conj.some(o => o.key === 'sun') && (conj.some(o => isMalefic(o.key, elong)) || maleficAspects)) || enemyAspects) {
      lajjitadi = 'Kshobhita (agitated)'; lajjitadiEffect = LAJJITADI_EFFECTS[lajjitadi]
    }
    // Sayanadi per BPHS 45.30-37
    const nakNum = g.nakshatra + 1
    const navamsaNum = Math.floor((g.degInSign / 30) * 9) + 1
    const total = nakNum * SAYANADI_NUM[g.key] * navamsaNum + (birthNakIdx + 1) + ghatis + (lagnaAnchorSign + 1)
    const sIdx = total % 12
    const sayanadi = SAYANADI_STATES[sIdx]
    // chesta sub-state (BPHS 45.37-39)
    const x = (sIdx + 1) * (sIdx + 1) + anka
    const y = (x % 12) + CHESTA_ADDITAMENT[g.key]
    const z = y % 3
    const chesta = z === 1 ? 'Drishti (medium results)' : z === 2 ? 'Chestha (full results)' : 'Vicheshta (negligible results)'
    const sayanadiEffect = SAYANADI_EFFECTS[g.key][sIdx]
    rows.push({
      graha: g.key, baladi: g.avastha.baladi, baladiEffect,
      jagradadi, jagradadiEffect, deeptadi, deeptadiReason,
      lajjitadi, lajjitadiEffect, sayanadi, sayanadiEffect, chesta,
    })
  }
  return { rows, nameAnka: anka, notes }
}

// ── Main entry ───────────────────────────────────────────────────────────────
const cache = new Map<string, VedicChart>()

export function computeVedicChart(input: ChartInput, ayanSys: VedicAyanamsa = 'lahiri'): VedicChart {
  const nowBucket = Math.floor(Date.now() / 60000)
  const key = `${input.name}|${input.date}|${input.time}|${input.tz}|${input.lat}|${input.lon}|${input.houseSystem}|${ayanSys}|${input.knownTime}|${nowBucket}`
  const hit = cache.get(key)
  if (hit) return hit
  const chart = computeVedicUncached(input, ayanSys, new Date())
  if (cache.size > 6) cache.clear()
  cache.set(key, chart)
  return chart
}

function computeVedicUncached(input: ChartInput, ayanSys: VedicAyanamsa, now: Date): VedicChart {
  const notes: string[] = []
  // Tolerate legacy/partially rehydrated persisted inputs — degrade to a
  // sensible default instant instead of crashing the whole tab.
  const dateSafe = typeof input.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : '2000-01-01'
  const timeSafe = typeof input.time === 'string' && /^\d{1,2}:\d{2}/.test(input.time) ? input.time : '12:00'
  const [y, mo, d] = dateSafe.split('-').map(Number)
  const [hh, mm] = timeSafe.split(':').map(Number)
  const jdUT = jdFromDate(localToUTC(input.tz, y, mo, d, hh || 0, mm || 0).getTime())
  const ayanVal = ayanamsa(jdUT, ayanSys)
  const T = julianCenturies(jdUT)
  const eps = trueObliquity(T)
  const lst = lstDeg(jdUT, input.lon)
  const houses = computeHouses('whole', lst, lst, input.lat, eps, input.knownTime)
  const knownTime = input.knownTime && Number.isFinite(houses.asc)

  const ayanSysName = AYANAMSA_META[ayanSys].name
  notes.push(`Sidereal zodiac: ${ayanSysName}; ayanamsa ${fmtDeg(ayanVal)} at this birth moment. Whole-sign (rāśi) houses; Rahu = mean node, Ketu = Rahu + 180°. Daśā years of 365.25 days (the classical sāvana year used by mainstream Jyotisha software).`)
  const rawKeys: (GrahaKey)[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn']
  const positions: Record<string, BodyPosition> = {}
  for (const k of rawKeys) {
    const p = eclipticPositionWithSpeed(k as 'sun', jdUT)
    positions[k] = { key: k as 'sun', lon: p.lon, lat: p.lat, speed: p.speed, retro: p.speed < 0, signIndex: 0, degInSign: 0, degString: '', house: 0 }
  }
  const rahuP = eclipticPositionWithSpeed('meanNode', jdUT)
  positions.rahu = { key: 'rahu' as BodyPosition['key'], lon: rahuP.lon, lat: 0, speed: rahuP.speed, retro: true, signIndex: 0, degInSign: 0, degString: '', house: 0 }
  positions.ketu = { key: 'ketu' as BodyPosition['key'], lon: wrap360(rahuP.lon + 180), lat: 0, speed: rahuP.speed, retro: true, signIndex: 0, degInSign: 0, degString: '', house: 0 }

  // sidereal positions of the nine grahas
  const signs: Record<GrahaKey, number> = {} as Record<GrahaKey, number>
  const sids: Record<GrahaKey, number> = {} as Record<GrahaKey, number>
  const speeds: Record<GrahaKey, number> = {} as Record<GrahaKey, number>
  for (const k of ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'] as GrahaKey[]) {
    sids[k] = wrap360(positions[k].lon - ayanVal)
    signs[k] = Math.floor(sids[k] / 30)
    speeds[k] = positions[k].speed
  }
  const lagnaSid = knownTime ? wrap360(houses.asc - ayanVal) : sids.moon
  const lagnaSign = Math.floor(lagnaSid / 30)
  if (!knownTime) notes.push('Birth time unknown — the lagna is approximated by Chandra lagna (the Moon’s sign) for all house work; cast the chart with a birth time for the true lagna.')
  const houseOfSign = (sign: number) => ((sign - lagnaSign + 12) % 12) + 1
  const occupied = new Set<number>(Object.values(signs))
  const grahas: VedicGraha[] = []
  for (const k of ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'] as GrahaKey[]) {
    const lon = sids[k]
    const degInSign = lon % 30
    const nak = nakOf(lon)
    const dignity = dignityIn(k, signs[k], degInSign, Object.fromEntries(Object.entries(signs).map(([kk, v]) => [kk, v])))
    const orb = k === 'moon' ? COMBUST_ORB.moon! : COMBUST_ORB[k]
    const retroOrb = k === 'mercury' && speeds.mercury < 0 ? COMBUST_ORB_RETRO.mercury! : k === 'venus' && speeds.venus < 0 ? COMBUST_ORB_RETRO.venus! : undefined
    const combust = k !== 'sun' && k !== 'rahu' && k !== 'ketu' && Math.abs(angDiff(wrap360(lon - sids.sun), 0)) < (retroOrb ?? orb ?? 99)
    // Gandanta: within one pada (3°20′) of the Pisces→Aries, Cancer→Leo, Scorpio→Sag junctions
    const junctionDist = [0, 120, 240].map(j => Math.abs(angDiff(wrap360(lon - j), 0))).reduce((a, b) => Math.min(a, b), 180)
    const gandanta = junctionDist <= PADA_SPAN
    const deg = degInSign
    const oddSign = signs[k] % 2 === 0
    const baladiIdx = oddSign
      ? deg < 6 ? 0 : deg < 12 ? 1 : deg < 18 ? 2 : deg < 24 ? 3 : 4
      : deg < 6 ? 4 : deg < 12 ? 3 : deg < 18 ? 2 : deg < 24 ? 1 : 0
    const BALADI = ['Bala (infant)', 'Kumara (youth)', 'Yuva (adult)', 'Vriddha (old)', 'Mrita (dead)']
    // The remaining avastha families (jagradadi / deeptadi / lajjitadi /
    // sayanadi + chesta) need the whole chart — filled in by computeAvasthas()
    // below per BPHS ch.45.
    grahas.push({
      key: k, name: GRAHA_META[k].name, sanskrit: GRAHA_META[k].sanskrit, glyph: GRAHA_META[k].glyph, color: GRAHA_META[k].color,
      lon, speed: speeds[k], retro: k === 'rahu' || k === 'ketu' ? true : speeds[k] < 0,
      sign: signs[k], degInSign, degString: degStringOf(lon),
      nakshatra: nak.index, nakshatraName: NAKSHATRAS[nak.index].name, nakshatraLord: NAKSHATRAS[nak.index].lord, pada: nak.pada,
      dignity, combust, gandanta, house: houseOfSign(signs[k]),
      avastha: { baladi: BALADI[baladiIdx], deeptadi: '—', jagradadi: '—', lajjitadi: '—', sayanadi: '—', chesta: '—' },
    })
  }
  const lagnaNak = nakOf(lagnaSid)
  const moonSign = signs.moon

  // panchanga
  const elong = wrap360(sids.moon - sids.sun)
  const tIdx = Math.floor(elong / 12)
  const paksha: 'Shukla' | 'Krishna' = tIdx < 15 ? 'Shukla' : 'Krishna'
  const tName = tIdx % 15 === 14 ? (paksha === 'Shukla' ? 'Purnima' : 'Amavasya') : TITHI_NAMES[tIdx % 15]
  const yogaIdx = Math.floor(wrap360(sids.sun + sids.moon) / NAK_SPAN) % 27
  const kIdx = Math.floor(elong / 6) % 60
  const karanaName = kIdx === 0 ? KARANA_FIXED[0] : kIdx >= 57 ? KARANA_FIXED[kIdx - 56] : KARANA_MOVABLE[(kIdx - 1) % 7]
  const rs = riseSet(jdUT, input.lat, input.lon)
  // Vara: weekday of the sunrise that opened the current Vedic day
  const zpt = zonedParts(new Date((jdUT - 2440587.5) * 86400000), input.tz)
  let weekday = zpt.weekday
  if (rs.rise && jdUT < rs.rise) weekday = (weekday + 6) % 7
  const moonNak = nakOf(sids.moon)
  const panchanga: PanchangaInfo = {
    tithiIndex: tIdx, tithiName: tName, paksha, tithiPct: ((elong % 12) / 12) * 100,
    vara: { name: VARA_NAMES[weekday], lord: VARA_LORDS[weekday] },
    nakshatraIndex: moonNak.index, nakshatraName: NAKSHATRAS[moonNak.index].name,
    nakshatraPada: moonNak.pada, nakshatraLord: NAKSHATRAS[moonNak.index].lord,
    yogaIndex: yogaIdx, yogaName: NITYA_YOGAS[yogaIdx], yogaAuspicious: !NITYA_YOGA_BAD.has(yogaIdx),
    karanaIndex: kIdx, karanaName,
    sunriseJD: rs.rise, sunsetJD: rs.set,
    sunriseClock: rs.rise ? fmtClock(dateFromJD(rs.rise), input.tz) : null,
    sunsetClock: rs.set ? fmtClock(dateFromJD(rs.set), input.tz) : null,
    moonSunElong: elong,
    note: `Tithi ${paksha} ${tName} · Vara ${VARA_NAMES[weekday]} (lord ${GRAHA_META[VARA_LORDS[weekday]].sanskrit}) · Nakshatra ${NAKSHATRAS[moonNak.index].name} pada ${moonNak.pada} · Yoga ${NITYA_YOGAS[yogaIdx]}${NITYA_YOGA_BAD.has(yogaIdx) ? ' (inauspicious)' : ''} · Karana ${karanaName}. Sunrise ${rs.rise ? fmtClock(dateFromJD(rs.rise), input.tz) : '—'} / sunset ${rs.set ? fmtClock(dateFromJD(rs.set), input.tz) : '—'} local.`,
  }

  const vimshottari = computeVimshottari(sids.moon, jdUT, now)
  // Aṣṭottarī — needs the Rahu sign, the lagna and its lord, the paksha and
  // day/night (the two classical applicability conditions)
  const lagnaLordKey = SIGN_LORDS[lagnaSign]
  const isDayBirth = rs.rise && rs.set ? jdUT >= rs.rise && jdUT < rs.set : true
  const ashtottari = computeAshtottari(
    sids.moon, jdUT, now, signs.rahu, lagnaSign, signs[lagnaLordKey], paksha, isDayBirth,
  )
  // Tajika sahams need the true lagna — suppressed when the birth time is unknown
  const sahams = knownTime ? computeSahams(grahas, lagnaSid, isDayBirth, houseOfSign) : []
  if (!knownTime) notes.push('Sahams are Lagna-based; without a birth time they are suppressed.')
  const vargas: VargaChart[] = VARGA_D_LIST.map(dn => {
    const def = VARGA_DEFS.find(v => v.d === dn)!
    const positionsV: VargaPosition[] = []
    const lagnaV = vargaSign(lagnaSid, dn)
    positionsV.push({ key: 'lagna', lon: lagnaV * 30 + ((lagnaSid % 30) * dn) % 30, sign: lagnaV, degString: `${degStringOf(((lagnaSid % 30) * dn) % 30)} ${RASHI_META[lagnaV].vedic}` })
    for (const k of ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'] as GrahaKey[]) {
      const vs = vargaSign(sids[k], dn)
      positionsV.push({ key: k, lon: vs * 30 + ((sids[k] % 30) * dn) % 30, sign: vs, degString: `${degStringOf(((sids[k] % 30) * dn) % 30)} ${RASHI_META[vs].vedic}` })
    }
    return { d: dn, name: def.name, purpose: def.purpose, positions: positionsV }
  })

  const ashtakavarga = computeAshtakavarga(signs, lagnaSign, occupied)

  const eclipticLats: Record<string, number> = {}
  for (const k of ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'] as GrahaKey[]) eclipticLats[k] = positions[k].lat

  const shadbala = computeShadbala(
    grahas, lagnaSign, lagnaSid, houses.mc, houses.asc, elong, rs.rise, rs.set, jdUT,
    ayanVal, input.tz, y, mo, knownTime, true, weekday, eclipticLats,
  )

  const yogas = detectYogas(grahas, lagnaSign, moonSign, lagnaSid)

  const jaimini = computeJaimini(grahas, lagnaSign, jdUT, now)
  const yogini = computeYogini(sids.moon, jdUT, now)

  const gulika = gulikaMandiLon(jdUT, input.lat, input.lon, input.tz, weekday, rs.rise, rs.set, eps, 'gulika')
  const mandi = gulikaMandiLon(jdUT, input.lat, input.lon, input.tz, weekday, rs.rise, rs.set, eps, 'mandi')
  const upagrahas = computeUpagrahas(sids.sun, () => null, jdUT, weekday, true)
  if (gulika) {
    const L = wrap360(gulika - ayanVal)
    upagrahas.push({ name: 'Gulika', lon: L, sign: Math.floor(L / 30), degString: degStringOf(L), house: houseOfSign(Math.floor(L / 30)), formula: 'Rising degree at the START of Saturn’s 1/8 day/night portion (day portions from the day lord, night portions from the 5th lord from the day lord)' })
  }
  if (mandi) {
    const L = wrap360(mandi - ayanVal)
    upagrahas.push({ name: 'Mandi', lon: L, sign: Math.floor(L / 30), degString: degStringOf(L), house: houseOfSign(Math.floor(L / 30)), formula: 'Rising degree at the MIDDLE of Saturn’s 1/8 day/night portion — the second classical convention for the Saturn sub-planet' })
  }
  for (const u of upagrahas) if (u.house === 0) u.house = houseOfSign(u.sign)

  const gochara = computeGochara(moonSign, lagnaSign, now, ayanSys, jdUT)
  // Gochara bindus: the SAV strength of the sign each transiting graha sits in
  // now (the classical 28+ rule) PLUS that graha's own BAV bindus in the
  // transited sign (the classical per-planet rule: 4+ of a planet's own bindus
  // supports its transit) and the kaksha (eighth-part of the sign, 3°45′) the
  // graha currently occupies, in the order Saturn, Jupiter, Mars, Sun, Venus,
  // Mercury, Moon, Lagna (BPHS ch.69 kaksha order).
  const transitLonNow: Record<string, number> = {}
  const KAKSHA_LORDS = ['saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'moon', 'lagna']
  for (const k of ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'] as GrahaKey[]) {
    transitLonNow[k] = wrap360(eclipticPositionWithSpeed(k as 'sun', jdFromDate(now.getTime())).lon - ayanVal)
  }
  ashtakavarga.transitBindus = gochara.rows
    .filter(r => r.graha !== 'rahu' && r.graha !== 'ketu')
    .map(r => {
      const bavRow = ashtakavarga.bav.find(b => b.planet === r.graha)
      const bavB = bavRow ? bavRow.bindus[r.transitSign] : undefined
      const kakshaIdx = Math.min(7, Math.floor((transitLonNow[r.graha] % 30) / 3.75))
      return {
        sign: r.transitSign,
        sav: ashtakavarga.sav[r.transitSign],
        graha: r.graha,
        binduSign: r.transitSign,
        benefic: ashtakavarga.sav[r.transitSign] >= 28,
        bav: bavB,
        kaksha: KAKSHA_LORDS[kakshaIdx],
      }
    })
  const doshas = detectDoshas(grahas, lagnaSign, gochara.sadeSati)
  const varshaphala = computeVarshaphala(sids.sun, lagnaSign, jdUT, now, input.lat, input.lon, ayanSys)
  const muhurta = computeMuhurta(now, input.lat, input.lon, input.tz, jdFromDate(now.getTime()), moonNak.index)
  const remedies = computeRemedies(shadbala, grahas, gochara.sadeSati)
  // Krishnamurti Paddhati — Placidus cusps reduced by the KP ayanamsa, with
  // star & sub lords; suppressed when the birth time is unknown.
  const kp = computeKP(jdUT, input.lat, input.lon, eps, lst, knownTime, grahas, ayanVal)
  if (!kp) notes.push('KP cusps need a birth time; the KP block is suppressed.')
  // Special lagnas of BPHS ch.26 — anchored to the sunrise of the birth day.
  const specialLagnas = knownTime
    ? computeSpecialLagnas(lagnaSid, sids.moon, lagnaSign, SIGN_LORDS[lagnaSign], jdUT, rs.rise, input.lat, input.lon)
    : []
  const argala = computeArgala(grahas, lagnaSign)
  const dinacharya = computeDinacharya(now, input.lat, input.lon, input.tz)

  // ── Avasthās (BPHS ch.45): the five classical families ─────────────────────
  // Ghatis elapsed from sunrise (1 ghati = 24 min): BPHS feeds this into the
  // Sayanadi sum. Births before sunrise are anchored to the previous sunrise
  // (≈ +60 ghatis); unknown times use the noon default of 15 ghatis.
  const avasthaNotes: string[] = []
  let ghatis = 15
  if (knownTime && rs.rise) {
    ghatis = Math.floor((jdUT - rs.rise) * 60)
    if (ghatis < 0) ghatis += 60   // born before sunrise — previous sunrise anchor
    avasthaNotes.push(`${ghatis} whole ghati${ghatis === 1 ? '' : 's'} elapsed from sunrise at birth (Sayana-ādi seed; rounded down to the classical whole-ghati count).`)
  } else {
    avasthaNotes.push('Birth time unknown — the ghati seed defaults to 15 (noon); Sayanadi avasthas are approximate.')
  }
  const lagnaAnchorSign = knownTime ? lagnaSign : moonSign
  if (!knownTime) avasthaNotes.push('Lagna seed uses Chandra lagna (Moon’s sign) while the birth time is unknown.')
  const anka = katapayadiAnka(input.name)
  avasthaNotes.push(`Katapayadi anka of the native’s name “${input.name || '—'}” = ${anka} (first-syllable seed of the chesta sub-state; Latin transliteration is inherently approximate).`)
  const avasthas = computeAvasthas(grahas, signs, elong, moonNak.index, ghatis, lagnaAnchorSign, anka)
  // write the short names back onto the graha cards
  for (const row of avasthas.rows) {
    const g = grahas.find(x => x.key === row.graha)
    if (g) {
      g.avastha.deeptadi = row.deeptadi
      g.avastha.jagradadi = row.jagradadi
      g.avastha.lajjitadi = row.lajjitadi
      g.avastha.sayanadi = row.sayanadi
      g.avastha.chesta = row.chesta
    }
  }

  // ── Vimshopaka bala (BPHS ch.7) ──────────────────────────────────────────────
  const vimshopaka = computeVimshopaka(sids, signs)

  // ── Bhava bala (BPHS ch.27.26-31) ────────────────────────────────────────────
  const mcSid = wrap360(houses.mc - ayanVal)
  const dayKind: 'day' | 'night' | 'twilight' = knownTime && rs.rise && rs.set
    ? Math.abs(jdUT - rs.rise) < 1 / 60 || Math.abs(rs.set - jdUT) < 1 / 60 ? 'twilight'
      : jdUT >= rs.rise && jdUT < rs.set ? 'day' : 'night'
    : 'day'
  const bhavaBala = computeBhavaBala(lagnaSid, mcSid, lagnaSign, grahas, signs, elong, shadbala, dayKind, knownTime)
  if (!knownTime) notes.push('Bhava bala is cast on the Chandra-lagna madhyas and without the rising-sign specials while the birth time is unknown.')

  // ── Graha dṛṣṭi (BPHS ch.26), Tribhāgī daśā, marakas (ch.44), maitri ───────
  const drishti = computeDrishti(grahas, lagnaSign)
  const tribhagi = computeTribhagi(sids.moon, jdUT, now)
  const gulikaRow = upagrahas.find(u => u.name === 'Gulika')
  const marakas = computeMarakas(grahas, lagnaSign, signs, elong, vimshottari, gulikaRow ? gulikaRow.lon : null)
  const maitri = computeMaitri(signs)

  if (!knownTime) notes.push('Angles, Gulika and the annual chart need a birth time; without it they are suppressed or Moon-anchored.')

  const houseSigns = Array.from({ length: 12 }, (_, i) => (lagnaSign + i) % 12)
  return {
    input, jdUT, ayanamsaSystem: ayanSys, ayanamsaValue: ayanVal,
    ayanamsaString: fmtDeg(ayanVal),
    knownTime, grahas, lagna: {
      sign: lagnaSign, degInSign: lagnaSid % 30, degString: degStringOf(lagnaSid),
      nakshatra: NAKSHATRAS[lagnaNak.index].name, nakshatraPada: lagnaNak.pada, nakshatraLord: NAKSHATRAS[lagnaNak.index].lord,
    },
    lagnaLord: SIGN_LORDS[lagnaSign],
    houseSigns, panchanga, vimshottari, ashtottari, sahams, vargas, ashtakavarga, shadbala, yogas, jaimini, yogini,
    upagrahas, gochara: gochara.rows, doshas, varshaphala, muhurta, remedies,
    kp, specialLagnas, argala, dinacharya,
    avasthas: { ...avasthas, notes: avasthaNotes },
    vimshopaka, bhavaBala, drishti, tribhagi, marakas, maitri,
    notes,
  }
}
