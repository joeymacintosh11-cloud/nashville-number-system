import { expect } from 'vitest'
import { parseMidi } from 'midi-file'

/** Shared helpers for tests only. */

/** SHA-256 hex digest via WebCrypto (the same digest as Node's crypto.createHash, without needing Node types). */
export async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

export const toHex = (bytes: Uint8Array) => Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('')

export interface ParsedNote { note: number; start: number; end: number; velocity: number; channel: number }

/**
 * Parse a MIDI file with the independent `midi-file` library into absolute-time events and paired notes.
 * Fails the calling test if a note is struck twice while sounding, closed without being opened, or left hanging.
 */
export function parseMidiNotes(bytes: Uint8Array) {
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
      expect(open.has(e.noteNumber)).toBe(false)
      open.set(e.noteNumber, { start: e.tick, velocity: e.velocity, channel: e.channel })
    } else if (e.type === 'noteOff') {
      const on = open.get(e.noteNumber)
      expect(on).toBeDefined()
      notes.push({ note: e.noteNumber, start: on!.start, end: e.tick, velocity: on!.velocity, channel: on!.channel })
      open.delete(e.noteNumber)
    }
  }
  expect(open.size).toBe(0)
  notes.sort((a, b) => a.start - b.start || a.note - b.note)
  return { midi, timed, notes }
}

/** Notes grouped into chords by start tick, each sorted ascending: [[65, 68, 72], ...] */
export function chordsOf(notes: ParsedNote[]): number[][] {
  const byStart = new Map<number, number[]>()
  for (const n of notes) byStart.set(n.start, [...(byStart.get(n.start) ?? []), n.note])
  return [...byStart.entries()].sort((a, b) => a[0] - b[0]).map(([, ns]) => ns.sort((a, b) => a - b))
}

/** MIDI numbers that a rendered Piano highlights (read from its data-midi attributes). */
export function pianoMidis(html: string): number[] {
  return [...html.matchAll(/data-midi="(\d+)"/g)].map((m) => Number(m[1])).sort((a, b) => a - b)
}
