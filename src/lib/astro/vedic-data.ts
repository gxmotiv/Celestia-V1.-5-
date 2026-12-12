// ── Vedic reference data — every table verified against primary sources ──────
//
// Sources used to fix every value in this file (checked during the build, not
// from memory alone):
//  · Brihat Parashara Hora Shastra (Santhanam translation), fetched chapters
//    25-29 & 66-68 — Ashtakavarga dot/bindu clauses, Shadbala virupa values,
//    drishti slabs, Bhava Padas, upagraha formulas, Ishta/Kashta.
//  · Vimshottari years, nakshatra spans & lords, pada arithmetic, panchanga
//    limb definitions, karana/nitya-yoga lists — verified via web search
//    (Wikipedia Nakshatra/Karana(pañcāñga)/Paksha, multiple panchanga sources).
//  · Vimshottari sub-period arithmetic verified at jyotishvidya.com ch61.

import type { GrahaKey } from './vedic-types'

// ── Graha identity ───────────────────────────────────────────────────────────

export const GRAHA_META: Record<GrahaKey, { name: string; sanskrit: string; glyph: string; color: string; benefic: boolean; meaning: string }> = {
  sun: { name: 'Sun', sanskrit: 'Surya', glyph: '☉', color: '#fbbf24', benefic: false, meaning: 'soul, vitality, father, authority, the Self (ātmā), bones' },
  moon: { name: 'Moon', sanskrit: 'Chandra', glyph: '☽', color: '#e5e7eb', benefic: true, meaning: 'mind, emotions, mother, memory, the public, fluids' },
  mars: { name: 'Mars', sanskrit: 'Mangala', glyph: '♂', color: '#f87171', benefic: false, meaning: 'energy, courage, siblings, land, engineering, discipline' },
  mercury: { name: 'Mercury', sanskrit: 'Budha', glyph: '☿', color: '#a3e635', benefic: true, meaning: 'intellect, speech, commerce, skill, adaptability' },
  jupiter: { name: 'Jupiter', sanskrit: 'Guru', glyph: '♃', color: '#fbbf24', benefic: true, meaning: 'wisdom, dharma, children, wealth, teachers, expansion' },
  venus: { name: 'Venus', sanskrit: 'Shukra', glyph: '♀', color: '#f9a8d4', benefic: true, meaning: 'love, beauty, arts, comfort, spouse, refinement' },
  saturn: { name: 'Saturn', sanskrit: 'Shani', glyph: '♄', color: '#94a3b8', benefic: false, meaning: 'time, karma, endurance, loss & delay, elders, structure' },
  rahu: { name: 'Rahu', sanskrit: 'Rahu (north node)', glyph: '☊', color: '#a78bfa', benefic: false, meaning: 'obsession, foreign things, amplification, sudden rise, illusion' },
  ketu: { name: 'Ketu', sanskrit: 'Ketu (south node)', glyph: '☋', color: '#c4b5fd', benefic: false, meaning: 'detachment, moksha, past karma, dissolution, spirituality' },
}

// ── Rashis (sidereal signs) — Vedic names & meanings ─────────────────────────

