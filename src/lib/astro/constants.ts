import type { Element, Mode, PlanetKey, AspectKey, HouseSystem } from './types'

// ── Zodiac signs ─────────────────────────────────────────────────────────────

export interface SignMeta {
  name: string
  glyph: string
  element: Element
  mode: Mode
  rulerTraditional: string
  rulerModern: string | null
  dates: string
  polarity: 'yang' | 'yin'
}

export const SIGNS: SignMeta[] = [
  { name: 'Aries', glyph: '♈', element: 'fire', mode: 'cardinal', rulerTraditional: 'Mars', rulerModern: null, dates: 'Mar 21 – Apr 19', polarity: 'yang' },
  { name: 'Taurus', glyph: '♉', element: 'earth', mode: 'fixed', rulerTraditional: 'Venus', rulerModern: null, dates: 'Apr 20 – May 20', polarity: 'yin' },
  { name: 'Gemini', glyph: '♊', element: 'air', mode: 'mutable', rulerTraditional: 'Mercury', rulerModern: null, dates: 'May 21 – Jun 20', polarity: 'yang' },
  { name: 'Cancer', glyph: '♋', element: 'water', mode: 'cardinal', rulerTraditional: 'Moon', rulerModern: null, dates: 'Jun 21 – Jul 22', polarity: 'yin' },
  { name: 'Leo', glyph: '♌', element: 'fire', mode: 'fixed', rulerTraditional: 'Sun', rulerModern: null, dates: 'Jul 23 – Aug 22', polarity: 'yang' },
  { name: 'Virgo', glyph: '♍', element: 'earth', mode: 'mutable', rulerTraditional: 'Mercury', rulerModern: null, dates: 'Aug 23 – Sep 22', polarity: 'yin' },
  { name: 'Libra', glyph: '♎', element: 'air', mode: 'cardinal', rulerTraditional: 'Venus', rulerModern: null, dates: 'Sep 23 – Oct 22', polarity: 'yang' },
  { name: 'Scorpio', glyph: '♏', element: 'water', mode: 'fixed', rulerTraditional: 'Mars', rulerModern: 'Pluto', dates: 'Oct 23 – Nov 21', polarity: 'yin' },
  { name: 'Sagittarius', glyph: '♐', element: 'fire', mode: 'mutable', rulerTraditional: 'Jupiter', rulerModern: null, dates: 'Nov 22 – Dec 21', polarity: 'yang' },
  { name: 'Capricorn', glyph: '♑', element: 'earth', mode: 'cardinal', rulerTraditional: 'Saturn', rulerModern: null, dates: 'Dec 22 – Jan 19', polarity: 'yin' },
  { name: 'Aquarius', glyph: '♒', element: 'air', mode: 'fixed', rulerTraditional: 'Saturn', rulerModern: 'Uranus', dates: 'Jan 20 – Feb 18', polarity: 'yang' },
  { name: 'Pisces', glyph: '♓', element: 'water', mode: 'mutable', rulerTraditional: 'Jupiter', rulerModern: 'Neptune', dates: 'Feb 19 – Mar 20', polarity: 'yin' },
]

export const ELEMENT_COLORS: Record<Element, string> = {
  fire: '#fb923c',
  earth: '#34d399',
  air: '#facc15',
  water: '#c4b5fd',
}

// ── Planets & points ─────────────────────────────────────────────────────────

export interface PlanetMeta {
  key: PlanetKey
  name: string
  glyph: string
  color: string
  tier: 'luminary' | 'personal' | 'social' | 'transpersonal' | 'asteroid' | 'point'
  defaultOrb: number
}

export const PLANET_ORDER: PlanetKey[] = [
  'sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn',
  'uranus', 'neptune', 'pluto', 'chiron', 'pholus', 'nessus', 'lilith', 'meanNode', 'trueNode',
  'ceres', 'pallas', 'juno', 'vesta', 'eris', 'sedna',
  'haumea', 'makemake', 'quaoar', 'orcus', 'gonggong',
]

