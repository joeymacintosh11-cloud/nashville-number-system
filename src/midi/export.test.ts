import { describe, expect, it } from 'vitest'
import { parseMidi } from 'midi-file'
import {
  type Key,
  type Mode,
  type ProgressionItem,
  PRESETS,
  allTonics,
  newItem,
  presetItems,
  realize,
} from '../theory'
import {
  type MidiExportSettings,
  PPQ,
  encodeProgressionMidi,
  fitToMidiRange,
  midiFileName,
  normalizeSettings,
  scheduleProgression,
  vlq,
} from './export'

// The output is verified with an independent parser (midi-file), and expected MIDI numbers are
// written out by hand using FL Studio octave numbering: C5 = 60, so F5 = 65, Bb5 = 70, etc.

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

interface ParsedNote { note: number; start: number; end: number; velocity: number; channel: number }

function parse(bytes: Uint8Array) {
  const midi = parseMidi(bytes)
  let tick = 0
  const timed = midi.tracks[0].map((e) => {
    tick += e.deltaTime
    return { ...e, tick }
  })
  const open = new Map<number, { start: number; velocity: number; channel: number }>()
  const notes: ParsedNote[] = []
  for (const e of timed) {
    if (e.type === 'noteOn') {
      expect(open.has(e.noteNumber)).toBe(false) // never re-strike a sounding note
      open.set(e.noteNumber, { start: e.tick, velocity: e.velocity, channel: e.channel })
    } else if (e.type === 'noteOff') {
      const on = open.get(e.noteNumber)
      expect(on).toBeDefined() // every note-off closes a note-on
      notes.push({ note: e.noteNumber, start: on!.start, end: e.tick, velocity: on!.velocity, channel: on!.channel })
      open.delete(e.noteNumber)
    }
  }
  expect(open.size).toBe(0) // no hanging notes
  notes.sort((a, b) => a.start - b.start || a.note - b.note)
  return { midi, timed, notes }
}

/** Notes grouped into chords by start tick: [[65, 68, 72], ...] */
function chordsOf(notes: ParsedNote[]): number[][] {
  const byStart = new Map<number, number[]>()
  for (const n of notes) byStart.set(n.start, [...(byStart.get(n.start) ?? []), n.note])
  return [...byStart.entries()].sort((a, b) => a[0] - b[0]).map(([, ns]) => ns.sort((a, b) => a - b))
}

function exportItems(items: ProgressionItem[], key: Key, s = settings()) {
  return parse(encodeProgressionMidi(realize(items, key), key, s))
}

const fHarmonic = minor('F', 'harmonicMinor')
const fHarmonicItems = () => [newItem(0), newItem(3), newItem(5), newItem(4)] // Fm Bbm Db C

describe('MIDI file structure', () => {
  it('is a valid format-0 SMF with one track at 480 PPQ', () => {
    const bytes = encodeProgressionMidi(realize(fHarmonicItems(), fHarmonic), fHarmonic, settings())
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd')
    expect(String.fromCharCode(...bytes.slice(14, 18))).toBe('MTrk')
    const trackLength = new DataView(bytes.buffer).getUint32(18)
    expect(bytes.length).toBe(22 + trackLength) // chunk length matches the actual data
    const { midi, timed } = parse(bytes)
    expect(midi.header).toMatchObject({ format: 0, numTracks: 1, ticksPerBeat: PPQ })
    expect(midi.tracks).toHaveLength(1)
    expect(timed[timed.length - 1].type).toBe('endOfTrack')
    expect(timed.find((e) => e.type === 'trackName')).toBeDefined()
  })

  it('writes tempo, 4/4 time signature and key signature before any notes', () => {
    const { timed } = exportItems(fHarmonicItems(), fHarmonic)
    const firstNote = timed.findIndex((e) => e.type === 'noteOn')
    const metas = timed.slice(0, firstNote)
    expect(metas.find((e) => e.type === 'setTempo')).toMatchObject({ tick: 0, microsecondsPerBeat: 500_000 })
    expect(metas.find((e) => e.type === 'timeSignature')).toMatchObject({ tick: 0, numerator: 4, denominator: 4, metronome: 24, thirtyseconds: 8 })
    // F minor: 4 flats, minor
    expect(metas.find((e) => e.type === 'keySignature')).toMatchObject({ key: -4, scale: 1 })
  })

  it('encodes tempo from BPM', () => {
    const tempo = (bpm: number) => exportItems([newItem(0)], major('C'), settings({ bpm })).timed.find((e) => e.type === 'setTempo')
    expect(tempo(90)).toMatchObject({ microsecondsPerBeat: 666_667 })
    expect(tempo(140)).toMatchObject({ microsecondsPerBeat: 428_571 })
    expect(tempo(60)).toMatchObject({ microsecondsPerBeat: 1_000_000 })
  })

  it('uses a single channel (MIDI channel 1) for every note', () => {
    const { notes } = exportItems(fHarmonicItems(), fHarmonic)
    expect(new Set(notes.map((n) => n.channel))).toEqual(new Set([0]))
  })

  it('encodes variable-length quantities correctly', () => {
    expect(vlq(0)).toEqual([0x00])
    expect(vlq(0x7f)).toEqual([0x7f])
    expect(vlq(0x80)).toEqual([0x81, 0x00])
    expect(vlq(1920)).toEqual([0x8f, 0x00])
    expect(vlq(0x0fffffff)).toEqual([0xff, 0xff, 0xff, 0x7f])
    expect(() => vlq(-1)).toThrow()
  })
})