export const RASHI_META: { vedic: string; glyph: string; lord: GrahaKey; element: 'fire' | 'earth' | 'air' | 'water'; mode: 'movable' | 'fixed' | 'dual'; meaning: string }[] = [
  { vedic: 'Mesha', glyph: '♈', lord: 'mars', element: 'fire', mode: 'movable', meaning: 'initiative, leadership, head & blood, pioneering force' },
  { vedic: 'Vrishabha', glyph: '♉', lord: 'venus', element: 'earth', mode: 'fixed', meaning: 'stability, wealth, voice & face, accumulation' },
  { vedic: 'Mithuna', glyph: '♊', lord: 'mercury', element: 'air', mode: 'dual', meaning: 'communication, skill, shoulders & arms, versatility' },
  { vedic: 'Karka', glyph: '♋', lord: 'moon', element: 'water', mode: 'movable', meaning: 'home, feeling, chest, care and roots' },
  { vedic: 'Simha', glyph: '♌', lord: 'sun', element: 'fire', mode: 'fixed', meaning: 'sovereignty, creativity, heart, radiance' },
  { vedic: 'Kanya', glyph: '♍', lord: 'mercury', element: 'earth', mode: 'dual', meaning: 'analysis, service, digestion, discrimination' },
  { vedic: 'Tula', glyph: '♎', lord: 'venus', element: 'air', mode: 'movable', meaning: 'balance, partnership, lower back, trade' },
  { vedic: 'Vrishchika', glyph: '♏', lord: 'mars', element: 'water', mode: 'fixed', meaning: 'depth, transformation, secrets, regeneration' },
  { vedic: 'Dhanu', glyph: '♐', lord: 'jupiter', element: 'fire', mode: 'dual', meaning: 'dharma, exploration, hips & thighs, faith' },
  { vedic: 'Makara', glyph: '♑', lord: 'saturn', element: 'earth', mode: 'movable', meaning: 'structure, ambition, knees, endurance' },
  { vedic: 'Kumbha', glyph: '♒', lord: 'saturn', element: 'air', mode: 'fixed', meaning: 'collective ideals, innovation, ankles, networks' },
  { vedic: 'Meena', glyph: '♓', lord: 'jupiter', element: 'water', mode: 'dual', meaning: 'dissolution, compassion, feet, moksha' },
]

export const BHAVA_MEANING: { name: string; sanskrit: string; meaning: string }[] = [
  { name: '1st house', sanskrit: 'Tanu Bhava', meaning: 'self, body, vitality, appearance, the whole life’s stage' },
  { name: '2nd house', sanskrit: 'Dhana Bhava', meaning: 'wealth, family, speech, food, accumulated resources' },
  { name: '3rd house', sanskrit: 'Sahaja Bhava', meaning: 'siblings, courage, skill, communication, short journeys' },
  { name: '4th house', sanskrit: 'Sukha Bhava', meaning: 'mother, home, land, vehicles, inner peace' },
  { name: '5th house', sanskrit: 'Putra Bhava', meaning: 'children, intelligence, creativity, mantra, fortune' },
  { name: '6th house', sanskrit: 'Ripu Bhava', meaning: 'enemies, disease, debts, service, daily work' },
  { name: '7th house', sanskrit: 'Kalatra Bhava', meaning: 'spouse, partnership, contracts, the other' },
  { name: '8th house', sanskrit: 'Randhra Bhava', meaning: 'transformation, longevity, occult, inheritance, crisis' },
  { name: '9th house', sanskrit: 'Dharma Bhava', meaning: 'fortune, father, guru, dharma, long journeys, grace' },
  { name: '10th house', sanskrit: 'Karma Bhava', meaning: 'career, status, public action, authority' },
  { name: '11th house', sanskrit: 'Labha Bhava', meaning: 'gains, friends, networks, fulfilment of desires' },
  { name: '12th house', sanskrit: 'Vyaya Bhava', meaning: 'loss, expenditure, foreign lands, bed pleasures, moksha' },
]

// ── Nakshatras: 27 lunar mansions, 13°20′ each, 4 padas of 3°20′ ─────────────
// Lords follow the Vimshottari sequence starting Ashwini = Ketu.
export interface NakshatraMeta {
  name: string
  lord: GrahaKey
  deity: string
  gana: 'deva' | 'manushya' | 'rakshasa'
  keyword: string
}

