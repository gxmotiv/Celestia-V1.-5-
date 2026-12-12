// ── Vedic (Jyotisha) type definitions ────────────────────────────────────────
// Everything here is computed in the SIDEREAL zodiac (default Lahiri/Chitrapaksha
// ayanamsa) with whole-sign houses, per classical Parashari practice.

import type { ChartInput } from './types'

export type VedicAyanamsa = 'lahiri' | 'kp' | 'fagan-bradley'

/** The nine grahas: the seven classical planets plus the two lunar nodes. */
export type GrahaKey = 'sun' | 'moon' | 'mars' | 'mercury' | 'jupiter' | 'venus' | 'saturn' | 'rahu' | 'ketu'

export interface VedicGraha {
  key: GrahaKey
  name: string            // Surya, Chandra...
  sanskrit: string
  glyph: string
  color: string
  lon: number             // sidereal longitude 0-360
  speed: number           // deg/day (0 for nodes)
  retro: boolean
  sign: number            // 0-11 sidereal rasi
  degInSign: number
  degString: string       // "17°42′"
  nakshatra: number       // 0-26
  nakshatraName: string
  nakshatraLord: GrahaKey
  pada: number            // 1-4
  dignity: string         // Exalted / Moolatrikona / Own / Great friend / Friend / Neutral / Enemy / Great enemy / Debilitated
  combust: boolean
  gandanta: boolean
  house: number           // whole-sign house from the lagna (1-12)
  avastha: { baladi: string; deeptadi: string; jagradadi: string; lajjitadi: string; sayanadi: string; chesta: string }   // degree & motion states
}

export interface PanchangaInfo {
  tithiIndex: number          // 0-29
  tithiName: string
  paksha: 'Shukla' | 'Krishna'
  tithiPct: number            // 0-100 progress through the current tithi
  vara: { name: string; lord: GrahaKey }
  nakshatraIndex: number
  nakshatraName: string
  nakshatraPada: number
  nakshatraLord: GrahaKey
  yogaIndex: number           // 0-26
  yogaName: string
  yogaAuspicious: boolean
  karanaIndex: number         // 0-59
  karanaName: string
  sunriseJD: number | null
  sunsetJD: number | null
  sunriseClock: string | null
  sunsetClock: string | null
  moonSunElong: number        // sidereal Moon − Sun elongation 0-360
  note: string
}

/** One span of a Vimśottari daśā at any level of the tree (mahā → antar →
 *  pratyantar → sūkṣma → prāṇa). All five levels share this shape. */
export interface DashaSpan {
  lord: GrahaKey
  start: Date
  end: Date
  startJD: number
  endJD: number
  current: boolean
}

export interface MahaDasha extends DashaSpan {
  antardashas: Antardasha[]
}

export interface Antardasha extends DashaSpan {
  parentLord: GrahaKey
  pratyantardashas?: DashaSpan[]
}

export interface VimshottariReport {
  birthNakshatra: string
  nakshatraLord: GrahaKey
  cycleStartLord: GrahaKey
  elapsedInFirstDasha: number   // years elapsed of the first mahadasha at birth
  balanceAtBirth: number        // years remaining of the first mahadasha
  mahaDashas: MahaDasha[]
  currentMaha: MahaDasha | null
  currentAntar: Antardasha | null
  currentPratyantar: DashaSpan | null
  currentSukshma: DashaSpan | null
  currentPrana: DashaSpan | null
  note: string
}

export interface VargaPosition { key: GrahaKey | 'lagna'; lon: number; sign: number; degString: string }

export interface VargaChart {
  d: number                 // division number
  name: string
  purpose: string
  positions: VargaPosition[]
}

export interface BAVRow {
  planet: GrahaKey
  bindus: number[]          // 12 sign bindus after trikona & ekadhipatya shodhana
  total: number
  rawBindus: number[]       // before reductions (prastara counts)
}

export interface AshtakavargaReport {
  bav: BAVRow[]             // 7 planets
  lagnaBAV: { bindus: number[]; total: number } | null
  sav: number[]             // 12 sign totals (sum of the seven planetary BAVs)
  savTotal: number          // 337 when unreduced school; with reductions it varies
  prastara: Record<string, Record<string, number[]>>  // [planet][ref] → 12 sign bindu marks
  strongestSign: number
  weakestSign: number
  transitBindus: { sign: number; sav: number; graha: string; binduSign: number; benefic: boolean; bav?: number; kaksha?: string }[]
  note: string
}

export interface ShadbalaRow {
  key: GrahaKey
  name: string
  sthana: { uchcha: number; saptavargaja: number; ojayugma: number; kendradi: number; drekkana: number; total: number }
  dig: number
  kala: { nathonnatha: number; paksha: number; tribhaga: number; varsha: number; masa: number; dina: number; hora: number; ayana: number; total: number }
  chesta: number
  naisargika: number
  drik: number
  yuddha: number            // planetary-war adjustment (BPHS 27.20): victor +, vanquished −
  totalVirupas: number
  totalRupas: number
  requiredVirupas: number
  strong: boolean
  ishta: number
  kashta: number
  motionClass: string
}

