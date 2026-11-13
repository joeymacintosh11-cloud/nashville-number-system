import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { VoiceLeadingToggle } from './VoiceLeadingToggle'
import { MidiExport } from './MidiExport'
import { ChordDetail } from './ChordDetail'
import { newItem, realize, resolveVoicings, totalMovement } from '../theory'

const noop = () => {}
const key = { tonic: 'F', mode: 'harmonicMinor' } as const
const chords = realize([newItem(0), newItem(3), newItem(5), newItem(4)], key)
const original = resolveVoicings(chords, 5, 'original')
const led = resolveVoicings(chords, 5, 'voiceLeading')

const toggle = (on: boolean, c = chords) =>
  renderToStaticMarkup(
    createElement(VoiceLeadingToggle, { chords: c, voicings: resolveVoicings(c, 5, on ? 'voiceLeading' : 'original'), baseOctave: 5, on, onChange: noop }),
  )

describe('voice leading toggle', () => {
  it('shows OFF with a switch that is not checked, and explains the mode', () => {
    const html = toggle(false)
    expect(html).toContain('role="switch"')
    expect(html).toContain('aria-checked="false"')
    expect(html).toMatch(/data-testid="voice-leading-state"[^>]*>OFF</)
    expect(html).toContain('Original voicings')
    expect(html).not.toContain('Optimized voicings active')
  })

  it('shows ON, that optimized voicings are active, and the real movement numbers', () => {
    const html = toggle(true)
    expect(html).toContain('aria-checked="true"')
    expect(html).toMatch(/data-testid="voice-leading-state"[^>]*>ON</)
    expect(html).toContain('Optimized voicings active')
    expect(html).toContain(`${totalMovement(led)} semitones of total movement`)
    expect(html).toContain(`(${totalMovement(original)} with original voicings)`)
    expect(totalMovement(led)).toBe(8)
    expect(totalMovement(original)).toBe(44)
  })

  it('handles progressions too short to optimize', () => {
    expect(toggle(true, [])).toContain('Add a second chord')
    expect(toggle(true, chords.slice(0, 1))).toContain('Add a second chord')
  })
})

describe('voice-led indicators in other panels', () => {
  const detail = (voiceLed: boolean, voiced = led[1], chord = chords[1]) =>
    renderToStaticMarkup(
      createElement(ChordDetail, {
        chord, keyState: key, numbering: 'tonic', display: { spelling: 'theory', showOctaves: true, baseOctave: 5 },
        sourceLabel: 'progression chord 2', voiced, voiceLed,
        onExtension: noop, onInversion: noop, onAdd: noop,
      }),
    )

  it('chord detail shows a Voice-led badge only for voice-led progression chords', () => {
    expect(detail(true)).toContain('data-testid="voice-led-badge"')
    expect(detail(true)).toContain('Voice-led')
    expect(detail(false, original[1])).not.toContain('voice-led-badge')
  })

  it('chord detail lists the resolved notes (F Bb Db for Bbm), not the original inversion', () => {
    const html = detail(true)
    expect(html).toContain('F5')
    expect(html).toMatch(/B♭5[\s\S]*D♭6/)
    // the first note shown is the voice-led bass: F, not the root B♭
    expect(html.indexOf('F5')).toBeLessThan(html.indexOf('B♭5'))
    expect(detail(true)).toContain('Pick one to lock the bass')
  })

  it('an explicit inversion is a bass lock, so no hint is shown', () => {
    const slash = realize([newItem(0), newItem(3, 'triad', 1)], key)
    const resolved = resolveVoicings(slash, 5, 'voiceLeading')
    expect(resolved[1][0].note).toBe(slash[1].notes[0]) // bass kept
    expect(detail(true, resolved[1], slash[1])).not.toContain('Pick one to lock the bass')
  })

  it('MIDI panel says when the export is voice-led', () => {
    const base = { chords, keyState: key, baseOctave: 5, onBaseOctave: noop }
    expect(renderToStaticMarkup(createElement(MidiExport, { ...base, voicings: led, voiceLeading: true }))).toContain('voice-led')
    expect(renderToStaticMarkup(createElement(MidiExport, { ...base }))).not.toContain('voice-led')
  })
})