export const NAKSHATRAS: NakshatraMeta[] = [
  { name: 'Ashwini', lord: 'ketu', deity: 'Ashvini Kumaras', gana: 'deva', keyword: 'swift healing, beginnings' },
  { name: 'Bharani', lord: 'venus', deity: 'Yama', gana: 'manushya', keyword: 'bearing burden, restraint' },
  { name: 'Krittika', lord: 'sun', deity: 'Agni', gana: 'rakshasa', keyword: 'cutting sharpness, purification' },
  { name: 'Rohini', lord: 'moon', deity: 'Brahma', gana: 'manushya', keyword: 'growth, fertility, beauty' },
  { name: 'Mrigashira', lord: 'mars', deity: 'Soma', gana: 'deva', keyword: 'searching, gentle pursuit' },
  { name: 'Ardra', lord: 'rahu', deity: 'Rudra', gana: 'manushya', keyword: 'storm, upheaval, renewal' },
  { name: 'Punarvasu', lord: 'jupiter', deity: 'Aditi', gana: 'deva', keyword: 'return, renewal, safe refuge' },
  { name: 'Pushya', lord: 'saturn', deity: 'Brihaspati', gana: 'deva', keyword: 'nourishment, dharma, care' },
  { name: 'Ashlesha', lord: 'mercury', deity: 'Nagas', gana: 'rakshasa', keyword: 'coiling embrace, strategy' },
  { name: 'Magha', lord: 'ketu', deity: 'Pitris', gana: 'rakshasa', keyword: 'ancestry, throne, authority' },
  { name: 'Purva Phalguni', lord: 'venus', deity: 'Bhaga', gana: 'manushya', keyword: 'relaxation, arts, enjoyment' },
  { name: 'Uttara Phalguni', lord: 'sun', deity: 'Aryaman', gana: 'manushya', keyword: 'contracts, generosity, alliance' },
  { name: 'Hasta', lord: 'moon', deity: 'Savitar', gana: 'deva', keyword: 'skill of the hand, craft' },
  { name: 'Chitra', lord: 'mars', deity: 'Vishvakarma', gana: 'rakshasa', keyword: 'brilliance, design, artistry' },
  { name: 'Swati', lord: 'rahu', deity: 'Vayu', gana: 'deva', keyword: 'independent wind, trade' },
  { name: 'Vishakha', lord: 'jupiter', deity: 'Indra–Agni', gana: 'rakshasa', keyword: 'forked goal, ambition' },
  { name: 'Anuradha', lord: 'saturn', deity: 'Mitra', gana: 'deva', keyword: 'devotion, friendship, success' },
  { name: 'Jyeshtha', lord: 'mercury', deity: 'Indra', gana: 'rakshasa', keyword: 'seniority, protection, power' },
  { name: 'Mula', lord: 'ketu', deity: 'Nirriti', gana: 'rakshasa', keyword: 'root investigation, uprooting' },
  { name: 'Purva Ashadha', lord: 'venus', deity: 'Apas', gana: 'manushya', keyword: 'invincibility, declaration' },
  { name: 'Uttara Ashadha', lord: 'sun', deity: 'Vishvadevas', gana: 'manushya', keyword: 'lasting victory, ethics' },
  { name: 'Shravana', lord: 'moon', deity: 'Vishnu', gana: 'deva', keyword: 'listening, learning, fame' },
  { name: 'Dhanishta', lord: 'mars', deity: 'Vasus', gana: 'rakshasa', keyword: 'rhythm, wealth, music' },
  { name: 'Shatabhisha', lord: 'rahu', deity: 'Varuna', gana: 'rakshasa', keyword: 'healing veil, mysteries' },
  { name: 'Purva Bhadrapada', lord: 'jupiter', deity: 'Ajaikapada', gana: 'manushya', keyword: 'penance, intensity, fire walk' },
  { name: 'Uttara Bhadrapada', lord: 'saturn', deity: 'Ahir Budhnya', gana: 'manushya', keyword: 'depth of wisdom, serpent bed' },
  { name: 'Revati', lord: 'mercury', deity: 'Pushan', gana: 'deva', keyword: 'safe journey, nourishing others' },
]

