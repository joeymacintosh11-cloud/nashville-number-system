import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MidiExport } from './MidiExport'
import { newItem, realize } from '../theory'

const noop = () => {}
const key = { tonic: 'F', mode: 'harmonicMinor' } as const

describe('MIDI export panel', () => {
  it('disables export and explains why when the progression is empty', () => {
    const html = renderToStaticMarkup(createElement(MidiExport, { chords: [], keyState: key, baseOctave: 5, onBaseOctave: noop }))
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>.*Export MIDI/)
    expect(html).toContain('Add chords to the progression to enable MIDI export.')
  })

  it('shows the file name, length and defaults for the current progression', () => {
    const chords = realize([newItem(0), newItem(3), newItem(5), newItem(4)], key)
    const html = renderToStaticMarkup(createElement(MidiExport, { chords, keyState: key, baseOctave: 5, onBaseOctave: noop }))
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>.*Export MIDI/)
    expect(html).toContain('F_harmonic_minor_120bpm.mid')
    expect(html).toContain('4 chords')
    expect(html).toContain('4 bars')
    expect(html).toContain('0:08') // 4 bars of 4/4 at 120 bpm
    expect(html).toContain('value="120"')
    expect(html).toContain('value="90"')
  })
})