export interface VedicYoga {
  name: string
  sanskrit: string
  kind: 'auspicious' | 'challenging' | 'informational'
  detail: string
  members: GrahaKey[]
}

export interface CharaKaraka {
  key: GrahaKey
  name: string             // Atmakaraka...
  role: string
  degree: number           // degree within its sign (nodes: 30−deg handled by caller)
  sign: number
}

export interface ArudhaPada {
  label: string            // A1 (AL), A2...
  house: number            // the bhava it is the pada of (1 = lagna)
  sign: number
  degString: string
}

export interface JaiminiReport {
  karakas: CharaKaraka[]
  karakamsa: number        // sign of the Atmakaraka's navamsa
  atmakarakaSign: number
  atmakarakaNavamsaSign: number
  arudhas: ArudhaPada[]
  al: ArudhaPada           // AL = Arudha Lagna
  ul: ArudhaPada           // UL = Arudha of the 7th
  charaDasha: { sign: number; signName: string; start: Date; end: Date; current: boolean; antars: { sign: number; signName: string; start: Date; end: Date; current: boolean }[] }[]
  currentChara: { sign: number; signName: string; start: Date; end: Date; current: boolean; antars: { sign: number; signName: string; start: Date; end: Date; current: boolean }[] } | null
  note: string
}

export interface UpagrahaRow {
  name: string
  lon: number
  sign: number
  degString: string
  house: number
  formula: string
}

export interface GocharaRow {
  graha: GrahaKey
  transitSign: number
  transitDegString: string
  houseFromMoon: number    // 1-12 counted from the natal Moon
  houseFromLagna: number
  benefic: boolean         // classical gochara vedha table
  retro: boolean
  note: string
}

export interface DoshaReport {
  sadeSati: {
    active: boolean
    phase: string
    detail: string
    peak: boolean
    dates: {
      phaseStart: string | null   // sustained entry into the current phase's sign
      phaseEnd: string | null     // entry into the next sign (or the final exit for the setting phase)
      nextStart: string | null    // next sustained entry into the 12th from the Moon (when inactive)
    }
  }
  mangalDosha: { present: boolean; houses: number[]; detail: string }
  kalaSarpa: { present: boolean; type: string; detail: string }
  kemadruma: { present: boolean; detail: string }
  gandanta: string[]
  combust: string[]
}

export interface VarshaLagna {
  varshaLagnaSign: number
  munthaSign: number
  munthaDeg: number
  yearLord: GrahaKey
  age: number
  positions: VargaPosition[]
  tajikaAspects: { a: GrahaKey | 'lagna'; b: GrahaKey | 'lagna'; angle: number; kind: string; applying: boolean; orb: number }[]
  note: string
}

export interface MuhurtaDay {
  date: string             // YYYY-MM-DD local
  weekday: string
  sunrise: string | null
  sunset: string | null
  tithi: string
  nakshatra: string
  tara: string             // tara bala from the janma nakshatra (9 taras)
  taraKind: 'good' | 'bad' | 'neutral'
  yoga: string
  karana: string
  rahuKala: string | null
  yamaganda: string | null
  gulikaKala: string | null
  abhijit: string | null
  score: number            // 0-100 daily quality (panchanga + avoiding rahu kala)
  note: string
}

export interface PrashnaResult {
  jdUT: number
  moment: string
  lagnaSign: number
  lagnaDegString: string
  lagnaLord: GrahaKey
  moonSign: number
  moonNakshatra: string
  moonLord: GrahaKey
  positions: VargaPosition[]
  judgment: string[]
  karyasiddhi: 'favourable' | 'mixed' | 'unfavourable'
}

export interface RemedyRow {
  graha: GrahaKey
  reason: string           // weak/afflicted reason
  gem: string
  metal: string
  mantra: string
  count: number
  day: string
  deity: string
}

/** One span of the Yogini daśā — the classical 36-year cycle of eight yogas. */
export interface YoginiSpan {
  name: string
  lord: GrahaKey
  start: Date
  end: Date
  startJD: number
  endJD: number
  years: number
  current: boolean
  antars: YoginiAntar[]   // eight bhuktis, cyclic order opening with the maha lord
}

/** One Yogini antardaśā (bhukti): mahayogini years × bhukti yoga years ÷ 36. */
export interface YoginiAntar {
  name: string
  lord: GrahaKey
  start: Date
  end: Date
  startJD: number
  endJD: number
  years: number
  current: boolean
}