// ── Vimshottari dasha: 120 years, order verified (Ketu 7, Venus 20, Sun 6,
// Moon 10, Mars 7, Rahu 18, Jupiter 16, Saturn 19, Mercury 17) ────────────────
export const VIMSHOTTARI_ORDER: GrahaKey[] = ['ketu', 'venus', 'sun', 'moon', 'mars', 'rahu', 'jupiter', 'saturn', 'mercury']
export const VIMSHOTTARI_YEARS: Record<GrahaKey, number> = {
  ketu: 7, venus: 20, sun: 6, moon: 10, mars: 7, rahu: 18, jupiter: 16, saturn: 19, mercury: 17,
}
export const VIMSHOTTARI_TOTAL = 120

// ── Panchanga: tithis, nitya yogas, karanas ──────────────────────────────────
export const TITHI_NAMES = ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi', 'Purnima/Amavasya']

export const NITYA_YOGAS = ['Vishkambha', 'Priti', 'Ayushman', 'Saubhagya', 'Shobhana', 'Atiganda', 'Sukarman', 'Dhriti', 'Shula', 'Ganda', 'Vriddhi', 'Dhruva', 'Vyaghata', 'Harshana', 'Vajra', 'Siddhi', 'Vyatipata', 'Variyan', 'Parigha', 'Shiva', 'Siddha', 'Sadhya', 'Shubha', 'Shukla', 'Brahma', 'Indra', 'Vaidhriti']
// Inauspicious nitya yogas — the classical nine: Vishkambha (1), Atiganda (6),
// Shula (9), Ganda (10), Vyaghata (13), Vyatipata (17), Variyan (18), Parigha (19),
// Vaidhriti (27) — stored 0-indexed.
export const NITYA_YOGA_BAD = new Set([0, 5, 8, 9, 12, 16, 17, 18, 26])

export const KARANA_MOVABLE = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Gara', 'Vanija', 'Vishti']
export const KARANA_FIXED = ['Kimstughna', 'Shakuni', 'Chatushpada', 'Naga']
export const VISHTI_KARANA_INDEX = 6  // 0-based index of Vishti (Bhadra) inside the 7-karana movable cycle

export const VARA_NAMES = ['Ravivara (Sunday)', 'Somavara (Monday)', 'Mangalavara (Tuesday)', 'Budhavara (Wednesday)', 'Guruvara (Thursday)', 'Shukravara (Friday)', 'Shanivara (Saturday)']
export const VARA_LORDS: GrahaKey[] = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn']

