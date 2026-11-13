import { type ChordExtension, type ChordInfo, type MinorNumbering, type VoicedNote, buildChord, degreeOf, numberingReference, voice } from './chords'
import { type Key, type Mode, MODES, keyLabel, scaleNotes } from './keys'
import { asciiAccidentals, sharpName } from './notation'

/**
 * A progression is stored as scale steps, not chord names, so it is key-agnostic:
 * changing the key re-realizes the same Nashville relationships in the new key.
 */
export interface ProgressionItem {
  id: string
  step: number
  extension: ChordExtension
  inversion: number
}

let counter = 0
export function newItem(step: number, extension: ChordExtension = 'triad', inversion = 0): ProgressionItem {
  counter += 1
  return { id: `c${Date.now().toString(36)}${counter}`, step, extension, inversion }
}

export function realize(items: ProgressionItem[], key: Key, numbering: MinorNumbering = 'tonic'): ChordInfo[] {
  return items.map((it) => buildChord(key, it.step, { extension: it.extension, inversion: it.inversion, numbering }))
}

export const SEPARATOR = ' | '

/** "1 | 6- | 4 | 5" — bar lines rather than dashes so they never collide with the minor "-" mark. */
export function formatNashville(chords: ChordInfo[], sep = SEPARATOR): string {
  return chords.map((c) => c.nashville.text).join(sep)
}

/** "C | Am | F | G" in plain ASCII so it pastes cleanly anywhere. */
export function formatChordNames(chords: ChordInfo[], sep = SEPARATOR): string {
  return chords.map((c) => c.symbol).join(sep)
}

export function formatRoman(chords: ChordInfo[], sep = SEPARATOR): string {
  return chords.map((c) => c.roman).join(sep)
}

export type ExportFormat = 'theory' | 'fl'

export interface ExportOptions {
  /** Key the progression is realized in; named in the "Key:" header. */
  key: Key
  /** Numbering convention the chords were realized with; named in the "Numbering:" header. */
  numbering?: MinorNumbering
  /** Append octave numbers (FL Studio numbering, C5 = middle C). Off by default. */
  showOctaves?: boolean
  /** Octave of the bass note when octaves are shown. */
  baseOctave?: number
  /**
   * Resolved voicings, one per chord (see `resolveVoicings`). When given, the notes are listed from them
   * and a "Voicing: voice leading" header is added; when omitted the original v1.1 voicings are used.
   */
  voicings?: VoicedNote[][]
}

/**
 * The active Nashville numbering convention, in words:
 * "1 = tonic (major key)", "1- = tonic (from parallel F major)" or "6- = tonic (from relative Ab major)".
 */
export function numberingLabel(key: Key, numbering: MinorNumbering = 'tonic'): string {
  if (!MODES[key.mode].isMinor) return '1 = tonic (major key)'
  const reference = numberingReference(key, numbering)
  return numbering === 'relative'
    ? `6- = tonic (from relative ${reference} major)`
    : `1- = tonic (from parallel ${reference} major)`
}

/**
 * Clipboard export: a "Key:" and "Numbering:" header, a blank line, then one chord per line
 * as "symbol | Nashville | notes", e.g. "Bbm/Db | 4-/b6 | Db F Bb".
 * Chord symbols and Nashville numbers (with superscript extensions) are identical in both formats;
 * only the note names differ:
 *  - 'theory': spelled for the key (Ab, Db, F##)
 *  - 'fl':     sharps only, as FL Studio's piano roll names them (G#, C#, G)
 * Notes are listed bass first, so inversions and extensions are preserved.
 */