export const PLANET_META: Record<PlanetKey, PlanetMeta> = {
  sun: { key: 'sun', name: 'Sun', glyph: '☉', color: '#fbbf24', tier: 'luminary', defaultOrb: 8 },
  moon: { key: 'moon', name: 'Moon', glyph: '☽', color: '#e5e7eb', tier: 'luminary', defaultOrb: 8 },
  mercury: { key: 'mercury', name: 'Mercury', glyph: '☿', color: '#a3e635', tier: 'personal', defaultOrb: 6 },
  venus: { key: 'venus', name: 'Venus', glyph: '♀', color: '#f9a8d4', tier: 'personal', defaultOrb: 6 },
  mars: { key: 'mars', name: 'Mars', glyph: '♂', color: '#f87171', tier: 'personal', defaultOrb: 6 },
  jupiter: { key: 'jupiter', name: 'Jupiter', glyph: '♃', color: '#fdba74', tier: 'social', defaultOrb: 6 },
  saturn: { key: 'saturn', name: 'Saturn', glyph: '♄', color: '#d6d3d1', tier: 'social', defaultOrb: 6 },
  uranus: { key: 'uranus', name: 'Uranus', glyph: '♅', color: '#5eead4', tier: 'transpersonal', defaultOrb: 4 },
  neptune: { key: 'neptune', name: 'Neptune', glyph: '♆', color: '#a78bfa', tier: 'transpersonal', defaultOrb: 4 },
  pluto: { key: 'pluto', name: 'Pluto', glyph: '♇', color: '#e879f9', tier: 'transpersonal', defaultOrb: 4 },
  chiron: { key: 'chiron', name: 'Chiron', glyph: '⚷', color: '#9ca3af', tier: 'asteroid', defaultOrb: 4 },
  lilith: { key: 'lilith', name: 'Black Moon Lilith', glyph: '⚸', color: '#cbd5e1', tier: 'point', defaultOrb: 3 },
  meanNode: { key: 'meanNode', name: 'Mean Node', glyph: '☊', color: '#fcd34d', tier: 'point', defaultOrb: 3 },
  trueNode: { key: 'trueNode', name: 'True Node', glyph: '☊', color: '#fcd34d', tier: 'point', defaultOrb: 3 },
  ceres: { key: 'ceres', name: 'Ceres', glyph: '⚳', color: '#86efac', tier: 'asteroid', defaultOrb: 2.5 },
  pallas: { key: 'pallas', name: 'Pallas', glyph: '♇', color: '#fda4af', tier: 'asteroid', defaultOrb: 2.5 },
  juno: { key: 'juno', name: 'Juno', glyph: '⋽', color: '#fde68a', tier: 'asteroid', defaultOrb: 2.5 },
  vesta: { key: 'vesta', name: 'Vesta', glyph: '⛃', color: '#a5f3fc', tier: 'asteroid', defaultOrb: 2.5 },
  eris: { key: 'eris', name: 'Eris', glyph: 'E', color: '#f4b8ff', tier: 'transpersonal', defaultOrb: 2 },
  pholus: { key: 'pholus', name: 'Pholus', glyph: 'ϕ', color: '#c084fc', tier: 'asteroid', defaultOrb: 2 },
  nessus: { key: 'nessus', name: 'Nessus', glyph: 'ν', color: '#fda4af', tier: 'asteroid', defaultOrb: 2 },
  sedna: { key: 'sedna', name: 'Sedna', glyph: 'Ψ', color: '#5eead4', tier: 'transpersonal', defaultOrb: 2 },
  haumea: { key: 'haumea', name: 'Haumea', glyph: 'H', color: '#7dd3fc', tier: 'transpersonal', defaultOrb: 1 },
  makemake: { key: 'makemake', name: 'Makemake', glyph: 'M', color: '#fbcfe8', tier: 'transpersonal', defaultOrb: 1 },
  quaoar: { key: 'quaoar', name: 'Quaoar', glyph: 'Q', color: '#bef264', tier: 'transpersonal', defaultOrb: 1 },
  orcus: { key: 'orcus', name: 'Orcus', glyph: 'O', color: '#fdba74', tier: 'transpersonal', defaultOrb: 1 },
  gonggong: { key: 'gonggong', name: 'Gonggong', glyph: 'G', color: '#fda4af', tier: 'transpersonal', defaultOrb: 1 },
}

