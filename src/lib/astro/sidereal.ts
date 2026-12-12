// ── Sidereal overlay: Lahiri, Krishnamurti & Fagan-Bradley ayanamsas ─────────
//
// The sidereal zodiac anchors 0° Aries to the stars instead of the equinox.
// Ayanamsa = tropical longitude − sidereal longitude. The Chitrapaksha (Lahiri)
// value is pinned so that the mean longitude of Spica (Chitra) is exactly
// 180°; at J2000 it equals 23°51′11″ and increases ~50.29″ per year.
// This module provides the comparison layer only — the app remains tropical.

import type { BodyPosition, PlanetKey } from './types'
import { wrap360, fmtDeg } from './time'
import { PLANET_META, SIGNS } from './constants'

export type AyanamsaSystem = 'lahiri' | 'kp' | 'fagan-bradley'

export const AYANAMSA_META: Record<AyanamsaSystem, { name: string; note: string; offsetFromLahiri: number }> = {
  'lahiri': { name: 'Lahiri (Chitrapaksha)', note: 'The Indian government standard; Spica pinned to 180°.', offsetFromLahiri: 0 },
  'kp': { name: 'Krishnamurti (KP)', note: 'K.P. system used in stellar astrology; ≈ −5′34″ from Lahiri.', offsetFromLahiri: -0.0927 },
  'fagan-bradley': { name: 'Fagan-Bradley', note: 'The Western sidereal school standard; ≈ +53′00″ from Lahiri.', offsetFromLahiri: 0.8835 },
}

/** Lahiri ayanamsa (deg) for a Julian day UT — polynomial anchored at J2000. */
export function lahiriAyanamsa(jdUT: number): number {
  const years = (jdUT - 2451545.0) / 365.25
  // 23°51′11″ at J2000 = 23.85306°; mean precession 50.29″/yr with slight acceleration
  return 23.85306 + 0.0139694 * years + 0.00000019 * years * years
}

export function ayanamsa(jdUT: number, system: AyanamsaSystem = 'lahiri'): number {
  return lahiriAyanamsa(jdUT) + AYANAMSA_META[system].offsetFromLahiri
}

export interface SiderealPosition {
  key: string
  display: string
  color: string
  tropicalDeg: string
  siderealLon: number
  siderealDeg: string
  shift: number     // how many signs it fell back (0-2)
}

export interface SiderealOverlay {
  system: AyanamsaSystem
  systemName: string
  ayanamsaDeg: number
  ayanamsaString: string
  positions: SiderealPosition[]
  note: string
}

const SIDEREAL_POINTS: PlanetKey[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'chiron', 'lilith', 'trueNode', 'eris']

export function siderealOverlay(
  positions: Record<string, BodyPosition>,
  jdUT: number,
  system: AyanamsaSystem = 'lahiri',
): SiderealOverlay {
  const ayan = ayanamsa(jdUT, system)
  const out: SiderealPosition[] = []
  for (const key of SIDEREAL_POINTS) {
    const p = positions[key]
    if (!p) continue
    const sLon = wrap360(p.lon - ayan)
    const shift = Math.floor((p.lon % 360) / 30) - Math.floor(sLon / 30)
    out.push({
      key,
      display: PLANET_META[key]?.name ?? key,
      color: PLANET_META[key]?.color ?? '#eab308',
      tropicalDeg: `${p.degString} ${SIGNS[p.signIndex].name}`,
      siderealLon: sLon,
      siderealDeg: `${fmtDeg(sLon)} ${SIGNS[Math.floor(sLon / 30)].name}`,
      shift,
    })
  }
  const aStr = fmtDeg(ayan)
  return {
    system,
    systemName: AYANAMSA_META[system].name,
    ayanamsaDeg: ayan,
    ayanamsaString: aStr,
    positions: out,
    note: `${AYANAMSA_META[system].note} Ayanamsa at this birth moment: ${aStr}. Every sidereal position is the tropical longitude minus the ayanamsa; shifts of 1 or 2 signs are normal for planets late in a sign.`,
  }
}
