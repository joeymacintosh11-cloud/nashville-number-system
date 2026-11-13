import { Note } from 'tonal'
import { type ChordInfo, type VoicedNote, type ToneRole, voice, voicedNote } from './chords'

/**
 * Voice leading: choose inversions and octave placements so consecutive chords move as little as possible.
 *
 * `resolveVoicings` is the ONE place a progression's pitches are decided. The piano diagram, audio
 * preview, copy export and MIDI export all consume its result, so they can never disagree.
 *
 * MODES
 *  - 'original':     exactly the v1.1 voicing — `voice(chord.notes, baseOctave)` for every chord.
 *  - 'voiceLeading': the optimized path described below.
 *
 * WHAT IS (AND IS NOT) CHANGED
 *  - Every voicing contains each chord tone exactly once: no notes dropped, doubled or added, so the
 *    pitch classes, quality and extensions of every chord are untouched. Only the bass note choice
 *    and octave placement vary. Chord symbols and Nashville numbers always name the harmony, not the voicing.
 *  - A chord with an explicit inversion (slash chord, inversion > 0) is a bass requirement: its bass
 *    pitch class is kept and only its octave is chosen. Root position (inversion 0) means "no
 *    preference" and may be voiced with the root, 3rd or 5th in the bass. 7ths and 9ths are never
 *    placed in the bass automatically.
 *  - The first chord is the anchor: it keeps its v1.1 voicing, so the Octave setting still decides
 *    where the progression starts. A one-chord progression is therefore identical in both modes.
 *
 * ALGORITHM — dynamic programming (Viterbi) over per-chord candidate voicings
 *  Candidates for a chord: every allowed bass tone × every octave placement whose notes fit the
 *  register bounds below, with upper notes stacked in tertian order (root-position stack order, tones
 *  below the bass moved up an octave). For triads, 7ths and sus chords this is exactly the v1.1 shape.
 *  The v1.1 voicing of the chord is also a candidate whenever it lies inside the bounds. Voicings that
 *  pack four or more notes into a run of seconds (e.g. D F G A B) are rejected as muddy clusters; the
 *  chord's own root-position stack never is, so a chord always keeps at least one candidate (and if
 *  every candidate were somehow rejected, its v1.1 voicing is used).
 *
 *  Cost of moving from one voicing to the next is a vector, compared lexicographically (earlier
 *  entries dominate; later ones only break ties):
 *    1. movement   Σ over matched voices of leap(|Δ semitones|), where leap(d) = d, plus d−4 more for
 *                  each semitone beyond a major third (wide leaps cost double).
 *    2. common     −(number of voices that hold the same pitch)   → prefers common tones
 *    3. semitones  Σ |Δ| (plain distance)
 *    4. register   |lowest note − register centre|                → prefers staying in a sensible octave
 *    5. inversion  index of the bass tone (0 = root)               → prefers root position
 *    6. lowest     the lowest MIDI pitch                           → final, fully deterministic tie-break
 *  Voices are matched in pitch order (the optimal 1-D matching for a convex cost), so voices never
 *  cross by construction. When chords have different sizes (triad → 7th) every voice of the smaller
 *  chord is matched to a distinct voice of the larger one; the extra voice enters or leaves for free.
 *  Because the sum of lexicographically ordered vectors is itself a valid DP objective, the result is
 *  the global optimum over the whole progression (not a greedy chord-by-chord choice), and ties are
 *  broken by candidate order, which is fixed (bass tone index, then pitch). Same input → same output.
 *
 *  TRADEOFFS (documented in the README too)
 *   - Smoothness is measured on the voicing as a whole. The bass line may therefore move in smaller
 *     steps than a root-position bass would, and chord inversions appear that you didn't ask for.
 *   - Only close-position voicings are considered (no drop-2, no doubled roots, no omitted fifths).
 *   - Distance is measured in semitones, not by musical function, so it does not know about
 *     resolving leading tones or sevenths; it is an objective smoothness measure, not a style engine.
 */

export type VoicingMode = 'original' | 'voiceLeading'

/** A chord's tone as seen by the voicing engine. */
interface StackTone {
  note: string
  role: ToneRole
  /** Semitones above the root in the root-position tertian stack (9ths sit above the octave). */
  offset: number
}

/** Chord tones allowed as an automatically chosen bass. */
const AUTO_BASS_ROLES: ReadonlySet<ToneRole> = new Set<ToneRole>(['R', '3', '5'])

/** Intervals this small (a major second or less) count as adjacent when detecting clusters. */
export const CLUSTER_GAP_SEMITONES = 2

/** Leaps up to a major third cost their size; wider leaps cost double beyond this. */
export const LEAP_FREE_SEMITONES = 4

/**
 * Register bounds relative to A, the C of the Octave setting (A = 12 × octave in FL numbering, so
 * A = 60 for octave 5). Applied to every voice-led chord except the anchor.
 */
