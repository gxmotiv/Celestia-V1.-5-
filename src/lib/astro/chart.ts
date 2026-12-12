// ── Chart computation: the complete natal engine ─────────────────────────────

import type {
  ChartInput, ChartData, BodyPosition, AnglePosition, AspectHit, PatternHit,
  Balance, DignityRow, AlmutenResult, ArabicPart, DecanDuad, StarContact,
  MidpointHit, MidpointTreeHit, AntisciaHit, DraconicHit, Profection, PlanetKey, AngleKey, AspectKey, Sect, HouseSystem,
} from './types'
import { PLANET_ORDER, PLANET_META, ASPECTS, SIGNS, SIGN_RULER_T, MODERN_RULER, EXALTATION, TRIPLICITY, TERMS_EGYPTIAN, FACES } from './constants'
import { localToUTC, jdFromDate, julianCenturies, trueObliquity, gastDeg, lstDeg, wrap360, angDiff, fmtDeg } from './time'
import { eclipticPositionWithSpeed } from './bodies'
import { computeHouses, houseOf } from './houses'
import { starsAtDate } from './fixedstars'
import { sabianLabel } from './sabian'
import {
  computeDeclinations, computeConditions, computeReceptions, computeDispositorTree,
  planetaryDayHour, computeLunarPhase, zodiacalReleasingFrom, prenatalEclipses,
  computeStarParans, computeBradyParans, computeCriticalDegrees, computeAriesPoint,
} from './advanced'

const ASPECT_POINTS: PlanetKey[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'chiron', 'pholus', 'nessus', 'lilith', 'trueNode', 'eris', 'sedna']
const NATAL_ORBS: Partial<Record<AspectKey, number>> = {
  conjunction: 8, opposition: 8, trine: 7, square: 7, sextile: 5,
  quincunx: 3, semisextile: 2.5, semisquare: 2.5, sesquiquadrate: 2.5, quintile: 2, biquintile: 2,
  novile: 1.5, septile: 1.5, quindecile: 1.5,
}

interface NamedLon { key: PlanetKey | AngleKey; lon: number; speed: number }

