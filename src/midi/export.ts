import { type ChordInfo, type Key, MODES, type VoicedNote, keySignature, resolveVoicings } from '../theory'

/**
 * Standard MIDI File (format 0) export for chord progressions.
 *
 * Pitches come from the theory engine's `resolveVoicings()` — the same resolved voicings the audio
 * preview and piano diagram use — so inversions, extensions and the octave setting are preserved and
 * the file never depends on enharmonic spelling (B# and C are both MIDI 72 in octave 6, etc.).
 *
 * MIDI note numbers are absolute: 60 is middle C in every DAW. Only the octave *label* differs
 * (FL Studio calls it C5, other DAWs C4 or C3), so the file imports at the right pitch everywhere.
 */

/** Ticks per quarter note. 480 is common and divides evenly into all supported lengths. */
export const PPQ = 480

export type BarsPerChord = 0.5 | 1 | 2 | 4
export const BARS_PER_CHORD_OPTIONS: BarsPerChord[] = [0.5, 1, 2, 4]

export interface TimeSignature {
  numerator: number
  denominator: 2 | 4 | 8
}

export const TIME_SIGNATURES: TimeSignature[] = [
  { numerator: 4, denominator: 4 },
  { numerator: 3, denominator: 4 },
  { numerator: 6, denominator: 8 },
]

export interface MidiExportSettings {
  bpm: number
  timeSignature: TimeSignature
  barsPerChord: BarsPerChord
  /** 1–127 */
  velocity: number
  /** Octave of each chord's bass note, FL Studio numbering (C5 = MIDI 60) */
  baseOctave: number
}

export const DEFAULT_MIDI_SETTINGS: Omit<MidiExportSettings, 'baseOctave'> = {
  bpm: 120,
  timeSignature: { numerator: 4, denominator: 4 },
  barsPerChord: 1,
  velocity: 90,
}

export const BPM_RANGE = { min: 20, max: 300 } as const
export const VELOCITY_RANGE = { min: 1, max: 127 } as const
/** Bass octaves the voicing engine can place (FL numbering); the UI offers 2–7. */
export const OCTAVE_RANGE = { min: 1, max: 9 } as const

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/** Clamp settings into valid MIDI ranges; non-finite input falls back to defaults. */
export function normalizeSettings(s: MidiExportSettings): MidiExportSettings {
  const bpm = Number.isFinite(s.bpm) ? clamp(s.bpm, BPM_RANGE.min, BPM_RANGE.max) : DEFAULT_MIDI_SETTINGS.bpm
  const velocity = Number.isFinite(s.velocity)
    ? clamp(Math.round(s.velocity), VELOCITY_RANGE.min, VELOCITY_RANGE.max)
    : DEFAULT_MIDI_SETTINGS.velocity
  const barsPerChord = BARS_PER_CHORD_OPTIONS.includes(s.barsPerChord) ? s.barsPerChord : DEFAULT_MIDI_SETTINGS.barsPerChord
  const timeSignature = TIME_SIGNATURES.find(
    (t) => t.numerator === s.timeSignature?.numerator && t.denominator === s.timeSignature?.denominator,
  ) ?? DEFAULT_MIDI_SETTINGS.timeSignature
  const baseOctave = Number.isFinite(s.baseOctave) ? clamp(Math.round(s.baseOctave), OCTAVE_RANGE.min, OCTAVE_RANGE.max) : 5
  return { bpm, velocity, barsPerChord, timeSignature, baseOctave }
}

export function ticksPerBar(ts: TimeSignature): number {
  return (ts.numerator * PPQ * 4) / ts.denominator
}

export function ticksPerChord(s: Pick<MidiExportSettings, 'timeSignature' | 'barsPerChord'>): number {
  return ticksPerBar(s.timeSignature) * s.barsPerChord
}

/**
 * Shift a voicing by whole octaves so every note lies in 0–127, keeping its shape.
 * Throws only if the voicing is wider than the whole MIDI range (impossible for these chords).
 */
export function fitToMidiRange(midis: number[]): number[] {
  if (midis.length === 0) return midis
  const lo = Math.min(...midis)
  const hi = Math.max(...midis)
  if (hi - lo > 127) throw new Error('Voicing wider than the MIDI range')
  let shift = 0
  while (lo + shift < 0) shift += 12
  while (hi + shift > 127) shift -= 12
  return midis.map((m) => m + shift)
}

export interface ScheduledChord {
  symbol: string
  /** MIDI note numbers, bass first */
  notes: number[]
  startTick: number
  durationTicks: number
}

/**
 * Place each chord of the progression on the timeline, one after another with equal lengths.
 * `voicings` are the resolved pitches to write (one list per chord); when omitted the original v1.1
 * voicings are used. Pass the same `resolveVoicings` result the piano and audio preview use.
 */
