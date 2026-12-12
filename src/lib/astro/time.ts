// ── Time & coordinate transforms (tropical zodiac, ecliptic of date) ─────────
//
// Pipeline: geocentric EQJ (J2000 equatorial) vectors from astronomy-engine
//   → IAU-1976 precession to mean equator of date
//   → rotate to mean ecliptic of date
//   → nutation in longitude (Δψ) for true ecliptic of date
// Verified against known solstice/equinox instants in scripts/astro-selftest.ts

import { SiderealTime } from 'astronomy-engine'

export const DEG = Math.PI / 180

export function wrap360(x: number): number {
  return ((x % 360) + 360) % 360
}

/** Signed smallest difference b-a in (-180, 180] */
export function angDiff(b: number, a: number): number {
  let d = wrap360(b - a)
  if (d > 180) d -= 360
  return d
}

export function fmtDeg(lon: number): string {
  const d = wrap360(lon)
  const degInSign = d % 30
  const deg = Math.floor(degInSign)
  // truncate to the whole minute — never rolls past the sign boundary, so the
  // sign glyph shown next to this string is always consistent (e.g. a body at
  // 359.9999° shows 29°59′ of the old sign, never a malformed "29°60′").
  const min = Math.floor((degInSign - deg) * 60)
  return `${deg}°${String(min).padStart(2, '0')}′`
}

// ── Timezone handling via Intl (offline, no DB) ──────────────────────────────

// Supports IANA zones ("Europe/London") AND fixed offsets written as
// "UTC±HH:MM" — used for historical charts computed in Local Mean Time
// (LMT) before standard time zones existed, e.g. Einstein's Ulm 1879.

const FIXED_TZ_RE = /^UTC\s*([+-])\s*(\d{1,2})(?::(\d{2}))?$/

/** If `tz` is a fixed-offset string ("UTC+05:45"), return its offset in minutes;
 *  otherwise null (meaning: it is an IANA zone). */
export function fixedTzOffsetMinutes(tz: string): number | null {
  const m = FIXED_TZ_RE.exec(tz.trim())
  if (!m) return null
  const sign = m[1] === '-' ? -1 : 1
  const h = Math.min(23, Number(m[2]))
  const mm = m[3] ? Math.min(59, Number(m[3])) : 0
  return sign * (h * 60 + mm)
}

function tzOffsetMinutes(tz: string, utcDate: Date): number {
  const fixed = fixedTzOffsetMinutes(tz)
  if (fixed !== null) return fixed
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    })
    const parts = dtf.formatToParts(utcDate)
    const get = (t: string) => Number(parts.find(p => p.type === t)?.value ?? 0)
    const asUTC = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
    return Math.round((asUTC - utcDate.getTime()) / 60000)
  } catch {
    return 0 // invalid IANA zone typed by the user — degrade to UTC, never crash
  }
}

/** Convert local civil time in an IANA zone to a UTC Date (2-pass DST resolution).
 *  Seconds optional — omitted (or undefined) means 0. */
export function localToUTC(tz: string, y: number, mo: number, d: number, h: number, mi: number, sec = 0): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, sec)
  let utc = guess - tzOffsetMinutes(tz, new Date(guess)) * 60000
  utc = guess - tzOffsetMinutes(tz, new Date(utc)) * 60000
  return new Date(utc)
}

/** UTC offset (minutes) of an IANA zone (or fixed "UTC±HH:MM") at a given instant. */
export function tzOffsetAt(tz: string, utcDate: Date): number {
  return tzOffsetMinutes(tz, utcDate)
}

// ── Zone-safe formatting (works for IANA zones AND fixed offsets) ───────────

export interface ZoneParts {
  y: number; mo: number; d: number
  h: number; mi: number
  weekday: number          // 0 = Sunday
}

/** Calendar-clock parts of an instant as seen in `tz` (IANA or fixed offset). */
export function zonedParts(date: Date, tz: string): ZoneParts {
  const fixed = fixedTzOffsetMinutes(tz)
  if (fixed !== null) {
    const s = new Date(date.getTime() + fixed * 60000)
    return { y: s.getUTCFullYear(), mo: s.getUTCMonth() + 1, d: s.getUTCDate(), h: s.getUTCHours(), mi: s.getUTCMinutes(), weekday: s.getUTCDay() }
  }
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', weekday: 'short',
    })
    const parts = dtf.formatToParts(date)
    const get = (t: string) => parts.find(p => p.type === t)?.value ?? ''
    const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))
    return {
      y: Number(get('year')), mo: Number(get('month')), d: Number(get('day')),
      h: Number(get('hour')), mi: Number(get('minute')),
      weekday: wd >= 0 ? wd : 0,
    }
  } catch {
    return { y: date.getUTCFullYear(), mo: date.getUTCMonth() + 1, d: date.getUTCDate(), h: date.getUTCHours(), mi: date.getUTCMinutes(), weekday: date.getUTCDay() }
  }
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** "HH:mm" local clock time of an instant in `tz` (IANA or fixed offset). */
export function fmtClock(date: Date, tz: string): string {
  const p = zonedParts(date, tz)
  return `${pad2(p.h)}:${pad2(p.mi)}`
}

// ── Julian day ───────────────────────────────────────────────────────────────

export function jdFromDate(ms: number): number {
  return ms / 86400000 + 2440587.5
}