export const ANGLE_META: Record<string, { name: string; glyph: string; color: string }> = {
  asc: { name: 'Ascendant', glyph: 'AC', color: '#fde047' },
  mc: { name: 'Midheaven', glyph: 'MC', color: '#fde047' },
  dsc: { name: 'Descendant', glyph: 'DC', color: '#fde047' },
  ic: { name: 'Imum Coeli', glyph: 'IC', color: '#fde047' },
  vertex: { name: 'Vertex', glyph: 'Vx', color: '#fca5a5' },
  eastPoint: { name: 'East Point', glyph: 'EP', color: '#fca5a5' },
}

// ── Aspects ──────────────────────────────────────────────────────────────────

export interface AspectMeta {
  key: AspectKey
  name: string
  glyph: string
  angle: number
  orb: number
  color: string
  weight: number
  major: boolean
  nature: 'harmonious' | 'tense' | 'dynamic' | 'dissociate'
}

export const ASPECTS: AspectMeta[] = [
  { key: 'conjunction', name: 'Conjunction', glyph: '☌', angle: 0, orb: 8, color: '#fde047', weight: 6, major: true, nature: 'dynamic' },
  { key: 'opposition', name: 'Opposition', glyph: '☍', angle: 180, orb: 8, color: '#f87171', weight: 5, major: true, nature: 'tense' },
  { key: 'trine', name: 'Trine', glyph: '△', angle: 120, orb: 7, color: '#34d399', weight: 4.5, major: true, nature: 'harmonious' },
  { key: 'square', name: 'Square', glyph: '□', angle: 90, orb: 7, color: '#fb7185', weight: 4, major: true, nature: 'tense' },
  { key: 'sextile', name: 'Sextile', glyph: '✶', angle: 60, orb: 5, color: '#6ee7b7', weight: 3, major: true, nature: 'harmonious' },
  { key: 'quincunx', name: 'Quincunx', glyph: '⚻', angle: 150, orb: 3, color: '#c084fc', weight: 2.5, major: false, nature: 'dissociate' },
  { key: 'semisextile', name: 'Semisextile', glyph: '⚺', angle: 30, orb: 2.5, color: '#a5b4fc', weight: 1.5, major: false, nature: 'dissociate' },
  { key: 'semisquare', name: 'Semisquare', glyph: '∠', angle: 45, orb: 2.5, color: '#fda4af', weight: 1.5, major: false, nature: 'tense' },
  { key: 'sesquiquadrate', name: 'Sesquiquadrate', glyph: '⚼', angle: 135, orb: 2.5, color: '#fda4af', weight: 1.5, major: false, nature: 'tense' },
  { key: 'quintile', name: 'Quintile', glyph: 'Q', angle: 72, orb: 2, color: '#f0abfc', weight: 1.5, major: false, nature: 'harmonious' },
  { key: 'biquintile', name: 'Biquintile', glyph: 'bQ', angle: 144, orb: 2, color: '#f0abfc', weight: 1.5, major: false, nature: 'harmonious' },
  { key: 'decile', name: 'Decile', glyph: 'dQ', angle: 36, orb: 1.5, color: '#f5d0fe', weight: 1, major: false, nature: 'harmonious' },
  { key: 'tredecile', name: 'Tredecile', glyph: 'tQ', angle: 108, orb: 1.5, color: '#f5d0fe', weight: 1, major: false, nature: 'harmonious' },
  { key: 'novile', name: 'Novile', glyph: 'N', angle: 40, orb: 1.5, color: '#fda4af', weight: 1, major: false, nature: 'harmonious' },
  { key: 'binovile', name: 'Binovile', glyph: 'bN', angle: 80, orb: 1.5, color: '#fda4af', weight: 1, major: false, nature: 'harmonious' },
  { key: 'quadranovile', name: 'Quadranovile', glyph: 'qN', angle: 160, orb: 1.5, color: '#fda4af', weight: 1, major: false, nature: 'harmonious' },
  { key: 'septile', name: 'Septile', glyph: 'S', angle: 51.4286, orb: 1.5, color: '#c4b5fd', weight: 1, major: false, nature: 'dissociate' },
  { key: 'bisaptile', name: 'Bisaptile', glyph: 'bS', angle: 102.8571, orb: 1.2, color: '#c4b5fd', weight: 1, major: false, nature: 'dissociate' },
  { key: 'quindecile', name: 'Quindecile', glyph: 'Qd', angle: 165, orb: 1.5, color: '#fbbf24', weight: 1, major: false, nature: 'tense' },
  { key: 'vigintile', name: 'Vigintile', glyph: 'V', angle: 18, orb: 0.9, color: '#d4d4d8', weight: 0.75, major: false, nature: 'harmonious' },
]

