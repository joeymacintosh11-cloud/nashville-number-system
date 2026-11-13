import { useState } from 'react'
import { Download, Minus, Plus } from 'lucide-react'
import { type ChordInfo, type Key, MODES, type VoicedNote, prettyNote } from '../theory'
import {
  BARS_PER_CHORD_OPTIONS,
  BPM_RANGE,
  type BarsPerChord,
  DEFAULT_MIDI_SETTINGS,
  type MidiExportSettings,
  PPQ,
  TIME_SIGNATURES,
  VELOCITY_RANGE,
  encodeProgressionMidi,
  midiFileName,
  normalizeSettings,
  ticksPerChord,
} from '../midi/export'
import { usePersistentState } from '../lib/storage'
import { downloadBytes } from '../lib/download'
import { toast } from '../lib/clipboard'
import { Button, Segmented, cx } from './ui'

type StoredSettings = Omit<MidiExportSettings, 'baseOctave'>

const isStored = (v: unknown): v is StoredSettings => {
  if (typeof v !== 'object' || v === null) return false
  const s = v as StoredSettings
  return typeof s.bpm === 'number' && typeof s.velocity === 'number' && typeof s.barsPerChord === 'number' &&
    typeof s.timeSignature?.numerator === 'number' && typeof s.timeSignature?.denominator === 'number'
}

const BARS_LABEL: Record<BarsPerChord, string> = { 0.5: '½', 1: '1', 2: '2', 4: '4' }

function NumberField({
  label,
  value,
  min,
  max,
  onCommit,
  width = 'w-14',
}: {
  label: string
  value: number
  min: number
  max: number
  onCommit: (n: number) => void
  width?: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const n = Number(draft)
    if (draft.trim() !== '' && Number.isFinite(n)) onCommit(Math.round(Math.min(max, Math.max(min, n))))
    setDraft(null)
  }
  return (
    <label className="flex items-center gap-1.5">
      <span className="text-[10px] font-semibold tracking-wider text-ink-500 uppercase">{label}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit()
            ;(e.target as HTMLInputElement).blur()
          }
        }}
        aria-label={label}
        className={cx(
          'num rounded-md bg-ink-900 px-2 py-1 text-[13px] font-semibold text-ink-50 ring-1 ring-ink-700 focus:ring-2 focus:ring-volt-500 focus:outline-none',
          '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
          width,
        )}
      />
    </label>
  )
}

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = Math.round(seconds % 60)
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, '0')}`
}

export function MidiExport({
  chords,
  keyState,
  baseOctave,
  onBaseOctave,
  voicings,
  voiceLeading = false,
}: {
  chords: ChordInfo[]
  keyState: Key
  baseOctave: number
  onBaseOctave: (o: number) => void
  /** Resolved voicings to export (same data as the piano and audio preview). Defaults to the original voicings. */
  voicings?: VoicedNote[][]
  voiceLeading?: boolean
}) {
  const [stored, setStored] = usePersistentState<StoredSettings>('midiExport', DEFAULT_MIDI_SETTINGS, isStored)
  const settings = normalizeSettings({ ...stored, baseOctave })
  const update = (patch: Partial<StoredSettings>) => setStored((s) => ({ ...s, ...patch }))

  const empty = chords.length === 0
  const fileName = midiFileName(keyState, settings.bpm)
  const totalBars = chords.length * settings.barsPerChord
  const seconds = (chords.length * ticksPerChord(settings) / PPQ) * (60 / settings.bpm)
  const tsValue = `${settings.timeSignature.numerator}/${settings.timeSignature.denominator}`
  const keyName = `${prettyNote(keyState.tonic)} ${MODES[keyState.mode].isMinor ? MODES[keyState.mode].label.toLowerCase() : 'major'}`

  const exportMidi = () => {
    if (empty) return
    const bytes = encodeProgressionMidi(chords, keyState, settings, `${keyName} progression`, voicings)
    downloadBytes(bytes, fileName)
    toast(`Exported ${fileName}`)
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-xl bg-ink-900/60 p-3 ring-1 ring-ink-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold tracking-[0.14em] text-ink-400 uppercase">MIDI export</h3>
        <Button variant="accent" onClick={exportMidi} disabled={empty} title={empty ? 'Add chords to export MIDI' : `Download ${fileName}`}>
          <Download size={14} /> Export MIDI
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <NumberField label="BPM" value={settings.bpm} min={BPM_RANGE.min} max={BPM_RANGE.max} onCommit={(bpm) => update({ bpm })} />
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold tracking-wider text-ink-500 uppercase">Time</span>
          <Segmented<string>
            size="sm"
            ariaLabel="Time signature"
            value={tsValue}
            onChange={(v) => {
              const ts = TIME_SIGNATURES.find((t) => `${t.numerator}/${t.denominator}` === v)
              if (ts) update({ timeSignature: ts })
            }}
            options={TIME_SIGNATURES.map((t) => ({ value: `${t.numerator}/${t.denominator}`, label: `${t.numerator}/${t.denominator}` }))}
          />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-semibold tracking-wider text-ink-500 uppercase">Bars / chord</span>
          <Segmented<BarsPerChord>
            size="sm"
            ariaLabel="Chord length in bars"
            value={settings.barsPerChord}
            onChange={(barsPerChord) => update({ barsPerChord })}
            options={BARS_PER_CHORD_OPTIONS.map((b) => ({ value: b, label: BARS_LABEL[b], title: `${b} bar${b === 1 ? '' : 's'} per chord` }))}
          />
        </div>
        <NumberField
          label="Velocity"
          value={settings.velocity}
          min={VELOCITY_RANGE.min}
          max={VELOCITY_RANGE.max}
          onCommit={(velocity) => update({ velocity })}
          width="w-12"
        />
        <div className="flex items-center gap-1.5" title="Octave of each chord's bass note (FL Studio numbering, C5 = middle C). Shared with the header setting.">
          <span className="text-[10px] font-semibold tracking-wider text-ink-500 uppercase">Octave</span>
          <div className="flex items-center rounded-md bg-ink-900 ring-1 ring-ink-700">
            <button onClick={() => onBaseOctave(Math.max(2, baseOctave - 1))} disabled={baseOctave <= 2} className="p-1 text-ink-300 hover:text-ink-50 disabled:opacity-30" aria-label="Lower MIDI octave">
              <Minus size={12} />
            </button>
            <span className="num w-5 text-center text-[13px] font-semibold text-ink-100">{baseOctave}</span>
            <button onClick={() => onBaseOctave(Math.min(7, baseOctave + 1))} disabled={baseOctave >= 7} className="p-1 text-ink-300 hover:text-ink-50 disabled:opacity-30" aria-label="Raise MIDI octave">
              <Plus size={12} />
            </button>
          </div>
        </div>
      </div>

      <p className="text-[11px] text-ink-500" aria-live="polite">
        {empty ? (
          'Add chords to the progression to enable MIDI export.'
        ) : (
          <>
            <span className="num text-ink-300">{fileName}</span> · {chords.length} chord{chords.length === 1 ? '' : 's'} ·{' '}
            {totalBars} bar{totalBars === 1 ? '' : 's'} · {formatDuration(seconds)} · one track, channel 1
            {voiceLeading && <span className="text-iris-300"> · voice-led</span>}
          </>
        )}
      </p>
    </div>
  )
}
