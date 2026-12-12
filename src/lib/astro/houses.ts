// ── House systems & angles ───────────────────────────────────────────────────
// All functions use the TRUE ecliptic of date, GAST-based RAMC, true obliquity.
// Opposite-cusp pairs: 1↔7, 2↔8, 3↔9, 4↔10, 5↔11, 6↔12.
// Sixteen systems: Placidus, Koch, Whole Sign, Equal (Asc/MC), Porphyry,
// Campanus, Regiomontanus, Meridian (Zariel), Morinus, Topocentric
// (Polich–Page), Sripati, Vehlow Equal, Horizon (Azimuthal), Kratz, Kepler.
// Intermediate-cusp geometry (all quadrant systems): cusps 11/12 sit between
// MC and ASC (above the horizon, east side), cusps 2/3 between ASC and IC
// (below the horizon, east side) — houses are numbered along the diurnal
// motion 1→12→11→10→9→…→4→3→2→1.

import type { HouseSystem } from './types'
import {
  DEG, wrap360, eclToEquatorial, equatorialToHorizontal, unit, cross, type Vec3,
} from './time'

export interface HousesResult {
  cusps: number[]              // 12 longitudes, index 0 = house 1
  asc: number
  mc: number
  vertex: number
  eastPoint: number
  antivertex: number           // ecliptic point opposite the Vertex
  coAscendant: number          // Wichmann co-ascendant: ASC computed at co-latitude (90°−φ); NaN when undefined
  munkaseyCoAsc: number        // Munkasey co-ascendant: ASC computed at the mirrored latitude (−φ); NaN when undefined
  mundaneCoAsc: number         // Munkasey mundane co-ascendant: ASC computed at the antipodal meridian (RAMC+180°, same φ); NaN when undefined
  systemUsed: HouseSystem
  fallbackNote: string | null
}

/** Ecliptic longitude of the point of the ecliptic with right ascension RA. */
function eclPointFromRA(ra: number, eps: number): number {
  return wrap360(Math.atan2(Math.sin(ra * DEG), Math.cos(ra * DEG) * Math.cos(eps * DEG)) / DEG)
}

/** Ascendant from RAMC, latitude and true obliquity (quadrant-corrected). */
function ascFromRAMC(ramc: number, lat: number, eps: number): number {
  const y = -Math.cos(ramc * DEG)
  const x = Math.sin(ramc * DEG) * Math.cos(eps * DEG) + Math.tan(lat * DEG) * Math.sin(eps * DEG)
  return wrap360(Math.atan2(y, x) / DEG + 180)
}

function declinationOfEcliptic(lon: number, eps: number): number {
  return Math.asin(Math.sin(eps * DEG) * Math.sin(lon * DEG)) / DEG
}

function lonFromRA(ra: number, eps: number): number {
  return eclPointFromRA(ra, eps)
}

/** Right ascension of an ecliptic point (equatorial longitude of the degree). */
function raOfEcliptic(lon: number, eps: number): number {
  const v = eclToEquatorial(lon, 0, eps)
  return wrap360(Math.atan2(v[1], v[0]) / DEG)
}

/** Semi-diurnal arc of an ecliptic point at latitude (deg). NaN if invalid. */
function semiarc(lon: number, lat: number, eps: number): number {
  const d = declinationOfEcliptic(lon, eps)
  const c = -Math.tan(lat * DEG) * Math.tan(d * DEG)
  if (Math.abs(c) > 1) return NaN
  return Math.acos(c) / DEG
}

/** Solve ecliptic intersections with a great circle given its pole (equatorial unit vec). */
function solveIntersections(pole: Vec3, eps: number, seeds: number[]): number[] {
  const f = (lon: number): number => {
    const eq = eclToEquatorial(lon, 0, eps)
    return eq[0] * pole[0] + eq[1] * pole[1] + eq[2] * pole[2]
  }
  const roots: number[] = []
  for (let lon = 0; lon < 360; lon += 0.5) {
    const a = f(lon), b = f(lon + 0.5)
    if (a === 0) roots.push(lon)
    else if (a * b < 0) {
      let lo = lon, hi = lon + 0.5
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2
        if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid
      }
      roots.push(wrap360((lo + hi) / 2))
    }
  }
  const out: number[] = []
  for (const seed of seeds) {
    let best = roots[0]
    let bd = 999
    for (const r of roots) {
      const d = Math.abs(((r - seed + 540) % 360) - 180)
      if (d < bd) { bd = d; best = r }
    }
    out.push(best)
  }
  return out
}