export const REGISTER = {
  /** Lowest note may sit this far below A (a perfect 4th: G below C). */
  lowestBelow: 5,
  /** Lowest note may sit up to this far above A (just under an octave: v1.1's own bass range). */
  lowestAbove: 11,
  /** Highest note may sit this far above A. Covers every root-position voicing at any octave. */
  highestAbove: 28,
  /** Preferred position of the lowest note, above A (tie-break only). */
  centreAbove: 3,
} as const

export interface RegisterBounds {
  lowestMin: number
  lowestMax: number
  highestMax: number
  centre: number
}

export function registerBounds(baseOctave: number): RegisterBounds {
  const a = 12 * baseOctave
  return {
    lowestMin: a - REGISTER.lowestBelow,
    lowestMax: a + REGISTER.lowestAbove,
    highestMax: a + REGISTER.highestAbove,
    centre: a + REGISTER.centreAbove,
  }
}

// ---- movement between two voicings ----

export interface Movement {
  /** Leap-weighted movement used for optimization */
  cost: number
  /** Voices holding the same pitch */
  common: number
  /** Plain Σ|Δ| semitones of the matched voices */
  semitones: number
}

const leap = (d: number) => d + Math.max(0, d - LEAP_FREE_SEMITONES)

type Triple = [number, number, number] // [cost, -common, semitones]
function lessTriple(a: Triple, b: Triple): boolean {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i]
  return false
}

/**
 * Movement between two ascending pitch lists. Every voice of the smaller list is matched, in order, to a
 * distinct voice of the larger list at minimum cost; unmatched voices of the larger list are free.
 */
export function movement(from: number[], to: number[]): Movement {
  const [small, large] = from.length <= to.length ? [from, to] : [to, from]
  const n = small.length
  const m = large.length
  const INF: Triple = [Infinity, 0, 0]
  // dp[i][j]: best way to match the first i small voices using the first j large voices
  const dp: Triple[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, () => (i === 0 ? ([0, 0, 0] as Triple) : INF)))
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      let best = dp[i][j - 1] // leave large voice j unmatched
      const prev = dp[i - 1][j - 1]
      if (prev[0] !== Infinity) {
        const d = Math.abs(small[i - 1] - large[j - 1])
        const take: Triple = [prev[0] + leap(d), prev[1] - (d === 0 ? 1 : 0), prev[2] + d]
        if (best[0] === Infinity || lessTriple(take, best)) best = take
      }
      dp[i][j] = best
    }
  }
  const [cost, negCommon, semitones] = dp[n][m]
  return { cost, common: -negCommon, semitones }
}

function sumMovement(voicings: VoicedNote[][], pick: (m: Movement) => number): number {
  let total = 0
  for (let i = 1; i < voicings.length; i++) {
    total += pick(movement(voicings[i - 1].map((v) => v.midi), voicings[i].map((v) => v.midi)))
  }
  return total
}

/** Total plain semitone movement across a sequence of voicings (what the interface reports). */
export function totalMovement(voicings: VoicedNote[][]): number {
  return sumMovement(voicings, (m) => m.semitones)
}

/** Total leap-weighted movement cost — the quantity the optimizer minimizes first. */
export function progressionCost(voicings: VoicedNote[][]): number {
  return sumMovement(voicings, (m) => m.cost)
}

// ---- candidates ----

interface Candidate {
  voiced: VoicedNote[]
  midis: number[]
  /** Index of the bass tone in the chord's tone list (0 = root) */
  bassIndex: number
}

function stackTones(chord: ChordInfo): StackTone[] {
  return chord.tones.map((t) => ({ note: t.note, role: t.role, offset: t.role === 'R' ? 0 : t.semitones }))
}

/** Close-position voicing with tone `bassIndex` at `bassMidi`; tones below the bass move up an octave. */
function shapeAround(tones: StackTone[], bassIndex: number, bassMidi: number): VoicedNote[] {
  const bassOffset = tones[bassIndex].offset
  return tones
    .map((t, i) => {
      let d = i === bassIndex ? 0 : t.offset - bassOffset
      while (i !== bassIndex && d <= 0) d += 12
      return { note: t.note, d }
    })
    .sort((a, b) => a.d - b.d)
    .map((p) => voicedNote(p.note, bassMidi + p.d))
}

/** True when three consecutive intervals are all a major second or smaller, i.e. a cluster of 4+ adjacent notes. */
export function isCluster(midis: number[]): boolean {
  let run = 0
  for (let i = 1; i < midis.length; i++) {
    run = midis[i] - midis[i - 1] <= CLUSTER_GAP_SEMITONES ? run + 1 : 0
    if (run >= 3) return true
  }
  return false
}

/** Bass tone indexes this chord may use: its explicit inversion, or the root/3rd/5th when unspecified. */
function allowedBassIndexes(chord: ChordInfo, tones: StackTone[]): number[] {
  if (chord.inversion > 0) return [chord.inversion]
  return tones.flatMap((t, i) => (AUTO_BASS_ROLES.has(t.role) ? [i] : []))
}

