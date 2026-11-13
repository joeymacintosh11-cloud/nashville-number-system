import { Waypoints } from 'lucide-react'
import { type ChordInfo, type VoicedNote, resolveVoicings, totalMovement } from '../theory'
import { cx } from './ui'

/** ON/OFF switch for intelligent voice leading, with a one-line statement of what is active. */
export function VoiceLeadingToggle({
  chords,
  voicings,
  baseOctave,
  on,
  onChange,
}: {
  chords: ChordInfo[]
  /** The voicings currently in use (optimized when `on`) */
  voicings: VoicedNote[][]
  baseOctave: number
  on: boolean
  onChange: (on: boolean) => void
}) {
  const enough = chords.length >= 2
  const moved = totalMovement(voicings)
  const original = on && enough ? totalMovement(resolveVoicings(chords, baseOctave, 'original')) : null

  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl px-3 py-2 ring-1 transition-colors',
        on ? 'bg-iris-500/10 ring-iris-500/40' : 'bg-ink-900/60 ring-ink-700',
      )}
    >
      <button
        role="switch"
        aria-checked={on}
        aria-label="Voice leading"
        data-testid="voice-leading-toggle"
        onClick={() => onChange(!on)}
        className="flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-volt-500"
      >
        <span
          className={cx(
            'relative inline-block h-5 w-9 shrink-0 rounded-full transition-colors duration-150',
            on ? 'bg-iris-500' : 'bg-ink-600',
          )}
        >
          <span
            className={cx(
              'absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform duration-150',
              on && 'translate-x-4',
            )}
          />
        </span>
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-100">
          <Waypoints size={14} className={on ? 'text-iris-300' : 'text-ink-400'} />
          Voice leading
          <span
            data-testid="voice-leading-state"
            className={cx('num rounded px-1.5 py-px text-[10px] font-bold tracking-wider', on ? 'bg-iris-500/30 text-iris-300' : 'bg-ink-700 text-ink-300')}
          >
            {on ? 'ON' : 'OFF'}
          </span>
        </span>
      </button>

      <p className="min-w-0 flex-1 basis-48 text-[11px] leading-snug text-ink-400" data-testid="voice-leading-status">
        {!on && 'Original voicings. Turn on to choose inversions and octaves that move as little as possible between chords.'}
        {on && !enough && 'Optimized voicings active. Add a second chord to see the smoothing.'}
        {on && enough && (
          <>
            <span className="text-iris-300">Optimized voicings active</span> · {moved} semitone{moved === 1 ? '' : 's'} of total movement
            {original !== null && original > moved ? ` (${original} with original voicings)` : ''}. Playback, piano, copy and MIDI export all use them.
          </>
        )}
      </p>
    </div>
  )
}