function northPointEq(lst: number, lat: number): Vec3 {
  const ra = (lst + 180) * DEG
  const dec = (90 - lat) * DEG
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
}

function zenithEq(lst: number, lat: number): Vec3 {
  const ra = lst * DEG
  const dec = lat * DEG
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
}

function eastPointEq(lst: number): Vec3 {
  const ra = (lst + 90) * DEG
  return [Math.cos(ra), Math.sin(ra), 0]
}

function azimuthOfEcliptic(lon: number, eps: number, lst: number, lat: number): number {
  const eq = eclToEquatorial(lon, 0, eps)
  const ra = wrap360(Math.atan2(eq[1], eq[0]) / DEG)
  const dec = Math.asin(Math.max(-1, Math.min(1, eq[2]))) / DEG
  return equatorialToHorizontal(ra, dec, lst, lat).azNorth
}

function pickByAzimuth(roots: number[], eps: number, lst: number, lat: number, wantWest: boolean): number {
  for (const r of roots) {
    const az = azimuthOfEcliptic(r, eps, lst, lat)
    const east = az < 180
    if (wantWest ? !east : east) return r
  }
  return roots[0]
}

function assembleCusps(asc: number, mc: number, c2: number, c3: number, c11: number, c12: number): number[] {
  return [
    asc,
    c2,
    c3,
    wrap360(mc + 180),
    wrap360(c11 + 180),
    wrap360(c12 + 180),
    wrap360(asc + 180),
    wrap360(c2 + 180),
    wrap360(c3 + 180),
    mc,
    c11,
    c12,
  ]
}

function placidusCusps(ramc: number, lat: number, eps: number, asc: number, mc: number): number[] | null {
  const iterate = (start: number, calc: (sa: number) => number): number => {
    let h = start
    for (let i = 0; i < 40; i++) {
      const lon = lonFromRA(wrap360(h), eps)
      const sa = semiarc(lon, lat, eps)
      if (!isFinite(sa)) return NaN
      const next = wrap360(calc(sa))
      const moved = Math.abs(((next - h + 540) % 360) - 180)
      h = next
      if (moved < 1e-9) break
    }
    return h
  }
  const c11 = iterate(ramc + 30, sa => ramc + sa / 3)
  const c12 = iterate(ramc + 60, sa => ramc + (2 * sa) / 3)
  const c2 = iterate(ramc + 120, sa => ramc + 60 + (2 * sa) / 3)
  const c3 = iterate(ramc + 150, sa => ramc + 120 + sa / 3)
  if (![c11, c12, c2, c3].every(isFinite)) return null
  return assembleCusps(asc, mc, lonFromRA(c2, eps), lonFromRA(c3, eps), lonFromRA(c11, eps), lonFromRA(c12, eps))
}

function kochCusps(ramc: number, lat: number, eps: number, asc: number, mc: number): number[] | null {
  const saAsc = semiarc(asc, lat, eps)
  if (!isFinite(saAsc)) return null
  const c11 = lonFromRA(wrap360(ramc + saAsc / 3), eps)
  const c12 = lonFromRA(wrap360(ramc + (2 * saAsc) / 3), eps)
  const c2 = lonFromRA(wrap360(ramc + 60 + (2 * saAsc) / 3), eps)
  const c3 = lonFromRA(wrap360(ramc + 120 + saAsc / 3), eps)
  return assembleCusps(asc, mc, c2, c3, c11, c12)
}

function porphyryCusps(asc: number, mc: number): number[] {
  const q1 = wrap360(asc - mc)
  const q2 = wrap360(wrap360(mc + 180) - asc)
  const c11 = wrap360(mc + q1 / 3)
  const c12 = wrap360(mc + (2 * q1) / 3)
  const c2 = wrap360(asc + q2 / 3)
  const c3 = wrap360(asc + (2 * q2) / 3)
  return assembleCusps(asc, mc, c2, c3, c11, c12)
}

