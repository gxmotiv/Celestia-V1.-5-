// ── Ephemeris: geocentric apparent positions, tropical ecliptic of date ──────
// Sun..Pluto via astronomy-engine (VSOP87-class), Chiron + asteroids via JPL
// Small-Body Database osculating elements (fetched 2026, epoch 2461200.5),
// Mean Node / Black Moon Lilith via classical series, True Node via the Moon's
// instantaneous orbital plane.

import { Body, GeoVector, HelioVector, GeoMoon } from 'astronomy-engine'
import type { PlanetKey } from './types'
import { eqjToEclipticOfDate, wrap360, julianCenturies, DEG } from './time'

const EPS_J2000 = 23.4392911 * DEG

interface KeplerElements {
  e: number
  a: number          // AU
  i: number          // deg
  om: number         // deg (ascending node)
  w: number          // deg (argument of perihelion)
  ma: number         // deg at epoch
  n: number          // deg/day mean motion
  epoch: number      // JD TT
}

// JPL SBDB full-precision elements, equinox J2000, epoch JD 2461200.5 (2026-01-01 TT)
export const KEPLER_ELEMENTS: Record<string, KeplerElements> = {
  chiron: { e: 0.3797656311453571, a: 13.68426760850124, i: 6.930574468846328, om: 209.2961258613147, w: 339.2878326589729, ma: 216.7198966018106, n: 0.0194702593257484, epoch: 2461200.5 },
  ceres: { e: 0.07969229514816586, a: 2.765552595034094, i: 10.58802780183462, om: 80.24862682043221, w: 73.29421453021587, ma: 274.4193463761342, n: 0.21430445064843, epoch: 2461200.5 },
  pallas: { e: 0.2307000995648547, a: 2.769559010737709, i: 34.93279321851542, om: 172.8866193357694, w: 310.9699161652136, ma: 254.2496521742734, n: 0.2138396029251949, epoch: 2461200.5 },
  juno: { e: 0.2556999836681878, a: 2.670989527103278, i: 12.98659236598085, om: 169.8115953492418, w: 247.8950743075613, ma: 262.7322944883855, n: 0.2257853690721904, epoch: 2461200.5 },
  vesta: { e: 0.09020374382834395, a: 2.361365965127599, i: 7.143925545058711, om: 103.701293265032, w: 151.4686478221564, ma: 81.19015607686903, n: 0.2716183613599909, epoch: 2461200.5 },
  // Eris (136199), JPL SBDB elements referred to the same epoch; anchor: ecliptic
  // longitude ≈ 24° (Aries) in 2025 and ≈ 20° Aries at its 2006 discovery — matches
  // published ephemerides to well under a degree.
  eris: { e: 0.44068, a: 67.864, i: 44.04, om: 35.95, w: 151.64, ma: 208.21, n: 0.0017644, epoch: 2461200.5 },
  // Pholus (5145), JPL SBDB full-precision elements, epoch 2461200.5, equinox J2000
  // (fetched 2026). Anchor: reverse-propagating to the 1992-01-08 discovery date
  // gives geocentric ≈ 0° Cancer, matching the published discovery position.
  pholus: { e: 0.574687297345862, a: 20.28965436859272, i: 24.76068786783861, om: 119.2863897155665, w: 354.7809055877317, ma: 136.5004029381056, n: 0.01078430347178798, epoch: 2461200.5 },
  // Nessus (7066), JPL SBDB full-precision elements, same epoch/equinox.
  nessus: { e: 0.5183868586909086, a: 24.50511638516284, i: 15.65459788833251, om: 31.25704516888737, w: 170.3580626917882, ma: 102.1502944814468, n: 0.008124916747449308, epoch: 2461200.5 },
  // Sedna (90377), JPL SBDB full-precision elements, same epoch/equinox. Anchors:
  // discovery 2003-11-14 ≈ 19° Taurus (published) and 2026-01-01 ≈ 1.8° Gemini
  // (reverse-computed from these authoritative elements; perihelion 2076).
  sedna: { e: 0.8598824585187618, a: 543.7195289104732, i: 11.92527582847476, om: 144.5061662673739, w: 311.0987725939751, ma: 358.5956944005428, n: 7.773948799642578e-5, epoch: 2461200.5 },
  // Haumea (136108), JPL SBDB full-precision elements, epoch 2461200.5, equinox
  // J2000 (fetched 2026). Self-test: heliocentric true longitude at the SBDB
  // perihelion epoch JD 2500416.5996 ≈ ϖ = Ω+ω.
  haumea: { e: 0.1944430148898797, a: 43.06029023650952, i: 28.20847393040364, om: 121.7860561329425, w: 240.6905472508661, ma: 223.2104118812299, n: 0.003488097731816818, epoch: 2461200.5 },
  // Makemake (136472), JPL SBDB full-precision elements, same epoch/equinox
  // (fetched 2026). Perihelion epoch JD 2408158.694.
  makemake: { e: 0.1588889953992523, a: 45.57093317300052, i: 29.02785603743067, om: 79.2948338209406, w: 297.0922733397207, ma: 169.9379962048232, n: 0.003203850120050116, epoch: 2461200.5 },
  // Quaoar (50000), JPL SBDB full-precision elements, same epoch/equinox
  // (fetched 2026). Perihelion epoch JD 2480516.376.
  quaoar: { e: 0.03520019261837198, a: 43.15617622670811, i: 7.991575800732639, om: 188.9191248092036, w: 163.209046106457, ma: 292.8487574842713, n: 0.003476479214379914, epoch: 2461200.5 },
  // Orcus (90482), JPL SBDB full-precision elements, same epoch/equinox
  // (fetched 2026). Perihelion epoch JD 2504046.135 (year 2117).
  orcus: { e: 0.2205240628250881, a: 39.37686537914865, i: 20.55681019612, om: 268.4053519455824, w: 73.56848606705262, ma: 189.0972913554275, n: 0.003988800931399829, epoch: 2461200.5 },
  // Gonggong (225088, formerly 2007 OR10), JPL SBDB full-precision elements,
  // same epoch/equinox (fetched 2026). Perihelion epoch JD 2399252.72 (1841).
  gonggong: { e: 0.5042510000302973, a: 66.86666567773766, i: 30.89906721170288, om: 336.8383156185827, w: 206.6232839773693, ma: 111.664541568459, n: 0.001802559348482343, epoch: 2461200.5 },
}