/** One span of the Aṣṭottarī daśā (BPHS Sarga 47): mahādaśās of the 108-year
 *  cycle (Ketu excluded) or the eight antardaśās of any mahādaśā. */
export interface AshtottariSpan {
  lord: GrahaKey
  start: Date
  end: Date
  startJD: number
  endJD: number
  years: number
  current: boolean
  antars: AshtottariSpan[]
}

export interface AshtottariReport {
  applies: boolean
  applicability: string          // why the condition holds or fails
  startLord: GrahaKey
  bhabhogaYears: number          // dasha-years the janma nakshatra represents
  elapsedYears: number           // of the first mahādaśā, before birth
  balanceYears: number           // balance at birth
  mahas: AshtottariSpan[]
  currentMaha: AshtottariSpan | null
  currentAntar: AshtottariSpan | null
  note: string
}

/** One classical Tajika saham (sensitive point), A − B + Lagna with the
 *  day/night reversal and the 30° adjustment. */
export interface SahamRow {
  name: string
  meaning: string
  lon: number
  sign: number
  degString: string
  house: number
  formula: string                // the formula actually applied
  adjusted: boolean              // 30° added by the classical rule
}

export interface YoginiReport {
  spans: YoginiSpan[]
  current: YoginiSpan | null
  order: string[]          // the eight yoga names in their run order from birth
  balanceYears: number     // balance of the opening yoga at birth (Bhayat/Bhabhog rule)
  note: string
}

// ── Krishnamurti Paddhati (KP) ───────────────────────────────────────────────

/** One KP line: a cusp or a graha with its sidereal (KP ayanamsa) longitude,
 *  nakshatra (star) lord and Vimshottari-proportioned sub-lord. */
export interface KPRow {
  body: string              // "Cusp 1" … "Cusp 12" or the graha name
  lon: number               // sidereal longitude (KP ayanamsa)
  sign: number
  degString: string
  nakshatra: string
  starLord: GrahaKey
  subLord: GrahaKey
}

export interface KPReport {
  ayanamsaValue: number
  ayanamsaString: string
  cusps: KPRow[]            // 12 Placidus cusps
  planets: KPRow[]          // 9 grahas
  note: string
}

// ── Special lagnas (BPHS ch.26) ─────────────────────────────────────────────

export interface SpecialLagnaRow {
  name: string
  sanskrit: string
  lon: number
  sign: number
  degString: string
  house: number
  rule: string
}

// ── Argala & viṣArgala (BPHS ch.30) ─────────────────────────────────────────

export interface ArgalaRow {
  house: number                         // the bhava receiving the intervention
  argala: { from: string; grahas: GrahaKey[] }[]      // donors from 2nd/4th/11th
  vipreet: { from: string; grahas: GrahaKey[] }[]     // donors from 12th/3rd/10th
  netArgala: boolean                    // argala outweighs the counter-intervention
}

// ── Dinacharya: horas & choghadiyas of a day ────────────────────────────────

export interface HoraSpan {
  start: string
  end: string
  lord: GrahaKey
  night: boolean
}

export interface ChoghadiyaSpan {
  start: string
  end: string
  name: string
  quality: 'good' | 'neutral' | 'bad'
  night: boolean
}

export interface DinacharyaReport {
  date: string
  sunrise: string | null
  sunset: string | null
  horas: HoraSpan[]
  choghadiyas: ChoghadiyaSpan[]
  note: string
}

// ── Ashtakoota (Guna Milan) — the 36-point marriage match ───────────────────

export interface KootaRow {
  koota: string
  sanskrit: string
  max: number
  got: number
  verdict: 'good' | 'fair' | 'bad'
  detail: string
}

export interface AshtakootaReport {
  boyNakshatra: string
  boyPada: number
  girlNakshatra: string
  girlPada: number
  boyMoonSign: string
  girlMoonSign: string
  rows: KootaRow[]
  total: number
  max: number
  hasNadiDosha: boolean
  verdict: string
  note: string
}

// ── Avasthās of planets (BPHS ch.45) — the full five-fold classical system ──

/** One graha's complete avastha profile: the five BPHS avastha families with
 *  their classical effect texts. */
export interface AvasthaDetail {
  graha: GrahaKey
  baladi: string               // Bala…Mrita (5): 6° bands of the sign
  baladiEffect: string         // quarter / half / full / negligible / nil results (BPHS 45.4)
  jagradadi: string            // awake / dreaming / sleeping (BPHS 45.5: dignity-based)
  jagradadiEffect: string      // full / medium / nil results (BPHS 45.6)
  deeptadi: string             // of the BPHS eight (Deepta…Kopa)
  deeptadiReason: string
  lajjitadi: string            // of the BPHS six (Lajjita…Kshobhita)
  lajjitadiEffect: string
  sayanadi: string             // of the BPHS twelve (Sayana…Nidra)
  sayanadiEffect: string       // the planet-specific birth effect (BPHS 45.40-146)
  chesta: string               // Drishti / Chestha / Vicheshta sub-state (BPHS 45.37-39)
}