/** Campanus houses: great circles through the north & south points of the
 *  horizon divide the PRIME VERTICAL (east point → zenith → west point → nadir)
 *  into twelve 30° arcs. Cusp 1 = the east point itself; the diurnal motion
 *  runs 1→12→11→10, so cusp 12 is 30° ABOVE the east point, cusp 11 is 60°
 *  above (toward the zenith/MC), cusp 2 is 30° below, cusp 3 is 60° below
 *  (toward the nadir/IC). Each cusp is where its circle meets the ecliptic. */
function campanusCusps(lst: number, lat: number, eps: number, asc: number, mc: number): number[] {
  const nHat = northPointEq(lst, lat)
  const zHat = zenithEq(lst, lat)
  const eHat = eastPointEq(lst)
  // Point on prime vertical at signed altitude `alt` from the east point:
  // + goes up through the zenith (houses 12, 11), − goes below (houses 2, 3).
  const pvPoint = (alt: number): Vec3 => {
    const a = alt * DEG
    const enu: Vec3 = [Math.cos(a), 0, Math.sin(a)]   // east component, north 0, up
    return unit([
      enu[0] * eHat[0] + enu[1] * nHat[0] + enu[2] * zHat[0],
      enu[0] * eHat[1] + enu[1] * nHat[1] + enu[2] * zHat[1],
      enu[0] * eHat[2] + enu[1] * nHat[2] + enu[2] * zHat[2],
    ])
  }
  const cusps: number[] = []
  for (let k = 1; k <= 12; k++) {
    if (k === 1) { cusps.push(asc); continue }
    if (k === 4) { cusps.push(wrap360(mc + 180)); continue }
    if (k === 7) { cusps.push(wrap360(asc + 180)); continue }
    if (k === 10) { cusps.push(mc); continue }
    const alt = k >= 11 ? 30 * (12 - k) + 30 : -30 * (k - 1)
    const d = pvPoint(alt)
    const pole = unit(cross(nHat, d))
    const seed = wrap360(asc + 30 * (k - 1))
    cusps.push(solveIntersections(pole, eps, [seed])[0])
  }
  return cusps
}

/** Regiomontanus houses: great circles through the north & south points of
 *  the horizon divide the CELESTIAL EQUATOR into twelve 30° arcs counted in
 *  the direction of increasing right ascension from the east point (RA =
 *  RAMC + 90°): cusp k passes through RA = RAMC + 90° + 30°·(k−1), so cusp 11
 *  cuts the equator at RAMC+30°, cusp 12 at RAMC+60°, cusp 2 at RAMC+120°,
 *  cusp 3 at RAMC+150°. Each cusp is where its circle meets the ecliptic. */
function regiomontanusCusps(lst: number, lat: number, eps: number, asc: number, mc: number): number[] {
  const nHat = northPointEq(lst, lat)
  const cusps: number[] = []
  for (let k = 1; k <= 12; k++) {
    if (k === 1) { cusps.push(asc); continue }
    if (k === 4) { cusps.push(wrap360(mc + 180)); continue }
    if (k === 7) { cusps.push(wrap360(asc + 180)); continue }
    if (k === 10) { cusps.push(mc); continue }
    // Equator division point: 30° of increasing RA per house from the east point.
    const raK = wrap360(lst + 90 + 30 * (k - 1))
    const dEq: Vec3 = [Math.cos(raK * DEG), Math.sin(raK * DEG), 0]
    const pole = unit(cross(nHat, dEq))
    const seed = wrap360(asc + 30 * (k - 1))
    cusps.push(solveIntersections(pole, eps, [seed])[0])
  }
  return cusps
}

/** Kratz houses: the pure equatorial trisection. Each quadrant's arc is
 *  trisected in RIGHT ASCENSION — cusps 11/12 divide the RAMC→RA(ASC) arc
 *  into thirds, cusps 2/3 divide the RA(ASC)→RA(IC) arc — and the cusp is
 *  simply the ecliptic point of that right ascension. Sits between Porphyry
 *  (trisection in longitude) and Placidus (trisection in semi-arc time); at
 *  the equator all three coincide. Remains defined at every latitude. */