// ── Vedic dignities: exaltation / debilitation / moolatrikona / own signs ────
export const EXALT_POINT: Record<GrahaKey, { sign: number; deg: number } | null> = {
  sun: { sign: 0, deg: 10 }, moon: { sign: 1, deg: 3 }, mars: { sign: 9, deg: 28 },
  mercury: { sign: 5, deg: 15 }, jupiter: { sign: 3, deg: 5 }, venus: { sign: 11, deg: 27 },
  saturn: { sign: 6, deg: 20 }, rahu: { sign: 1, deg: 20 }, ketu: { sign: 7, deg: 20 },
}
export const DEBIL_POINT: Record<GrahaKey, { sign: number; deg: number } | null> = {
  sun: { sign: 6, deg: 10 }, moon: { sign: 7, deg: 3 }, mars: { sign: 3, deg: 28 },
  mercury: { sign: 11, deg: 15 }, jupiter: { sign: 9, deg: 5 }, venus: { sign: 5, deg: 27 },
  saturn: { sign: 0, deg: 20 }, rahu: { sign: 7, deg: 20 }, ketu: { sign: 1, deg: 20 },
}
// Moolatrikona ranges: sign + [start, end] degrees within that sign.
// Sun Leo 0–20, Moon Taurus 3–30, Mars Aries 0–12, Mercury Virgo 15–20,
// Jupiter Sagittarius 0–10, Venus Libra 0–15, Saturn Aquarius 0–20 (BPHS).
export const MOOLATRIKONA: Record<GrahaKey, { sign: number; start: number; end: number } | null> = {
  sun: { sign: 4, start: 0, end: 20 }, moon: { sign: 1, start: 3, end: 30 }, mars: { sign: 0, start: 0, end: 12 },
  mercury: { sign: 5, start: 15, end: 20 }, jupiter: { sign: 8, start: 0, end: 10 }, venus: { sign: 6, start: 0, end: 15 },
  saturn: { sign: 10, start: 0, end: 20 }, rahu: null, ketu: null,
}
export const OWN_SIGNS: Record<GrahaKey, number[]> = {
  sun: [4], moon: [3], mars: [0, 7], mercury: [2, 5], jupiter: [8, 11], venus: [1, 6], saturn: [9, 10], rahu: [], ketu: [],
}
// Naisargika maitri — natural friendship (BPHS standard).
export const MAITRI: Record<GrahaKey, { friends: GrahaKey[]; neutral: GrahaKey[]; enemies: GrahaKey[] }> = {
  sun: { friends: ['moon', 'mars', 'jupiter'], neutral: ['mercury'], enemies: ['venus', 'saturn'] },
  moon: { friends: ['sun', 'mercury'], neutral: ['mars', 'jupiter', 'venus', 'saturn'], enemies: [] },
  mars: { friends: ['sun', 'moon', 'jupiter'], neutral: ['venus', 'saturn'], enemies: ['mercury'] },
  mercury: { friends: ['sun', 'venus'], neutral: ['mars', 'jupiter', 'saturn'], enemies: ['moon'] },
  jupiter: { friends: ['sun', 'moon', 'mars'], neutral: ['saturn'], enemies: ['mercury', 'venus'] },
  venus: { friends: ['mercury', 'saturn'], neutral: ['mars', 'jupiter'], enemies: ['sun', 'moon'] },
  saturn: { friends: ['mercury', 'venus'], neutral: ['jupiter'], enemies: ['sun', 'moon', 'mars'] },
  rahu: { friends: ['venus', 'saturn'], neutral: ['mercury'], enemies: ['sun', 'moon'] },
  ketu: { friends: ['mars', 'jupiter'], neutral: ['mercury'], enemies: ['sun', 'moon'] },
}

// Vedic combustion orbs (deg from the Sun): Mercury 14 (12 if retrograde),
// Venus 10 (8 if retro), Mars 17, Jupiter 11, Saturn 15, Moon 12.
export const COMBUST_ORB: Partial<Record<GrahaKey, number>> = { moon: 12, mars: 17, mercury: 14, jupiter: 11, venus: 10, saturn: 15 }
export const COMBUST_ORB_RETRO: Partial<Record<GrahaKey, number>> = { mercury: 12, venus: 8 }

