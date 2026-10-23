import { describe, expect, it } from 'vitest'
import { Note } from 'tonal'
import {
  type Key, type MinorNumbering, MODE_ORDER, EXTENSIONS, INVERSION_NAMES,
  allTonics, buildChord, diatonicChords, displayNote, formatChordNames,
  formatNashville, inversionsOf, keySignature, newItem, parallelKey,
  parseNashville, realize, relativeKey, scaleNotes, voice, formatProgressionExport,
} from './index'
import { notesText, voicedLabel } from '../lib/format'

const cases = [
  {
    tonic: 'F', notes: 'F G Ab Bb C Db Eb', major: 'Ab', majorNotes: 'Ab Bb C Db Eb F G',
    signature: -4, symbols: ['Fm', 'Gdim', 'Ab', 'Bbm', 'Cm', 'Db', 'Eb'],
    sevenths: ['Fm7', 'Gm7b5', 'Abmaj7', 'Bbm7', 'Cm7', 'Dbmaj7', 'Eb7'],
    fl: 'F G G# A# C C# D#', inversion: 'Fm/Ab', bass: 'Ab',
  },
  {
    tonic: 'C', notes: 'C D Eb F G Ab Bb', major: 'Eb', majorNotes: 'Eb F G Ab Bb C D',
    signature: -3, symbols: ['Cm', 'Ddim', 'Eb', 'Fm', 'Gm', 'Ab', 'Bb'],
    sevenths: ['Cm7', 'Dm7b5', 'Ebmaj7', 'Fm7', 'Gm7', 'Abmaj7', 'Bb7'],
    fl: 'C D D# F G G# A#', inversion: 'Cm/Eb', bass: 'Eb',
  },
]

describe('F/C natural minor and relative-major regression', () => {
  it.each(cases)('$tonic minor keeps theory, FL labels, chords and relationships separate', (c) => {
    const key: Key = { tonic: c.tonic, mode: 'naturalMinor' }
    const relative: Key = { tonic: c.major, mode: 'major' }
    expect(scaleNotes(key).join(' ')).toBe(c.notes)
    expect(scaleNotes(relative).join(' ')).toBe(c.majorNotes)
    expect(relativeKey(key)).toEqual(relative)
    expect(relativeKey(relative)).toEqual(key)
    expect(keySignature(key)).toBe(c.signature)
    expect(keySignature(relative)).toBe(c.signature)
    expect(parallelKey(key)).toEqual({ tonic: c.tonic, mode: 'major', respelled: false })
    expect(scaleNotes(key).map((n) => displayNote(n, 'sharps')).join(' ')).toBe(c.fl)
    expect(scaleNotes(key).join(' ')).toBe(c.notes)
    expect(diatonicChords(key).map((chord) => chord.symbol)).toEqual(c.symbols)
    expect(diatonicChords(key, { extension: 'seventh' }).map((chord) => chord.symbol)).toEqual(c.sevenths)
    expect(diatonicChords(key).map((chord) => chord.nashville.text)).toEqual(['1-', '2°', '♭3', '4-', '5-', '♭6', '♭7'])
    expect(diatonicChords(key, { numbering: 'relative' }).map((chord) => chord.nashville.text)).toEqual(['6-', '7°', '1', '2-', '3-', '4', '5'])
    const inverted = buildChord(key, 0, { inversion: 1 })
    expect(inverted.symbol).toBe(c.inversion)
    expect(inverted.bass).toBe(c.bass)
    expect(inverted.nashville.text).toBe('1-/♭3')
    expect(buildChord(key, 0, { inversion: 1, numbering: 'relative' }).nashville.text).toBe('6-/1')
  })

  it('transposes F minor to C minor and Ab major to Eb major with extensions and basses intact', () => {
    const items = [newItem(0, 'seventh', 1), newItem(5), newItem(2), newItem(6)]
    for (const mode of ['naturalMinor', 'major'] as const) {
      const source = realize(items, { tonic: mode === 'major' ? 'Ab' : 'F', mode })
      const target = realize(items, { tonic: mode === 'major' ? 'Eb' : 'C', mode })
      expect(formatNashville(target)).toBe(formatNashville(source))
      expect(formatChordNames(source)).toBe(mode === 'major' ? 'Abmaj7/C | Fm | Cm | Gdim' : 'Fm7/Ab | Db | Ab | Eb')
      expect(formatChordNames(target)).toBe(mode === 'major' ? 'Ebmaj7/G | Cm | Gm | Ddim' : 'Cm7/Eb | Ab | Eb | Bb')
    }
  })

  it('keeps copied chord names theoretical while FL note labels use sounding sharps and octaves', () => {
    const chord = buildChord({ tonic: 'F', mode: 'naturalMinor' }, 0, { inversion: 1 })
    const theory = { spelling: 'theory', showOctaves: true, baseOctave: 5 } as const
    const fl = { ...theory, spelling: 'sharps' } as const
    expect(notesText(chord, theory)).toBe('Ab5 C6 F6')
    expect(notesText(chord, fl)).toBe('G#5 C6 F6')
    const fMinor = { tonic: 'F', mode: 'naturalMinor' } as const
    const exportOpts = { key: fMinor, showOctaves: true, baseOctave: 5 }
    expect(formatProgressionExport([chord], 'fl', exportOpts)).toBe(
      'Key: F natural minor\nNumbering: 1- = tonic (from parallel F major)\n\nFm/Ab | 1-/b3 | G#5 C6 F6',
    )
    expect(formatProgressionExport([chord], 'theory', exportOpts)).toBe(
      'Key: F natural minor\nNumbering: 1- = tonic (from parallel F major)\n\nFm/Ab | 1-/b3 | Ab5 C6 F6',
    )
    for (const note of ['B#', 'Cb', 'E#', 'Fb', 'F##', 'Bbb']) {
      const [v] = voice([note], 5)
      expect(voicedLabel(v, theory)).not.toBe(voicedLabel(v, fl))
      expect(Note.chroma(v.sharpName)).toBe(Note.chroma(note))
    }
  })
})