function kratzCusps(ramc: number, eps: number, asc: number, mc: number): number[] {
  const raAsc = raOfEcliptic(asc, eps)
  const q1 = wrap360(raAsc - ramc)                  // rising quadrant, MC → ASC in RA
  const q2 = wrap360(wrap360(ramc + 180) - raAsc)   // setting quadrant, ASC → IC in RA
  const c11 = wrap360(ramc + q1 / 3)
  const c12 = wrap360(ramc + (2 * q1) / 3)
  const c2 = wrap360(raAsc + q2 / 3)
  const c3 = wrap360(raAsc + (2 * q2) / 3)
  return assembleCusps(asc, mc, lonFromRA(c2, eps), lonFromRA(c3, eps), lonFromRA(c11, eps), lonFromRA(c12, eps))
}

/** Kepler houses: a Regiomontanus-style construction whose great circles pass
 *  through the north & south points of the horizon, but each circle cuts the
 *  celestial equator at the point that TRISECTS the true equatorial quadrant
 *  arc (RAMC→RA of the ASC, and RA of the ASC→RA of the IC) instead of a fixed
 *  30° division — a modern reconstruction of Kepler's equatorial house sketch.
 *  Reduces to Kratz's RA-trisection where the circles degenerate (equator),
 *  and to Regiomontanus when the quadrant arc is exactly 90°. Defined at
 *  every latitude. */
function keplerCusps(lst: number, lat: number, eps: number, asc: number, mc: number): number[] {
  const nHat = northPointEq(lst, lat)
  const raAsc = raOfEcliptic(asc, eps)
  const q1 = wrap360(raAsc - lst)                   // rising quadrant in RA
  const q2 = wrap360(wrap360(lst + 180) - raAsc)    // setting quadrant in RA
  const cusps: number[] = []
  for (let k = 1; k <= 12; k++) {
    if (k === 1) { cusps.push(asc); continue }
    if (k === 4) { cusps.push(wrap360(mc + 180)); continue }
    if (k === 7) { cusps.push(wrap360(asc + 180)); continue }
    if (k === 10) { cusps.push(mc); continue }
    const raK = k >= 11 ? wrap360(lst + (q1 * (k - 10)) / 3) : wrap360(raAsc + (q2 * (k - 1)) / 3)
    const dEq: Vec3 = [Math.cos(raK * DEG), Math.sin(raK * DEG), 0]
    const pole = unit(cross(nHat, dEq))
    const seed = wrap360(asc + 30 * (k - 1))
    cusps.push(solveIntersections(pole, eps, [seed])[0])
  }
  return cusps
}

/** Meridian (Zariel) houses: hour circles through the celestial poles divide the
 *  celestial equator into 30° arcs counted from the meridian (RAMC); cusp k is the
 *  ecliptic longitude of the hour circle at RA = RAMC + 30°·(k−10). Cusp 10 = MC
 *  exactly; the ASC generally does NOT sit on a cusp. Defined at all latitudes.
 *  This is the equatorial system favored by Uranian/Hamburg practice. */
function meridianCusps(ramc: number, eps: number): number[] {
  return Array.from({ length: 12 }, (_, i) => eclPointFromRA(wrap360(ramc + 30 * (i + 1 - 10)), eps))
}

/** Morinus houses: equal 30° arcs of ecliptic longitude counted from the MC
 *  (cusp 10 = MC, cusp 1 = MC + 90°, cusp 4 = IC). Purely longitude-based, so it
 *  never fails at any latitude; the classic Jean-Baptiste Morin system. */
function morinusCusps(mc: number): number[] {
  return Array.from({ length: 12 }, (_, i) => wrap360(mc + 30 * (i + 1 - 10)))
}