export interface AvasthaReport {
  rows: AvasthaDetail[]
  nameAnka: number             // Katapayadi anka of the native's name (chesta seed)
  notes: string[]
}

/** One varga's contribution to a graha's Vimshopaka score. */
export interface VimshopakaVargaDetail {
  d: number
  name: string
  sign: number
  signName: string
  dignity: string
  points: number
  max: number
}

export interface VimshopakaRow {
  graha: GrahaKey
  shadvarga: number            // /20 — BPHS ch.7 shadvarga scheme (Rasi 6, Hora 2, D3 4, D9 5, D12 2, D30 1)
  shodasavarga: number         // /20 — BPHS ch.7 shodasavarga scheme
  shadvargaDetail: VimshopakaVargaDetail[]
  verdict: string              // BPHS 7.27: <5 none / 5-10 some / 10-15 mediocre / >15 wholly favourable
}

export interface VimshopakaReport {
  rows: VimshopakaRow[]
  note: string
}

/** One bhava's net strength per BPHS ch.27.26-31: madhya-derived base ± aspect
 *  adjustments + the lord's shadbala + occupation/rising-sign specials. */
export interface BhavaBalaRow {
  house: number
  sign: number
  signName: string
  lord: GrahaKey
  base: number                 // virupas from the bhava-madhya rule
  aspectAdj: number            // ± quarters from benefic/malefic aspects + Jupiter/Mercury aspect values
  lordBala: number             // the lord's total shadbala (virupas)
  special: number              // occupation (±15) & rising-sign (+15) adjustments
  total: number
}

/** One graha's whole-sign aspects (BPHS ch.26): the 7th for all, plus the
 *  special aspects of Mars (4-7-8), Jupiter (5-7-9) and Saturn (3-7-10). */
export interface DrishtiTarget {
  house: number
  sign: number
  signName: string
  value: string                // Full / 3/4 / 1/2 / 1/4
  occupants: GrahaKey[]
}

export interface DrishtiRow {
  graha: GrahaKey
  conjunct: GrahaKey[]
  targets: DrishtiTarget[]
  kind: string                 // e.g. "special 4-7-8" or "7th only" or "nodes: 5-7-9 school"
}

/** One span of the Tribhāgī daśā — the Vimshottari 120-year cycle compressed
 *  to 40 years (every period = ⅓ of its Vimshottari length). */
export interface TribhagiMaha extends DashaSpan {
  antars: DashaSpan[]
}

export interface TribhagiReport {
  birthNakshatra: string
  nakshatraLord: GrahaKey
  balanceAtBirth: number       // tribhagi years (⅓ of the Vimshottari balance)
  mahas: TribhagiMaha[]
  currentMaha: TribhagiMaha | null
  currentAntar: DashaSpan | null
  note: string
}

export interface MarakaReport {
  secondLord: GrahaKey
  seventhLord: GrahaKey
  marakas: { graha: GrahaKey; why: string }[]
  currentDashaRisk: string | null
  thirdHouseIndication: string
  note: string
}

export interface MaitriRow {
  graha: GrahaKey
  relations: { other: GrahaKey; relation: string }[]
}

export interface VedicChart {
  input: ChartInput
  jdUT: number
  ayanamsaSystem: VedicAyanamsa
  ayanamsaValue: number
  ayanamsaString: string
  knownTime: boolean
  grahas: VedicGraha[]
  lagna: { sign: number; degInSign: number; degString: string; nakshatra: string; nakshatraPada: number; nakshatraLord: GrahaKey }
  lagnaLord: GrahaKey
  houseSigns: number[]      // sign in each whole-sign house (index 0 = house 1)
  panchanga: PanchangaInfo
  vimshottari: VimshottariReport
  ashtottari: AshtottariReport
  sahams: SahamRow[]
  vargas: VargaChart[]
  ashtakavarga: AshtakavargaReport
  shadbala: ShadbalaRow[]
  yogas: VedicYoga[]
  jaimini: JaiminiReport
  yogini: YoginiReport
  upagrahas: UpagrahaRow[]
  gochara: GocharaRow[]
  doshas: DoshaReport
  varshaphala: VarshaLagna
  muhurta: MuhurtaDay[]
  remedies: RemedyRow[]
  kp: KPReport | null
  specialLagnas: SpecialLagnaRow[]
  argala: ArgalaRow[]
  dinacharya: DinacharyaReport
  avasthas: AvasthaReport
  vimshopaka: VimshopakaReport
  bhavaBala: BhavaBalaRow[]
  drishti: DrishtiRow[]
  tribhagi: TribhagiReport
  marakas: MarakaReport
  maitri: MaitriRow[]
  notes: string[]
}
