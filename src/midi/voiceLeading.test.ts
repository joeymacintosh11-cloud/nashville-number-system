import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  type Key,
  type Mode,
  type ProgressionItem,
  PRESETS,
  allTonics,
  formatProgressionExport,
  newItem,
  presetItems,
  realize,
  resolveVoicings,
  voice,
  voicingsToMidi,
} from '../theory'
import { Piano } from '../components/Piano'
import { ChordDetail } from '../components/ChordDetail'
import { type MidiExportSettings, encodeProgressionMidi, scheduleProgression } from './export'
import { chordsOf, parseMidiNotes, pianoMidis, sha256, toHex } from '../testUtils'

const major = (tonic: string): Key => ({ tonic, mode: 'major' })
const minor = (tonic: string, mode: Mode = 'naturalMinor'): Key => ({ tonic, mode })

const settings = (patch: Partial<MidiExportSettings> = {}): MidiExportSettings => ({
  bpm: 120,
  timeSignature: { numerator: 4, denominator: 4 },
  barsPerChord: 1,
  velocity: 90,
  baseOctave: 5,
  ...patch,
})

const fHarmonic = minor('F', 'harmonicMinor')
const fmItems = (): ProgressionItem[] => [newItem(0), newItem(3), newItem(5), newItem(4)] // Fm Bbm Db C

describe('voice leading OFF: MIDI export is byte-identical to v1.1', () => {
  // Recorded from the v1.1.0 code before voice leading existed.
  const V11_FM_HEX =
    '4d546864000000060000000101e04d54726b0000008700ff030643686f72647300ff510307a12000ff58040402180800ff5902fc010090415a0090445a0090485a8f0080414000804440008048400090465a0090495a00904d5a8f008046400080494000804d4000903d5a0090415a0090445a8f00803d40008041400080444000903c5a0090405a0090435a8f00803c40008040400080434000ff2f00'
  const V11_PRESET_SHA = '040b53c5ea7b05dd48478301e4903fcaa5f7012263fb7b8023482880f3f23b99'

  it('F harmonic minor Fm → Bbm → Db → C matches the recorded v1.1 file exactly', () => {
    const chords = realize(fmItems(), fHarmonic)
    expect(toHex(encodeProgressionMidi(chords, fHarmonic, settings()))).toBe(V11_FM_HEX)
    // passing the resolved 'original' voicings explicitly changes nothing
    const resolved = resolveVoicings(chords, 5, 'original')
    expect(toHex(encodeProgressionMidi(chords, fHarmonic, settings(), undefined, resolved))).toBe(V11_FM_HEX)
  })

  it('all 450 preset exports (every key, octaves 3/5/7) match the recorded v1.1 files', async () => {
    const parts: string[] = []
    for (const preset of PRESETS) {
      for (const tonic of allTonics(preset.mode)) {
        for (const baseOctave of [3, 5, 7]) {
          const key = { tonic, mode: preset.mode }
          const chords = realize(presetItems(preset), key)
          const resolved = resolveVoicings(chords, baseOctave, 'original')
          parts.push(toHex(encodeProgressionMidi(chords, key, settings({ baseOctave }), undefined, resolved)))
        }
      }
    }
    expect(parts).toHaveLength(450)
    expect(await sha256(parts.join(''))).toBe(V11_PRESET_SHA)
  })
})