describe('pitch accuracy', () => {
  it('F harmonic minor: Fm → Bbm → Db → C', () => {
    const { notes } = exportItems(fHarmonicItems(), fHarmonic)
    expect(chordsOf(notes)).toEqual([
      [65, 68, 72], // F5 Ab5 C6
      [70, 73, 77], // Bb5 Db6 F6
      [61, 65, 68], // Db5 F5 Ab5
      [60, 64, 67], // C5 E5 G5 — harmonic minor's major 5
    ])
  })

  it('every note of a chord starts together with the chosen velocity', () => {
    const { notes } = exportItems(fHarmonicItems(), fHarmonic, settings({ velocity: 64 }))
    expect(notes).toHaveLength(12)
    expect(new Set(notes.map((n) => n.velocity))).toEqual(new Set([64]))
    expect(new Set(notes.map((n) => n.start))).toEqual(new Set([0, 1920, 3840, 5760]))
  })

  it('preserves selected inversions (bass note first, stacked upward)', () => {
    const { notes } = exportItems([newItem(0, 'triad', 1), newItem(0, 'triad', 2)], minor('F'))
    expect(chordsOf(notes)).toEqual([
      [68, 72, 77], // Fm/Ab: Ab5 C6 F6
      [60, 65, 68], // Fm/C:  C5 F5 Ab5
    ])
  })

  it('preserves seventh and ninth chords, including inverted sevenths', () => {
    const { notes } = exportItems(
      [newItem(0, 'seventh'), newItem(1, 'ninth'), newItem(4, 'seventh', 3), newItem(5, 'add9')],
      major('C'),
    )
    expect(chordsOf(notes)).toEqual([
      [60, 64, 67, 71], // Cmaj7
      [62, 65, 69, 72, 76], // Dm9: D F A C E
      [65, 67, 71, 74], // G7/F: F5 G5 B5 D6
      [69, 72, 76, 83], // Am(add9): A C E B
    ])
  })

  it('does not depend on enharmonic spelling', () => {
    // C# major and Db major are the same pitches
    const sharp = exportItems([newItem(0), newItem(4)], major('C#')).notes.map((n) => n.note)
    const flat = exportItems([newItem(0), newItem(4)], major('Db')).notes.map((n) => n.note)
    expect(sharp).toEqual(flat)
    // B# in C# major's 7th chord sounds as C
    const vii = exportItems([newItem(6)], major('C#')).notes.map((n) => n.note)
    expect(vii).toEqual([72, 75, 78]) // B#5 D#6 F#6 → MIDI 72 75 78
  })

  it('follows the octave setting (FL Studio numbering)', () => {
    const at = (baseOctave: number) => chordsOf(exportItems([newItem(0)], minor('F'), settings({ baseOctave })).notes)[0]
    expect(at(3)).toEqual([41, 44, 48]) // F3
    expect(at(5)).toEqual([65, 68, 72]) // F5
    expect(at(6)).toEqual([77, 80, 84]) // F6
  })

  it('transposes with the selected key', () => {
    const items = () => [newItem(0), newItem(5), newItem(3), newItem(4)] // 1 6- 4 5
    expect(chordsOf(exportItems(items(), major('C')).notes)).toEqual([
      [60, 64, 67], [69, 72, 76], [65, 69, 72], [67, 71, 74], // C Am F G
    ])
    expect(chordsOf(exportItems(items(), major('G')).notes)).toEqual([
      [67, 71, 74], [64, 67, 71], [60, 64, 67], [62, 66, 69], // G Em C D
    ])
  })
})

