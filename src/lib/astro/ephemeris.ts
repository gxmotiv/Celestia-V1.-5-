// ── Ephemeris table: daily geocentric positions for any month ────────────────

import type { PlanetKey } from './types'
import { eclipticPositionWithSpeed } from './bodies'
import { wrap360, fmtDeg } from './time'
import { PLANET_META, SIGNS } from './constants'
import { jdFromDate, dateFromJD } from './time'

const TABLE_BODIES: PlanetKey[] = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'chiron', 'lilith', 'trueNode']

export interface EphRow {
  day: number            // day of month
  jd: number
  cells: Record<string, { deg: string; retro: boolean }>
}

export interface EphTable {
  year: number
  month: number          // 1-12
  monthName: string
  bodies: PlanetKey[]
  rows: EphRow[]
  ingresses: { day: number; body: string; text: string }[]
  stations: { day: number; body: string; text: string }[]
  note: string
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Positions at 00:00 UT for each day of the given month, plus in/stations. */
export function ephemerisTable(year: number, month: number): EphTable {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const rows: EphRow[] = []
  const ingresses: EphTable['ingresses'] = []
  const stations: EphTable['stations'] = []
  const prevSigns: Partial<Record<PlanetKey, number>> = {}
  const prevRetro: Partial<Record<PlanetKey, boolean>> = {}

  for (let day = 1; day <= daysInMonth; day++) {
    const jd = jdFromDate(Date.UTC(year, month - 1, day))
    const cells: EphRow['cells'] = {}
    for (const key of TABLE_BODIES) {
      try {
        const p = eclipticPositionWithSpeed(key, jd)
        const si = Math.floor(p.lon / 30) % 12
        cells[key] = { deg: `${fmtDeg(p.lon)} ${SIGNS[si].name.slice(0, 3)}`, retro: p.speed < 0 && key !== 'sun' && key !== 'moon' }
        if (prevSigns[key] != null && prevSigns[key] !== si && ['jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'chiron', 'mars', 'venus', 'mercury', 'sun'].includes(key)) {
          ingresses.push({ day, body: key, text: `${PLANET_META[key].name} → ${SIGNS[si].name}` })
        }
        prevSigns[key] = si
        const r = p.speed < 0 && key !== 'sun' && key !== 'moon'
        if (prevRetro[key] != null && prevRetro[key] !== r) {
          stations.push({ day, body: key, text: `${PLANET_META[key].name} ${r ? 'stations retrograde' : 'stations direct'}` })
        }
        prevRetro[key] = r
      } catch {
        cells[key] = { deg: '—', retro: false }
      }
    }
    rows.push({ day, jd, cells })
  }

  return {
    year, month,
    monthName: MONTHS[month - 1],
    bodies: TABLE_BODIES,
    rows,
    ingresses,
    stations,
    note: 'Geocentric tropical positions at 00:00 UT each day, from the same VSOP87-class ephemeris as the chart engine. Ingress and station events are flagged automatically. The Moon moves ~13° per day — read her column with the time of day in mind.',
  }
}

export function monthAdd(year: number, month: number, delta: number): { year: number; month: number } {
  const m0 = month - 1 + delta
  const y = year + Math.floor(m0 / 12)
  const m = ((m0 % 12) + 12) % 12
  return { year: y, month: m + 1 }
}

export { dateFromJD }