export const ASPECT_BY_KEY = Object.fromEntries(ASPECTS.map(a => [a.key, a])) as Record<AspectKey, AspectMeta>

// ── Essential dignities ──────────────────────────────────────────────────────

// Ruler of each sign by index (traditional, Hellenistic). Modern rulers separate.
export const SIGN_RULER_T: string[] = [
  'Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars',
  'Jupiter', 'Saturn', 'Saturn', 'Jupiter',
]

// Modern (outer-planet) rulers by sign index: Scorpio=7, Aquarius=10, Pisces=11
export const MODERN_RULER: Record<number, string> = { 7: 'Pluto', 10: 'Uranus', 11: 'Neptune' }

export const EXALTATION: { sign: number; planet: string; degree: number }[] = [
  { sign: 0, planet: 'Sun', degree: 19 },
  { sign: 1, planet: 'Moon', degree: 3 },
  { sign: 3, planet: 'Jupiter', degree: 15 },
  { sign: 5, planet: 'Mercury', degree: 15 },
  { sign: 6, planet: 'Saturn', degree: 21 },
  { sign: 9, planet: 'Mars', degree: 28 },
  { sign: 11, planet: 'Venus', degree: 27 },
]

// Triplicity rulers (Dorothean)
export const TRIPLICITY: Record<Element, { day: string; night: string; participating: string }> = {
  fire: { day: 'Sun', night: 'Jupiter', participating: 'Saturn' },
  earth: { day: 'Venus', night: 'Moon', participating: 'Mars' },
  air: { day: 'Saturn', night: 'Mercury', participating: 'Jupiter' },
  water: { day: 'Venus', night: 'Mars', participating: 'Moon' },
}

// Egyptian bounds/terms: [lord, span] per sign, spans sum to 30
export const TERMS_EGYPTIAN: [string, number][][] = [
  [['Jupiter', 6], ['Venus', 6], ['Mercury', 8], ['Mars', 5], ['Saturn', 5]],       // Aries
  [['Venus', 8], ['Mercury', 6], ['Jupiter', 8], ['Saturn', 5], ['Mars', 3]],       // Taurus
  [['Mercury', 6], ['Jupiter', 6], ['Venus', 5], ['Saturn', 7], ['Mars', 6]],       // Gemini
  [['Mars', 7], ['Venus', 6], ['Mercury', 6], ['Jupiter', 7], ['Saturn', 4]],       // Cancer
  [['Jupiter', 6], ['Venus', 5], ['Saturn', 7], ['Mercury', 6], ['Mars', 6]],       // Leo
  [['Mercury', 7], ['Venus', 3], ['Jupiter', 5], ['Mars', 5], ['Saturn', 10]],      // Virgo
  [['Saturn', 6], ['Mercury', 8], ['Jupiter', 7], ['Venus', 7], ['Mars', 2]],       // Libra
  [['Mars', 7], ['Venus', 4], ['Mercury', 8], ['Jupiter', 5], ['Saturn', 6]],       // Scorpio
  [['Jupiter', 12], ['Venus', 5], ['Mercury', 4], ['Saturn', 5], ['Mars', 4]],      // Sagittarius
  [['Mercury', 7], ['Jupiter', 7], ['Venus', 8], ['Saturn', 4], ['Mars', 4]],       // Capricorn
  [['Saturn', 7], ['Mercury', 6], ['Venus', 7], ['Jupiter', 5], ['Mars', 5]],       // Aquarius
  [['Venus', 12], ['Jupiter', 4], ['Mercury', 3], ['Mars', 9], ['Saturn', 2]],      // Pisces
]

