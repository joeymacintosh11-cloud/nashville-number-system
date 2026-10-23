import { type ChordInfo, type Spelling, type VoicedNote, asciiAccidentals, prettyNote, voice } from '../theory'

export interface NoteDisplayOptions {
  spelling: Spelling
  showOctaves: boolean
  baseOctave: number
}

/** Display name of a voiced note: theory spelling (B♭4) or FL Studio sharps (A#4). */
export function voicedLabel(v: VoicedNote, o: NoteDisplayOptions): string {
  if (o.spelling === 'sharps') return `${v.sharpName.replace('#', '♯')}${o.showOctaves ? v.sharpOctave : ''}`
  return `${prettyNote(v.note)}${o.showOctaves ? v.octave : ''}`
}

/** Plain-text note list for the clipboard, bass first: "Bb4 D5 F5" or "A#4 D5 F5". */
export function notesText(chord: ChordInfo, o: NoteDisplayOptions): string {
  return voice(chord.notes, o.baseOctave)
    .map((v) => asciiAccidentals(voicedLabel(v, o)))
    .join(' ')
}
