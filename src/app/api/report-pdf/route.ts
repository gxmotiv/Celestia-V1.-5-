// ── Free direct PDF download — server-side Chromium print of the full dossier ─
// Why: some browsers (especially on mobile, or Firefox with very large print
// documents) fail "Save as PDF" in the print dialog and write a 0-byte file.
// This route bypasses the dialog entirely: it launches the Chromium already
// present in this environment (puppeteer-core, no bundled download — 100%
// free, no paid API), opens the app with the requested chart seeded into the
// same persisted store the UI uses, opens the complete natal dossier, and
// prints it to a vector PDF with the app's own @media print stylesheet.
// The response is a direct `attachment` download — no preview, no dialog,
// no 0-byte risk. If this route ever fails, the client falls back to the
// browser print-dialog path.

import { NextRequest, NextResponse } from 'next/server'
import puppeteer from 'puppeteer-core'
import type { Browser } from 'puppeteer-core'
import { existsSync } from 'fs'
import type { ChartInput } from '@/lib/astro/types'

const APP_URL = process.env.REPORT_PDF_APP_URL ?? 'http://127.0.0.1:3000/'

const CHROME_CANDIDATES = [
  '/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome',
  '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
]

const LAUNCH_ARGS = [
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--hide-scrollbars',
  '--force-device-scale-factor=1',
]

// One warm browser for all requests — repeat downloads skip the ~1s launch.
let browserPromise: Promise<Browser> | null = null
// Strictly serialize print jobs: one page printing at a time keeps memory flat.
let jobQueue: Promise<unknown> = Promise.resolve()

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

function chromePath(): string | null {
  const fromEnv = process.env.REPORT_PDF_CHROME
  if (fromEnv && existsSync(fromEnv)) return fromEnv
  for (const c of CHROME_CANDIDATES) if (existsSync(c)) return c
  return null
}

async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    const executablePath = chromePath()
    if (!executablePath) throw new Error('No Chromium executable found in this environment')
    browserPromise = puppeteer.launch({ executablePath, headless: true, args: LAUNCH_ARGS })
    browserPromise.catch(() => { browserPromise = null })
  }
  return browserPromise
}

/** Seeded before any app script runs: the UI's own persisted chart store. */
function seedChart(inputJson: string) {
  try {
    localStorage.setItem('astra-primary-v1', inputJson)
  } catch { /* ignore */ }
}

function asciiName(name: string, date: string): string {
  return `ASTRA natal dossier - ${name} ${date}`
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/[^\x20-\x7E]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() + '.pdf'
}

interface ReportPdfBody { input?: ChartInput }

function validInput(i: ChartInput | undefined | null): i is ChartInput {
  return Boolean(i && typeof i.name === 'string' && typeof i.date === 'string'
    && typeof i.lat === 'number' && typeof i.lon === 'number' && typeof i.tz === 'string')
}

export async function POST(req: NextRequest) {
  let input: ChartInput | undefined
  try {
    const body = (await req.json()) as ReportPdfBody
    input = body.input
  } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }) }
  if (!validInput(input)) return NextResponse.json({ error: 'Missing chart input' }, { status: 400 })

  const filename = asciiName(input.name, input.date)

  const job = jobQueue.then(async () => {
    const browser = await getBrowser()
    const page = await browser.newPage()
    try {
      await page.setViewport({ width: 1400, height: 1000, deviceScaleFactor: 1 })
      await page.evaluateOnNewDocument(seedChart, JSON.stringify(input))
      await page.goto(APP_URL, { waitUntil: 'domcontentloaded', timeout: 45000 })

      // Wait for the app to hydrate (main tab navigation present)…
      await page.waitForFunction(
        () => Array.from(document.querySelectorAll('button')).some(b => b.textContent?.trim() === 'Western Astrology'),
        { timeout: 45000 },
      )
      // …then switch to the Western Astrology tab — hydrate() restores the
      // seeded chart but stays on the Birth Form tab, so the chart view must
      // be opened. The tab lands on sub-section 1 (core) by default, where the
      // chart wheel lives.
      await page.evaluate(() => {
        const tab = Array.from(document.querySelectorAll('button'))
          .find(b => b.textContent?.trim() === 'Western Astrology')
        tab?.click()
      })

      // The seeded chart is cast and the wheel is on screen.
      await page.waitForFunction(() => Boolean(document.querySelector('[aria-label^="Chart wheel"]')), { timeout: 45000 })
      await sleep(350)

      // Open the complete dossier (same custom event the toolbar uses).
      await page.evaluate(() => window.dispatchEvent(new Event('astra:open-report')))

      // Wait until the deep layers are actually mounted — the Master's
      // Synthesis closing chapter is the last thing every render reaches.
      await page.waitForFunction(
        () => {
          const tables = document.querySelectorAll('.print-report table').length
          const done = document.body.innerText.includes('Counsel of the Chart')
          return tables >= 20 && done
        },
        { timeout: 60000 },
      )
      await sleep(700) // coverage self-audit rAF + final paint

      const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true, timeout: 90000 })
      return Buffer.from(pdf as unknown as Uint8Array)
    } finally {
      await page.close().catch(() => { /* ignore */ })
    }
  })

  jobQueue = job.catch(() => { /* keep the queue alive for the next caller */ })

  try {
    const buffer = await job
    return new NextResponse(buffer as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'Content-Length': String(buffer.length),
      },
    })
  } catch (err) {
    // A crashed browser must not poison later requests.
    browserPromise = null
    const msg = err instanceof Error ? err.message : 'PDF build failed'
    return NextResponse.json({ error: msg }, { status: 502 })
  }
}
