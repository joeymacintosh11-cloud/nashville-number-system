import { Interval, Note } from 'tonal'
import { type Key, MODES, majorScale, relativeKey, scaleNotes } from './keys'
import { prettyNote, prettySuffix, superscriptDigits } from './notation'

/**
 * Diatonic chord construction plus Nashville-number and Roman-numeral naming.
 *
 * NUMBERING CONVENTION
 * Every degree is measured against a MAJOR scale (the Nashville reference):
 *  - Major keys: the key's own major scale.
 *  - Minor keys, 'tonic' numbering (default): the parallel major of the tonic,
 *    so the minor tonic is 1- and altered degrees carry flats: C minor = 1- 2° ♭3 4- 5- ♭6 ♭7.
 *  - Minor keys, 'relative' numbering: the relative major, so the minor tonic is 6-
 *    (C minor = 6- 7° 1 2- 3- 4 5). This is how many Nashville charts treat minor songs.
 * Roman numerals are always tonic-based (i, ii°, ♭III, iv, v, ♭VI, ♭VII in C minor).
 */

export type MinorNumbering = 'tonic' | 'relative'

export type ChordExtension = 'triad' | 'seventh' | 'ninth' | 'sus2' | 'sus4' | 'add9'

export const EXTENSIONS: { id: ChordExtension; label: string; hint: string }[] = [
  { id: 'triad', label: 'Triad', hint: '1-3-5' },
  { id: 'seventh', label: '7th', hint: '1-3-5-7' },
  { id: 'ninth', label: '9th', hint: '1-3-5-7-9' },
  { id: 'add9', label: 'add9', hint: '1-3-5-9' },
  { id: 'sus2', label: 'sus2', hint: '1-2-5' },
  { id: 'sus4', label: 'sus4', hint: '1-4-5' },
]

export type TriadQuality = 'major' | 'minor' | 'diminished' | 'augmented' | 'sus2' | 'sus4'

export type ToneRole = 'R' | '2' | '3' | '4' | '5' | '7' | '9'

export interface IntervalInfo {
  /** Tonal interval name, e.g. "3m", "5d" */
  interval: string
  /** Short label relative to the chord root, e.g. "♭3", "♭5", "9" */
  label: string
  /** Long description, e.g. "Minor third" */
  name: string
  semitones: number
}

export interface ChordTone extends IntervalInfo {
  note: string
  role: ToneRole
  /** Whether the note (as spelled) belongs to the current key's scale */
  inKey: boolean
}

export interface QualityDescriptor {
  triad: TriadQuality
  /** ASCII chord-symbol suffix, e.g. "m7b5" */
  symbol: string
  /** Nashville quality mark written at full size: "-", "°", "ø", "+" or "" */
  mark: string
  /** Nashville extension written as a superscript: "7", "Δ7", "9", "sus", "add9" */
  ext: string
  romanUpper: boolean
  romanSuffix: string
  /** Long quality name, e.g. "half-diminished 7th" */
  name: string
}

export interface DegreeLabel {
  degree: number
  /** -2..2 (flats negative) relative to the reference major scale */
  accidental: number
  text: string
}