function computeChartUncached(input: ChartInput): ChartData {
  const errors: string[] = []
  const [y, mo, d] = input.date.split('-').map(Number)
  const [h, mi, sec] = (input.knownTime ? input.time : '12:00').split(':').map(Number)
  const utc = localToUTC(input.tz, y, mo, d, h || 0, mi || 0, sec || 0)
  const jdUT = jdFromDate(utc.getTime())
  const T = julianCenturies(jdUT)
  const eps = trueObliquity(T)
  const lst = lstDeg(jdUT, input.lon)

  // Resolve 'auto' house system: the system chooses the most reliable method
  // for the birth latitude (Placidus for temperate latitudes, Whole Sign in
  // polar regions where quadrant cusps break down). computeHouses additionally
  // falls back to Porphyry if the requested system is undefined at this latitude.
  const absLat = Math.abs(input.lat)
  const resolvedSystem: HouseSystem =
    input.houseSystem === 'auto'
      ? (absLat >= 66 ? 'whole' : absLat >= 58 ? 'porphyry' : 'placidus')
      : input.houseSystem
  const houses = computeHouses(resolvedSystem, lst, lst, input.lat, eps, input.knownTime)
  if (input.houseSystem === 'auto') {
    const label = resolvedSystem === 'placidus' ? 'Placidus' : resolvedSystem === 'whole' ? 'Whole Sign' : 'Porphyry'
    const autoNote = `House system auto-selected: ${label} (best method for latitude ${input.lat.toFixed(1)}°).`
    houses.fallbackNote = houses.fallbackNote ? `${autoNote} ${houses.fallbackNote}` : autoNote
  }
  // NB: fallbackNote is informational and is surfaced separately as
  // chart.houseFallbackNote — it must NOT also be pushed into `errors`,
  // otherwise the banner renders twice (once amber, once red).

  // positions
  const positions: Record<string, BodyPosition> = {}
  for (const key of PLANET_ORDER) {
    try {
      const p = eclipticPositionWithSpeed(key, jdUT)
      positions[key] = {
        key, lon: p.lon, lat: p.lat, speed: p.speed, retro: p.speed < 0,
        signIndex: Math.floor(p.lon / 30), degInSign: p.lon % 30,
        degString: fmtDeg(p.lon),
        house: input.knownTime ? houseOf(p.lon, houses.cusps) : 0,
      }
    } catch (e) {
      errors.push(`${key}: ${String(e)}`)
    }
  }

  const angles = {
    asc: anglePos('asc', houses.asc),
    mc: anglePos('mc', houses.mc),
    dsc: anglePos('dsc', wrap360(houses.asc + 180)),
    ic: anglePos('ic', wrap360(houses.mc + 180)),
    vertex: anglePos('vertex', houses.vertex),
    eastPoint: anglePos('eastPoint', houses.eastPoint),
    antivertex: anglePos('antivertex', houses.antivertex),
    coAscendant: anglePos('coAscendant', houses.coAscendant),
    munkaseyCoAsc: anglePos('munkaseyCoAsc', houses.munkaseyCoAsc),
    mundaneCoAsc: anglePos('mundaneCoAsc', houses.mundaneCoAsc),
  } as Record<AngleKey, AnglePosition>

  function anglePos(key: AngleKey, lon: number): AnglePosition {
    return { key, lon, signIndex: Math.floor(((lon % 360) + 360) % 360 / 30), degInSign: ((lon % 360) + 360) % 360 % 30, degString: fmtDeg(lon) }
  }

  // sect: Sun above the horizon (houses 7-12) = day
  const sunHouse = positions.sun?.house ?? 0
  const sect: Sect | null = input.knownTime ? (sunHouse >= 7 ? 'day' : 'night') : null

  // named points for aspects & advanced features
  const named: NamedLon[] = []
  for (const key of ASPECT_POINTS) {
    if (positions[key]) named.push({ key, lon: positions[key].lon, speed: positions[key].speed })
  }
  if (input.knownTime) {
    named.push({ key: 'asc', lon: houses.asc, speed: 0 })
    named.push({ key: 'mc', lon: houses.mc, speed: 0 })
  }

  const aspects = computeAspects(named, input.knownTime)
  const patterns = detectPatterns(named, aspects, input.knownTime, houses.asc, positions)
  const balances = computeBalances(positions, sect, input.knownTime, houses.asc)
  const dignities = computeDignities(positions, sect)
  const almuten = computeAlmuten(positions, sect, houses.asc, houses.mc)
  const parts = computeParts(positions, houses.asc, sect, houses.cusps)
  const decans = computeDecans(positions, houses.asc, houses.mc)
  const stars = computeStars(positions, houses.asc, houses.mc, jdUT)
  const midpoints = computeMidpoints(named)
  const midpointTrees = computeMidpointTrees(named)
  const antiscia = computeAntiscia(named)
  const draconicHits = computeDraconic(named, positions.trueNode?.lon ?? positions.meanNode?.lon ?? 0)
  const profection = computeProfection(input, houses.asc)
  const sabian = {
    sun: positions.sun ? sabianLabel(positions.sun.lon) : '',
    moon: positions.moon ? sabianLabel(positions.moon.lon) : '',
    asc: input.knownTime ? sabianLabel(houses.asc) : null,
  }

  // ── advanced techniques ──
  const { infos: declinations, aspects: declinationAspects } = computeDeclinations(positions, eps)
  const conditions = computeConditions(positions)
  const receptions = computeReceptions(positions)
  const dispositor = computeDispositorTree(positions)
  const dayHour = input.knownTime ? planetaryDayHour(jdUT, input.lat, input.lon) : null
  const lunarPhase = computeLunarPhase(positions)
  // Zodiacal Releasing needs the Lots of Spirit & Fortune (same sect formulas as the Arabic parts)
  const isDay = sect !== 'night'
  const fortuneLon = positions.sun && positions.moon
    ? wrap360(isDay ? houses.asc + positions.moon.lon - positions.sun.lon : houses.asc + positions.sun.lon - positions.moon.lon)
    : NaN
  const spiritLon = positions.sun && positions.moon
    ? wrap360(isDay ? houses.asc + positions.sun.lon - positions.moon.lon : houses.asc + positions.moon.lon - positions.sun.lon)
    : NaN
  const zr = {
    // 180-year horizon: the release stays defined (current span + peaks) for
    // every living chart and any long-horizon review; ~200 spans, trivial cost.
    spirit: isFinite(spiritLon) ? zodiacalReleasingFrom(spiritLon, jdUT, 'Spirit', 180) : zodiacalReleasingFrom(0, jdUT, 'Spirit', 180),
    fortune: isFinite(fortuneLon) ? zodiacalReleasingFrom(fortuneLon, jdUT, 'Fortune', 180) : zodiacalReleasingFrom(0, jdUT, 'Fortune', 180),
  }
  const prenatalEclipsesFound = prenatalEclipses(jdUT, positions, input.knownTime ? houses.asc : null, input.knownTime)
  const starParans = input.knownTime ? computeStarParans(jdUT, lst, input.lat, eps) : []
  // Brady day-parans scan the whole local birth day (midnight → midnight)
  const winStart = jdFromDate(localToUTC(input.tz, y, mo, d, 0, 0).getTime())
  const starParanTable = input.knownTime ? computeBradyParans(winStart, input.lat, input.lon, input.tz) : []
  const criticalDegrees = computeCriticalDegrees(positions)
  const ariesPoint = computeAriesPoint(positions)

  return {
    input, jdUT, positions, angles, houseCusps: houses.cusps,
    houseSystemUsed: houses.systemUsed, houseFallbackNote: houses.fallbackNote,
    aspects, patterns, balances, dignities, almuten, parts, decans,
    stars, midpoints, midpointTrees, antiscia, draconicHits, profection, sabian,
    declinations, declinationAspects, conditions, receptions, dayHour,
    dispositor, lunarPhase, zr, prenatalEclipses: prenatalEclipsesFound,
    starParans, starParanTable, criticalDegrees, ariesPoint, errors,
  }
}