describe('voice-led MIDI round trip (parsed with the independent midi-file library)', () => {
  const chords = realize(fmItems(), fHarmonic)
  const led = resolveVoicings(chords, 5, 'voiceLeading')

  it('writes exactly the resolved voice-led pitches, chord after chord', () => {
    const { notes } = parseMidiNotes(encodeProgressionMidi(chords, fHarmonic, settings(), undefined, led))
    expect(chordsOf(notes)).toEqual([
      [65, 68, 72], // F  Ab C   (anchor, as in v1.1)
      [65, 70, 73], // F  Bb Db
      [65, 68, 73], // F  Ab Db
      [64, 67, 72], // E  G  C
    ])
    expect(chordsOf(notes)).toEqual(voicingsToMidi(led))
  })

  it('every note of a chord starts together, ends exactly at the next chord, with no overlaps', () => {
    const { notes, timed } = parseMidiNotes(encodeProgressionMidi(chords, fHarmonic, settings(), undefined, led))
    expect(notes).toHaveLength(12)
    expect(new Set(notes.map((n) => n.start))).toEqual(new Set([0, 1920, 3840, 5760]))
    notes.forEach((n) => expect(n.end - n.start).toBe(1920))
    // Fm and Bbm share the pitch F5 (65): the old note must close before the new one opens at tick 1920
    const boundary = timed.filter((e) => e.tick === 1920 && (e.type === 'noteOn' || e.type === 'noteOff'))
    const firstOn = boundary.findIndex((e) => e.type === 'noteOn')
    expect(boundary.slice(0, firstOn).every((e) => e.type === 'noteOff')).toBe(true)
    expect(boundary.slice(firstOn).every((e) => e.type === 'noteOn')).toBe(true)
    expect(boundary.filter((e) => e.type === 'noteOff' && e.noteNumber === 65)).toHaveLength(1)
    expect(boundary.filter((e) => e.type === 'noteOn' && e.noteNumber === 65)).toHaveLength(1)
  })

  it('preserves BPM, time signature, bars per chord, velocity and octave', () => {
    const custom = settings({ bpm: 90, timeSignature: { numerator: 3, denominator: 4 }, barsPerChord: 2, velocity: 100, baseOctave: 4 })
    const ledAt4 = resolveVoicings(chords, 4, 'voiceLeading')
    const { notes, timed, midi } = parseMidiNotes(encodeProgressionMidi(chords, fHarmonic, custom, undefined, ledAt4))
    expect(timed.find((e) => e.type === 'setTempo')).toMatchObject({ microsecondsPerBeat: 666_667 })
    expect(timed.find((e) => e.type === 'timeSignature')).toMatchObject({ numerator: 3, denominator: 4 })
    expect(midi.header).toMatchObject({ format: 0, numTracks: 1, ticksPerBeat: 480 })
    expect(new Set(notes.map((n) => n.velocity))).toEqual(new Set([100]))
    notes.forEach((n) => expect(n.end - n.start).toBe(2880)) // 2 bars of 3/4
    expect(chordsOf(notes)).toEqual(voicingsToMidi(ledAt4))
    expect(chordsOf(notes)[0]).toEqual([53, 56, 60]) // anchor one octave lower than at octave 5
  })

  it('stays inside MIDI 0–127 and on one channel for every preset in every key', () => {
    for (const preset of PRESETS) {
      for (const tonic of allTonics(preset.mode)) {
        for (const baseOctave of [2, 7]) {
          const key = { tonic, mode: preset.mode }
          const c = realize(presetItems(preset), key)
          const resolved = resolveVoicings(c, baseOctave, 'voiceLeading')
          const { notes } = parseMidiNotes(encodeProgressionMidi(c, key, settings({ baseOctave }), undefined, resolved))
          expect(notes.every((n) => n.note >= 0 && n.note <= 127 && n.channel === 0)).toBe(true)
          expect(chordsOf(notes)).toEqual(voicingsToMidi(resolved)) // fitToMidiRange never had to move anything
        }
      }
    }
  })

  it('exports a transposed key with the correctly transposed voice-led pitches', () => {
    const items = [newItem(0), newItem(5), newItem(3), newItem(4)]
    for (const [key, first] of [[major('C'), [60, 64, 67]], [major('G'), [67, 71, 74]], [major('Eb'), [63, 67, 70]]] as const) {
      const c = realize(items, key)
      const resolved = resolveVoicings(c, 5, 'voiceLeading')
      const { notes } = parseMidiNotes(encodeProgressionMidi(c, key, settings(), undefined, resolved))
      expect(chordsOf(notes)[0]).toEqual(first)
      expect(chordsOf(notes)).toEqual(voicingsToMidi(resolved))
    }
  })

  it('rejects voicings that do not match the progression', () => {
    expect(() => encodeProgressionMidi(chords, fHarmonic, settings(), undefined, led.slice(1))).toThrow()
    expect(() => scheduleProgression(chords, settings(), led.slice(1))).toThrow()
  })

  it('an empty progression still exports a valid empty file in voice-leading mode', () => {
    const { notes } = parseMidiNotes(encodeProgressionMidi([], fHarmonic, settings(), undefined, resolveVoicings([], 5, 'voiceLeading')))
    expect(notes).toHaveLength(0)
  })
})

