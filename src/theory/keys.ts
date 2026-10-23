import { Note, Scale } from 'tonal'

/**
 * Keys, scales and relative/parallel relationships.
 *
 * Spelling is always delegated to Tonal, which spells scales letter-by-letter
 * (one note per letter name), so G# harmonic minor correctly yields F## rather
 * than G, and Cb major yields Fb rather than E.
 */

export type Mode = 'major' | 'naturalMinor' | 'harmonicMinor' | 'melodicMinor'

export interface ModeInfo {
  id: Mode
  label: string
  short: string
  tonalName: string
  isMinor: boolean
  description: string
}

export const MODES: Record<Mode, ModeInfo> = {
  major: {
    id: 'major',
    label: 'Major',
    short: 'Maj',
    tonalName: 'major',
    isMinor: false,
    description: 'Ionian. The reference scale for Nashville numbers.',
  },
  naturalMinor: {
    id: 'naturalMinor',
    label: 'Natural minor',
    short: 'Nat min',
    tonalName: 'minor',
    isMinor: true,
    description: 'Aeolian. Same notes as its relative major.',
  },
  harmonicMinor: {
    id: 'harmonicMinor',
    label: 'Harmonic minor',
    short: 'Harm min',
    tonalName: 'harmonic minor',
    isMinor: true,
    description: 'Natural minor with a raised 7th — gives a major 5 chord and a leading tone.',
  },
  melodicMinor: {
    id: 'melodicMinor',
    label: 'Melodic minor',
    short: 'Mel min',
    tonalName: 'melodic minor',
    isMinor: true,
    description: 'Ascending form: natural minor with raised 6th and 7th.',
  },
}

export const MODE_ORDER: Mode[] = ['major', 'naturalMinor', 'harmonicMinor', 'melodicMinor']

export interface Key {
  tonic: string
  mode: Mode
}

/**
 * Spellings offered for each pitch class (index = chroma), preferred spelling first.
 * Only keys with a practical key signature (≤ 7 accidentals) are offered.
 */
const MAJOR_SPELLINGS: string[][] = [
  ['C'], ['Db', 'C#'], ['D'], ['Eb'], ['E'], ['F'],
  ['F#', 'Gb'], ['G'], ['Ab'], ['A'], ['Bb'], ['B', 'Cb'],
]
const MINOR_SPELLINGS: string[][] = [
  ['C'], ['C#'], ['D'], ['Eb', 'D#'], ['E'], ['F'],
  ['F#'], ['G'], ['G#', 'Ab'], ['A'], ['Bb', 'A#'], ['B'],
]

export function spellingsFor(chroma: number, mode: Mode): string[] {
  const table = MODES[mode].isMinor ? MINOR_SPELLINGS : MAJOR_SPELLINGS
  return table[((chroma % 12) + 12) % 12]
}

/** Every tonic spelling valid for the given mode (all 12 pitch classes, plus enharmonic alternates). */
export function allTonics(mode: Mode): string[] {
  return Array.from({ length: 12 }, (_, i) => spellingsFor(i, mode)).flat()
}

/** Preferred spelling of a pitch class in a mode (e.g. chroma 1 → Db major but C# minor). */
export function preferredTonic(chroma: number, mode: Mode): string {
  return spellingsFor(chroma, mode)[0]
}

/** Re-spell a key's tonic if it is not a practical spelling in the given mode. */
export function normalizeKey(key: Key): Key {
  const options = spellingsFor(Note.chroma(key.tonic) ?? 0, key.mode)
  return options.includes(key.tonic) ? key : { tonic: options[0], mode: key.mode }
}

export function scaleNotes(key: Key): string[] {
  const notes = Scale.get(`${key.tonic} ${MODES[key.mode].tonalName}`).notes
  if (notes.length !== 7) throw new Error(`Unsupported key: ${key.tonic} ${key.mode}`)
  return notes
}

export function majorScale(tonic: string): string[] {
  return Scale.get(`${tonic} major`).notes
}

/**
 * Relative key: shares the key signature.
 * Major → natural minor a minor 3rd below (C → A minor).
 * Any minor form → major a minor 3rd above (C harmonic minor → E♭ major).
 */
export function relativeKey(key: Key): Key {
  if (MODES[key.mode].isMinor) {
    return { tonic: Note.transpose(key.tonic, '3m'), mode: 'major' }
  }
  return { tonic: Note.transpose(key.tonic, '-3m'), mode: 'naturalMinor' }
}

/** Parallel key: same tonic, opposite quality. Re-spelled enharmonically if needed (D♭ major → C♯ minor). */
export function parallelKey(key: Key): Key & { respelled: boolean } {
  const mode: Mode = MODES[key.mode].isMinor ? 'major' : 'naturalMinor'
  const normalized = normalizeKey({ tonic: key.tonic, mode })
  return { ...normalized, respelled: normalized.tonic !== key.tonic }
}

/** Signature of the key (based on the natural scale for minor keys). Positive = sharps, negative = flats. */
export function keySignature(key: Key): number {
  const natural: Key = MODES[key.mode].isMinor ? { tonic: key.tonic, mode: 'naturalMinor' } : key
  const notes = scaleNotes(natural)
  return notes.reduce((sum, n) => sum + (Note.get(n).alt ?? 0), 0)
}

/** Notes in a minor key's scale that differ from its natural-minor key signature (e.g. raised 7th). */
export function alteredFromSignature(key: Key): string[] {
  if (!MODES[key.mode].isMinor || key.mode === 'naturalMinor') return []
  const natural = scaleNotes({ tonic: key.tonic, mode: 'naturalMinor' })
  return scaleNotes(key).filter((n, i) => n !== natural[i])
}

export function keyLabel(key: Key): string {
  return `${key.tonic} ${MODES[key.mode].isMinor ? MODES[key.mode].label.toLowerCase() : 'major'}`
}

export function sameKey(a: Key, b: Key): boolean {
  return a.tonic === b.tonic && a.mode === b.mode
}
