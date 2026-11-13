import { describe, expect, it } from 'vitest'
import { Note } from 'tonal'
import {
  type ChordInfo,
  type Key,
  type Mode,
  type ProgressionItem,
  type VoicedNote,
  EXTENSIONS,
  MODE_ORDER,
  PRESETS,
  allTonics,
  buildChord,
  candidateVoicings,
  isCluster,
  movement,
  newItem,
  presetItems,
  progressionCost,
  realize,
  registerBounds,
  resolveVoicings,
  totalMovement,
  voice,
  voicingsToMidi,
} from './index'
import type { ChordExtension } from './index'
import { sha256 } from '../testUtils'

const major = (tonic: string): Key => ({ tonic, mode: 'major' })
const minor = (tonic: string, mode: Mode = 'naturalMinor'): Key => ({ tonic, mode })
const midis = (v: VoicedNote[]) => v.map((n) => n.midi)
const vl = (chords: ChordInfo[], octave = 5) => resolveVoicings(chords, octave, 'voiceLeading')
const orig = (chords: ChordInfo[], octave = 5) => resolveVoicings(chords, octave, 'original')

// Deterministic pseudo-random numbers so "random" progressions are the same on every run.
function lcg(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

function randomItems(rand: () => number, length: number): ProgressionItem[] {
  return Array.from({ length }, () => {
    const extension = EXTENSIONS[Math.floor(rand() * EXTENSIONS.length)].id as ChordExtension
    const step = Math.floor(rand() * 7)
    // inversion 0 about half the time; otherwise an explicit one (clamped by the engine)
    const inversion = rand() < 0.5 ? 0 : Math.floor(rand() * 5)
    return newItem(step, extension, inversion)
  })
}

describe('voice leading OFF is exactly v1.1', () => {
  // SHA-256 of JSON.stringify(voice(...)) for every key, mode, extension, step, inversion and
  // octave 2/5/7 (27,720 voicings), recorded from the v1.1.0 code before voice leading existed.
  const V11_VOICE_SHA = 'd956058035721affe592b0cdac240167230fc48dc63c66723ee7027d7ed3c9e9'

  it("'original' mode reproduces every v1.1 voicing (27,720 voicings, hashed)", async () => {
    const parts: string[] = []
    let count = 0
    for (const mode of MODE_ORDER) {
      for (const tonic of allTonics(mode)) {
        for (const ext of EXTENSIONS) {
          for (let step = 0; step < 7; step++) {
            const max = buildChord({ tonic, mode }, step, { extension: ext.id }).maxInversion
            for (let inv = 0; inv <= max; inv++) {
              for (const octave of [2, 5, 7]) {
                const chord = buildChord({ tonic, mode }, step, { extension: ext.id, inversion: inv })
                parts.push(JSON.stringify(resolveVoicings([chord], octave, 'original')[0]))
                count++
              }
            }
          }
        }
      }
    }
    expect(count).toBe(27720)
    expect(await sha256(parts.join(''))).toBe(V11_VOICE_SHA)
  })

  it('is the default mode and matches voice() chord by chord, including repeats', () => {
    const chords = realize([newItem(0, 'seventh', 1), newItem(4, 'ninth'), newItem(4, 'ninth'), newItem(5)], major('Eb'))
    expect(resolveVoicings(chords, 4)).toEqual(chords.map((c) => voice(c.notes, 4)))
    expect(resolveVoicings(chords, 4, 'original')).toEqual(chords.map((c) => voice(c.notes, 4)))
  })

  it('hand-checked v1.1 pitches for F harmonic minor: Fm → Bbm → Db → C', () => {
    const key = minor('F', 'harmonicMinor')
    const chords = realize([newItem(0), newItem(3), newItem(5), newItem(4)], key)
    expect(voicingsToMidi(orig(chords))).toEqual([[65, 68, 72], [70, 73, 77], [61, 65, 68], [60, 64, 67]])
  })
})

describe('movement metric', () => {
  it('measures matched voices in pitch order', () => {
    expect(movement([60, 64, 67], [60, 64, 67])).toEqual({ cost: 0, common: 3, semitones: 0 })
    expect(movement([60, 64, 67], [60, 64, 69])).toEqual({ cost: 2, common: 2, semitones: 2 })
    expect(movement([60, 64, 67], [59, 62, 67])).toEqual({ cost: 3, common: 1, semitones: 3 })
  })

  it('charges wide leaps double beyond a major third', () => {
    expect(movement([60], [64])).toMatchObject({ cost: 4, semitones: 4 })
    expect(movement([60], [65])).toMatchObject({ cost: 6, semitones: 5 })
    expect(movement([60], [67])).toMatchObject({ cost: 10, semitones: 7 })
  })

  it('is symmetric and handles chords of different sizes', () => {
    const triad = [60, 64, 67]
    const seventh = [60, 64, 67, 71]
    expect(movement(triad, seventh)).toEqual({ cost: 0, common: 3, semitones: 0 })
    expect(movement(seventh, triad)).toEqual(movement(triad, seventh))
    // A voice of the smaller chord is matched to the nearest distinct voice of the larger one
    expect(movement([62, 65, 69], [60, 64, 67, 71])).toMatchObject({ semitones: 2 + 1 + 2 })
  })

  it('detects clusters of four or more adjacent notes', () => {
    expect(isCluster([65, 67, 69, 71])).toBe(true) // F G A B
    expect(isCluster([62, 65, 67, 69, 71])).toBe(true) // D F G A B
    expect(isCluster([60, 64, 67, 71, 74])).toBe(false) // Cmaj9 root position
    expect(isCluster([64, 67, 71, 72, 74])).toBe(false) // E G B C D: only two adjacent steps
    expect(isCluster([60, 64, 67])).toBe(false)
  })

  it('register bounds follow the octave setting (FL numbering)', () => {
    expect(registerBounds(5)).toEqual({ lowestMin: 55, lowestMax: 71, highestMax: 88, centre: 63 })
    expect(registerBounds(2)).toEqual({ lowestMin: 19, lowestMax: 35, highestMax: 52, centre: 27 })
  })
})

describe('voice leading results (hand-checked)', () => {
  it('C major 1 – 6- – 4 – 5 holds common tones and moves by step', () => {
    const chords = realize([newItem(0), newItem(5), newItem(3), newItem(4)], major('C'))
    expect(voicingsToMidi(vl(chords))).toEqual([
      [60, 64, 67], // C E G   anchor, as in v1.1
      [60, 64, 69], // C E A   (Am, 2nd inversion: C and E held)
      [60, 65, 69], // C F A   (F, 2nd inversion: C and A held)
      [62, 67, 71], // D G B   (G, 2nd inversion)
    ])
    expect(totalMovement(vl(chords))).toBe(2 + 1 + 6) // E→A, then E→F, then C/F/A each up a step or third
    expect(totalMovement(orig(chords))).toBeGreaterThan(40)
  })

  it('F harmonic minor Fm → Bbm → Db → C keeps F as a common tone', () => {
    const chords = realize([newItem(0), newItem(3), newItem(5), newItem(4)], minor('F', 'harmonicMinor'))
    expect(voicingsToMidi(vl(chords))).toEqual([
      [65, 68, 72], // F  Ab C
      [65, 70, 73], // F  Bb Db   (F held)
      [65, 68, 73], // F  Ab Db   (F and Db held)
      [64, 67, 72], // E  G  C    (harmonic minor's major V)
    ])
    expect(totalMovement(vl(chords))).toBe(3 + 2 + 3)
  })

  it('ii7 – V7 – Imaj7 resolves by the smallest possible steps', () => {
    const chords = realize([newItem(1, 'seventh'), newItem(4, 'seventh'), newItem(0, 'seventh')], major('C'))
    expect(voicingsToMidi(vl(chords))).toEqual([
      [62, 65, 69, 72], // Dm7
      [62, 65, 67, 71], // G7 (D F held; A→G, C→B)
      [60, 64, 67, 71], // Cmaj7
    ])
  })

  it('keeps an explicit inversion as a bass requirement and only moves its octave', () => {
    const chords = realize([newItem(0), newItem(4, 'triad', 1), newItem(5)], major('C')) // C  G/B  Am
    const out = vl(chords)
    expect(out[1][0].note).toBe('B')
    expect(voicingsToMidi(out)[1]).toEqual([59, 62, 67]) // B D G, an octave choice made for smoothness
    // Am has no stated bass, so it is free to take whichever inversion moves least
    expect(voicingsToMidi(out)[2]).toEqual([60, 64, 69])
  })

  it('repeated chords keep exactly the same voicing', () => {
    const chords = realize([newItem(0), newItem(3), newItem(3), newItem(3), newItem(4)], major('G'))
    const out = voicingsToMidi(vl(chords))
    expect(out[2]).toEqual(out[1])
    expect(out[3]).toEqual(out[1])
    const ninths = realize([newItem(1, 'ninth'), newItem(1, 'ninth')], major('C'))
    expect(voicingsToMidi(vl(ninths))[1]).toEqual(voicingsToMidi(vl(ninths))[0])
    expect(totalMovement(vl(ninths))).toBe(0)
  })

  it('a single chord, and an empty progression, are unaffected', () => {
    const one = realize([newItem(4, 'seventh', 2)], minor('A', 'harmonicMinor'))
    expect(vl(one)).toEqual(orig(one))
    expect(vl([])).toEqual([])
  })

  it('never places a 7th or 9th in the bass of an unspecified chord, and avoids muddy clusters', () => {
    const chords = realize(
      [newItem(1, 'ninth'), newItem(4, 'ninth'), newItem(0, 'ninth'), newItem(5, 'ninth'), newItem(3, 'add9')],
      major('C'),
    )
    for (const [i, voiced] of vl(chords).entries()) {
      expect(['R', '3', '5']).toContain(chords[i].tones.find((t) => t.note === voiced[0].note)!.role)
      expect(isCluster(midis(voiced))).toBe(false)
    }
  })
})

describe('invariants across keys, modes, extensions and inversions', () => {
  /** Whether this chord's v1.1 voicing is itself a legal candidate (inside bounds, no cluster). */
  const originalIsLegal = (chord: ChordInfo, octave: number) => {
    const m = midis(voice(chord.notes, octave))
    const b = registerBounds(octave)
    return m[0] >= b.lowestMin && m[0] <= b.lowestMax && m[m.length - 1] <= b.highestMax && !isCluster(m)
  }

  function checkProgression(chords: ChordInfo[], octave: number) {
    const original = orig(chords, octave)
    const out = vl(chords, octave)
    const b = registerBounds(octave)
    expect(out).toHaveLength(chords.length)
    expect(vl(chords, octave)).toEqual(out) // deterministic

    out.forEach((voiced, i) => {
      const chord = chords[i]
      const m = midis(voiced)
      // strictly ascending, so voices never cross and no pitch is doubled
      expect(m.every((x, k) => k === 0 || x > m[k - 1])).toBe(true)
      // same chord: exactly the same spelled notes, none dropped, doubled or added
      expect([...voiced.map((v) => v.note)].sort()).toEqual([...chord.notes].sort())
      expect(new Set(voiced.map((v) => Note.chroma(v.note))).size).toBe(chord.notes.length)
      // valid MIDI
      expect(m.every((x) => Number.isInteger(x) && x >= 0 && x <= 127)).toBe(true)
      // bass requirement
      if (chord.inversion > 0) expect(voiced[0].note).toBe(chord.notes[0])
      else expect(['R', '3', '5']).toContain(chord.tones.find((t) => t.note === voiced[0].note)!.role)
      // register: the anchor is v1.1's own voicing, others are within bounds (or are v1.1's voicing as a last resort)
      if (i === 0) {
        expect(m).toEqual(midis(original[0]))
      } else {
        const fitsBounds = m[0] >= b.lowestMin && m[0] <= b.lowestMax && m[m.length - 1] <= b.highestMax
        expect(fitsBounds || m.join() === midis(original[i]).join()).toBe(true)
        if (fitsBounds) expect(isCluster(m) && m.join() !== midis(original[i]).join()).toBe(false)
      }
    })

    // Never worse than v1.1 under the optimized cost, whenever v1.1's own voicings are legal choices
    if (chords.slice(1).every((c) => originalIsLegal(c, octave))) {
      expect(progressionCost(out)).toBeLessThanOrEqual(progressionCost(original))
      return true
    }
    return false
  }

  it('holds for every preset in every key, at octaves 2, 5 and 7', () => {
    let compared = 0
    for (const preset of PRESETS) {
      for (const tonic of allTonics(preset.mode)) {
        const key = { tonic, mode: preset.mode }
        for (const octave of [2, 5, 7]) {
          if (checkProgression(realize(presetItems(preset), key), octave)) compared++
        }
      }
    }
    expect(compared).toBeGreaterThan(300) // the "never worse than v1.1" check really ran
  })

  it('holds for 600 pseudo-random progressions with mixed extensions and inversions', () => {
    const rand = lcg(20260401)
    let compared = 0
    for (let n = 0; n < 600; n++) {
      const mode = MODE_ORDER[n % 4]
      const tonics = allTonics(mode)
      const key = { tonic: tonics[Math.floor(rand() * tonics.length)], mode }
      const items = randomItems(rand, 2 + Math.floor(rand() * 7))
      if (checkProgression(realize(items, key), [3, 5, 6][n % 3])) compared++
    }
    expect(compared).toBeGreaterThan(100)
  })

  it('major, natural minor and harmonic minor progressions are smoother than v1.1', () => {
    const progressions: [string, Key, ProgressionItem[]][] = [
      ['major I–vi–IV–V', major('C'), [newItem(0), newItem(5), newItem(3), newItem(4)]],
      ['natural minor i–♭VI–♭III–♭VII', minor('A'), [newItem(0), newItem(5), newItem(2), newItem(6)]],
      ['harmonic minor i–iv–♭VI–V', minor('E', 'harmonicMinor'), [newItem(0), newItem(3), newItem(5), newItem(4)]],
      ['melodic minor i–IV–V–i', minor('D', 'melodicMinor'), [newItem(0), newItem(3), newItem(4), newItem(0)]],
    ]
    for (const [label, key, items] of progressions) {
      const chords = realize(items, key)
      expect(totalMovement(vl(chords)), label).toBeLessThan(totalMovement(orig(chords)))
    }
  })

  it('transposes: the same Nashville progression is valid and smooth in all 12 keys', () => {
    const items = () => [newItem(1, 'seventh'), newItem(4, 'seventh'), newItem(0, 'seventh'), newItem(5, 'seventh')]
    for (const tonic of allTonics('major')) {
      const chords = realize(items(), major(tonic))
      checkProgression(chords, 5)
      // pitch classes follow the key
      vl(chords).forEach((voiced, i) =>
        expect(new Set(voiced.map((v) => Note.chroma(v.note)))).toEqual(new Set(chords[i].notes.map((n) => Note.chroma(n)))),
      )
      expect(totalMovement(vl(chords))).toBeLessThan(totalMovement(orig(chords)))
    }
  })

  it('re-resolves when the key changes: same steps, new pitches, same smoothness class', () => {
    const items = [newItem(0), newItem(5), newItem(3), newItem(4)]
    const inC = vl(realize(items, major('C')))
    const inG = vl(realize(items, major('G')))
    expect(voicingsToMidi(inC)).not.toEqual(voicingsToMidi(inG))
    expect(inG[0].map((v) => v.note)).toEqual(['G', 'B', 'D'])
    expect(inG[1].map((v) => Note.chroma(v.note)).sort()).toEqual(['E', 'G', 'B'].map((n) => Note.chroma(n)).sort())
  })
})

describe('the optimizer finds the global optimum', () => {
  it('matches exhaustive search over every candidate path', () => {
    const rand = lcg(7)
    const cases: [Key, ProgressionItem[]][] = [
      [major('C'), [newItem(0), newItem(5), newItem(3), newItem(4)]],
      [minor('F', 'harmonicMinor'), [newItem(0), newItem(3), newItem(5), newItem(4)]],
      [major('Bb'), [newItem(1, 'seventh'), newItem(4, 'seventh'), newItem(0, 'seventh')]],
      [minor('C#', 'melodicMinor'), [newItem(0), newItem(3, 'seventh'), newItem(4), newItem(0, 'add9')]],
    ]
    for (let n = 0; n < 12; n++) {
      const mode = MODE_ORDER[n % 4]
      const tonics = allTonics(mode)
      cases.push([{ tonic: tonics[Math.floor(rand() * tonics.length)], mode }, randomItems(rand, 4)])
    }
    for (const [key, items] of cases) {
      const chords = realize(items, key)
      const layers: VoicedNote[][][] = chords.map((c, i) => (i === 0 ? [voice(c.notes, 5)] : candidateVoicings(c, 5)))
      let best = Infinity
      const walk = (i: number, prev: VoicedNote[] | null, cost: number) => {
        if (i === layers.length) {
          best = Math.min(best, cost)
          return
        }
        for (const cand of layers[i]) {
          walk(i + 1, cand, cost + (prev ? movement(midis(prev), midis(cand)).cost : 0))
        }
      }
      walk(0, null, 0)
      expect(progressionCost(vl(chords))).toBe(best)
    }
  })
})

describe('voicings as shared data', () => {
  it('voicingsToMidi returns exactly the resolved MIDI numbers', () => {
    const chords = realize([newItem(0, 'seventh'), newItem(4, 'seventh')], major('C'))
    const resolved = vl(chords)
    expect(voicingsToMidi(resolved)).toEqual(resolved.map((v) => v.map((n) => n.midi)))
  })

  it('voiced notes carry correct spelling and labels', () => {
    const chords = realize([newItem(0), newItem(4)], major('Gb'))
    for (const voiced of vl(chords)) {
      for (const v of voiced) {
        expect(v.sharpName).toBe(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][v.midi % 12])
        expect(Note.chroma(v.note)).toBe(v.midi % 12)
      }
    }
  })
})