// ── Ashtakavarga benefic-house tables (BPHS ch66, verified clause by clause) ─
// For each planet's Bhinnashtakavarga, the houses (1-12) counted FROM each of
// the 8 references (7 grahas + Lagna) that receive a bindu (rekha = benefic).
// House numbers are counted from the reference's own position.
export const AKV_TABLES: Record<'sun' | 'moon' | 'mars' | 'mercury' | 'jupiter' | 'venus' | 'saturn', Record<'sun' | 'moon' | 'mars' | 'mercury' | 'jupiter' | 'venus' | 'saturn' | 'lagna', number[]>> = {
  sun: { sun: [1,2,4,7,8,9,10,11], moon: [3,6,10,11], mars: [1,2,4,7,8,9,10,11], mercury: [3,5,6,9,10,11,12], jupiter: [5,6,9,11], venus: [6,7,12], saturn: [1,2,4,7,8,9,10,11], lagna: [3,4,6,10,11,12] },
  moon: { sun: [3,6,7,8,10,11], moon: [1,3,6,7,9,10,11], mars: [2,3,5,6,10,11], mercury: [1,3,4,5,7,8,10,11], jupiter: [1,2,4,7,8,10,11], venus: [3,4,5,7,9,10,11], saturn: [3,5,6,11], lagna: [3,6,10,11] },
  mars: { sun: [3,5,6,10,11], moon: [3,6,11], mars: [1,2,4,7,8,10,11], mercury: [3,5,6,11], jupiter: [6,10,11,12], venus: [6,8,11,12], saturn: [1,4,7,8,9,10,11], lagna: [1,3,6,10,11] },
  mercury: { sun: [5,6,9,11,12], moon: [2,4,6,8,10,11], mars: [1,2,4,7,8,9,10,11], mercury: [1,3,5,6,9,10,11,12], jupiter: [6,8,11,12], venus: [1,2,3,4,5,8,9,11], saturn: [1,2,4,7,8,9,10,11], lagna: [1,2,4,6,8,10,11] },
  jupiter: { sun: [1,2,3,4,7,8,9,10,11], moon: [2,5,7,9,11], mars: [1,2,4,7,8,10,11], mercury: [1,2,4,5,6,9,10,11], jupiter: [1,2,3,4,7,8,10,11], venus: [2,5,6,9,10,11], saturn: [3,5,6,12], lagna: [1,2,4,5,6,7,9,10,11] },
  venus: { sun: [8,11,12], moon: [1,2,3,4,5,8,9,11,12], mars: [3,5,6,9,11,12], mercury: [3,5,6,9,11], jupiter: [5,8,9,10,11], venus: [1,2,3,4,5,8,9,10,11], saturn: [3,4,5,8,9,10,11], lagna: [1,2,3,4,5,8,9,11] },
  saturn: { sun: [1,2,4,7,8,10,11], moon: [3,6,11], mars: [3,5,6,10,11,12], mercury: [6,8,9,10,11,12], jupiter: [5,6,11,12], venus: [6,11,12], saturn: [3,5,6,11], lagna: [1,3,4,6,10,11] },
}
export const LAGNA_AKV: Record<'sun'|'moon'|'mars'|'mercury'|'jupiter'|'venus'|'saturn'|'lagna', number[]> = {
  sun: [3,4,6,10,11,12], moon: [3,6,10,11,12], mars: [1,3,6,10,11], mercury: [1,2,4,6,8,10,11],
  jupiter: [1,2,4,5,6,7,9,10,11], venus: [1,2,3,4,5,8,9], saturn: [1,3,4,6,10,11], lagna: [3,6,10,11],
}
// Canonical BAV totals before reductions (BPHS: 48/49/39/54/56/52/39; SAV 337).
// Cross-verified against PyJHora const.py, Astrosoft Ashtavarga.java (bit-table
// decoded), dashaflow & vedic-astrology-skill: Mercury from Sun 5 bindus
// (5,6,9,11,12) & from Saturn 8 bindus (1,2,4,7,8,9,10,11); Venus from Sun
// (8,11,12), from Mars (3,5,6,9,11,12) & from Lagna 8 bindus (1,2,3,4,5,8,9,11);
// Lagna table sums 49. Corrected during the 2025 deep audit.
export const AKV_EXPECTED_TOTALS: Record<string, number> = { sun: 48, moon: 49, mars: 39, mercury: 54, jupiter: 56, venus: 52, saturn: 39, lagna: 49 }