/** Topocentric (Polich–Page) houses: the Placidus trisection of semi-arcs, but the
 *  declination entering each iteration is the TOPOCENTRIC declination — the ecliptic
 *  point is treated as an object at solar distance observed from the surface of the
 *  Earth, so its direction is shifted by the parallax of the place (p ≈ 8.8″).
 *  This is the historical 1955 Polich–Page definition; results differ from Placidus
 *  by up to about a degree of longitude. Undefined near the poles like Placidus. */
const TOPO_PARALLAX = 1 / 23455 // R_Earth / (mean Earth–Sun distance) in earth radii

function topocentricCusps(ramc: number, lst: number, lat: number, eps: number, asc: number, mc: number): number[] | null {
  const declTopo = (lon: number): number => {
    const eq = eclToEquatorial(lon, 0, eps)
    // observer position unit vector (equatorial frame, RAMC-based)
    const oz = Math.sin(lat * DEG)
    const orad = Math.cos(lat * DEG)
    const o = [orad * Math.cos(lst * DEG), orad * Math.sin(lst * DEG), oz]
    // topocentric direction = geocentric direction − q·observer (then re-normalized by the asin below)
    const tz = eq[2] - TOPO_PARALLAX * o[2]
    const z = Math.max(-1, Math.min(1, tz / Math.sqrt(Math.max(1e-12, 1 - 2 * TOPO_PARALLAX * (eq[0]*o[0] + eq[1]*o[1] + eq[2]*o[2])))))
    return Math.asin(z) / DEG
  }
  const iterate = (start: number, calc: (sa: number) => number): number => {
    let h = start
    for (let i = 0; i < 40; i++) {
      const lon = lonFromRA(wrap360(h), eps)
      const sa = (() => { const d = declTopo(lon); const c = -Math.tan(lat * DEG) * Math.tan(d * DEG); return Math.abs(c) > 1 ? NaN : Math.acos(c) / DEG })()
      if (!isFinite(sa)) return NaN
      const next = wrap360(calc(sa))
      const moved = Math.abs(((next - h + 540) % 360) - 180)
      h = next
      if (moved < 1e-9) break
    }
    return h
  }
  const c11 = iterate(ramc + 30, sa => ramc + sa / 3)
  const c12 = iterate(ramc + 60, sa => ramc + (2 * sa) / 3)
  const c2 = iterate(ramc + 120, sa => ramc + 60 + (2 * sa) / 3)
  const c3 = iterate(ramc + 150, sa => ramc + 120 + sa / 3)
  if (![c11, c12, c2, c3].every(isFinite)) return null
  return assembleCusps(asc, mc, lonFromRA(c2, eps), lonFromRA(c3, eps), lonFromRA(c11, eps), lonFromRA(c12, eps))
}

/** Sripati (Hindu) houses: the quadrant bhava-madhyas trisect each quadrant in
 *  ecliptic longitude exactly as Porphyry (madhya 1 = ASC, madhya 10 = MC), and the
 *  reported cusps are the bhava SANDHIS — the midpoints between adjacent madhyas —
 *  so each madhya falls in the middle of its house. Defined at all latitudes. */
function sripatiCusps(asc: number, mc: number): number[] {
  const q1 = wrap360(asc - mc)                       // MC → ASC quadrant
  const q2 = wrap360(wrap360(mc + 180) - asc)        // ASC → IC quadrant
  const m11 = wrap360(mc + q1 / 3)
  const m12 = wrap360(mc + (2 * q1) / 3)
  const m2 = wrap360(asc + q2 / 3)
  const m3 = wrap360(asc + (2 * q2) / 3)
  const madhya = [
    asc, m2, m3, wrap360(mc + 180), wrap360(m11 + 180), wrap360(m12 + 180),
    wrap360(asc + 180), wrap360(m2 + 180), wrap360(m3 + 180), mc, m11, m12,
  ]
  return madhya.map((m, i) => wrap360(m - wrap360(m - madhya[(i + 11) % 12]) / 2))
}

/** Vehlow equal houses: every house is 30° but the cusps are shifted half a sign
 *  so the ASCendant falls in the MIDDLE of house 1 (cusp 1 = ASC − 15°).
 *  Johannes Vehlow's system; defined at all latitudes. */
function vehlowCusps(asc: number): number[] {
  return Array.from({ length: 12 }, (_, i) => wrap360(asc - 15 + 30 * i))
}