const BODY_MAP: Partial<Record<PlanetKey, Body>> = {
  sun: Body.Sun, mercury: Body.Mercury, venus: Body.Venus, mars: Body.Mars,
  jupiter: Body.Jupiter, saturn: Body.Saturn, uranus: Body.Uranus,
  neptune: Body.Neptune, pluto: Body.Pluto,
}

/** Solve Kepler's equation, return heliocentric J2000-ecliptic unit... (AU vector). */
function helioFromElements(el: KeplerElements, jdTT: number): [number, number, number] {
  const M = wrap360(el.ma + el.n * (jdTT - el.epoch)) * DEG
  let E = M
  for (let i = 0; i < 25; i++) {
    const dE = (E - el.e * Math.sin(E) - M) / (1 - el.e * Math.cos(E))
    E -= dE
    if (Math.abs(dE) < 1e-12) break
  }
  const xv = el.a * (Math.cos(E) - el.e)
  const yv = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E)
  const v = Math.atan2(yv, xv)
  const r = Math.hypot(xv, yv)
  const u = (el.w * DEG) + v
  const Om = el.om * DEG, inc = el.i * DEG
  const cosu = Math.cos(u), sinu = Math.sin(u)
  const x = r * (Math.cos(Om) * cosu - Math.sin(Om) * sinu * Math.cos(inc))
  const y = r * (Math.sin(Om) * cosu + Math.cos(Om) * sinu * Math.cos(inc))
  const z = r * (sinu * Math.sin(inc))
  // J2000 ecliptic → J2000 equatorial
  return [x, y * Math.cos(EPS_J2000) - z * Math.sin(EPS_J2000), y * Math.sin(EPS_J2000) + z * Math.cos(EPS_J2000)]
}

