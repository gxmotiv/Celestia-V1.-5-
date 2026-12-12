// ── Planetary nodes & apsides (heliocentric orbital geometry) ────────────────
// For every orbit-bearing body we compute the ecliptic-of-date longitudes of:
//   · the heliocentric ascending (north) node of its orbital plane
//   · the perihelion direction (projected longitude of the perihelion vector)
// and their 180° complements (south node, aphelion).
// Major planets use the JPL approximate planetary element series (Simon et
// al. 1994, valid 1800-2050 and serviceable beyond) — the astrological
// standard, immune to satellite-wobble contamination of osculating vectors.
// Small bodies (Chiron, asteroids, TNOs) use their JPL SBDB Kepler elements.
// The Moon uses the classical mean-node / mean-apogee series.

import type { NodeApsisRow } from './types'
import { KEPLER_ELEMENTS } from './bodies'
import { wrap360, julianCenturies, DEG } from './time'

const J2000_JD = 2451545.0

// JPL approximate planetary elements: longitude of ascending node Ω and of
// perihelion ϖ (both referred to the J2000 ecliptic) + centennial rates.
const PLANET_MEAN_ELEMENTS: Record<string, { om: number; dom: number; peri: number; dperi: number }> = {
  mercury: { om: 48.33076593, dom: -0.12534081, peri: 77.45779628, dperi: 0.16047689 },
  venus:   { om: 76.67984255, dom: -0.27769418, peri: 131.60246718, dperi: 0.00268329 },
  earth:   { om: 0, dom: 0, peri: 102.93768119, dperi: 0.32327364 },
  mars:    { om: 49.55953891, dom: -0.29257900, peri: -23.94362959, dperi: 0.44441088 },
  jupiter: { om: 100.47390909, dom: 0.20469106, peri: 14.72847983, dperi: 0.21252668 },
  saturn:  { om: 113.66242448, dom: -0.28867794, peri: 92.59887831, dperi: -0.41897216 },
  uranus:  { om: 74.01692503, dom: 0.04240589, peri: 170.95427630, dperi: 0.40805281 },
  neptune: { om: 131.78422574, dom: -0.00508664, peri: 44.96476227, dperi: -0.32241464 },
  pluto:   { om: 110.30393684, dom: -0.01183482, peri: 224.06891629, dperi: -0.04062942 },
}

const MAJOR_BODIES: { key: string; label: string; note: string }[] = [
  { key: 'mercury', label: 'Mercury', note: 'node of the innermost orbital tilt' },
  { key: 'venus', label: 'Venus', note: 'node of love and value currents' },
  { key: 'mars', label: 'Mars', note: 'node of drive and assertion currents' },
  { key: 'jupiter', label: 'Jupiter', note: 'node of expansion and fortune currents' },
  { key: 'saturn', label: 'Saturn', note: 'node of structure and mastery currents' },
  { key: 'uranus', label: 'Uranus', note: 'node of awakening currents' },
  { key: 'neptune', label: 'Neptune', note: 'node of dissolution currents' },
  { key: 'pluto', label: 'Pluto', note: 'node of transformation currents' },
]

const KEPLER_BODY_LABELS: { key: string; label: string; note: string }[] = [
  { key: 'chiron', label: 'Chiron', note: 'comet/centaur — bridge between Saturn and Uranus' },
  { key: 'ceres', label: 'Ceres', note: 'asteroid — nurture axis of the belt' },
  { key: 'eris', label: 'Eris', note: 'TNO — discord axis beyond Neptune' },
  { key: 'pholus', label: 'Pholus', note: 'centaur — catalyst of buried generational material' },
  { key: 'nessus', label: 'Nessus', note: 'centaur — axis of inherited abuse/retribution themes' },
  { key: 'sedna', label: 'Sedna', note: 'inner-Oort TNO — deepest ancestral axis' },
  { key: 'haumea', label: 'Haumea', note: 'KBO — creative rebirth axis' },
  { key: 'makemake', label: 'Makemake', note: 'KBO — instinct and emergence axis' },
  { key: 'quaoar', label: 'Quaoar', note: 'KBO — myth-making order axis' },
  { key: 'orcus', label: 'Orcus', note: 'Pluto-companion TNO — oath and debt axis' },
  { key: 'gonggong', label: 'Gonggong', note: 'distant TNO — rupture and redress axis' },
]

function eclOfDateLonFromJ2000Lon(lon2000: number, T: number): number {
  // General precession in longitude (J2000 → mean ecliptic of date)
  const p = (1.396971 * T + 0.0003086 * T * T)
  return wrap360(lon2000 + p)
}

/** Node & projected perihelion longitude from Kepler elements (J2000 ecliptic). */
function elementNodePeri(key: string): { node2000: number; peri2000: number } {
  const el = KEPLER_ELEMENTS[key]
  const Om = el.om * DEG, w = el.w * DEG, inc = el.i * DEG
  // perihelion direction vector in space (true anomaly ν = 0 → u = w)
  const x = Math.cos(Om) * Math.cos(w) - Math.sin(Om) * Math.sin(w) * Math.cos(inc)
  const y = Math.sin(Om) * Math.cos(w) + Math.cos(Om) * Math.sin(w) * Math.cos(inc)
  return { node2000: wrap360(el.om), peri2000: wrap360(Math.atan2(y, x) / DEG) }
}

function moonMeanNodePeri(T: number): { node: number; peri: number } {
  // Meeus mean ascending node and mean perigee
  const node = 125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + (T * T * T) / 467441 - (T ** 4) / 60616000
  const perigee = 83.3532465 + 4069.0137287 * T - 0.01032 * T * T
  return { node: wrap360(node), peri: wrap360(perigee) }
}

/** Full planetary-node / apsis table for a given moment (heliocentric orbital geometry). */
export function planetaryNodesApsides(jdUT: number): NodeApsisRow[] {
  const T = julianCenturies(jdUT)
  const out: NodeApsisRow[] = []

  const push = (key: string, label: string, node2000: number, peri2000: number, note: string, alreadyOfDate = false) => {
    const node = alreadyOfDate ? wrap360(node2000) : eclOfDateLonFromJ2000Lon(node2000, T)
    const peri = alreadyOfDate ? wrap360(peri2000) : eclOfDateLonFromJ2000Lon(peri2000, T)
    out.push({
      key, label,
      northNode: node, southNode: wrap360(node + 180),
      peri, apo: wrap360(peri + 180),
      note,
    })
  }

  // Sun / Earth orbit: the ecliptic itself (node 0° by convention)
  const earth = PLANET_MEAN_ELEMENTS.earth
  push('sun', 'Sun (Earth orbit)', earth.om, earth.peri + earth.dperi * T, 'the ecliptic is Earth’s orbital plane; the perihelion axis drives the annual closest-approach pulse')

  const moon = moonMeanNodePeri(T)
  // Meeus mean-node / mean-perigee series already yield ecliptic-of-date longitudes
  push('moon', 'Moon', moon.node, moon.peri, 'mean node & mean perigee (Black Moon Lilith is the apogee, +180°)', true)

  for (const b of MAJOR_BODIES) {
    const el = PLANET_MEAN_ELEMENTS[b.key]
    push(b.key, b.label, el.om + el.dom * T, el.peri + el.dperi * T, b.note)
  }

  for (const kb of KEPLER_BODY_LABELS) {
    if (!KEPLER_ELEMENTS[kb.key]) continue
    const { node2000, peri2000 } = elementNodePeri(kb.key)
    push(kb.key, kb.label, node2000, peri2000, kb.note)
  }

  return out
}