/** Horizon (azimuthal) houses: great circles through the zenith at 30° steps of
 *  azimuth, counted counter-clockwise from the east point of the horizon; cusp 1
 *  is the ASC (azimuth 90°), cusp 10 the MC (azimuth 180° in the N-hemisphere).
 *  The ecliptic longitude of each vertical circle is solved numerically; the root
 *  nearest the interpolated seed is taken. Undefined at the poles (no azimuth). */
function horizonCusps(lst: number, lat: number, eps: number, asc: number, mc: number): number[] | null {
  const cusps: number[] = []
  for (let k = 1; k <= 12; k++) {
    if (k === 1) { cusps.push(asc); continue }
    if (k === 4) { cusps.push(wrap360(mc + 180)); continue }
    if (k === 7) { cusps.push(wrap360(asc + 180)); continue }
    if (k === 10) { cusps.push(mc); continue }
    const target = wrap360(90 - 30 * (k - 1))
    const azOf = (lon: number) => azimuthOfEcliptic(lon, eps, lst, lat)
    let best: number | null = null
    let bd = 999
    let prev = azOf(0)
    for (let lon = 0.5; lon <= 360; lon += 0.5) {
      const cur = azOf(lon % 360)
      const diff = ((cur - target + 540) % 360) - 180
      const diffPrev = ((prev - target + 540) % 360) - 180
      if (Math.sign(diff) !== Math.sign(diffPrev) || diff === 0) {
        let lo = lon - 0.5, hi = lon
        for (let i = 0; i < 30; i++) {
          const mid = (lo + hi) / 2
          const dm = (((azOf(mid) - target + 540) % 360) - 180)
          if (Math.sign(dm) === Math.sign(diffPrev)) lo = mid; else hi = mid
        }
        const cand = wrap360((lo + hi) / 2)
        const seed = wrap360(asc + 30 * (k - 1))
        const d = Math.abs(((cand - seed + 540) % 360) - 180)
        if (d < bd) { bd = d; best = cand }
      }
      prev = cur
    }
    if (best === null || bd > 60) return null
    cusps.push(best)
  }
  return cusps
}

function vertexLon(eps: number, lst: number, lat: number): number {
  const nHat = northPointEq(lst, lat)
  const roots = solveIntersections(nHat, eps, [wrap360(lst + 180)])
  return pickByAzimuth(roots, eps, lst, lat, true)
}

/** Wichmann co-ascendant: the ascendant computed for the same moment at the
 *  CO-LATITUDE (90° − geographic latitude). A Uranian-era sensitive point paired
 *  with the Vertex/Antivertex; undefined where the co-latitude is polar. */
function coAscendantLon(ramc: number, lat: number, eps: number): number {
  const coLat = 90 - lat
  if (Math.abs(coLat) >= 89) return NaN
  return ascFromRAMC(ramc, coLat, eps)
}

/** Munkasey co-ascendant: the ascendant computed for the same moment at the
 *  MIRRORED latitude (−φ, the same place reflected across the equator). Michael
 *  Munkasey's second co-ascendant; undefined where the mirror latitude is polar. */
function munkaseyCoAscLon(ramc: number, lat: number, eps: number): number {
  if (Math.abs(-lat) >= 89) return NaN
  return ascFromRAMC(ramc, -lat, eps)
}

/** Munkasey mundane co-ascendant: the ascendant computed for the ANTIPODAL
 *  meridian (RAMC + 180°, same latitude) — the rising degree on the far side
 *  of the Earth at the birth moment; undefined where it becomes polar. */
function mundaneCoAscLon(ramc: number, lat: number, eps: number): number {
  if (Math.abs(lat) >= 89) return NaN
  return ascFromRAMC(ramc + 180, lat, eps)
}