export function formatProgressionExport(chords: ChordInfo[], format: ExportFormat, opts: ExportOptions): string {
  const { key, numbering = 'tonic', showOctaves = false, baseOctave = 5, voicings } = opts
  if (voicings && voicings.length !== chords.length) throw new Error('Voicings do not match the progression')
  const header = [`Key: ${keyLabel(key)}`, `Numbering: ${numberingLabel(key, numbering)}`]
  if (voicings) header.push('Voicing: voice leading')
  const lines = chords.map((c, i) => {
    const voiced = voicings?.[i]
    const notes = showOctaves
      ? (voiced ?? voice(c.notes, baseOctave)).map((v) => (format === 'fl' ? `${v.sharpName}${v.sharpOctave}` : `${v.note}${v.octave}`))
      : (voiced?.map((v) => v.note) ?? c.notes).map((n) => (format === 'fl' ? sharpName(n) : n))
    return [c.symbol, asciiAccidentals(c.nashville.text), notes.join(' ')].join(SEPARATOR)
  })
  return lines.length > 0 ? [...header, '', ...lines].join('\n') : header.join('\n')
}

export interface ParseResult {
  items: ProgressionItem[]
  errors: string[]
}

const SUPERSCRIPT_TO_DIGIT: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' }

/** Compare supported Nashville and chord-symbol quality aliases without losing alterations. */
function normalizeSuffix(suffix: string): string {
  return asciiAccidentals(suffix)
    .replace(/Δ|M/g, 'maj').toLowerCase()
    .replace(/-/g, 'm').replace(/°/g, 'dim').replace(/\+/g, 'aug')
    .replace(/[()]/g, '').replace(/add2/g, 'add9').replace(/^sus$/, 'sus4')
}

/**
 * Parse a typed Nashville progression such as "1 6- 4 5", "2-7 5⁷ 1Δ7" or "1 5/7 6- 4/6".
 * Degrees are interpreted with the current key and numbering convention, and must be diatonic
 * to the current scale (e.g. "b3" in C natural minor). Bare degrees infer their quality;
 * explicit quality/extension suffixes must match the scale's chord, or are rejected.
 */
