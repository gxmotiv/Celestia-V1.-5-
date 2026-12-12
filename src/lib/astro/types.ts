// ── Core astrology type definitions ─────────────────────────────────────────

export type PlanetKey =
  | 'sun' | 'moon' | 'mercury' | 'venus' | 'mars'
  | 'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'pluto'
  | 'chiron' | 'lilith' | 'meanNode' | 'trueNode'
  | 'ceres' | 'pallas' | 'juno' | 'vesta'
  | 'pholus' | 'nessus' | 'eris' | 'sedna'
  | 'haumea' | 'makemake' | 'quaoar' | 'orcus' | 'gonggong'

export interface NodeApsisRow {
  key: string
  label: string
  northNode: number          // heliocentric ascending node longitude, ecliptic of date
  peri: number               // perihelion longitude (ϖ = Ω + ω), ecliptic of date
  southNode: number
  apo: number
  note: string
}

export interface HeliacalRow {
  star: string
  starLon: number
  elong: number              // star longitude minus Sun longitude, −180..180 (east positive)
  status: string
  zone: 'rising' | 'beams' | 'setting' | 'acronychal' | 'fardistant'
  keywords: string
}

export interface DerivativeRow {
  key: PlanetKey
  ownHouse: number
  ownSign: string
  d2: number; d3: number; d5: number; d7: number; d10: number   // derived house numbers
}

export type AngleKey = 'asc' | 'mc' | 'dsc' | 'ic' | 'vertex' | 'eastPoint' | 'antivertex' | 'coAscendant' | 'munkaseyCoAsc' | 'mundaneCoAsc'

export type AspectKey =
  | 'conjunction' | 'opposition' | 'trine' | 'square' | 'sextile'
  | 'quincunx' | 'semisextile' | 'semisquare' | 'sesquiquadrate'
  | 'quintile' | 'biquintile' | 'decile' | 'tredecile'
  | 'novile' | 'binovile' | 'quadranovile'
  | 'septile' | 'bisaptile' | 'quindecile'
  | 'vigintile'

export type HouseSystem =
  | 'auto'
  | 'placidus' | 'koch' | 'whole' | 'equal' | 'equalmc'
  | 'porphyry' | 'campanus' | 'regiomontanus'
  | 'meridian' | 'morinus'
  | 'topocentric' | 'sripati' | 'vehlow' | 'horizon'
  | 'kratz' | 'kepler'

export type Element = 'fire' | 'earth' | 'air' | 'water'
export type Mode = 'cardinal' | 'fixed' | 'mutable'
export type Sect = 'day' | 'night'

export interface BodyPosition {
  key: PlanetKey
  lon: number          // ecliptic longitude of date (deg 0-360)
  lat: number          // ecliptic latitude (deg)
  speed: number        // deg/day, negative = retrograde
  retro: boolean
  signIndex: number    // 0-11
  degInSign: number    // 0-29.999
  degString: string    // e.g. "17°42′"
  house: number        // 1-12 (0 = unresolved / unknown birth time)
}

export interface AnglePosition {
  key: AngleKey
  lon: number
  signIndex: number
  degInSign: number
  degString: string
}

export interface AspectHit {
  a: PlanetKey | AngleKey
  b: PlanetKey | AngleKey
  type: AspectKey
  orb: number         // signed orb in degrees (negative = tighter than exact)
  orbAbs: number
  applying: boolean
  major: boolean
  strength: number    // 0-100 relative weight for display
}

export interface PatternHit {
  kind: string        // e.g. 'Grand Trine', 'T-Square', 'Stellium'...
  points: string[]
  detail: string
}

export interface Balance {
  elements: Record<Element, number>
  modes: Record<Mode, number>
  hemispheres: { north: number; south: number; east: number; west: number }
  chartShape: { kind: string; detail: string } | null   // Jones pattern (Bundle/Bowl/Bucket/Locomotive/Splay/Splash), computed live
  sect: Sect | null
}

export interface DignityRow {
  key: PlanetKey
  dignities: string[]          // e.g. ['Domicile', 'Triplicity (day)']
  score: number                // essential dignity score (-5..+9)
  notes: string
}

export interface AlmutenResult {
  candidates: { key: PlanetKey; score: number; breakdown: string }[]
  winner: PlanetKey
  chartRuler: { traditional: string; modern: string | null }
}

export interface ArabicPart {
  key: string
  name: string
  lon: number
  signIndex: number
  degInSign: number
  degString: string
  house: number
  formula: string
}

export interface DecanDuad {
  key: PlanetKey | AngleKey
  decanRulerSign: number
  decanRulerPlanet: string
  duadSign: number
  duadRulerPlanet: string
}

export interface StarContact {
  star: string
  starLon: number
  starLat: number
  magnitude: number
  target: PlanetKey | AngleKey
  orb: number
  keywords: string
}

export interface MidpointHit {
  a: string
  b: string
  midpoint: number
  target: PlanetKey | AngleKey
  orb: number
}

export interface AntisciaHit {
  a: PlanetKey | AngleKey
  b: PlanetKey | AngleKey
  kind: 'antiscia' | 'contra-antiscia'
  orb: number
}

export interface DraconicHit {
  point: PlanetKey
  draconicLon: number
  natalTarget: PlanetKey | AngleKey
  orb: number
}

export interface Profection {
  age: number
  house: number
  signIndex: number
  lord: string
  monthSignIndex: number
}