describe('displayed, played and exported voicings are the same data', () => {
  const noop = () => {}
  const key = fHarmonic

  function threeViews(items: ProgressionItem[], mode: 'original' | 'voiceLeading', baseOctave = 5) {
    const chords = realize(items, key)
    const resolved = resolveVoicings(chords, baseOctave, mode)
    // exported: parse the real file
    const exported = chordsOf(parseMidiNotes(encodeProgressionMidi(chords, key, settings({ baseOctave }), undefined, resolved)).notes)
    // played: the exact numbers the progression's Play button hands to the audio engine
    const played = voicingsToMidi(resolved)
    // displayed: the notes the piano highlights, rendered through both Piano and the real ChordDetail panel
    const piano = resolved.map((v) => pianoMidis(renderToStaticMarkup(createElement(Piano, { voiced: v, labels: v.map((n) => n.note) }))))
    const detail = chords.map((chord, i) =>
      pianoMidis(
        renderToStaticMarkup(
          createElement(ChordDetail, {
            chord, keyState: key, numbering: 'tonic', display: { spelling: 'theory', showOctaves: false, baseOctave },
            sourceLabel: 'test', voiced: resolved[i], voiceLed: mode === 'voiceLeading',
            onExtension: noop, onInversion: noop, onAdd: noop,
          }),
        ),
      ),
    )
    return { resolved, exported, played, piano, detail }
  }

  it('agree for voice leading ON and OFF, across every extension', () => {
    const items = [newItem(0), newItem(3, 'seventh'), newItem(5, 'ninth'), newItem(4, 'add9'), newItem(0, 'sus4'), newItem(4, 'triad', 1), newItem(0)]
    for (const mode of ['original', 'voiceLeading'] as const) {
      const v = threeViews(items, mode)
      expect(v.played).toEqual(v.resolved.map((r) => r.map((n) => n.midi)))
      expect(v.exported).toEqual(v.played)
      expect(v.piano).toEqual(v.played)
      expect(v.detail).toEqual(v.played)
    }
  })

  it('toggling changes all three views together and consistently', () => {
    const off = threeViews(fmItems(), 'original')
    const on = threeViews(fmItems(), 'voiceLeading')
    expect(on.played).not.toEqual(off.played)
    expect(on.exported).not.toEqual(off.exported)
    expect(on.piano).not.toEqual(off.piano)
    // chord 0 is the anchor: identical in both modes
    expect(on.played[0]).toEqual(off.played[0])
    // OFF is v1.1
    expect(off.exported).toEqual([[65, 68, 72], [70, 73, 77], [61, 65, 68], [60, 64, 67]])
    expect(on.exported).toEqual([[65, 68, 72], [65, 70, 73], [65, 68, 73], [64, 67, 72]])
  })

  it('agree at other octaves and when the same chord repeats', () => {
    const items = [newItem(1, 'seventh'), newItem(1, 'seventh'), newItem(4, 'seventh'), newItem(0, 'seventh')]
    for (const octave of [2, 3, 7]) {
      const v = threeViews(items, 'voiceLeading', octave)
      expect(v.exported).toEqual(v.played)
      expect(v.piano).toEqual(v.played)
      expect(v.played[1]).toEqual(v.played[0])
    }
  })
})

describe('copy export uses the same resolved voicings', () => {
  const chords = realize(fmItems(), fHarmonic)
  const led = resolveVoicings(chords, 5, 'voiceLeading')

  it('OFF (no voicings passed) is unchanged from v1.1, with no voicing header', () => {
    expect(formatProgressionExport(chords, 'theory', { key: fHarmonic })).toBe(
      ['Key: F harmonic minor', 'Numbering: 1- = tonic (from parallel F major)', '', 'Fm | 1- | F Ab C', 'Bbm | 4- | Bb Db F', 'Db | b6 | Db F Ab', 'C | 5 | C E G'].join('\n'),
    )
  })

  it('ON lists the voice-led notes, bass first, with a voicing header — in both formats', () => {
    const header = ['Key: F harmonic minor', 'Numbering: 1- = tonic (from parallel F major)', 'Voicing: voice leading', '']
    expect(formatProgressionExport(chords, 'theory', { key: fHarmonic, voicings: led })).toBe(
      [...header, 'Fm | 1- | F Ab C', 'Bbm | 4- | F Bb Db', 'Db | b6 | F Ab Db', 'C | 5 | E G C'].join('\n'),
    )
    expect(formatProgressionExport(chords, 'fl', { key: fHarmonic, voicings: led })).toBe(
      [...header, 'Fm | 1- | F G# C', 'Bbm | 4- | F A# C#', 'Db | b6 | F G# C#', 'C | 5 | E G C'].join('\n'),
    )
  })

  it('ON with octaves matches the exported MIDI note for note', () => {
    const text = formatProgressionExport(chords, 'fl', { key: fHarmonic, voicings: led, showOctaves: true })
    expect(text.split('\n').slice(4)).toEqual(['Fm | 1- | F5 G#5 C6', 'Bbm | 4- | F5 A#5 C#6', 'Db | b6 | F5 G#5 C#6', 'C | 5 | E5 G5 C6'])
    const asMidi = text
      .split('\n').slice(4)
      .map((l) => l.split(' | ')[2].split(' ').map((n) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].indexOf(n.replace(/\d/g, '')) + 12 * (Number(n.slice(-1)) ))
        .sort((a, b) => a - b))
    expect(asMidi).toEqual(voicingsToMidi(led))
  })

  it('rejects voicings that do not match the progression', () => {
    expect(() => formatProgressionExport(chords, 'fl', { key: fHarmonic, voicings: led.slice(1) })).toThrow()
  })

  it('with voicings equal to the original ones, only the header differs', () => {
    const original = chords.map((c) => voice(c.notes, 5))
    const plain = formatProgressionExport(chords, 'theory', { key: fHarmonic, showOctaves: true })
    const withVoicings = formatProgressionExport(chords, 'theory', { key: fHarmonic, showOctaves: true, voicings: original })
    expect(withVoicings.replace('Voicing: voice leading\n', '')).toBe(plain)
  })
})