export function parseNashville(text: string, key: Key, numbering: MinorNumbering = 'tonic'): ParseResult {
  const reference = numberingReference(key, numbering)
  const scale = scaleNotes(key)
  const degrees = scale.map((n) => degreeOf(n, reference).text)
  const items: ProgressionItem[] = []
  const errors: string[] = []

  const normalizeDegree = (s: string) => s.replace(/bb|♭♭/g, '𝄫').replace(/##|♯♯/g, '𝄪').replace(/b/g, '♭').replace(/#/g, '♯')

  const tokens = text
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (d) => SUPERSCRIPT_TO_DIGIT[d] ?? d)
    .split(/[\s,|]+|\s+-\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && t !== '-')

  for (const token of tokens) {
    const m = token.match(/^([b#♭♯𝄫𝄪]{0,2}[1-7])([^/]*)(?:\/([b#♭♯𝄫𝄪]{0,2}[1-7]))?$/)
    if (!m) {
      errors.push(`Could not read "${token}"`)
      continue
    }
    const [, deg, suffix, slash] = m
    const step = degrees.indexOf(normalizeDegree(deg))
    if (step < 0) {
      errors.push(`"${deg}" is not in this scale (${degrees.join(' ')})`)
      continue
    }
    const s = normalizeSuffix(suffix)
    let extension: ChordExtension = 'triad'
    if (s.includes('add')) extension = 'add9'
    else if (s.includes('sus2')) extension = 'sus2'
    else if (s.includes('sus')) extension = 'sus4'
    else if (s.includes('9')) extension = 'ninth'
    else if (s.includes('7')) extension = 'seventh'

    const chord = buildChord(key, step, { extension, numbering })
    const accepted = [chord.quality.symbol, `${chord.quality.mark}${chord.quality.ext}`].map(normalizeSuffix)
    if (s && !accepted.includes(s)) {
      errors.push(`"${token}" does not match this scale's chord (${chord.nashville.text})`)
      continue
    }

    let inversion = 0
    if (slash) {
      const target = normalizeDegree(slash)
      const idx = chord.tones.findIndex((t) => degreeOf(t.note, reference).text === target)
      if (idx < 0) {
        errors.push(`Bass "${slash}" is not a chord tone of ${token}`)
        continue
      } else if (idx > chord.maxInversion) {
        errors.push(`Inversion "${token}" is not supported`)
        continue
      } else {
        inversion = idx
      }
    }
    items.push(newItem(step, extension, inversion))
  }
  return { items, errors }
}

export interface Preset {
  id: string
  name: string
  genre: 'Hip-hop' | 'R&B' | 'Trap' | 'Boom bap' | 'Lo-fi' | 'Drill'
  mode: Mode
  steps: [number, ChordExtension][]
  note: string
}

/** Creative starting points, not rules. Steps are scale indexes (0 = tonic) in the preset's mode. */
export const PRESETS: Preset[] = [
  {
    id: 'soul-loop', name: 'Soul loop', genre: 'Hip-hop', mode: 'major',
    steps: [[0, 'seventh'], [5, 'seventh'], [1, 'seventh'], [4, 'seventh']],
    note: '1Δ7 6-7 2-7 5⁷ — the classic turnaround behind countless sampled soul loops.',
  },
  {
    id: 'pop-rap', name: 'Anthem', genre: 'Hip-hop', mode: 'major',
    steps: [[0, 'triad'], [4, 'triad'], [5, 'triad'], [3, 'triad']],
    note: '1 5 6- 4 — big, open, hook-friendly.',
  },
  {
    id: 'rnb-descend', name: 'Slow jam descent', genre: 'R&B', mode: 'major',
    steps: [[3, 'seventh'], [2, 'seventh'], [1, 'seventh'], [0, 'seventh']],
    note: '4Δ7 3-7 2-7 1Δ7 — stepwise descent, smooth voice leading.',
  },
  {
    id: 'neo-soul', name: 'Neo-soul 2-5-1', genre: 'R&B', mode: 'major',
    steps: [[1, 'ninth'], [4, 'ninth'], [0, 'ninth'], [0, 'ninth']],
    note: '2-9 5⁹ 1Δ9 — lush ninth chords; try 1st inversions for movement.',
  },
  {
    id: 'royal-road', name: 'Royal road', genre: 'Lo-fi', mode: 'major',
    steps: [[3, 'seventh'], [4, 'seventh'], [2, 'seventh'], [5, 'seventh']],
    note: '4Δ7 5⁷ 3-7 6- — wistful and unresolved, a lo-fi staple.',
  },
  {
    id: 'dark-trap', name: 'Dark trap', genre: 'Trap', mode: 'naturalMinor',
    steps: [[0, 'triad'], [5, 'triad'], [2, 'triad'], [6, 'triad']],
    note: '1- ♭6 ♭3 ♭7 — moody minor loop; works great with sparse bells or pads.',
  },
  {
    id: 'menace', name: 'Menace', genre: 'Trap', mode: 'harmonicMinor',
    steps: [[0, 'triad'], [5, 'triad'], [4, 'triad'], [0, 'triad']],
    note: '1- ♭6 5 1- in harmonic minor — the raised 7th gives a tense major 5.',
  },
  {
    id: 'drill', name: 'Drill slide', genre: 'Drill', mode: 'harmonicMinor',
    steps: [[0, 'triad'], [3, 'triad'], [5, 'triad'], [4, 'triad']],
    note: '1- 4- ♭6 5 — dark harmonic-minor movement for sliding 808s.',
  },
  {
    id: 'jazzy-boom-bap', name: 'Jazzy boom bap', genre: 'Boom bap', mode: 'naturalMinor',
    steps: [[0, 'seventh'], [3, 'seventh'], [6, 'seventh'], [2, 'seventh']],
    note: '1-7 4-7 ♭7⁷ ♭3Δ7 — dusty jazz-sample energy.',
  },
  {
    id: 'two-chord', name: 'Two-chord dust', genre: 'Boom bap', mode: 'naturalMinor',
    steps: [[0, 'ninth'], [3, 'ninth']],
    note: '1-9 4-9 — a two-bar loop that leaves room for the drums.',
  },
]

export function presetItems(preset: Preset): ProgressionItem[] {
  return preset.steps.map(([step, ext]) => newItem(step, ext))
}