export function dateFromJD(jd: number): Date {
  return new Date((jd - 2440587.5) * 86400000)
}

/** Julian centuries from J2000 (TT approximation). */
export function julianCenturies(jd: number): number {
  return (jd + 69.2 / 86400 - 2451545.0) / 36525
}

// ── Nutation (low precision, ~0.5″ accuracy — Meeus) ────────────────────────

export function nutation(T: number): { dpsi: number; deps: number } {
  const L = wrap360(280.4665 + 36000.7698 * T)          // mean longitude Sun
  const Lp = wrap360(218.3165 + 481267.8813 * T)        // mean longitude Moon
  const Om = wrap360(125.04452 - 1934.13626 * T)        // lunar node
  const s = (x: number) => Math.sin(x * DEG)
  const c = (x: number) => Math.cos(x * DEG)
  const dpsi = -17.20 * s(Om) - 1.32 * s(2 * L) - 0.23 * s(2 * Lp) + 0.21 * s(2 * Om)   // arcsec
  const deps = 9.20 * c(Om) + 0.57 * c(2 * L) + 0.10 * c(2 * Lp) - 0.09 * c(2 * Om)     // arcsec
  return { dpsi: dpsi / 3600, deps: deps / 3600 }
}

export function meanObliquity(T: number): number {
  return 23.439291111 - 0.013004167 * T - 1.638888e-7 * T * T + 5.036111e-7 * T * T * T
}

export function trueObliquity(T: number): number {
  return meanObliquity(T) + nutation(T).deps
}

export type Vec3 = [number, number, number]

// ── Rotation helpers (active rotations of column vectors) ────────────────────

function rotX(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a), s = Math.sin(a)
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]
}
function rotY(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a), s = Math.sin(a)
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]
}
function rotZ(v: Vec3, a: number): Vec3 {
  const c = Math.cos(a), s = Math.sin(a)
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]
}

/** IAU-1976 precession: J2000 equatorial → mean equator of date.
 * Active-vector composition of the classical passive R3(−z)R2(θ)R3(−ζ). */
export function precessEQJtoEQD(v: Vec3, T: number): Vec3 {
  const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) / 3600 * DEG
  const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) / 3600 * DEG
  const theta = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) / 3600 * DEG
  return rotZ(rotY(rotZ(v, zeta), -theta), z)
}

/** Ecliptic-of-date longitude/latitude from an EQJ (J2000 equatorial) vector. */
export function eqjToEclipticOfDate(x: number, y: number, z: number, T: number): { lon: number; lat: number } {
  const v = precessEQJtoEQD([x, y, z], T)
  const eps = meanObliquity(T) * DEG
  const e = rotX(v, -eps)             // mean ecliptic of date
  const { dpsi } = nutation(T)
  const t = rotZ(e, dpsi * DEG)       // true ecliptic of date (λ_true = λ_mean + Δψ)
  const lon = wrap360(Math.atan2(t[1], t[0]) / DEG)
  const lat = Math.atan2(t[2], Math.hypot(t[0], t[1])) / DEG
  return { lon, lat }
}

/** Ecliptic-of-date UNIT vector → equatorial-of-date unit vector (uses true obliquity). */
export function eclToEquatorial(lonDeg: number, latDeg: number, epsTrueDeg: number): Vec3 {
  const lo = lonDeg * DEG, la = latDeg * DEG, eps = epsTrueDeg * DEG
  const x = Math.cos(la) * Math.cos(lo)
  const y = Math.cos(la) * Math.sin(lo)
  const z = Math.sin(la)
  // ecliptic → equatorial: rotate by +eps about x
  return [x, y * Math.cos(eps) - z * Math.sin(eps), y * Math.sin(eps) + z * Math.cos(eps)]
}

// ── Sidereal time ────────────────────────────────────────────────────────────

/** Greenwich APPARENT sidereal time in degrees (via astronomy-engine). */
export function gastDeg(jdUT: number): number {
  const d = new Date((jdUT - 2440587.5) * 86400000)
  return wrap360(SiderealTime(d) * 15)
}

/** Local apparent sidereal time in degrees. */
export function lstDeg(jdUT: number, lonEast: number): number {
  return wrap360(gastDeg(jdUT) + lonEast)
}

// ── Horizon math ─────────────────────────────────────────────────────────────

export interface Horizontal {
  alt: number
  azNorth: number   // azimuth measured from North, increasing Eastward
}

/** Horizontal (alt/az) of an equatorial-of-date direction (RA, dec) for observer lat. */
export function equatorialToHorizontal(raDeg: number, decDeg: number, lst: number, latDeg: number): Horizontal {
  const H = (lst - raDeg) * DEG
  const dec = decDeg * DEG
  const lat = latDeg * DEG
  const sinAlt = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)
  const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt))) / DEG
  // azimuth from south, positive westward: then convert to north-based
  const azSouth = Math.atan2(Math.sin(H) * Math.cos(dec), Math.cos(dec) * Math.sin(lat) * Math.cos(H) - Math.sin(dec) * Math.cos(lat))
  const azNorth = wrap360(azSouth / DEG + 180)
  return { alt, azNorth }
}

export function unit(v: Vec3): Vec3 {
  const n = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / n, v[1] / n, v[2] / n]
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