describe('timing', () => {
  it('chords play back to back with durations matching the bar length in 4/4', () => {
    for (const [barsPerChord, ticks] of [[0.5, 960], [1, 1920], [2, 3840], [4, 7680]] as const) {
      const { notes } = exportItems(fHarmonicItems(), fHarmonic, settings({ barsPerChord }))
      notes.forEach((n) => expect(n.end - n.start).toBe(ticks))
      expect(new Set(notes.map((n) => n.start))).toEqual(new Set([0, ticks, 2 * ticks, 3 * ticks]))
    }
  })

  it('supports 3/4 and 6/8 bar lengths', () => {
    const three = exportItems([newItem(0), newItem(4)], major('C'), settings({ timeSignature: { numerator: 3, denominator: 4 } }))
    expect(three.notes.map((n) => n.end - n.start)).toEqual(Array(6).fill(1440))
    expect(three.timed.find((e) => e.type === 'timeSignature')).toMatchObject({ numerator: 3, denominator: 4, metronome: 24 })
    const six = exportItems([newItem(0)], major('C'), settings({ timeSignature: { numerator: 6, denominator: 8 }, barsPerChord: 2 }))
    expect(six.notes.map((n) => n.end - n.start)).toEqual(Array(3).fill(2880))
    expect(six.timed.find((e) => e.type === 'timeSignature')).toMatchObject({ numerator: 6, denominator: 8, metronome: 36 })
  })

  it('repeated chords never overlap or hang: note-offs precede note-ons at the same tick', () => {
    const { notes, timed } = exportItems([newItem(0, 'ninth'), newItem(0, 'ninth'), newItem(0, 'ninth')], major('C'))
    expect(notes).toHaveLength(15)
    const atBoundary = timed.filter((e) => e.tick === 1920 && (e.type === 'noteOn' || e.type === 'noteOff'))
    const firstOn = atBoundary.findIndex((e) => e.type === 'noteOn')
    expect(atBoundary.slice(0, firstOn).every((e) => e.type === 'noteOff')).toBe(true)
    expect(atBoundary.slice(firstOn).every((e) => e.type === 'noteOn')).toBe(true)
    // the file ends exactly when the last chord ends
    expect(timed[timed.length - 1].tick).toBe(3 * 1920)
  })
})