export interface ChordInfo {
  key: Key
  step: number
  extension: ChordExtension
  inversion: number
  root: string
  /** Chord tones in root position (stacked) */
  tones: ChordTone[]
  /** Notes in the selected inversion, bass first */
  notes: string[]
  bass: string
  quality: QualityDescriptor
  /** ASCII chord symbol, e.g. "Bbm7/F" */
  symbol: string
  /** Pretty pieces for display */
  display: { root: string; suffix: string; bass: string | null; symbol: string }
  degree: DegreeLabel
  bassDegree: DegreeLabel | null
  nashville: { number: string; mark: string; ext: string; slash: string | null; text: string }
  roman: string
  /** e.g. "B♭ minor 7th" */
  fullName: string
  functionName: string
  functionGroup: 'Tonic' | 'Predominant' | 'Dominant'
  maxInversion: number
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']

const TRIADS: Record<TriadQuality, QualityDescriptor> = {
  major: { triad: 'major', symbol: '', mark: '', ext: '', romanUpper: true, romanSuffix: '', name: 'major' },
  minor: { triad: 'minor', symbol: 'm', mark: '-', ext: '', romanUpper: false, romanSuffix: '', name: 'minor' },
  diminished: { triad: 'diminished', symbol: 'dim', mark: '°', ext: '', romanUpper: false, romanSuffix: '°', name: 'diminished' },
  augmented: { triad: 'augmented', symbol: 'aug', mark: '+', ext: '', romanUpper: true, romanSuffix: '+', name: 'augmented' },
  sus2: { triad: 'sus2', symbol: 'sus2', mark: '', ext: 'sus2', romanUpper: true, romanSuffix: 'sus2', name: 'suspended 2nd' },
  sus4: { triad: 'sus4', symbol: 'sus4', mark: '', ext: 'sus', romanUpper: true, romanSuffix: 'sus4', name: 'suspended 4th' },
}

type SeventhFields = Omit<QualityDescriptor, 'triad' | 'romanUpper'>

const SEVENTHS: Record<string, SeventhFields> = {
  'major|7M': { symbol: 'maj7', mark: '', ext: 'Δ7', romanSuffix: 'maj7', name: 'major 7th' },
  'major|7m': { symbol: '7', mark: '', ext: '7', romanSuffix: '7', name: 'dominant 7th' },
  'minor|7m': { symbol: 'm7', mark: '-', ext: '7', romanSuffix: '7', name: 'minor 7th' },
  'minor|7M': { symbol: 'm(maj7)', mark: '-', ext: 'Δ7', romanSuffix: 'maj7', name: 'minor-major 7th' },
  'diminished|7m': { symbol: 'm7b5', mark: 'ø', ext: '7', romanSuffix: 'ø7', name: 'half-diminished 7th' },
  'diminished|7d': { symbol: 'dim7', mark: '°', ext: '7', romanSuffix: '°7', name: 'diminished 7th' },
  'augmented|7M': { symbol: 'maj7#5', mark: '+', ext: 'Δ7', romanSuffix: '+maj7', name: 'augmented major 7th' },
  'augmented|7m': { symbol: '7#5', mark: '+', ext: '7', romanSuffix: '+7', name: 'augmented 7th' },
}

const QUALITY_WORD: Record<string, string> = {
  M: 'Major', m: 'Minor', P: 'Perfect', d: 'Diminished', A: 'Augmented', dd: 'Doubly diminished', AA: 'Doubly augmented',
}
const NUMBER_WORD: Record<number, string> = {
  1: 'unison', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 7: 'seventh', 9: 'ninth',
}

function accidentalText(acc: number): string {
  if (acc === 0) return ''
  if (acc === -2) return '𝄫'
  if (acc === 2) return '𝄪'
  return acc < 0 ? '♭'.repeat(-acc) : '♯'.repeat(acc)
}

/** Describe an interval above a chord root, e.g. "3m" → { label: "♭3", name: "Minor third", semitones: 3 }. */
export function describeInterval(interval: string, role?: ToneRole): IntervalInfo {
  const iv = Interval.get(interval)
  if (iv.empty) throw new Error(`Bad interval ${interval}`)
  const simpleNum = ((iv.num - 1) % 7) + 1
  const displayNum = role === '9' ? 9 : simpleNum
  const perfectType = [1, 4, 5].includes(simpleNum)
  let acc = 0
  switch (iv.q) {
    case 'm': acc = -1; break
    case 'd': acc = perfectType ? -1 : -2; break
    case 'dd': acc = perfectType ? -2 : -3; break
    case 'A': acc = 1; break
    case 'AA': acc = 2; break
  }
  const semitones = (((iv.semitones % 12) + 12) % 12) + (role === '9' ? 12 : 0)
  const label = role === 'R' ? 'R' : `${accidentalText(acc)}${displayNum}`
  const name = role === 'R' ? 'Root' : `${QUALITY_WORD[iv.q] ?? iv.q} ${NUMBER_WORD[displayNum]}`
  return { interval: iv.name, label, name, semitones }
}

/**
 * Scale degree of `note` measured against the major scale of `referenceTonic`,
 * using letter names so spelling is respected (E♭ in C → ♭3, D♯ in C → ♯2).
 */
export function degreeOf(note: string, referenceTonic: string): DegreeLabel {
  const n = Note.get(note)
  const ref = Note.get(referenceTonic)
  if (n.empty || ref.empty) throw new Error(`Bad note ${note} / ${referenceTonic}`)
  const steps = (((n.step - ref.step) % 7) + 7) % 7
  const expected = majorScale(ref.pc)[steps]
  const diff = ((((n.chroma - (Note.chroma(expected) ?? 0)) % 12) + 18) % 12) - 6
  const degree = steps + 1
  return { degree, accidental: diff, text: `${accidentalText(diff)}${degree}` }
}

/** The tonic of the major scale that defines "1" for this key. */
export function numberingReference(key: Key, numbering: MinorNumbering): string {
  if (MODES[key.mode].isMinor && numbering === 'relative') return relativeKey(key).tonic
  return key.tonic
}

function triadQualityFrom(third: string, fifth: string): TriadQuality {
  const k = `${third}|${fifth}`
  switch (k) {
    case '3M|5P': return 'major'
    case '3m|5P': return 'minor'
    case '3m|5d': return 'diminished'
    case '3M|5A': return 'augmented'
  }
  throw new Error(`Unrecognised triad ${k}`)
}

function seventhDescriptor(triad: TriadQuality, seventh: string): QualityDescriptor {
  const fields = SEVENTHS[`${triad}|${seventh}`]
  if (!fields) throw new Error(`Unrecognised seventh chord ${triad} ${seventh}`)
  return { ...fields, triad, romanUpper: TRIADS[triad].romanUpper }
}

function ninthDescriptor(seventh: QualityDescriptor, ninth: string): QualityDescriptor {
  if (ninth === '2M') {
    const r = (s: string) => s.replace('7', '9')
    return { ...seventh, symbol: r(seventh.symbol), ext: r(seventh.ext), romanSuffix: r(seventh.romanSuffix), name: seventh.name.replace('7th', '9th') }
  }
  const acc = ninth === '2m' ? 'b' : '#'
  const pretty = ninth === '2m' ? '♭' : '♯'
  return {
    ...seventh,
    symbol: `${seventh.symbol}${acc}9`,
    ext: `${seventh.ext}${pretty}9`,
    romanSuffix: `${seventh.romanSuffix}${pretty}9`,
    name: `${seventh.name} ${ninth === '2m' ? 'flat' : 'sharp'} 9`,
  }
}

function add9Descriptor(triad: QualityDescriptor, ninth: string): QualityDescriptor {
  const nine = ninth === '2M' ? '9' : ninth === '2m' ? 'b9' : '#9'
  const prettyNine = prettySuffix(nine)
  return {
    ...triad,
    symbol: triad.symbol === '' ? `add${nine}` : triad.symbol === 'm' ? `m(add${nine})` : `${triad.symbol}(add${nine})`,
    ext: `add${prettyNine}`,
    romanSuffix: `${triad.romanSuffix}add${prettyNine}`,
    name: `${triad.name} add ${prettyNine}`,
  }
}

function functionOf(step: number, tonic: string, root: string): { name: string; group: ChordInfo['functionGroup'] } {
  const names = ['Tonic', 'Supertonic', 'Mediant', 'Subdominant', 'Dominant', 'Submediant', 'Leading tone']
  let name = names[step]
  if (step === 6 && Interval.distance(tonic, root) === '7m') name = 'Subtonic'
  const group: ChordInfo['functionGroup'] = [0, 2, 5].includes(step) ? 'Tonic' : [1, 3].includes(step) ? 'Predominant' : 'Dominant'
  return { name, group }
}

export function maxInversionFor(extension: ChordExtension): number {
  if (extension === 'ninth') return 4
  return extension === 'triad' || extension === 'sus2' || extension === 'sus4' ? 2 : 3
}

export interface BuildOptions {
  extension?: ChordExtension
  inversion?: number
  numbering?: MinorNumbering
}

/** Build the diatonic chord on scale step `step` (0 = tonic) of `key`. */
export function buildChord(key: Key, step: number, opts: BuildOptions = {}): ChordInfo {
  const extension = opts.extension ?? 'triad'
  const numbering = opts.numbering ?? 'tonic'
  if (!Number.isInteger(step) || step < 0 || step > 6) throw new Error(`Bad scale step ${step}`)

  const scale = scaleNotes(key)
  const at = (offset: number) => scale[(step + offset) % 7]
  const root = at(0)
  const third = at(2)
  const fifth = at(4)
  const seventh = at(6)
  const ninth = at(1)
  const dist = (n: string) => Interval.distance(root, n)

  const triad = TRIADS[triadQualityFrom(dist(third), dist(fifth))]
  let quality: QualityDescriptor
  let members: [string, ToneRole][]

  switch (extension) {
    case 'triad':
      quality = triad
      members = [[root, 'R'], [third, '3'], [fifth, '5']]
      break
    case 'seventh':
      quality = seventhDescriptor(triad.triad, dist(seventh))
      members = [[root, 'R'], [third, '3'], [fifth, '5'], [seventh, '7']]
      break
    case 'ninth':
      quality = ninthDescriptor(seventhDescriptor(triad.triad, dist(seventh)), dist(ninth))
      members = [[root, 'R'], [third, '3'], [fifth, '5'], [seventh, '7'], [ninth, '9']]
      break
    case 'add9':
      quality = add9Descriptor(triad, dist(ninth))
      members = [[root, 'R'], [third, '3'], [fifth, '5'], [ninth, '9']]
      break
    case 'sus2':
    case 'sus4': {
      // Suspended chords follow the chord-symbol definition: perfect 5th with a major 2nd or perfect 4th.
      quality = TRIADS[extension]
      const sus = Note.transpose(root, extension === 'sus2' ? '2M' : '4P')
      members = [[root, 'R'], [sus, extension === 'sus2' ? '2' : '4'], [Note.transpose(root, '5P'), '5']]
      break
    }
  }

  const tones: ChordTone[] = members.map(([note, role]) => ({
    note,
    role,
    inKey: scale.includes(note),
    ...describeInterval(role === 'R' ? '1P' : dist(note), role),
  }))

  const maxInversion = Math.min(maxInversionFor(extension), tones.length - 1)
  const inversion = Math.max(0, Math.min(opts.inversion ?? 0, maxInversion))
  const rootNotes = tones.map((t) => t.note)
  const notes = [...rootNotes.slice(inversion), ...rootNotes.slice(0, inversion)]
  const bass = notes[0]

  const reference = numberingReference(key, numbering)
  const degree = degreeOf(root, reference)
  const bassDegree = inversion > 0 ? degreeOf(bass, reference) : null

  const nashExtText = superscriptDigits(quality.ext)
  const nashText = `${degree.text}${quality.mark}${nashExtText}${bassDegree ? `/${bassDegree.text}` : ''}`

  const romanDegree = degreeOf(root, key.tonic)
  const numeral = ROMAN[romanDegree.degree - 1]
  const roman = `${accidentalText(romanDegree.accidental)}${quality.romanUpper ? numeral : numeral.toLowerCase()}${quality.romanSuffix}`

  const symbol = `${root}${quality.symbol}${inversion > 0 ? `/${bass}` : ''}`
  const prettyRoot = prettyNote(root)
  const prettyBass = inversion > 0 ? prettyNote(bass) : null
  const prettySuf = prettySuffix(quality.symbol)

  const fn = functionOf(step, key.tonic, root)

  return {
    key,
    step,
    extension,
    inversion,
    root,
    tones,
    notes,
    bass,
    quality,
    symbol,
    display: {
      root: prettyRoot,
      suffix: prettySuf,
      bass: prettyBass,
      symbol: `${prettyRoot}${prettySuf}${prettyBass ? `/${prettyBass}` : ''}`,
    },
    degree,
    bassDegree,
    nashville: { number: degree.text, mark: quality.mark, ext: quality.ext, slash: bassDegree?.text ?? null, text: nashText },
    roman,
    fullName: `${prettyRoot} ${quality.name}${prettyBass ? ` over ${prettyBass}` : ''}`,
    functionName: fn.name,
    functionGroup: fn.group,
    maxInversion,
  }
}

/** All seven diatonic chords of a key. */
export function diatonicChords(key: Key, opts: Omit<BuildOptions, 'inversion'> = {}): ChordInfo[] {
  return Array.from({ length: 7 }, (_, step) => buildChord(key, step, opts))
}

export const INVERSION_NAMES = ['Root position', '1st inversion', '2nd inversion', '3rd inversion', '4th inversion']

/** All available inversions of a chord. */
export function inversionsOf(key: Key, step: number, opts: Omit<BuildOptions, 'inversion'> = {}): ChordInfo[] {
  const base = buildChord(key, step, opts)
  return Array.from({ length: base.maxInversion + 1 }, (_, inversion) => buildChord(key, step, { ...opts, inversion }))
}

export interface VoicedNote {
  note: string
  midi: number
  /** Octave in FL Studio convention (middle C = C5), following the spelled letter */
  octave: number
  /** Sharps-only name as FL Studio shows it */
  sharpName: string
  /** Octave of the sounding pitch in FL Studio convention */
  sharpOctave: number
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

/** Describe a spelled note sounding at an absolute MIDI pitch (60 = middle C = C5 in FL Studio numbering). */
export function voicedNote(note: string, midi: number): VoicedNote {
  const alt = Note.get(note).alt ?? 0
  return {
    note,
    midi,
    octave: Math.floor((midi - alt) / 12),
    sharpName: SHARP_NAMES[midi % 12],
    sharpOctave: Math.floor(midi / 12),
  }
}

/**
 * Close-position voicing, bass note placed in `baseOctave` (FL Studio numbering, C5 = middle C),
 * every following note stacked strictly above the previous one.
 */
export function voice(notes: string[], baseOctave: number): VoicedNote[] {
  let prev = -Infinity
  return notes.map((note) => {
    // Tonal uses scientific pitch (C4 = MIDI 60); FL Studio octave = scientific + 1.
    let midi = Note.midi(`${note}${baseOctave - 1}`)
    if (midi === null) throw new Error(`Bad note ${note}`)
    while (midi <= prev) midi += 12
    prev = midi
    return voicedNote(note, midi)
  })
}
