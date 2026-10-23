import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TheoryPanel } from './TheoryPanel'
import { ChordDetail } from './ChordDetail'
import { KeyInfo } from './KeyBar'
import { buildChord } from '../theory'

const noop = () => {}

describe('theory presentation regression', () => {
  it('keeps chord symbols theoretical in FL mode and labels comparison columns by scale position', () => {
    const html = renderToStaticMarkup(createElement(TheoryPanel, {
      keyState: { tonic: 'C', mode: 'naturalMinor' }, numbering: 'relative', spelling: 'sharps', onKey: noop,
    }))
    const chart = html.slice(html.indexOf('Chords in every'))
    expect(chart).toContain('E♭')
    expect(chart).toContain('A♭')
    expect(chart).not.toContain('D#')
    expect(chart).not.toContain('G#')
    const comparison = html.slice(0, html.indexOf('</table>'))
    const headers = [...comparison.matchAll(/<th[^>]*>(.*?)<\/th>/g)].slice(1, 8).map((m) => m[1])
    expect(headers).toEqual(['1', '2', '3', '4', '5', '6', '7'])
    expect(html).toContain('Columns are scale positions from each row’s tonic.')
    // FL labels still appear in the note rows, without renaming the chords.
    expect(comparison).toContain('D#')
  })

  it('does not claim harmonic minor has the same notes as its relative major', () => {
    const keyState = { tonic: 'F', mode: 'harmonicMinor' } as const
    const table = renderToStaticMarkup(createElement(TheoryPanel, {
      keyState, numbering: 'tonic', spelling: 'theory', onKey: noop,
    }))
    expect(table).toContain('Same signature, new home')
    expect(table).not.toContain('Same notes, new home')
    const info = renderToStaticMarkup(createElement(KeyInfo, {
      keyState, numbering: 'tonic', spelling: 'theory', onChange: noop, onNumbering: noop,
    }))
    expect(info).toContain('same key signature as the natural scale')
    expect(info).not.toContain('same notes and key signature')
  })

  it('renders the fourth inversion of a ninth chord with its correct name and bass', () => {
    const keyState = { tonic: 'F', mode: 'naturalMinor' } as const
    const chord = buildChord(keyState, 0, { extension: 'ninth', inversion: 4 })
    const html = renderToStaticMarkup(createElement(ChordDetail, {
      chord, keyState, numbering: 'tonic', sourceLabel: 'audit',
      display: { spelling: 'theory', showOctaves: false, baseOctave: 5 },
      onExtension: noop, onInversion: noop, onAdd: noop,
    }))
    expect(html).toContain('4th inversion')
    expect(html).toContain('Fm9/G')
  })
})