describe('edge cases', () => {
  it('an empty progression produces a valid file with no notes', () => {
    const { midi, notes, timed } = parse(encodeProgressionMidi([], major('C'), settings()))
    expect(midi.header.format).toBe(0)
    expect(notes).toHaveLength(0)
    expect(timed[timed.length - 1]).toMatchObject({ type: 'endOfTrack', tick: 0 })
  })

  it('clamps out-of-range settings', () => {
    expect(normalizeSettings(settings({ velocity: 0 })).velocity).toBe(1)
    expect(normalizeSettings(settings({ velocity: 300 })).velocity).toBe(127)
    expect(normalizeSettings(settings({ bpm: 5 })).bpm).toBe(20)
    expect(normalizeSettings(settings({ bpm: Number.NaN })).bpm).toBe(120)
    expect(normalizeSettings(settings({ barsPerChord: 3 as never })).barsPerChord).toBe(1)
    expect(normalizeSettings(settings({ baseOctave: 12 })).baseOctave).toBe(9)
    expect(normalizeSettings(settings({ baseOctave: -2 })).baseOctave).toBe(1)
    // even a nonsensical octave still produces a valid file with every note in range
    const extreme = exportItems([newItem(6, 'ninth', 4)], major('C'), settings({ baseOctave: 99 }))
    expect(extreme.notes.every((n) => n.note >= 0 && n.note <= 127)).toBe(true)
    const { notes } = exportItems([newItem(0)], major('C'), settings({ velocity: 999 }))
    expect(notes.every((n) => n.velocity === 127)).toBe(true)
  })

  it('keeps every note inside MIDI 0–127', () => {
    expect(fitToMidiRange([120, 124, 127, 131])).toEqual([108, 112, 115, 119])
    expect(fitToMidiRange([-3, 1, 4])).toEqual([9, 13, 16])
    expect(fitToMidiRange([60, 64])).toEqual([60, 64])
    expect(() => fitToMidiRange([0, 140])).toThrow()
    // highest and lowest octave settings with the widest chords, every inversion, every key
    for (const mode of ['major', 'naturalMinor', 'harmonicMinor', 'melodicMinor'] as Mode[]) {
      for (const tonic of allTonics(mode)) {
        const items = [0, 1, 2, 3, 4].flatMap((inv) => [0, 3, 6].map((step) => newItem(step, 'ninth', inv)))
        for (const baseOctave of [2, 7]) {
          for (const c of scheduleProgression(realize(items, { tonic, mode }), settings({ baseOctave }))) {
            expect(c.notes.every((n) => Number.isInteger(n) && n >= 0 && n <= 127)).toBe(true)
          }
        }
      }
    }
  })

  it('a voicing past MIDI 127 is moved down by octaves, keeping its shape', () => {
    // The app's octave range (2–7) tops out at MIDI 108, so force octave 9 to exercise the guard:
    // Bm7b5b9 with C in the bass starts at C9 = 108 and would reach A10 = 129.
    const chord = realize([newItem(6, 'ninth', 4)], major('C'))
    const notes = scheduleProgression(chord, settings({ baseOctave: 9 }))[0].notes
    const reference = scheduleProgression(chord, settings({ baseOctave: 6 }))[0].notes
    expect(Math.max(...notes)).toBeLessThanOrEqual(127)
    expect(notes.map((n) => n - notes[0])).toEqual(reference.map((n) => n - reference[0]))
    expect((notes[0] - reference[0]) % 12).toBe(0)
    // the most extreme setting the UI allows needs no shifting at all
    const top = scheduleProgression(realize([newItem(6, 'ninth')], major('C')), settings({ baseOctave: 7 }))[0].notes
    expect(top).toEqual([95, 98, 101, 105, 108]) // B7 D8 F8 A8 C9
  })

  it('exports every preset in every key as a parseable file', () => {
    for (const preset of PRESETS) {
      for (const tonic of allTonics(preset.mode === 'major' ? 'major' : 'naturalMinor')) {
        const key = { tonic, mode: preset.mode }
        const { notes } = parse(encodeProgressionMidi(realize(presetItems(preset), key), key, settings()))
        const voices = preset.steps.reduce((sum, [, ext]) => sum + (ext === 'ninth' ? 5 : ext === 'seventh' ? 4 : 3), 0)
        expect(notes).toHaveLength(voices)
      }
    }
  })
})

describe('file naming', () => {
  it('names files after key, scale and tempo', () => {
    expect(midiFileName(minor('F', 'harmonicMinor'), 120)).toBe('F_harmonic_minor_120bpm.mid')
    expect(midiFileName(major('C'), 90)).toBe('C_major_90bpm.mid')
    expect(midiFileName(minor('Bb'), 87.6)).toBe('Bb_natural_minor_88bpm.mid')
    expect(midiFileName(minor('Eb', 'melodicMinor'), 140)).toBe('Eb_melodic_minor_140bpm.mid')
  })

  it('sanitizes sharps and out-of-range tempos', () => {
    expect(midiFileName(major('F#'), 95)).toBe('Fsharp_major_95bpm.mid')
    expect(midiFileName(minor('G#', 'harmonicMinor'), 100)).toBe('Gsharp_harmonic_minor_100bpm.mid')
    expect(midiFileName(major('C'), 1000)).toBe('C_major_300bpm.mid')
    expect(midiFileName(major('C'), Number.NaN)).toBe('C_major_120bpm.mid')
    for (const mode of ['major', 'naturalMinor', 'harmonicMinor', 'melodicMinor'] as Mode[]) {
      for (const tonic of allTonics(mode)) {
        expect(midiFileName({ tonic, mode }, 120)).toMatch(/^[A-Za-z0-9_-]+\.mid$/)
      }
    }
  })
})