const key = (midis: number[]) => midis.join(',')

function candidatesFor(chord: ChordInfo, baseOctave: number, bounds: RegisterBounds): Candidate[] {
  const tones = stackTones(chord)
  const seen = new Set<string>()
  const out: Candidate[] = []
  const add = (voiced: VoicedNote[], bassIndex: number) => {
    const midis = voiced.map((v) => v.midi)
    const k = key(midis)
    if (seen.has(k)) return
    seen.add(k)
    out.push({ voiced, midis, bassIndex })
  }
  const inBounds = (midis: number[]) =>
    midis[0] >= bounds.lowestMin && midis[0] <= bounds.lowestMax && midis[midis.length - 1] <= bounds.highestMax &&
    midis[0] >= 0 && midis[midis.length - 1] <= 127 && !isCluster(midis)

  for (const bassIndex of allowedBassIndexes(chord, tones)) {
    const chroma = Note.chroma(tones[bassIndex].note)
    for (let m = bounds.lowestMin; m <= bounds.lowestMax; m++) {
      if (((m % 12) + 12) % 12 !== chroma) continue
      const voiced = shapeAround(tones, bassIndex, m)
      if (inBounds(voiced.map((v) => v.midi))) add(voiced, bassIndex)
    }
  }

  // The v1.1 voicing is always a legal choice when it fits, which guarantees the optimized path is never
  // worse than the original path under the cost above.
  const original = voice(chord.notes, baseOctave)
  if (inBounds(original.map((v) => v.midi))) add(original, chord.inversion)

  // Never leave a chord without a candidate.
  if (out.length === 0) add(original, chord.inversion)
  return out
}

/** Every voicing the optimizer may choose for a chord that is not first in its progression. */
export function candidateVoicings(chord: ChordInfo, baseOctave: number): VoicedNote[][] {
  return candidatesFor(chord, baseOctave, registerBounds(baseOctave)).map((c) => c.voiced)
}

// ---- dynamic programming ----

type Vec = [number, number, number, number, number, number]
const ZERO: Vec = [0, 0, 0, 0, 0, 0]
const addVec = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3], a[4] + b[4], a[5] + b[5]]
function lessVec(a: Vec, b: Vec): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]
  return false
}

function stepCost(prev: Candidate, next: Candidate, bounds: RegisterBounds): Vec {
  const mv = movement(prev.midis, next.midis)
  return [mv.cost, -mv.common, mv.semitones, Math.abs(next.midis[0] - bounds.centre), next.bassIndex, next.midis[0]]
}

/**
 * Resolve the pitches of every chord in a progression.
 * Returns one ascending list of voiced notes per chord (bass first), aligned with `chords`.
 */
export function resolveVoicings(chords: ChordInfo[], baseOctave: number, mode: VoicingMode = 'original'): VoicedNote[][] {
  const original = chords.map((c) => voice(c.notes, baseOctave))
  if (mode === 'original' || chords.length < 2) return original

  const bounds = registerBounds(baseOctave)
  // Chord 0 is the anchor: its v1.1 voicing is the only candidate.
  const layers: Candidate[][] = chords.map((c, i) =>
    i === 0
      ? [{ voiced: original[0], midis: original[0].map((v) => v.midi), bassIndex: c.inversion }]
      : candidatesFor(c, baseOctave, bounds),
  )

  // best[i][j]: cheapest total cost of any path ending in candidate j of chord i
  let best: Vec[] = layers[0].map(() => ZERO)
  const back: number[][] = [[]]
  for (let i = 1; i < layers.length; i++) {
    const nextBest: Vec[] = []
    const pointers: number[] = []
    for (const next of layers[i]) {
      let bestTotal = addVec(best[0], stepCost(layers[i - 1][0], next, bounds))
      let bestPrev = 0
      for (let p = 1; p < layers[i - 1].length; p++) {
        const total = addVec(best[p], stepCost(layers[i - 1][p], next, bounds))
        if (lessVec(total, bestTotal)) {
          bestTotal = total
          bestPrev = p
        }
      }
      nextBest.push(bestTotal)
      pointers.push(bestPrev)
    }
    best = nextBest
    back.push(pointers)
  }

  let pick = 0
  for (let j = 1; j < best.length; j++) if (lessVec(best[j], best[pick])) pick = j
  const chosen: VoicedNote[][] = new Array(chords.length)
  for (let i = layers.length - 1; i >= 0; i--) {
    chosen[i] = layers[i][pick].voiced
    pick = back[i][pick] ?? 0
  }
  return chosen
}

/** Plain MIDI note numbers of resolved voicings — the exact data handed to audio playback and MIDI export. */
export function voicingsToMidi(voicings: VoicedNote[][]): number[][] {
  return voicings.map((v) => v.map((n) => n.midi))
}