// Chaldean decan faces (36)
export const FACES: string[][] = [
  ['Mars', 'Sun', 'Venus'],        // Aries
  ['Mercury', 'Moon', 'Saturn'],   // Taurus
  ['Jupiter', 'Mars', 'Sun'],      // Gemini
  ['Venus', 'Mercury', 'Moon'],    // Cancer
  ['Saturn', 'Jupiter', 'Mars'],   // Leo
  ['Sun', 'Venus', 'Mercury'],     // Virgo
  ['Moon', 'Saturn', 'Jupiter'],   // Libra
  ['Mars', 'Sun', 'Venus'],        // Scorpio
  ['Mercury', 'Moon', 'Saturn'],   // Sagittarius
  ['Jupiter', 'Mars', 'Sun'],      // Capricorn
  ['Venus', 'Mercury', 'Moon'],    // Aquarius
  ['Saturn', 'Jupiter', 'Mars'],   // Pisces
]

// Rulership sign index for each classical planet name (domicile)
export const PLANET_DOMICILE_SIGN: Record<string, number> = {
  Sun: 4, Moon: 3, Mercury: 2, Venus: 1, Mars: 0, Jupiter: 8, Saturn: 9,
}

// ── House systems ────────────────────────────────────────────────────────────

export const HOUSE_SYSTEMS: { key: HouseSystem; name: string; note: string }[] = [
  { key: 'placidus', name: 'Placidus', note: 'The most widely used quadrant system (time-based semi-arcs)' },
  { key: 'whole', name: 'Whole Sign', note: 'The original Hellenistic system: one sign per house' },
  { key: 'equal', name: 'Equal (Asc)', note: 'All houses 30° from the Ascendant' },
  { key: 'equalmc', name: 'Equal (MC)', note: 'All houses 30° from the Midheaven' },
  { key: 'porphyry', name: 'Porphyry', note: 'Quadrants trisected in ecliptic longitude (ancient)' },
  { key: 'koch', name: 'Koch', note: 'Birth-place semiarc system, popular in continental Europe' },
  { key: 'campanus', name: 'Campanus', note: 'Prime vertical divided into 30° arcs' },
  { key: 'regiomontanus', name: 'Regiomontanus', note: 'Celestial equator divided into 30° arcs; classical horary favorite' },
  { key: 'meridian', name: 'Meridian (Zariel)', note: 'Equator divided by hour circles from the meridian; Uranian practice favorite' },
  { key: 'morinus', name: 'Morinus', note: 'Equal 30° houses from the MC in longitude; latitude-independent' },
  { key: 'topocentric', name: 'Topocentric (Polich-Page)', note: 'Placidus semi-arcs with topocentric parallax; observed from the surface, not the center' },
  { key: 'sripati', name: 'Sripati', note: 'Hindu system: quadrant trisection with the ASC/MC in the middle of houses 1 and 10' },
  { key: 'vehlow', name: 'Vehlow Equal', note: 'Equal houses shifted half a sign so the ASC falls mid-house' },
  { key: 'horizon', name: 'Horizon (Azimuthal)', note: 'Great circles through the zenith at 30° azimuth steps; anchored at the horizon' },
  { key: 'kratz', name: 'Kratz', note: 'Quadrants trisected in right ascension — the pure equatorial trisection; defined at every latitude' },
  { key: 'kepler', name: 'Kepler', note: 'Regiomontanus-style circles through the true equatorial quadrant trisections (reconstructed)' },
]

// ── Misc ─────────────────────────────────────────────────────────────────────

export function signOf(lon: number): number {
  return Math.floor((((lon % 360) + 360) % 360) / 30)
}