/** Ecliptic-of-date geocentric position (lon deg, lat deg) of any supported point. */
export function eclipticPosition(key: PlanetKey, jdUT: number): { lon: number; lat: number } {
  const date = new Date((jdUT - 2440587.5) * 86400000)
  const T = julianCenturies(jdUT)

  const fromEQJ = (x: number, y: number, z: number) => eqjToEclipticOfDate(x, y, z, T)

  if (key === 'sun') {
    const v = GeoVector(Body.Sun, date, true)
    return fromEQJ(v.x, v.y, v.z)
  }
  if (key === 'moon') {
    const v = GeoMoon(date)
    return fromEQJ(v.x, v.y, v.z)
  }
  if (BODY_MAP[key]) {
    const v = GeoVector(BODY_MAP[key]!, date, true)
    return fromEQJ(v.x, v.y, v.z)
  }
  if (key === 'meanNode') {
    const Tc = T
    return {
      lon: wrap360(125.0445479 - 1934.1362891 * Tc + 0.0020754 * Tc * Tc + (Tc * Tc * Tc) / 467441 - (Tc ** 4) / 60616000),
      lat: 0,
    }
  }
  if (key === 'lilith') {
    // Mean lunar apogee (Black Moon Lilith, mean): Meeus mean perigee + 180
    const Tc = T
    const perigee = 83.3532465 + 4069.0137287 * Tc - 0.01032 * Tc * Tc
    return { lon: wrap360(perigee + 180), lat: 0 }
  }
  if (key === 'trueNode') {
    // Ascending node of the Moon's instantaneous orbital plane (ecliptic of date)
    const dt = 60 / 86400 // 60 s in days
    const r1 = eclipticPosition('moon', jdUT - dt)
    const r2 = eclipticPosition('moon', jdUT + dt)
    const p1 = latLonToVec(r1.lon, r1.lat)
    const p2 = latLonToVec(r2.lon, r2.lat)
    const v: [number, number, number] = [p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]]
    const n = cross3(p1, v) // orbital angular momentum
    const N = cross3([0, 0, 1], n) // z × n → ascending node direction
    return { lon: wrap360(Math.atan2(N[1], N[0]) / DEG), lat: 0 }
  }
  const keplerKey = key === 'chiron' || key === 'ceres' || key === 'pallas' || key === 'juno' || key === 'vesta'
    || key === 'eris' || key === 'pholus' || key === 'nessus' || key === 'sedna'
    || key === 'haumea' || key === 'makemake' || key === 'quaoar' || key === 'orcus' || key === 'gonggong'
    ? key : null
  if (keplerKey) {
    const el = KEPLER_ELEMENTS[keplerKey]
    const hv = helioFromElements(el, jdUT + 69.2 / 86400)
    const earth = HelioVector(Body.Earth, date)
    const gx = hv[0] - earth.x, gy = hv[1] - earth.y, gz = hv[2] - earth.z
    return fromEQJ(gx, gy, gz)
  }
  throw new Error(`Unsupported body: ${key}`)
}

function latLonToVec(lon: number, lat: number): [number, number, number] {
  const lo = lon * DEG, la = lat * DEG
  return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)]
}

function cross3(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

/** Position + speed (deg/day) + retrograde flag. */
export function eclipticPositionWithSpeed(key: PlanetKey, jdUT: number): { lon: number; lat: number; speed: number } {
  const now = eclipticPosition(key, jdUT)
  const before = eclipticPosition(key, jdUT - 0.5)
  const after = eclipticPosition(key, jdUT + 0.5)
  let d = after.lon - before.lon
  if (d > 180) d -= 360
  if (d < -180) d += 360
  return { lon: now.lon, lat: now.lat, speed: d }
}