describe('all supported keys, modes, extensions and inversions', () => {
  const intervals = {
    major: [0, 2, 4, 5, 7, 9, 11], naturalMinor: [0, 2, 3, 5, 7, 8, 10],
    harmonicMinor: [0, 2, 3, 5, 7, 8, 11], melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  }
  it.each(MODE_ORDER)('%s has the expected pitches, spellings and transposition behavior', (mode) => {
    for (const tonic of allTonics(mode)) {
      const key = { tonic, mode }
      const chroma = Note.chroma(tonic)!
      expect(keySignature(relativeKey(key))).toBe(keySignature(key))
      expect(Note.chroma(parallelKey(key).tonic)).toBe(chroma)
      expect(scaleNotes(key).map((n) => (Note.chroma(n)! - chroma + 12) % 12)).toEqual(intervals[mode])
      expect(new Set(scaleNotes(key).map((n) => n[0])).size).toBe(7)
      for (const { id: extension } of EXTENSIONS) {
        for (let step = 0; step < 7; step++) {
          for (const numbering of ['tonic', 'relative'] as MinorNumbering[]) {
            const baseline = inversionsOf({ tonic: 'C', mode }, step, { extension, numbering })
            const chords = inversionsOf(key, step, { extension, numbering })
            chords.forEach((chord, i) => {
              expect(chord.bass).toBe(chord.tones[i].note)
              expect(chord.nashville.text).toBe(baseline[i].nashville.text)
              expect(chord.quality.symbol).toBe(baseline[i].quality.symbol)
              expect(chord.tones.map((t) => (Note.chroma(t.note)! - chroma + 12) % 12))
                .toEqual(baseline[i].tones.map((t) => Note.chroma(t.note)))
              const voiced = voice(chord.notes, 5)
              expect(voiced.every((v, j) => j === 0 || v.midi > voiced[j - 1].midi)).toBe(true)
              const parsed = parseNashville(chord.nashville.text, key, numbering)
              expect(parsed.errors, chord.nashville.text).toEqual([])
              expect(realize(parsed.items, key, numbering)[0].symbol).toBe(chord.symbol)
            })
          }
        }
      }
    }
  })

  it('supports all five bass positions of a ninth chord', () => {
    const key: Key = { tonic: 'F', mode: 'naturalMinor' }
    const chords = inversionsOf(key, 0, { extension: 'ninth' })
    expect(chords.map((c) => c.symbol)).toEqual(['Fm9', 'Fm9/Ab', 'Fm9/C', 'Fm9/Eb', 'Fm9/G'])
    expect(chords[4].nashville.text).toBe('1-⁹/2')
    expect(INVERSION_NAMES[4]).toBe('4th inversion')
  })
})

describe('typed Nashville validation', () => {
  const key: Key = { tonic: 'C', mode: 'major' }
  it.each(['1garbage', '1-', '2+', '5Δ7', '1sus3', '1add7', '1/2', '1/9', '1/'])('rejects %s without substituting another chord', (text) => {
    const result = parseNashville(text, key)
    expect(result.errors).toHaveLength(1)
    expect(result.items).toEqual([])
  })
  it('infers quality only for bare degrees and accepts explicit matching aliases', () => {
    const result = parseNashville('2 2m7 1maj7 5sus4 7ø7 1add2', key)
    expect(result.errors).toEqual([])
    expect(formatChordNames(realize(result.items, key))).toBe('Dm | Dm7 | Cmaj7 | Gsus4 | Bm7b5 | Cadd9')
  })
})