export interface ChartInput {
  name: string
  date: string        // YYYY-MM-DD (local civil date at place)
  time: string        // HH:mm (24h local); seconds "HH:mm:ss" also accepted (used by mundane charts)
  knownTime: boolean  // false = time unknown, uses 12:00 and disables angles
  tz: string          // IANA timezone
  lat: number
  lon: number         // east positive
  place: string
  houseSystem: HouseSystem
}

// ── Advanced-technique structures (declinations, conditions, ZR, etc.) ───────

export interface DeclinationInfo { key: PlanetKey; decl: number; oob: boolean }

export interface DeclinationAspect { a: PlanetKey; b: PlanetKey; kind: 'parallel' | 'contraparallel'; orb: number }

export interface BodyCondition {
  key: PlanetKey
  cazimi: boolean
  combust: boolean
  underBeams: boolean
  oriental: boolean | null   // morning star (rises before the Sun); null = not applicable
  speedNote: string
}

export interface ReceptionPair { a: PlanetKey; b: PlanetKey; by: 'domicile' | 'exaltation' | 'mixed'; note: string }

export interface DispositorChain { planet: PlanetKey; chain: PlanetKey[]; final: string }  // final: planet key | 'self-ruled' | 'loop'

export interface DispositorTree {
  chains: DispositorChain[]
  finalDispositors: PlanetKey[]
  selfRuled: PlanetKey[]
}

export interface LunarPhaseInfo {
  angle: number           // Moon-Sun elongation 0-360
  index: number           // 0-7
  name: string
  illum: number           // illuminated fraction 0-100
  interpretation: string
}

export interface ZRSpan {
  level: 1 | 2
  signIndex: number
  startAge: number
  endAge: number
  lotb: boolean
  peak: boolean
  current: boolean
}

export interface ZRReport {
  lot: string             // 'Spirit' | 'Fortune'
  lotSignIndex: number
  lotDegString: string
  spansL1: ZRSpan[]
  spansL2: ZRSpan[]       // flattened, ages in years
  currentL1: ZRSpan | null
  currentL2: ZRSpan | null
  currentAge: number
}

export interface PrenatalEclipse {
  kind: 'solar' | 'lunar'
  dateUTC: string
  lon: number
  signIndex: number
  degString: string
  contacts: { key: PlanetKey | AngleKey; orb: number }[]
}

export interface StarParan { name: string; angle: 'rising' | 'culminating' | 'setting' | 'on the IC'; orb: number; keywords: string }

/** Brady day-paran: a fixed star and a planet each reach one of the four angles
 *  within Brady's 2-minutes-of-time orb, scanned over the whole local birth day. */
export interface StarParanHit {
  star: string
  starAngle: 'rising' | 'culminating' | 'setting' | 'on the IC'
  starKeywords: string
  planet: PlanetKey
  planetAngle: 'rising' | 'culminating' | 'setting' | 'on the IC'
  minutes: number      // |Δt| between the star's and the planet's angle events (minutes of time)
  localTime: string    // local clock time of the star's angle event (HH:mm)
  phrase: string
}

/** Cosmobiology midpoint tree: a planet sitting on an A/B midpoint axis
 *  (conjunct the midpoint or its opposition point) within the tree orb. */
export interface MidpointTreeHit {
  a: PlanetKey | AngleKey
  b: PlanetKey | AngleKey
  target: PlanetKey | AngleKey
  midpoint: number
  kind: 'conjunct' | 'opposition axis'
  orb: number
}

export interface CriticalDegree { key: PlanetKey; note: string }

export interface AriesPointHit { key: PlanetKey; point: 'Aries Point' | 'Cancer Point' | 'Libra Point' | 'Capricorn Point'; orb: number }

export interface DayHourInfo {
  dayRuler: string
  hourRuler: string
  hourIndex: number       // 0-23, first hour after sunrise = 0
  sunriseUTC: string | null
  sunsetUTC: string | null
}

export interface VocInfo {
  isVoid: boolean
  untilUTC: string | null
  nextSign: string | null
  note: string
}

export interface ChartData {
  input: ChartInput
  jdUT: number
  positions: Record<string, BodyPosition>
  angles: Record<AngleKey, AnglePosition>
  houseCusps: number[]                 // [1..12] ecliptic longitudes
  houseSystemUsed: HouseSystem
  houseFallbackNote: string | null
  aspects: AspectHit[]
  patterns: PatternHit[]
  balances: Balance
  dignities: DignityRow[]
  almuten: AlmutenResult
  parts: ArabicPart[]
  decans: DecanDuad[]
  stars: StarContact[]
  midpoints: MidpointHit[]
  midpointTrees: MidpointTreeHit[]
  antiscia: AntisciaHit[]
  draconicHits: DraconicHit[]
  profection: Profection | null
  sabian: { sun: string; moon: string; asc: string | null }
  // ── advanced additions ──
  declinations: DeclinationInfo[]
  declinationAspects: DeclinationAspect[]
  conditions: BodyCondition[]
  receptions: ReceptionPair[]
  dayHour: DayHourInfo | null
  dispositor: DispositorTree
  lunarPhase: LunarPhaseInfo | null
  zr: { spirit: ZRReport; fortune: ZRReport }
  prenatalEclipses: PrenatalEclipse[]
  starParans: StarParan[]
  starParanTable: StarParanHit[]
  criticalDegrees: CriticalDegree[]
  ariesPoint: AriesPointHit[]
  errors: string[]
}