export function computeHouses(system: HouseSystem, ramc: number, lst: number, lat: number, eps: number, knownTime: boolean): HousesResult {
  const mc = eclPointFromRA(ramc, eps)
  const asc = knownTime ? ascFromRAMC(ramc, lat, eps) : NaN
  const vertex = knownTime ? vertexLon(eps, lst, lat) : NaN
  const antivertex = knownTime ? wrap360(vertex + 180) : NaN
  const coAscendant = knownTime ? coAscendantLon(ramc, lat, eps) : NaN
  const munkaseyCoAsc = knownTime ? munkaseyCoAscLon(ramc, lat, eps) : NaN
  const mundaneCoAsc = knownTime ? mundaneCoAscLon(ramc, lat, eps) : NaN
  const eastPoint = eclPointFromRA(wrap360(ramc + 90), eps)

  if (!knownTime) {
    const cusps = Array.from({ length: 12 }, (_, i) => 30 * i)
    return {
      cusps, asc, mc, vertex, eastPoint, antivertex, coAscendant, munkaseyCoAsc, mundaneCoAsc,
      systemUsed: 'equal',
      fallbackNote: 'Birth time unknown: houses, angles and Vertex are not meaningful and are suppressed.',
    }
  }

  // Latitude-independent systems: never need a horizon solution.
  const LATITUDE_SAFE: HouseSystem[] = ['meridian', 'morinus', 'sripati', 'vehlow', 'kratz', 'kepler']

  let cusps: number[] | null = null
  let systemUsed: HouseSystem = system
  let fallbackNote: string | null = null

  if (Math.abs(lat) >= 89 && !LATITUDE_SAFE.includes(system)) {
    // Meridian/Morinus/Sripati/Vehlow are defined at every latitude; horizon-based
    // and semiarc-based systems fall back to Porphyry at the poles.
    cusps = porphyryCusps(asc, mc)
    systemUsed = 'porphyry'
    fallbackNote = 'Polar latitude: rotated to Porphyry houses.'
  } else {
    switch (system) {
      case 'placidus': cusps = placidusCusps(ramc, lat, eps, asc, mc); break
      case 'koch': cusps = kochCusps(ramc, lat, eps, asc, mc); break
      case 'whole': {
        const s0 = Math.floor(asc / 30) * 30
        cusps = Array.from({ length: 12 }, (_, i) => wrap360(s0 + 30 * i))
        break
      }
      case 'equal':
        cusps = Array.from({ length: 12 }, (_, i) => wrap360(asc + 30 * i))
        break
      case 'equalmc':
        cusps = Array.from({ length: 12 }, (_, i) => wrap360(mc + 30 * (i + 1 - 10)))
        break
      case 'porphyry': cusps = porphyryCusps(asc, mc); break
      case 'campanus': cusps = campanusCusps(lst, lat, eps, asc, mc); break
      case 'regiomontanus': cusps = regiomontanusCusps(lst, lat, eps, asc, mc); break
      case 'meridian': cusps = meridianCusps(ramc, eps); break
      case 'morinus': cusps = morinusCusps(mc); break
      case 'topocentric': cusps = topocentricCusps(ramc, lst, lat, eps, asc, mc); break
      case 'sripati': cusps = sripatiCusps(asc, mc); break
      case 'vehlow': cusps = vehlowCusps(asc); break
      case 'horizon': cusps = horizonCusps(lst, lat, eps, asc, mc); break
      case 'kratz': cusps = kratzCusps(ramc, eps, asc, mc); break
      case 'kepler': cusps = keplerCusps(lst, lat, eps, asc, mc); break
    }
    if (!cusps || cusps.some(c => !isFinite(c))) {
      cusps = porphyryCusps(asc, mc)
      systemUsed = 'porphyry'
      fallbackNote = `${system} houses are undefined at this latitude; rotated to Porphyry.`
    }
  }

  return { cusps, asc, mc, vertex, eastPoint, antivertex, coAscendant, munkaseyCoAsc, mundaneCoAsc, systemUsed, fallbackNote }
}

/** House number (1-12) of a zodiacal longitude given cusp array. */
export function houseOf(lon: number, cusps: number[]): number {
  const L = wrap360(lon)
  for (let i = 0; i < 12; i++) {
    const a = cusps[i]
    const b = cusps[(i + 1) % 12]
    const span = wrap360(b - a)
    const rel = wrap360(L - a)
    if (rel < span) return i + 1
  }
  return 1
}