// ── Aspects ──────────────────────────────────────────────────────────────────

function computeAspects(named: NamedLon[], knownTime: boolean): AspectHit[] {
  const hits: AspectHit[] = []
  for (let i = 0; i < named.length; i++) {
    for (let j = i + 1; j < named.length; j++) {
      const a = named[i], b = named[j]
      const sep = Math.abs(angDiff(b.lon, a.lon))
      for (const asp of ASPECTS) {
        let orbLimit = NATAL_ORBS[asp.key] ?? asp.orb
        const luminary = a.key === 'sun' || a.key === 'moon' || b.key === 'sun' || b.key === 'moon'
        if (luminary) orbLimit = Math.min(orbLimit + 1.5, orbLimit * 1.4)
        const diff = Math.abs(sep - asp.angle)
        if (diff <= orbLimit) {
          // applying: separation moving toward exact
          const sepFuture = Math.abs(angDiff(b.lon + b.speed * 1, a.lon + a.speed * 1))
          const diffFuture = Math.abs(sepFuture - asp.angle)
          const applying = diffFuture < diff
          const strength = Math.round(100 * (1 - diff / orbLimit) * (asp.weight / 6))
          hits.push({
            a: a.key, b: b.key, type: asp.key,
            orb: (sep - asp.angle) * (angDiff(b.lon, a.lon) < 0 ? -1 : 1),
            orbAbs: diff, applying, major: asp.major,
            strength: Math.max(5, Math.min(100, strength)),
          })
        }
      }
    }
  }
  return hits.sort((x, y2) => x.orbAbs - y2.orbAbs)
}

// ── Patterns ─────────────────────────────────────────────────────────────────

function hasAspect(aspects: AspectHit[], a: string, b: string, type: AspectKey, maxOrb: number): AspectHit | null {
  return aspects.find(h =>
    (h.a === a && h.b === b || h.a === b && h.b === a) && h.type === type && h.orbAbs <= maxOrb,
  ) ?? null
}