export function scheduleProgression(chords: ChordInfo[], settings: MidiExportSettings, voicings?: VoicedNote[][]): ScheduledChord[] {
  const s = normalizeSettings(settings)
  const resolved = voicings ?? resolveVoicings(chords, s.baseOctave, 'original')
  if (resolved.length !== chords.length) throw new Error('Voicings do not match the progression')
  const length = ticksPerChord(s)
  return chords.map((c, i) => ({
    symbol: c.symbol,
    notes: fitToMidiRange(resolved[i].map((v) => v.midi)),
    startTick: i * length,
    durationTicks: length,
  }))
}

// ---- Low-level SMF encoding ----

function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]
}

function u16(n: number): number[] {
  return [(n >>> 8) & 0xff, n & 0xff]
}

/** MIDI variable-length quantity. */
export function vlq(n: number): number[] {
  if (!Number.isInteger(n) || n < 0 || n > 0x0fffffff) throw new Error(`Invalid delta time ${n}`)
  const bytes = [n & 0x7f]
  let v = n >>> 7
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80)
    v >>>= 7
  }
  return bytes
}

function ascii(s: string): number[] {
  return Array.from(s.replace(/[^\x20-\x7e]/g, '?'), (ch) => ch.charCodeAt(0))
}

function meta(type: number, data: number[]): number[] {
  return [0xff, type, ...vlq(data.length), ...data]
}

interface TimedEvent {
  tick: number
  /** Sort order at equal ticks: note-offs (0) before note-ons (1), so repeated pitches never hang. */
  order: 0 | 1
  bytes: number[]
}

const CHANNEL = 0 // MIDI channel 1

/**
 * Encode a progression as a format-0 Standard MIDI File:
 * track name, tempo, time signature and key signature meta events, then each chord's
 * note-ons at its start tick and note-offs (0x80) exactly at its end tick.
 */
export function encodeProgressionMidi(
  chords: ChordInfo[],
  key: Key,
  settings: MidiExportSettings,
  trackName?: string,
  voicings?: VoicedNote[][],
): Uint8Array {
  const s = normalizeSettings(settings)
  const scheduled = scheduleProgression(chords, s, voicings)

  const events: TimedEvent[] = []
  for (const chord of scheduled) {
    const end = chord.startTick + chord.durationTicks
    for (const note of chord.notes) {
      events.push({ tick: chord.startTick, order: 1, bytes: [0x90 | CHANNEL, note, s.velocity] })
      events.push({ tick: end, order: 0, bytes: [0x80 | CHANNEL, note, 0x40] })
    }
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order)

  const tempo = Math.round(60_000_000 / s.bpm)
  const ts = s.timeSignature
  // MIDI clocks per metronome click: one quarter (24) or, in compound 6/8, a dotted quarter (36).
  const clocksPerClick = ts.denominator === 8 && ts.numerator % 3 === 0 ? 36 : (24 * 4) / ts.denominator
  const sf = keySignature(key)

  const track: number[] = [
    0x00, ...meta(0x03, ascii(trackName ?? 'Chords')),
    0x00, ...meta(0x51, [(tempo >> 16) & 0xff, (tempo >> 8) & 0xff, tempo & 0xff]),
    0x00, ...meta(0x58, [ts.numerator, Math.log2(ts.denominator), clocksPerClick, 8]),
    0x00, ...meta(0x59, [sf & 0xff, MODES[key.mode].isMinor ? 1 : 0]),
  ]
  let last = 0
  for (const e of events) {
    track.push(...vlq(e.tick - last), ...e.bytes)
    last = e.tick
  }
  track.push(0x00, ...meta(0x2f, []))

  const header = [...ascii('MThd'), ...u32(6), ...u16(0), ...u16(1), ...u16(PPQ)]
  const trackChunk = [...ascii('MTrk'), ...u32(track.length), ...track]
  return new Uint8Array([...header, ...trackChunk])
}

/** "F harmonic minor" at 120 bpm → "F_harmonic_minor_120bpm.mid"; F# → "Fsharp". Safe on every OS. */
export function midiFileName(key: Key, bpm: number): string {
  const tonic = key.tonic.replace(/##/g, 'doublesharp').replace(/#/g, 'sharp')
  const mode = MODES[key.mode].isMinor ? MODES[key.mode].label.toLowerCase() : 'major'
  const tempo = Number.isFinite(bpm) ? Math.round(clamp(bpm, BPM_RANGE.min, BPM_RANGE.max)) : DEFAULT_MIDI_SETTINGS.bpm
  const base = `${tonic} ${mode} ${tempo}bpm`
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
  return `${base || 'progression'}.mid`
}
