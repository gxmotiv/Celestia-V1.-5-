'use client'

import { create } from 'zustand'
import type { ChartInput, ChartData, HouseSystem } from '@/lib/astro/types'

export interface SavedChart {
  id: string
  input: ChartInput
  createdAt: number
}

export type TabKey = 'chart' | 'western' | 'vedic'
export type DivisionKey = 'core' | 'advanced'

interface AstroState {
  primaryInput: ChartInput | null
  partnerInput: ChartInput | null
  houseSystem: HouseSystem
  transitDate: string          // YYYY-MM-DD for "as of" forecasts
  tab: TabKey
  division: DivisionKey        // sub-section inside the Western Astrology tab
  vedicDivision: DivisionKey   // sub-section inside the Vedic Astrology tab
  savedCharts: SavedChart[]
  setPrimaryInput: (c: ChartInput | null) => void
  setPartnerInput: (c: ChartInput | null) => void
  setHouseSystem: (h: HouseSystem) => void
  setTransitDate: (d: string) => void
  setTab: (t: TabKey) => void
  setDivision: (d: DivisionKey) => void
  setVedicDivision: (d: DivisionKey) => void
  saveChart: (input: ChartInput) => void
  deleteChart: (id: string) => void
  hydrate: () => void
}

const STORAGE_KEY = 'astra-saved-charts-v1'
const PRIMARY_KEY = 'astra-primary-v1'

export const useAstro = create<AstroState>((set, get) => ({
  primaryInput: null,
  partnerInput: null,
  houseSystem: 'auto',
  transitDate: new Date().toISOString().slice(0, 10),
  tab: 'chart',
  division: 'core',
  vedicDivision: 'core',
  savedCharts: [],
  setPrimaryInput: c => {
    // Casting a chart opens the Western Astrology hub (one tab, two sub-sections).
    set({ primaryInput: c, tab: c ? 'western' : get().tab })
    try {
      if (c) localStorage.setItem(PRIMARY_KEY, JSON.stringify(c))
      else localStorage.removeItem(PRIMARY_KEY)
    } catch { /* ignore */ }
  },
  setPartnerInput: c => set({ partnerInput: c }),
  setHouseSystem: h => {
    const p = get().primaryInput
    set({ houseSystem: h, primaryInput: p ? { ...p, houseSystem: h } : p })
  },
  setTransitDate: d => set({ transitDate: d }),
  setTab: t => set({ tab: t }),
  setDivision: d => set({ division: d }),
  setVedicDivision: d => set({ vedicDivision: d }),
  saveChart: input => {
    const list = get().savedCharts
    const exists = list.find(s => s.input.name === input.name)
    if (exists) return
    const next = [{ id: `${Date.now()}`, input, createdAt: Date.now() }, ...list].slice(0, 12)
    set({ savedCharts: next })
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* ignore */ }
  },
  deleteChart: id => {
    const next = get().savedCharts.filter(s => s.id !== id)
    set({ savedCharts: next })
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch { /* ignore */ }
  },
  hydrate: () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) set({ savedCharts: JSON.parse(raw) })
      const p = localStorage.getItem(PRIMARY_KEY)
      if (p) {
        const input = JSON.parse(p)
        set({ primaryInput: input, houseSystem: input.houseSystem ?? 'auto' })
      }
    } catch { /* ignore */ }
  },
}))

export function inputFromChart(chart: ChartData): ChartInput {
  return chart.input
}