const TEN: PlanetKey[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto']

/** Jones chart shape from the ten classical planets. Shared by the pattern
 *  detector (PatternHit stream) and the live Balance.chartShape field, so the
 *  balance record always carries the real shape — never a null placeholder. */
function jonesShapeOf(positions: Record<string, BodyPosition>): { kind: string; detail: string; gapStartSign: string } | null {
  const planets = TEN.filter(k => positions[k])
  if (planets.length !== 10) return null
  const lons = planets.map(p => positions[p].lon).sort((x, y) => x - y)
  const gaps: number[] = []
  for (let i = 0; i < 10; i++) gaps.push(i === 9 ? wrap360(lons[0] + 360 - lons[9]) : lons[i + 1] - lons[i])
  const gMax = Math.max(...gaps)
  const gMaxIdx = gaps.indexOf(gMax)
  const sorted = [...gaps].sort((x, y) => y - x)
  let shape: { kind: string; detail: string } | null = null
  if (gMax >= 240) shape = { kind: 'Bundle', detail: 'All planets within two signs: a concentrated, specialized life focus.' }
  else if (gMax >= 180) {
    shape = { kind: sorted[1] >= 150 ? 'Bucket' : 'Bowl', detail: sorted[1] >= 150
      ? 'Planets cluster in half the wheel with one "handle" planet opposite: that singleton channels the whole chart.'
      : 'All planets in one half of the wheel: strong subjective or objective emphasis depending on the hemisphere.' }
  } else if (gMax >= 120) shape = { kind: 'Locomotive', detail: 'Planets span about two thirds of the wheel: methodical, self-propelled momentum.' }
  else {
    const bigGaps = gaps.filter(g => g > 70).length
    if (bigGaps >= 3) shape = { kind: 'Splay', detail: 'Several distinct clusters: a multi-talented, self-directed personality.' }
    else if (gMax < 70) shape = { kind: 'Splash', detail: 'Planets spread evenly around the wheel: versatile, wide-ranging interests.' }
    else shape = { kind: 'Locomotive', detail: 'Planets span roughly two thirds of the wheel: methodical, self-propelled momentum.' }
  }
  if (!shape) return null
  const where = SIGNS[Math.floor(lons[(gMaxIdx + 1) % 10] / 30)].name
  return { kind: shape.kind, detail: shape.detail, gapStartSign: where }
}

function detectPatterns(named: NamedLon[], aspects: AspectHit[], knownTime: boolean, asc: number, positions: Record<string, BodyPosition>): PatternHit[] {
  const out: PatternHit[] = []
  const planets = TEN.filter(k => positions[k])

  // Stellium: 4+ planets in one sign
  const bySign: Record<number, PlanetKey[]> = {}
  for (const p of planets) {
    const s = Math.floor(positions[p].lon / 30)
    ;(bySign[s] ??= []).push(p)
  }
  for (const [s, list] of Object.entries(bySign)) {
    if (list.length >= 4) {
      out.push({ kind: 'Stellium', points: list, detail: `Four or more planets in ${SIGNS[Number(s)].name}: the sign's themes dominate this life.` })
    }
  }

  // Grand trine
  for (let i = 0; i < planets.length; i++)
    for (let j = i + 1; j < planets.length; j++)
      for (let k = j + 1; k < planets.length; k++) {
        const [a, b, c] = [planets[i], planets[j], planets[k]]
        if (hasAspect(aspects, a, b, 'trine', 7.5) && hasAspect(aspects, b, c, 'trine', 7.5) && hasAspect(aspects, a, c, 'trine', 7.5)) {
          out.push({ kind: 'Grand Trine', points: [a, b, c], detail: 'Three planets mutually in trine: a self-reinforcing talent circuit in one element.' })
        }
      }

  // T-Square
  for (let i = 0; i < planets.length; i++)
    for (let j = i + 1; j < planets.length; j++)
      for (const c of planets) {
        if (c === planets[i] || c === planets[j]) continue
        if (hasAspect(aspects, planets[i], planets[j], 'opposition', 8) &&
            hasAspect(aspects, c, planets[i], 'square', 7.5) &&
            hasAspect(aspects, c, planets[j], 'square', 7.5)) {
          out.push({ kind: 'T-Square', points: [planets[i], planets[j], c], detail: 'An opposition squared by a third planet: dynamic tension demanding achievement.' })
        }
      }

  // Grand cross (two opposition pairs, all mutually square)
  for (let i = 0; i < planets.length; i++)
    for (let j = i + 1; j < planets.length; j++)
      for (let k = j + 1; k < planets.length; k++)
        for (let l = k + 1; l < planets.length; l++) {
          const [a, b, c, d] = [planets[i], planets[j], planets[k], planets[l]]
          const pairs1 = (x: string, y: string) => hasAspect(aspects, x, y, 'opposition', 8)
          const sq = (x: string, y: string) => hasAspect(aspects, x, y, 'square', 8.5)
          if ((pairs1(a, b) && pairs1(c, d)) || (pairs1(a, c) && pairs1(b, d)) || (pairs1(a, d) && pairs1(b, c))) {
            const four: [string, string][] = [[a, b], [a, c], [a, d], [b, c], [b, d], [c, d]]
            const sqCount = four.filter(([x, y]) => sq(x, y)).length
            const oppCount = four.filter(([x, y]) => pairs1(x, y)).length
            if (sqCount >= 4 && oppCount >= 2) {
              out.push({ kind: 'Grand Cross', points: [a, b, c, d], detail: 'Four planets locked in squares across two oppositions: a lifelong crucible of growth.' })
            }
          }
        }

  // Yod
  for (let i = 0; i < planets.length; i++)
    for (let j = i + 1; j < planets.length; j++)
      for (const c of planets) {
        if (c === planets[i] || c === planets[j]) continue
        if (hasAspect(aspects, planets[i], planets[j], 'sextile', 4) &&
            hasAspect(aspects, c, planets[i], 'quincunx', 3) &&
            hasAspect(aspects, c, planets[j], 'quincunx', 3)) {
          out.push({ kind: 'Yod', points: [planets[i], planets[j], c], detail: `Two sextiles quincunx ${c}: the "Finger of God" points at ${c} as a focal adjustment zone.` })
        }
      }

  // Thor's Hammer (quadriform): an opposition's two square legs — two planets
  // square each other and EACH sesquiquadrate (135°) a third focal planet.
  for (let i = 0; i < planets.length; i++)
    for (let j = i + 1; j < planets.length; j++)
      for (const c of planets) {
        if (c === planets[i] || c === planets[j]) continue
        if (hasAspect(aspects, planets[i], planets[j], 'square', 7) &&
            hasAspect(aspects, planets[i], c, 'sesquiquadrate', 2.5) &&
            hasAspect(aspects, planets[j], c, 'sesquiquadrate', 2.5)) {
          out.push({ kind: "Thor's Hammer", points: [planets[i], planets[j], c], detail: `${planets[i]} square ${planets[j]}, both sesquiquadrate the focal ${c}: relentless, even obsessive drive aimed at ${c} — the Hammer's anvil.` })
        }
      }

  // Kite: grand trine + planet opposite one vertex, sextile the other two
  const grandTrines = out.filter(p => p.kind === 'Grand Trine')
  for (const gt of grandTrines) {
    for (const d of planets) {
      if (gt.points.includes(d)) continue
      for (const v of gt.points) {
        const others = gt.points.filter(x => x !== v)
        if (hasAspect(aspects, d, v, 'opposition', 8) &&
            hasAspect(aspects, d, others[0], 'sextile', 5) &&
            hasAspect(aspects, d, others[1], 'sextile', 5)) {
          out.push({ kind: 'Kite', points: [...gt.points, d], detail: `A grand trine with ${d} opposing vertex ${v}: the talent circuit gains a propulsion point.` })
          break
        }
      }
    }
  }

  // Mystic rectangle
  for (let i = 0; i < planets.length; i++)
    for (let j = i + 1; j < planets.length; j++)
      for (let k = j + 1; k < planets.length; k++)
        for (let l = k + 1; l < planets.length; l++) {
          const [a, b, c, d] = [planets[i], planets[j], planets[k], planets[l]]
          const opp = (x: string, y: string) => hasAspect(aspects, x, y, 'opposition', 8)
          const sext = (x: string, y: string) => hasAspect(aspects, x, y, 'sextile', 5)
          const tri = (x: string, y: string) => hasAspect(aspects, x, y, 'trine', 7)
          for (const [p1, p2, p3, p4] of [[a, b, c, d], [a, c, b, d], [a, d, b, c]] as [string, string, string, string][]) {
            if (opp(p1, p2) && opp(p3, p4) &&
                ((sext(p1, p3) && tri(p1, p4) && tri(p2, p3) && sext(p2, p4)) ||
                 (tri(p1, p3) && sext(p1, p4) && sext(p2, p3) && tri(p2, p4)))) {
              out.push({ kind: 'Mystic Rectangle', points: [a, b, c, d], detail: 'Two oppositions woven by trines and sextiles: pragmatic balance of opposing pulls.' })
            }
          }
        }

  // Chart shape (Jones patterns) from the 10 planets
  const shape = jonesShapeOf(positions)
  if (shape) {
    out.push({ kind: `Chart Shape: ${shape.kind}`, points: [], detail: `${shape.detail} (largest empty arc begins near ${shape.gapStartSign}.)` })
  }

  // dedupe same-kind same-point patterns
  const seen = new Set<string>()
  return out.filter(p => {
    const k2 = p.kind + '|' + [...p.points].sort().join(',')
    if (seen.has(k2)) return false
    seen.add(k2)
    return true
  })
}

// ── Balances ─────────────────────────────────────────────────────────────────

const TIER_WEIGHT: Record<string, number> = { luminary: 3, personal: 2, social: 2, transpersonal: 1, asteroid: 0, point: 0 }

function computeBalances(positions: Record<string, BodyPosition>, sect: Sect | null, knownTime: boolean, asc: number): Balance {
  const elements = { fire: 0, earth: 0, air: 0, water: 0 }
  const modes = { cardinal: 0, fixed: 0, mutable: 0 }
  let hemi = { north: 0, south: 0, east: 0, west: 0 }
  for (const key of TEN) {
    const p = positions[key]
    if (!p) continue
    const w = TIER_WEIGHT[PLANET_META[key].tier]
    const sign = SIGNS[p.signIndex]
    elements[sign.element] += w
    modes[sign.mode] += w
    if (p.house) {
      if (p.house <= 6) hemi.north += w; else hemi.south += w
      if ([10, 11, 12, 1, 2, 3].includes(p.house)) hemi.east += w; else hemi.west += w
    }
  }
  if (knownTime) {
    const as = Math.floor(wrap360(asc) / 30)
    const sign = SIGNS[as]
    elements[sign.element] += 2
    modes[sign.mode] += 2
  }
  const shape = jonesShapeOf(positions)
  return { elements, modes, hemispheres: hemi, chartShape: shape ? { kind: shape.kind, detail: shape.detail } : null, sect }
}

// ── Dignities ────────────────────────────────────────────────────────────────

const CLASSICAL: PlanetKey[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn']

function dignityOf(name: string, signIndex: number, lonInSign: number, sect: Sect | null): string[] {
  const found: string[] = []
  if (SIGN_RULER_T[signIndex] === name) found.push('Domicile')
  const oppSign = (signIndex + 6) % 12
  if (SIGN_RULER_T[oppSign] === name) found.push('Detriment')
  const ex = EXALTATION.find(e => e.sign === signIndex && e.planet === name)
  if (ex && Math.abs(lonInSign - ex.degree) <= 6) found.push(`Exaltation (near ${ex.degree}°)`)
  else if (ex) found.push('Exaltation sign')
  const exOpp = EXALTATION.find(e => (e.sign + 6) % 12 === signIndex && e.planet === name)
  if (exOpp) found.push('Fall')
  if (sect) {
    const trip = TRIPLICITY[SIGNS[signIndex].element]
    if (trip[sect] === name) found.push(`Triplicity (${sect})`)
    else if (trip.participating === name) found.push('Triplicity (participating)')
  }
  let acc = 0
  for (const [lord, span] of TERMS_EGYPTIAN[signIndex]) {
    if (lonInSign >= acc && lonInSign < acc + span) { if (lord === name) found.push('Egyptian bound'); break }
    acc += span
  }
  const face = FACES[signIndex][Math.floor(lonInSign / 10)]
  if (face === name) found.push('Face')
  return found
}

function computeDignities(positions: Record<string, BodyPosition>, sect: Sect | null): DignityRow[] {
  const rows: DignityRow[] = []
  for (const key of CLASSICAL) {
    const p = positions[key]
    if (!p) continue
    const digs = dignityOf(PLANET_META[key].name, p.signIndex, p.degInSign, sect)
    let score = 0
    for (const dg of digs) {
      if (dg.startsWith('Domicile')) score += 5
      else if (dg.startsWith('Exaltation sign') || dg.startsWith('Exaltation (')) score += 4
      else if (dg.startsWith('Triplicity')) score += 3
      else if (dg.startsWith('Egyptian')) score += 2
      else if (dg.startsWith('Face')) score += 1
      else if (dg === 'Detriment') score -= 5
      else if (dg === 'Fall') score -= 4
    }
    const modern = MODERN_RULER[p.signIndex] === PLANET_META[key].name && !digs.some(d => d.startsWith('Domicile'))
    rows.push({
      key, dignities: digs, score,
      notes: modern ? 'Also the modern ruler of this sign' : '',
    })
  }
  for (const key of ['uranus', 'neptune', 'pluto'] as PlanetKey[]) {
    const p = positions[key]
    if (!p) continue
    const modern = MODERN_RULER[p.signIndex] === PLANET_META[key].name
    rows.push({ key, dignities: modern ? ['Modern Domicile'] : [], score: modern ? 5 : 0, notes: 'Modern rulership only' })
  }
  return rows
}

// ── Almuten / chart ruler ────────────────────────────────────────────────────

function almutenScoreForPoint(signIndex: number, lonInSign: number, sect: Sect | null): Record<string, number> {
  const scores: Record<string, number> = { Sun: 0, Moon: 0, Mercury: 0, Venus: 0, Mars: 0, Jupiter: 0, Saturn: 0 }
  if (SIGN_RULER_T[signIndex] in scores) scores[SIGN_RULER_T[signIndex]] += 5
  for (const e of EXALTATION) if (e.sign === signIndex && e.planet in scores) scores[e.planet] += 4
  if (sect) {
    const trip = TRIPLICITY[SIGNS[signIndex].element]
    if (trip[sect] in scores) scores[trip[sect]] += 3
  }
  let acc = 0
  for (const [lord, span] of TERMS_EGYPTIAN[signIndex]) {
    if (lonInSign >= acc && lonInSign < acc + span) { if (lord in scores) scores[lord] += 2; break }
    acc += span
  }
  const face = FACES[signIndex][Math.floor(lonInSign / 10)]
  if (face in scores) scores[face] += 1
  return scores
}

function computeAlmuten(positions: Record<string, BodyPosition>, sect: Sect | null, asc: number, mc: number): AlmutenResult {
  const totals: Record<string, number> = {}
  const breakdowns: string[] = []
  const isDay = sect !== 'night'
  const fortuneLon = positions.sun && positions.moon
    ? wrap360(isDay ? asc + positions.moon.lon - positions.sun.lon : asc + positions.sun.lon - positions.moon.lon)
    : NaN
  const points: [string, number][] = [
    ['Ascendant', asc],
    ['Sun', positions.sun?.lon ?? NaN],
    ['Moon', positions.moon?.lon ?? NaN],
    ['Midheaven', mc],
    ['Fortune', fortuneLon],
  ]
  for (const [label, lon] of points) {
    if (!isFinite(lon)) continue
    const signIndex = Math.floor(wrap360(lon) / 30)
    const sc = almutenScoreForPoint(signIndex, wrap360(lon) % 30, sect)
    for (const k of Object.keys(sc)) totals[k] = (totals[k] ?? 0) + sc[k]
    const best = Object.entries(sc).sort((a, b) => b[1] - a[1])[0]
    if (best && best[1] > 0) breakdowns.push(`${label}: ${best[0]} (${best[1]})`)
  }
  const candidates = Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => ({ key: (k.toLowerCase()) as PlanetKey, score: v, breakdown: '' }))
  const ascSign = Math.floor(wrap360(asc) / 30)
  const modern = MODERN_RULER[ascSign]
  return {
    candidates,
    winner: candidates[0]?.key ?? 'sun',
    chartRuler: { traditional: SIGN_RULER_T[ascSign], modern: modern ?? null },
  }
}

// ── Arabic parts ─────────────────────────────────────────────────────────────

function computeParts(positions: Record<string, BodyPosition>, asc: number, sect: Sect | null, cusps: number[]): ArabicPart[] {
  if (!positions.sun || !positions.moon) return []
  const S = positions.sun.lon, M = positions.moon.lon
  const isDay = sect !== 'night'
  const fortune = isDay ? asc + M - S : asc + S - M
  const spirit = isDay ? asc + S - M : asc + M - S
  const venus = positions.venus.lon
  const eros = isDay ? asc + venus - spirit : asc + venus - fortune
  const basis = isDay ? asc + fortune - spirit : asc + spirit - fortune
  const defs: [string, string, number, string][] = [
    ['fortune', 'Part of Fortune', fortune, isDay ? 'Asc + Moon − Sun (day formula)' : 'Asc + Sun − Moon (night formula)'],
    ['spirit', 'Part of Spirit', spirit, isDay ? 'Asc + Sun − Moon (day formula)' : 'Asc + Moon − Sun (night formula)'],
    ['eros', 'Part of Eros (Love)', eros, isDay ? 'Asc + Venus − Spirit' : 'Asc + Venus − Fortune'],
    ['basis', 'Lot of Basis', basis, isDay ? 'Asc + Fortune − Spirit' : 'Asc + Spirit − Fortune'],
  ]
  return defs.map(([key, name, lon, formula]) => {
    const L = wrap360(lon)
    return {
      key, name, lon: L,
      signIndex: Math.floor(L / 30), degInSign: L % 30, degString: fmtDeg(L),
      house: houseOf(L, cusps), formula,
    }
  })
}

// ── Decans & duads ───────────────────────────────────────────────────────────

function computeDecans(positions: Record<string, BodyPosition>, asc: number, mc: number): DecanDuad[] {
  const out: DecanDuad[] = []
  const entries: { key: PlanetKey | AngleKey; lon: number | undefined }[] = [
    ...(['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as PlanetKey[])
      .map(k => ({ key: k, lon: positions[k]?.lon })),
    { key: 'asc' as AngleKey, lon: asc },
    { key: 'mc' as AngleKey, lon: mc },
  ]
  for (const { key, lon } of entries) {
    if (lon == null || !isFinite(lon)) continue
    const signIndex = Math.floor(wrap360(lon) / 30)
    const deg = wrap360(lon) % 30
    const decanIdx = Math.floor(deg / 10)
    const duadIdx = Math.floor(deg / 2.5)
    out.push({
      key,
      decanRulerSign: (signIndex + 4 * decanIdx) % 12,
      decanRulerPlanet: SIGNS[(signIndex + 4 * decanIdx) % 12].rulerTraditional,
      duadSign: (signIndex + duadIdx) % 12,
      duadRulerPlanet: SIGNS[(signIndex + duadIdx) % 12].rulerTraditional,
    })
  }
  return out
}

// ── Fixed stars ──────────────────────────────────────────────────────────────

function computeStars(positions: Record<string, BodyPosition>, asc: number, mc: number, jdUT: number): StarContact[] {
  const stars = starsAtDate(jdUT)
  const targets: { key: PlanetKey | AngleKey; lon: number }[] = []
  for (const key of ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'chiron'] as PlanetKey[]) {
    const p = positions[key]
    if (p) targets.push({ key, lon: p.lon })
  }
  if (isFinite(asc)) targets.push({ key: 'asc', lon: asc })
  if (isFinite(mc)) targets.push({ key: 'mc', lon: mc })
  const contacts: StarContact[] = []
  for (const s of stars) {
    for (const t of targets) {
      const orbAbs = Math.abs(angDiff(s.lon, t.lon))
      const isLum = t.key === 'sun' || t.key === 'moon'
      const limit = isLum ? 2.5 : 1.5
      if (orbAbs <= limit && Math.abs(s.lat) <= 30) {
        contacts.push({
          star: s.name, starLon: s.lon, starLat: s.lat, magnitude: s.mag,
          target: t.key, orb: orbAbs, keywords: s.keywords,
        })
      }
    }
  }
  return contacts.sort((a, b) => a.orb - b.orb)
}

// ── Midpoints ────────────────────────────────────────────────────────────────

function computeMidpoints(named: NamedLon[]): MidpointHit[] {
  const targets: (PlanetKey | AngleKey)[] = ['sun', 'moon', 'asc', 'mc']
  const hits: MidpointHit[] = []
  for (let i = 0; i < named.length; i++) {
    for (let j = i + 1; j < named.length; j++) {
      const a = named[i], b = named[j]
      const m = wrap360(a.lon + angDiff(b.lon, a.lon) / 2)
      for (const t of targets) {
        if (t === a.key || t === b.key) continue
        const tl = t === 'asc' ? named.find(n => n.key === 'asc')?.lon : t === 'mc' ? named.find(n => n.key === 'mc')?.lon : named.find(n => n.key === t)?.lon
        if (tl == null || !isFinite(tl)) continue
        const orbAbs = Math.abs(angDiff(m, tl))
        if (orbAbs <= 1) hits.push({ a: a.key, b: b.key, midpoint: m, target: t, orb: orbAbs })
      }
    }
  }
  return hits
}

/** Cosmobiology midpoint trees (Ebertin): for every pair A/B, a third factor
 *  "sits on" the A/B axis when it is conjunct the midpoint or its opposition
 *  point within the tree orb (1.5 deg — between Ebertin's 1 deg natal orb and
 *  the 1.5-2 deg used by most tree software). ASC/MC join as both pair members
 *  and targets when the birth time is known. */
function computeMidpointTrees(named: NamedLon[]): MidpointTreeHit[] {
  const hits: MidpointTreeHit[] = []
  const ORB = 1.5
  for (let i = 0; i < named.length; i++) {
    for (let j = i + 1; j < named.length; j++) {
      const a = named[i], b = named[j]
      const m = wrap360(a.lon + angDiff(b.lon, a.lon) / 2)   // shorter-arc midpoint
      const mOpp = wrap360(m + 180)
      for (const t of named) {
        if (t.key === a.key || t.key === b.key) continue
        const dC = Math.abs(angDiff(m, t.lon))
        const dO = Math.abs(angDiff(mOpp, t.lon))
        if (dC <= ORB && dC <= dO) hits.push({ a: a.key, b: b.key, target: t.key, midpoint: m, kind: 'conjunct', orb: dC })
        else if (dO <= ORB) hits.push({ a: a.key, b: b.key, target: t.key, midpoint: m, kind: 'opposition axis', orb: dO })
      }
    }
  }
  return hits.sort((x, y) => x.orb - y.orb)
}

// ── Antiscia ─────────────────────────────────────────────────────────────────

function computeAntiscia(named: NamedLon[]): AntisciaHit[] {
  const hits: AntisciaHit[] = []
  for (let i = 0; i < named.length; i++) {
    for (let j = i + 1; j < named.length; j++) {
      const a = named[i], b = named[j]
      const antiA = wrap360(180 - a.lon)
      const antiB = wrap360(180 - b.lon)
      const dAB = Math.abs(angDiff(a.lon, antiB))       // a conj antiscion of b
      const dBA = Math.abs(angDiff(b.lon, antiA))       // b conj antiscion of a
      const dABc = Math.abs(angDiff(a.lon, wrap360(antiB + 180)))
      const dBAc = Math.abs(angDiff(b.lon, wrap360(antiA + 180)))
      const min = Math.min(dAB, dBA)
      const minC = Math.min(dABc, dBAc)
      if (min <= 1.5 && min <= minC) hits.push({ a: a.key, b: b.key, kind: 'antiscia', orb: min })
      else if (minC <= 1.5) hits.push({ a: a.key, b: b.key, kind: 'contra-antiscia', orb: minC })
    }
  }
  return hits.sort((a, b) => a.orb - b.orb)
}

// ── Draconic chart contacts ──────────────────────────────────────────────────

function computeDraconic(named: NamedLon[], nodeLon: number): DraconicHit[] {
  const hits: DraconicHit[] = []
  for (const p of named) {
    if (p.key === 'trueNode' || p.key === 'meanNode') continue
    const dra = wrap360(p.lon - nodeLon)
    for (const t of named) {
      if (t.key === p.key) continue
      const orbAbs = Math.abs(angDiff(dra, t.lon))
      if (orbAbs <= 2) hits.push({ point: p.key as PlanetKey, draconicLon: dra, natalTarget: t.key, orb: orbAbs })
    }
  }
  return hits.sort((a, b) => a.orb - b.orb).slice(0, 24)
}

// ── Annual profections ───────────────────────────────────────────────────────

function computeProfection(input: ChartInput, asc: number): Profection | null {
  try {
    const [y, mo, d] = input.date.split('-').map(Number)
    const birth = new Date(y, mo - 1, d)
    const now = new Date()
    let age = now.getFullYear() - birth.getFullYear()
    const hadBirthday = (now.getMonth() > mo - 1) || (now.getMonth() === mo - 1 && now.getDate() >= d)
    if (!hadBirthday) age--
    if (age < 0) return null
    const house = (age % 12) + 1
    const ascSign = Math.floor(wrap360(asc) / 30)
    const signIndex = (ascSign + house - 1) % 12
    const monthsSinceBirthday = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - (mo - 1)) - age * 12
    const monthSignIndex = (signIndex + monthsSinceBirthday) % 12
    return {
      age, house, signIndex,
      lord: SIGN_RULER_T[signIndex],
      monthSignIndex,
    }
  } catch {
    return null
  }
}

export { ASPECT_POINTS, TEN }

// ── Memoized chart computation ───────────────────────────────────────────────
// The Western Astrology hub renders several panels (natal, forecast, synastry,
// places, divination) that each need the SAME chart for the SAME input — full
// computation is expensive (21 bodies, 60 fixed stars, Brady parans, lots,
// ZR, sight lines…), so results are cached and shared. computeChart is a pure
// function of its input EXCEPT annual profections, which read today's date —
// therefore the cache key is bucketed by calendar day. No consumer mutates the
// returned object, so sharing one instance is safe. LRU-capped for flat memory.
const CHART_CACHE = new Map<string, ChartData>()
const CHART_CACHE_LIMIT = 16

export function computeChart(input: ChartInput): ChartData {
  const dayBucket = new Date().toISOString().slice(0, 10)
  const key = `${dayBucket}|${JSON.stringify(input)}`
  const hit = CHART_CACHE.get(key)
  if (hit) return hit
  const chart = computeChartUncached(input)
  if (CHART_CACHE.size >= CHART_CACHE_LIMIT) {
    const oldest = CHART_CACHE.keys().next().value
    if (oldest !== undefined) CHART_CACHE.delete(oldest)
  }
  CHART_CACHE.set(key, chart)
  return chart
}
