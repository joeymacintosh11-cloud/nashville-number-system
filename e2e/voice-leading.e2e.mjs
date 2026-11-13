// Browser tests for voice leading, run in a real Chrome via playwright-core:
//   npm run test:e2e
// Starts its own dev server. Set CHROME_PATH to use a different Chrome/Chromium, E2E_OUT for screenshots.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { parseMidi } from 'midi-file'

const PORT = 5189
const URL = `http://localhost:${PORT}/`
const OUT = process.env.E2E_OUT ?? join(tmpdir(), 'nns-e2e')
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
mkdirSync(OUT, { recursive: true })

if (!existsSync(CHROME)) {
  console.error(`Chrome not found at ${CHROME}. Set CHROME_PATH to a Chrome/Chromium executable.`)
  process.exit(2)
}

// ---- helpers ----
const results = []
async function step(name, fn) {
  try {
    await fn()
    results.push([name, true])
    console.log(`  ok   ${name}`)
  } catch (e) {
    results.push([name, false])
    console.log(`  FAIL ${name}\n       ${String(e.message ?? e).split('\n').join('\n       ')}`)
  }
}

/** Parse a downloaded MIDI file into chords (by start tick) and meta info. */
function readMidi(path) {
  const midi = parseMidi(readFileSync(path))
  let tick = 0
  const ev = midi.tracks[0].map((e) => ({ ...e, tick: (tick += e.deltaTime) }))
  const on = ev.filter((e) => e.type === 'noteOn')
  const off = ev.filter((e) => e.type === 'noteOff')
  assert.equal(on.length, off.length, 'note-on / note-off counts match')
  const byStart = new Map()
  for (const e of on) byStart.set(e.tick, [...(byStart.get(e.tick) ?? []), e.noteNumber])
  const chords = [...byStart.entries()].sort((a, b) => a[0] - b[0]).map(([, n]) => n.sort((a, b) => a - b))
  const ts = ev.find((e) => e.type === 'timeSignature')
  const lengths = new Set(on.map((n) => off.find((f) => f.noteNumber === n.noteNumber && f.tick > n.tick).tick - n.tick))
  return {
    chords,
    format: midi.header.format,
    tempo: ev.find((e) => e.type === 'setTempo').microsecondsPerBeat,
    ts: `${ts.numerator}/${ts.denominator}`,
    velocities: [...new Set(on.map((e) => e.velocity))],
    lengths: [...lengths],
  }
}

const server = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(URL)).ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error('dev server did not start')
}

