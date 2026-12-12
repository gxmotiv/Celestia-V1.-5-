// ── Heliocentric chart: the Sun's-eye view ───────────────────────────────────
//
// Heliocentric longitudes (from the Sun, referred to the J2000 ecliptic) for
// Mercury through Pluto plus Earth. No Moon, no houses, no angles — a helio
// chart is a pure planetary-geometry chart. Used by researchers of planetary
// cycles (Mercury's elliptical speed swings are the classic example) and by
// astrologers following Walter Koch / the "Urania" school of heliocentric work.

import { HelioVector, Body, Ecliptic } from 'astronomy-engine'
import type { PlanetKey, AspectKey } from './types'
import { wrap360, angDiff, fmtDeg } from './time'
import { SIGNS } from './constants'

export interface HelioPosition {
  key: string
  display: string
  color: string
  lon: number
  lat: number
  dist: number       // AU from the Sun
  speed: number      // deg/day
  retro: boolean
  degString: string
  signIndex: number
}

export interface HelioAspect {
  a: string
  b: string
  type: AspectKey
  orb: number
}

export interface HelioChart {
  jdUT: number
  positions: HelioPosition[]
  aspects: HelioAspect[]
  note: string
}

const HELIO_BODIES: { key: string; display: string; color: string; body: Body }[] = [
  { key: 'sun', display: 'Sun (vantage)', color: '#fbbf24', body: Body.Sun },
  { key: 'mercury', display: 'Mercury', color: '#d1d5db', body: Body.Mercury },
  { key: 'venus', display: 'Venus', color: '#f9a8d4', body: Body.Venus },
  { key: 'earth', display: 'Earth', color: '#60a5fa', body: Body.Earth },
  { key: 'mars', display: 'Mars', color: '#f87171', body: Body.Mars },
  { key: 'jupiter', display: 'Jupiter', color: '#fbbf24', body: Body.Jupiter },
  { key: 'saturn', display: 'Saturn', color: '#e7c39c', body: Body.Saturn },
  { key: 'uranus', display: 'Uranus', color: '#67e8f9', body: Body.Uranus },
  { key: 'neptune', display: 'Neptune', color: '#7dd3fc', body: Body.Neptune },
  { key: 'pluto', display: 'Pluto', color: '#d6b4a0', body: Body.Pluto },
]

const HELIO_ASPECTS: { key: AspectKey; angle: number; orb: number }[] = [
  { key: 'conjunction', angle: 0, orb: 4 },
  { key: 'sextile', angle: 60, orb: 3 },
  { key: 'square', angle: 90, orb: 4 },
  { key: 'trine', angle: 120, orb: 4 },
  { key: 'opposition', angle: 180, orb: 4 },
]

export function helioChart(jdUT: number): HelioChart {
  const date = new Date((jdUT - 2440587.5) * 86400000)
  const positions: HelioPosition[] = HELIO_BODIES.map(b => {
    // HelioVector returns a J2000 EQUATORIAL (EQJ) vector; Ecliptic() converts
    // it to true J2000-ecliptic longitude/latitude — the astrologically
    // meaningful helio frame (raw atan2(x,y) would be right ascension, not λ).
    const ecl = Ecliptic(HelioVector(b.body, date))
    const lon = wrap360(ecl.elon)
    const lat = ecl.elat
    const before = Ecliptic(HelioVector(b.body, new Date((jdUT - 0.5 - 2440587.5) * 86400000)))
    const after = Ecliptic(HelioVector(b.body, new Date((jdUT + 0.5 - 2440587.5) * 86400000)))
    const dist = Math.hypot(HelioVector(b.body, date).x, HelioVector(b.body, date).y, HelioVector(b.body, date).z)
    let speed = after.elon - before.elon
    if (speed > 180) speed -= 360
    if (speed < -180) speed += 360
    return {
      key: b.key, display: b.display, color: b.color,
      lon, lat, dist,
      speed, retro: speed < 0,
      degString: fmtDeg(lon), signIndex: Math.floor(lon / 30),
    }
  })

  const aspects: HelioAspect[] = []
  const real = positions.filter(p => p.key !== 'sun')
  for (let i = 0; i < real.length; i++) {
    for (let j = i + 1; j < real.length; j++) {
      const sep = Math.abs(angDiff(real[j].lon, real[i].lon))
      for (const asp of HELIO_ASPECTS) {
        const diff = Math.abs(sep - asp.angle)
        if (diff <= asp.orb) {
          aspects.push({ a: real[i].key, b: real[j].key, type: asp.key, orb: diff })
        }
      }
    }
  }
  aspects.sort((x, y) => x.orb - y.orb)

  return {
    jdUT,
    positions,
    aspects,
    note: 'Heliocentric longitudes are referred to the J2000 ecliptic from the Sun — the standard convention. Earth replaces the Ascendant as "you"; there is no Moon, no houses and no angles in a helio chart. Retrograde flags mark apparent backward motion of the planet as seen from the Sun (outer-planet helio "retrogrades" are geometrical, not optical).',
  }
}