// ── Shadbala (BPHS ch27, Santhanam) ──────────────────────────────────────────
// Naisargika bala = 60/7 × n, Saturn→Sun in that order.
export const NAISARGIKA: Record<GrahaKey, number> = {
  sun: 60, moon: 60 / 7 * 6, mars: 60 / 7 * 2, mercury: 60 / 7 * 3, jupiter: 60 / 7 * 4, venus: 60 / 7 * 5, saturn: 60 / 7 * 1, rahu: 0, ketu: 0,
}
// Required total Shadbala (virupas) to be deemed strong: Sun 390, Moon 360,
// Mars 300, Mercury 420, Jupiter 390, Venus 330, Saturn 300.
export const SHADBALA_REQUIRED: Record<GrahaKey, number> = { sun: 390, moon: 360, mars: 300, mercury: 420, jupiter: 390, venus: 330, saturn: 300, rahu: 0, ketu: 0 }
// Saptavargaja virupas per dignity (BPHS ch27: moolatrikona 45, own 30,
// extreme friend 20, friend 15, neutral 10, enemy 4, extreme enemy 2).
export const SAPTAVARGAJA: Record<string, number> = {
  'Exalted': 45, 'Moolatrikona': 45, 'Own': 30, 'Great friend': 20, 'Friend': 15, 'Neutral': 10, 'Enemy': 4, 'Great enemy': 2, 'Debilitated': 0,
}

// ── Gochara: classical benefic transit houses from the natal Moon ────────────
export const GOCHARA_BENEFIC: Record<GrahaKey, number[]> = {
  sun: [3, 6, 10, 11], moon: [1, 3, 6, 7, 10, 11], mars: [3, 6, 11], mercury: [2, 4, 6, 8, 10, 11],
  jupiter: [2, 5, 7, 9, 11], venus: [1, 2, 3, 4, 5, 8, 9, 11, 12], saturn: [3, 6, 11], rahu: [3, 6, 11], ketu: [3, 6, 11],
}

// ── Tajika deeptāṁśa (per-planet aspect orbs, Neelakantha's Tajika; the values
// PyJHora cites) — used for the Varshaphala shad-drishti aspect formation ─────
export const TAJIKA_DEEPTAMSA: Record<GrahaKey, number> = {
  sun: 15, moon: 12, mars: 8, mercury: 7, jupiter: 9, venus: 7, saturn: 9, rahu: 9, ketu: 9,
}

// ── Muhurta: Rahu-kala / Yamaganda / Gulika-kala (8 equal day portions,
// index 1-8; verified standard weekday tables) ────────────────────────────────
export const RAHU_KALA: Record<number, number> = { 0: 8, 1: 2, 2: 7, 3: 5, 4: 6, 5: 4, 6: 3 }   // weekday → 8th-part index
export const YAMAGANDA: Record<number, number> = { 0: 5, 1: 4, 2: 3, 3: 2, 4: 1, 5: 7, 6: 6 }
export const GULIKA_KALA: Record<number, number> = { 0: 7, 1: 6, 2: 5, 3: 4, 4: 3, 5: 2, 6: 1 }

// ── Remedies: classical gem / mantra / day / deity per graha ─────────────────
export const REMEDIES: Record<GrahaKey, { gem: string; metal: string; mantra: string; count: number; day: string; deity: string }> = {
  sun: { gem: 'Ruby (Manikya)', metal: 'Gold', mantra: 'Om Suryaya Namaha', count: 7000, day: 'Sunday', deity: 'Lord Surya' },
  moon: { gem: 'Pearl (Moti)', metal: 'Silver', mantra: 'Om Chandraya Namaha', count: 11000, day: 'Monday', deity: 'Goddess Parvati' },
  mars: { gem: 'Red Coral (Moonga)', metal: 'Copper/Gold', mantra: 'Om Mangalaya Namaha', count: 10000, day: 'Tuesday', deity: 'Lord Hanuman / Kartikeya' },
  mercury: { gem: 'Emerald (Panna)', metal: 'Gold', mantra: 'Om Budhaya Namaha', count: 9000, day: 'Wednesday', deity: 'Lord Vishnu' },
  jupiter: { gem: 'Yellow Sapphire (Pukhraj)', metal: 'Gold', mantra: 'Om Gurave Namaha', count: 19000, day: 'Thursday', deity: 'Lord Brihaspati / Vishnu' },
  venus: { gem: 'Diamond (Heera) / White Sapphire', metal: 'Silver/Platinum', mantra: 'Om Shukraya Namaha', count: 16000, day: 'Friday', deity: 'Goddess Lakshmi' },
  saturn: { gem: 'Blue Sapphire (Neelam)', metal: 'Iron/Steel', mantra: 'Om Shanaye Namaha', count: 23000, day: 'Saturday', deity: 'Lord Shani / Hanuman' },
  rahu: { gem: 'Hessonite (Gomed)', metal: 'Silver', mantra: 'Om Rahave Namaha', count: 18000, day: 'Saturday', deity: 'Goddess Durga' },
  ketu: { gem: 'Cat’s Eye (Lehsunia)', metal: 'Silver', mantra: 'Om Ketave Namaha', count: 17000, day: 'Tuesday', deity: 'Lord Ganesha' },
}

