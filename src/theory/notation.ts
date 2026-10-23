import { Note } from 'tonal'

/** Display helpers for note names. Internally notes use ASCII Tonal spelling (Bb, F#, F##, Ebb). */

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export type Spelling = 'theory' | 'sharps'

/** Pretty unicode accidentals: Bb → B♭, F## → F𝄪, Ebb → E𝄫. */
export function prettyNote(note: string): string {
  return note
    .replace(/##/g, '𝄪')
    .replace(/#/g, '♯')
    .replace(/bb/g, '𝄫')
    .replace(/(?<=[A-G𝄪♯𝄫])b/g, '♭')
}

/** Pretty accidentals inside a chord suffix (m7b5 → m7♭5, 7#5 → 7♯5). */
export function prettySuffix(suffix: string): string {
  return suffix.replace(/b(?=[0-9])/g, '♭').replace(/#/g, '♯')
}

/** Sharps-only name as shown in FL Studio's piano roll (B# → C, Eb → D#, Cb → B). */
export function sharpName(note: string): string {
  const chroma = Note.chroma(note)
  if (chroma === undefined || chroma === null) return note
  return SHARP_NAMES[chroma]
}

export function displayNote(note: string, spelling: Spelling): string {
  return spelling === 'sharps' ? sharpName(note) : prettyNote(note)
}

export function midiToSharpName(midi: number): string {
  return SHARP_NAMES[((midi % 12) + 12) % 12]
}

/**
 * Octave number using FL Studio's convention, where middle C (MIDI 60) is C5.
 * For a spelled note the octave follows the letter, so B#4 sounds as C5 (MIDI 60),
 * and Cb5 sounds as B4 (MIDI 59).
 */
export function flOctave(midi: number, spelledNote?: string): number {
  const alt = spelledNote ? (Note.get(spelledNote).alt ?? 0) : 0
  return Math.floor((midi - alt) / 12)
}

const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
}

export function superscriptDigits(s: string): string {
  return s.replace(/[0-9]/g, (d) => SUPERSCRIPT[d])
}

/** ASCII version of any pretty string, for copying into plain-text fields. */
export function asciiAccidentals(s: string): string {
  return s.replace(/𝄪/g, '##').replace(/𝄫/g, 'bb').replace(/♯/g, '#').replace(/♭/g, 'b').replace(/♮/g, '')
}