let browser
const consoleProblems = []
try {
  await waitForServer()
  browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] })

  // Record every oscillator the audio preview starts, so "what was played" can be checked in the browser.
  await context.addInitScript(() => {
    window.__played = []
    const create = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      const osc = create.call(this)
      const start = osc.start.bind(osc)
      osc.start = (...a) => {
        // the preview uses a triangle (detune 0) plus a quiet octave-up sine (detune 1200) per note
        if (osc.type === 'triangle') window.__played.push(Math.round(69 + 12 * Math.log2(osc.frequency.value / 440)))
        return start(...a)
      }
      return osc
    }
  })

  const page = await context.newPage()
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && consoleProblems.push(`${m.type()}: ${m.text()}`))
  page.on('pageerror', (e) => consoleProblems.push(`pageerror: ${e.message}`))

  const toggle = page.getByTestId('voice-leading-toggle')
  const state = page.getByTestId('voice-leading-state')
  const exportBtn = page.getByRole('button', { name: /^Download / })

  async function download() {
    const [dl] = await Promise.all([page.waitForEvent('download'), exportBtn.click()])
    const path = join(OUT, `${Date.now()}-${dl.suggestedFilename()}`)
    await dl.saveAs(path)
    return { path, name: dl.suggestedFilename(), midi: readMidi(path) }
  }
  async function loadFmProgression() {
    await page.getByRole('radio', { name: 'F', exact: true }).first().click()
    await page.getByRole('radio', { name: 'Harmonic minor' }).click()
    await page.getByLabel('Type a Nashville progression').fill('1- 4- b6 5')
    await page.getByRole('button', { name: 'Load', exact: true }).click()
  }
  async function playedMidis() {
    await page.evaluate(() => (window.__played = []))
    await page.getByRole('button', { name: 'Play progression' }).click()
    await page.waitForTimeout(150)
    return page.evaluate(() => window.__played)
  }
  const pianoMidis = async () =>
    (await page.locator('svg[role="img"] [data-midi]').evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-midi'))))).sort((a, b) => a - b)

  const V11 = [[65, 68, 72], [70, 73, 77], [61, 65, 68], [60, 64, 67]]
  const LED = [[65, 68, 72], [65, 70, 73], [65, 68, 73], [64, 67, 72]]

  console.log('Voice leading — desktop (1280px)')
  await page.goto(URL, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.clear())
  await page.reload({ waitUntil: 'networkidle' })

  await step('toggle exists and is OFF by default', async () => {
    assert.equal(await toggle.getAttribute('aria-checked'), 'false')
    assert.equal((await state.textContent()).trim(), 'OFF')
    assert.match(await page.getByTestId('voice-leading-status').textContent(), /Original voicings/)
  })

  await loadFmProgression()

  await step('OFF: exported MIDI is exactly the v1.1 voicings', async () => {
    const d = await download()
    assert.equal(d.name, 'F_harmonic_minor_120bpm.mid')
    assert.deepEqual(d.midi.chords, V11)
  })

  await step('OFF: audio preview plays the v1.1 pitches', async () => {
    assert.deepEqual(await playedMidis(), V11.flat())
  })

  await step('OFF: no voice-led badge on the selected chord', async () => {
    await page.locator('ol > li button[title="Edit in chord detail"]').nth(1).click()
    assert.equal(await page.getByTestId('voice-led-badge').count(), 0)
    assert.deepEqual(await pianoMidis(), [70, 73, 77])
  })

  await step('ON: switch flips, state reads ON and the status says optimized voicings are active', async () => {
    await toggle.click()
    assert.equal(await toggle.getAttribute('aria-checked'), 'true')
    assert.equal((await state.textContent()).trim(), 'ON')
    const status = await page.getByTestId('voice-leading-status').textContent()
    assert.match(status, /Optimized voicings active/)
    assert.match(status, /8 semitones of total movement \(44 with original voicings\)/)
  })

  await step('ON: piano shows the voice-led notes and the detail panel is badged', async () => {
    assert.equal(await page.getByTestId('voice-led-badge').count(), 1)
    assert.deepEqual(await pianoMidis(), [65, 70, 73]) // Bbm voiced F Bb Db
    await page.locator('ol > li button[title="Edit in chord detail"]').nth(3).click()
    assert.deepEqual(await pianoMidis(), [64, 67, 72]) // C voiced E G C
  })

  await step('ON: exported MIDI is exactly the voice-led voicings, same file name', async () => {
    const d = await download()
    assert.equal(d.name, 'F_harmonic_minor_120bpm.mid')
    assert.deepEqual(d.midi.chords, LED)
  })

  await step('ON: audio preview plays exactly the exported pitches', async () => {
    assert.deepEqual(await playedMidis(), LED.flat())
  })

  await step('ON: displayed, played and exported voicings agree for every chord', async () => {
    const exported = (await download()).midi.chords
    const played = await playedMidis()
    assert.deepEqual(played, exported.flat())
    for (let i = 0; i < exported.length; i++) {
      await page.locator('ol > li button[title="Edit in chord detail"]').nth(i).click()
      assert.deepEqual(await pianoMidis(), exported[i], `piano for chord ${i + 1}`)
    }
  })

  await step('ON: MIDI settings (BPM, time signature, bars, velocity, octave) are preserved', async () => {
    const bpm = page.getByRole('spinbutton', { name: 'BPM' })
    await bpm.fill('90'); await bpm.press('Enter')
    const vel = page.getByRole('spinbutton', { name: 'Velocity' })
    await vel.fill('100'); await vel.press('Enter')
    await page.getByRole('radio', { name: '3/4' }).click()
    await page.getByRole('radio', { name: '2', exact: true }).click()
    await page.getByRole('button', { name: 'Lower MIDI octave' }).click()
    const d = await download()
    assert.equal(d.name, 'F_harmonic_minor_90bpm.mid')
    assert.equal(d.midi.tempo, 666_667)
    assert.equal(d.midi.ts, '3/4')
    assert.deepEqual(d.midi.velocities, [100])
    assert.deepEqual(d.midi.lengths, [2880])
    assert.equal(d.midi.format, 0)
    // anchor chord drops an octave; the rest are re-optimized around it
    assert.deepEqual(d.midi.chords[0], [53, 56, 60])
    assert.deepEqual(d.midi.chords.slice(1), LED.slice(1).map((c) => c.map((n) => n - 12)))
    assert.match(await page.locator('p[aria-live="polite"]').textContent(), /F_harmonic_minor_90bpm\.mid.*voice-led/)
  })

  await step('ON: copy export lists the voice-led notes and a voicing header', async () => {
    await page.getByRole('button', { name: 'FL Studio', exact: true }).click()
    await page.waitForTimeout(150)
    const text = await page.evaluate(() => navigator.clipboard.readText())
    assert.match(text, /Voicing: voice leading/)
    assert.match(text, /Bbm \| 4- \| F A# C#/)
    assert.match(text, /C \| 5 \| E G C/)
  })

  await step('toggling back OFF restores the original voicings everywhere', async () => {
    await toggle.click()
    assert.equal((await state.textContent()).trim(), 'OFF')
    assert.equal(await page.getByTestId('voice-led-badge').count(), 0)
    const d = await download()
    assert.deepEqual(d.midi.chords, V11.map((c) => c.map((n) => n - 12)))
    await page.getByRole('button', { name: 'Theory', exact: true }).click()
    await page.waitForTimeout(150)
    assert.doesNotMatch(await page.evaluate(() => navigator.clipboard.readText()), /Voicing:/)
  })

  await step('ON persists across a reload', async () => {
    await toggle.click()
    await page.reload({ waitUntil: 'networkidle' })
    assert.equal(await page.getByTestId('voice-leading-toggle').getAttribute('aria-checked'), 'true')
    assert.equal((await page.getByTestId('voice-leading-state').textContent()).trim(), 'ON')
  })

  await step('changing the key re-voices the progression and exports the transposed MIDI', async () => {
    await page.getByRole('radio', { name: 'G', exact: true }).first().click()
    const d = await download()
    assert.equal(d.name, 'G_harmonic_minor_90bpm.mid')
    const flat = d.midi.chords
    assert.equal(flat.length, 4)
    assert.deepEqual(await playedMidis(), flat.flat())
  })

  await step('existing builder still works: add from a card, remove, clear; export disabled when empty', async () => {
    const chips = () => page.locator('ol > li').count()
    const before = await chips()
    await page.getByRole('button', { name: /^Add .* to progression$/ }).first().click()
    assert.equal(await chips(), before + 1)
    await page.getByRole('button', { name: 'Remove chord' }).last().click()
    assert.equal(await chips(), before)
    await page.getByRole('button', { name: 'Clear progression' }).click()
    assert.equal(await chips(), 0)
    assert.equal(await page.getByRole('button', { name: 'Add chords to export MIDI' }).isDisabled(), true)
    assert.equal(await toggle.getAttribute('aria-checked'), 'true') // still on, with nothing to optimize
    assert.match(await page.getByTestId('voice-leading-status').textContent(), /Add a second chord/)
  })

  // ---- mobile / half-screen layouts ----
  for (const width of [760, 390]) {
    console.log(`Voice leading — responsive (${width}px)`)
    const mobile = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 500 })
    const mp = await mobile.newPage()
    mp.on('console', (m) => ['error', 'warning'].includes(m.type()) && consoleProblems.push(`[${width}px] ${m.type()}: ${m.text()}`))
    mp.on('pageerror', (e) => consoleProblems.push(`[${width}px] pageerror: ${e.message}`))
    await mp.goto(URL, { waitUntil: 'networkidle' })
    await mp.evaluate(() => localStorage.clear())
    await mp.reload({ waitUntil: 'networkidle' })
    await mp.getByText('Soul loop', { exact: true }).click()

    await step(`${width}px: toggle is fully visible, tappable, and nothing overflows horizontally`, async () => {
      const t = mp.getByTestId('voice-leading-toggle')
      await t.scrollIntoViewIfNeeded()
      const box = await t.boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= width, `toggle inside viewport (${JSON.stringify(box)})`)
      assert.ok(box.height >= 20, 'toggle has a usable height')
      await t.click()
      assert.equal(await t.getAttribute('aria-checked'), 'true')
      const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      assert.ok(overflow <= 0, `horizontal overflow ${overflow}px`)
      const status = mp.getByTestId('voice-leading-status')
      const sb = await status.boundingBox()
      assert.ok(sb.x >= 0 && sb.x + sb.width <= width, 'status text inside viewport')
      assert.match(await status.textContent(), /Optimized voicings active/)
    })

    await step(`${width}px: voice-led chord detail and MIDI panel still fit`, async () => {
      await mp.locator('ol > li button[title="Edit in chord detail"]').nth(1).click()
      assert.equal(await mp.getByTestId('voice-led-badge').count(), 1)
      const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      assert.ok(overflow <= 0, `horizontal overflow ${overflow}px`)
      const btn = await mp.getByRole('button', { name: /^Download / }).boundingBox()
      assert.ok(btn.x >= 0 && btn.x + btn.width <= width, 'Export MIDI button inside viewport')
    })

    const panel = mp.getByTestId('voice-leading-toggle')
    const pb = await panel.boundingBox()
    await mp.screenshot({ path: join(OUT, `voice-leading-${width}.png`), fullPage: false, clip: { x: 0, y: Math.max(0, pb.y - 120), width, height: 420 } })
    await mobile.close()
  }

  await step('no console errors or warnings in any session', async () => {
    assert.deepEqual(consoleProblems, [])
  })
} finally {
  await browser?.close()
  server.kill()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} browser checks passed. Screenshots: ${OUT}`)
process.exit(failed.length ? 1 : 0)