// ── Divisional charts (Parashari shodasha-varga selection) ───────────────────
export interface VargaDef { d: number; name: string; purpose: string }
export const VARGA_DEFS: VargaDef[] = [
  { d: 2, name: 'Hora (D-2)', purpose: 'wealth & its sustenance — Sun’s half (Leo) or Moon’s half (Cancer) of each sign' },
  { d: 3, name: 'Drekkana (D-3)', purpose: 'siblings, courage, initiative' },
  { d: 4, name: 'Chaturthamsa (D-4)', purpose: 'fortune, property, home' },
  { d: 7, name: 'Saptamsa (D-7)', purpose: 'children & progeny' },
  { d: 9, name: 'Navamsa (D-9)', purpose: 'marriage, dharma, the fruit of the chart — the most weighed varga' },
  { d: 10, name: 'Dasamsa (D-10)', purpose: 'career, profession, public action' },
  { d: 12, name: 'Dwadasamsa (D-12)', purpose: 'parents & grandparents, lineage' },
  { d: 16, name: 'Shodasamsa (D-16)', purpose: 'vehicles, comforts, happiness' },
  { d: 20, name: 'Vimshamsa (D-20)', purpose: 'spiritual practice, upasana' },
  { d: 24, name: 'Chaturvimshamsa (D-24)', purpose: 'education, learning, knowledge' },
  { d: 27, name: 'Bhamsa (D-27)', purpose: 'strengths & weaknesses of the body/mind' },
  { d: 30, name: 'Trimshamsa (D-30)', purpose: 'evils, misfortune, character faults' },
  { d: 40, name: 'Khavedamsa (D-40)', purpose: 'maternal lineage & auspiciousness' },
  { d: 45, name: 'Akshavedamsa (D-45)', purpose: 'paternal lineage & character' },
  { d: 60, name: 'Shashtiamsa (D-60)', purpose: 'past-life karma — the finest, most weighted division' },
]

// ── Avastha labels ───────────────────────────────────────────────────────────
export const BALADI_STATES = ['Bala (infant — quarter results)', 'Kumara (youth — half)', 'Yuva (adult — full)', 'Vriddha (old — little)', 'Mrita (dead — none)']

// ── Chara karaka names & roles (7-karaka Parashari scheme) ───────────────────
export const CHARA_KARAKA_ROLES: { name: string; role: string }[] = [
  { name: 'Atmakaraka', role: 'the soul significator — king of the chart; the deepest desire carried across lives' },
  { name: 'Amatyakaraka', role: 'the minister — career, profession, the working mind' },
  { name: 'Bhratrikaraka', role: 'siblings, courage, mentors and guru-like figures' },
  { name: 'Matrikaraka', role: 'mother, home, emotional nurture' },
  { name: 'Putrakaraka', role: 'children, students, creative progeny' },
  { name: 'Gnatikaraka', role: 'relatives, obstacles, disease, litigation — the field of struggle' },
  { name: 'Darakaraka', role: 'spouse, partnership, the significator of the other' },
]
