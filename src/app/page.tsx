'use client'

import { useEffect } from 'react'
import { useAstro, type TabKey } from '@/lib/store'
import BirthForm from '@/components/astro/chart-form'
import WesternView from '@/components/astro/western-view'
import VedicView from '@/components/astro/vedic-view'

const TABS: { key: TabKey; label: string }[] = [
  { key: 'chart', label: 'Birth Form' },
  { key: 'western', label: 'Western Astrology' },
  { key: 'vedic', label: 'Vedic Astrology' },
]

export default function Home() {
  const { tab, setTab, primaryInput, hydrate } = useAstro()

  useEffect(() => { hydrate() }, [hydrate])

  const needsChart = !primaryInput && (tab === 'western' || tab === 'vedic')

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0b12] text-zinc-100"
      style={{
        backgroundImage:
          'radial-gradient(1px 1px at 12% 22%, rgba(255,255,255,0.35) 50%, transparent 51%),' +
          'radial-gradient(1px 1px at 34% 8%, rgba(255,255,255,0.28) 50%, transparent 51%),' +
          'radial-gradient(1.5px 1.5px at 58% 16%, rgba(255,255,255,0.30) 50%, transparent 51%),' +
          'radial-gradient(1px 1px at 76% 28%, rgba(255,255,255,0.25) 50%, transparent 51%),' +
          'radial-gradient(1px 1px at 88% 12%, rgba(255,255,255,0.30) 50%, transparent 51%),' +
          'radial-gradient(1.5px 1.5px at 44% 34%, rgba(255,255,255,0.20) 50%, transparent 51%),' +
          'radial-gradient(1px 1px at 8% 60%, rgba(255,255,255,0.22) 50%, transparent 51%),' +
          'radial-gradient(1px 1px at 92% 62%, rgba(255,255,255,0.24) 50%, transparent 51%),' +
          'radial-gradient(60% 50% at 50% 0%, rgba(139,92,246,0.08) 0%, transparent 100%)',
      }}
    >
      <header className="border-b border-white/10 bg-black/30 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-2xl text-amber-300" aria-hidden>☉</span>
            <div>
              <h1 className="text-lg font-bold tracking-wide text-amber-200">ASTRA — Western &amp; Vedic Astrology Suite</h1>
              <p className="text-[11px] text-zinc-400">Western + Vedic astrology · verified ephemeris · computed 100% locally · free forever</p>
            </div>
          </div>
        </div>
        <nav className="max-w-6xl mx-auto px-4 pb-2 overflow-x-auto" aria-label="Main tabs">
          <div className="flex gap-1.5 min-w-max">
            {TABS.map(t => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                aria-current={tab === t.key ? 'page' : undefined}
                className={`px-3.5 py-1.5 rounded-full text-sm border transition-colors ${
                  tab === t.key
                    ? 'border-amber-400 text-amber-300 bg-amber-400/10'
                    : 'border-white/10 text-zinc-400 hover:text-zinc-200 hover:border-white/25'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5">
        {tab === 'chart' && (
          <div className="space-y-5">
            <BirthForm />
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                ['Full natal engine', 'Sun–Pluto, Chiron, Pholus, Nessus, Lilith, nodes, Ceres, Pallas, Juno, Vesta, Eris & Sedna (21 bodies) · 16 house systems · 14 aspect types · patterns · dignities · almuten · receptions & dispositor tree · Arabic parts · 60 fixed stars with Brady day-paran table & instant angularity · midpoint structures + full cosmobiology midpoint trees · antiscia · decans · duads · Sabian symbols · draconic · profections · declinations & out-of-bounds · cazimi/combust · lunar phase · critical degrees · prenatal eclipses'],
                ['Complete forecasting', 'Transits with exact-hit timeline · ingresses · stations · moon phases · eclipses · void-of-course Moon · secondary progressions · solar arc · solar, lunar & planetary returns · ephemeris tables · .ics calendar export — through 2200'],
                ['Hellenistic, Uranian & location', 'Zodiacal Releasing (Valens) · planetary day & hour · full ACG world map with curved ASC/DESC lines · Local Space compass · relocation charts · power-places scan · full synastry, composite & Davison'],
                ['Divination & esoteric tools', 'Horary judgment (Lilly method: perfection, prohibition & refranation, translation, collection) · electional moment finder with classical scoring · Uranian 90° dial with 8 Transneptunians & planetary pictures · harmonic & age-harmonic charts · heliocentric chart · sidereal overlay (Lahiri/KP/Fagan-Bradley) · birth-time rectification aid · profection timeline · PNG/JSON/print export'],
                ['Classical & advanced depth', 'Temperament (four humors) · Almuten Figuris · sect rejoicing · Via Combusta · Hellenistic 12th-parts · declination longitude equivalents · Gauquelin sectors · 13 Paulus lots · Huber Age Point life clock · primary directions (naibod) · converse & tertiary progressions · nodal returns · synodic cycles · eclipse activation'],
                ['One tab, two worlds', 'Everything lives inside the single Western Astrology tab, divided into two complete sub-sections: Western Astrology (the full classical foundation) and Advanced Western Astrology (stars, symmetry, timing, relationships, location & divination) — nothing in separate tabs, nothing left out.'],
                ['Vedic Astrology tab', 'A full second tradition in the sidereal zodiac: Rāśi chart with the nine grahas, nakshatras & panchanga, Vimśottarī daśā, 15 divisional charts, Ashtakavarga, Shadbala, yogas & doshas, the Jaimini layer, Varshaphala, muhurta, prashna & remedies — two complete sub-sections.'],
              ].map(([t, d]) => (
                <div key={t} className="rounded-xl border border-white/10 bg-zinc-900/60 p-4">
                  <div className="text-amber-200 text-sm font-semibold">{t}</div>
                  <div className="text-xs text-zinc-400 mt-1.5 leading-relaxed">{d}</div>
                </div>
              ))}
            </section>
          </div>
        )}

        {needsChart && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-8 text-center">
            <p className="text-amber-200 text-lg font-medium">Cast a chart first</p>
            <p className="text-zinc-400 text-sm mt-2 mb-5">Enter your birth data to unlock this section.</p>
            <button onClick={() => setTab('chart')} className="px-5 py-2 rounded-full bg-amber-500 text-zinc-950 font-semibold hover:bg-amber-400">
              Go to Birth Form
            </button>
          </div>
        )}

        {tab === 'western' && primaryInput && <WesternView />}
        {tab === 'vedic' && primaryInput && <VedicView />}
      </main>

      <footer className="mt-auto border-t border-white/10 bg-black/40 backdrop-blur pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span>ASTRA v3.5 — Western tropical &amp; advanced astrology in one tab with two sub-sections (horary, electional, Uranian dial, harmonics, heliocentric, full ACG map, Firdaria, Valens decennials, coalescent, synastry grid &amp; midpoint sort) · Vedic Astrology tab now fully live with its two complete sub-sections (sidereal engine, Vimśottarī daśā, 15 vargas, Ashtakavarga, Shadbala, Jaimini, Varshaphala, muhurta, prashna). Ephemeris: astronomy-engine (VSOP87-class) + JPL SBDB elements for Chiron, Pholus, Nessus, asteroids, Eris &amp; Sedna.</span>
          <span>Your data never leaves this device. No accounts, no servers, no cost.</span>
        </div>
      </footer>
    </div>
  )
}
