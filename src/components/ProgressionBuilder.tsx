import { useState } from 'react'
import { ChevronLeft, ChevronRight, Delete, Play, Sparkles, Trash2, Workflow, X } from 'lucide-react'
import {
  type ChordInfo,
  type Key,
  type MinorNumbering,
  type ProgressionItem,
  type VoicedNote,
  MODES,
  PRESETS,
  type Preset,
  formatChordNames,
  formatNashville,
  formatProgressionExport,
  formatRoman,
  parseNashville,
  prettyNote,
  voicingsToMidi,
} from '../theory'
import type { NoteDisplayOptions } from '../lib/format'
import { playSequence } from '../lib/audio'
import { toast } from '../lib/clipboard'
import { Button, CopyButton, NashvilleNumber, Panel, cx } from './ui'
import { VoiceLeadingToggle } from './VoiceLeadingToggle'
import { MidiExport } from './MidiExport'

const GENRE_STYLE: Record<Preset['genre'], string> = {
  'Hip-hop': 'text-volt-300',
  'R&B': 'text-iris-300',
  Trap: 'text-rose-300',
  'Boom bap': 'text-amber-300',
  'Lo-fi': 'text-emerald-300',
  Drill: 'text-sky-300',
}

function OutputRow({ label, text, copyLabel }: { label: string; text: string; copyLabel: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-ink-900/70 px-3 py-2 ring-1 ring-ink-700">
      <span className="w-20 shrink-0 text-[10px] font-semibold tracking-wider text-ink-500 uppercase">{label}</span>
      <span className="num min-w-0 flex-1 truncate text-[15px] font-semibold text-ink-100" title={text}>
        {text || <span className="font-normal text-ink-500">—</span>}
      </span>
      <CopyButton text={text} toastLabel={copyLabel} />
    </div>
  )
}

export function ProgressionBuilder({
  items,
  chords,
  keyState,
  numbering,
  display,
  selectedId,
  onSelect,
  onRemove,
  onMove,
  onClear,
  onReplace,
  onLoadPreset,
  onBaseOctave,
  voicings,
  voiceLeading,
  onVoiceLeading,
}: {
  items: ProgressionItem[]
  chords: ChordInfo[]
  keyState: Key
  numbering: MinorNumbering
  display: NoteDisplayOptions
  selectedId: string | null
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onMove: (id: string, dir: -1 | 1) => void
  onClear: () => void
  onReplace: (items: ProgressionItem[]) => void
  onLoadPreset: (p: Preset) => void
  onBaseOctave: (octave: number) => void
  /** Resolved voicings for `chords`: the single source for playback, MIDI export and copy. */
  voicings: VoicedNote[][]
  voiceLeading: boolean
  onVoiceLeading: (on: boolean) => void
}) {
  const [typed, setTyped] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [playing, setPlaying] = useState<number | null>(null)

  const nashville = formatNashville(chords)
  const names = formatChordNames(chords)
  const keyText = `${prettyNote(keyState.tonic)} ${MODES[keyState.mode].isMinor ? MODES[keyState.mode].label.toLowerCase() : 'major'}`

  const play = () => {
    if (chords.length === 0) return
    const spc = 1.1
    playSequence(voicingsToMidi(voicings), spc)
    chords.forEach((_, i) => setTimeout(() => setPlaying(i), i * spc * 1000))
    setTimeout(() => setPlaying(null), chords.length * spc * 1000)
  }

  const submitTyped = () => {
    if (!typed.trim()) return
    const result = parseNashville(typed, keyState, numbering)
    setErrors(result.errors)
    if (result.items.length > 0 && result.errors.length === 0) {
      onReplace(result.items)
      if (result.errors.length === 0) setTyped('')
      toast(`Loaded ${result.items.length} chords`)
    }
  }

  return (
    <Panel
      title="Progression"
      icon={<Workflow size={13} />}
      actions={
        <>
          <Button variant="solid" onClick={play} disabled={chords.length === 0} title="Play progression">
            <Play size={14} /> Play
          </Button>
          <Button variant="danger" onClick={() => items.length && onRemove(items[items.length - 1].id)} disabled={items.length === 0} title="Remove last chord (Backspace)">
            <Delete size={14} />
          </Button>
          <Button variant="danger" onClick={onClear} disabled={items.length === 0} title="Clear progression">
            <Trash2 size={14} /> Clear
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-4">
        {/* Chips */}
        {items.length === 0 ? (
          <div className="flex min-h-[96px] flex-col items-center justify-center rounded-xl border border-dashed border-ink-600 px-4 py-5 text-center text-sm text-ink-400">
            <span>
              Click <span className="mx-0.5 rounded bg-ink-700 px-1.5 text-ink-200">+</span> on a chord card, double-click a card, or press Enter.
            </span>
            <span className="mt-1 text-xs text-ink-500">Or start from a preset below.</span>
          </div>
        ) : (
          <ol className="flex flex-wrap gap-2">
            {chords.map((c, i) => {
              const item = items[i]
              const selected = item.id === selectedId
              return (
                <li
                  key={item.id}
                  className={cx(
                    'group relative flex w-[104px] flex-col items-center rounded-xl px-2 pt-2 pb-1.5 ring-1 transition-all duration-150',
                    selected ? 'bg-ink-700 ring-volt-400' : 'bg-ink-800 ring-ink-700 hover:ring-ink-500',
                    playing === i && 'ring-2 ring-iris-400 shadow-[0_0_24px_-6px_rgba(139,92,246,0.8)]',
                  )}
                >
                  <span className="num absolute top-1 left-2 text-[10px] text-ink-500">{i + 1}</span>
                  <button onClick={() => onSelect(item.id)} className="flex w-full flex-col items-center outline-none" title="Edit in chord detail">
                    <NashvilleNumber n={c.nashville} className="text-[34px] text-ink-50" />
                    <span className="num mt-1 max-w-full truncate text-[13px] font-semibold text-ink-200">{c.display.symbol}</span>
                  </button>
                  <div className="mt-1 flex items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100">
                    <button onClick={() => onMove(item.id, -1)} disabled={i === 0} className="rounded p-0.5 text-ink-300 hover:bg-ink-600 disabled:opacity-25" aria-label="Move left">
                      <ChevronLeft size={13} />
                    </button>
                    <button onClick={() => onRemove(item.id)} className="rounded p-0.5 text-ink-300 hover:bg-rose-500/20 hover:text-rose-300" aria-label="Remove chord">
                      <X size={13} />
                    </button>
                    <button onClick={() => onMove(item.id, 1)} disabled={i === items.length - 1} className="rounded p-0.5 text-ink-300 hover:bg-ink-600 disabled:opacity-25" aria-label="Move right">
                      <ChevronRight size={13} />
                    </button>
                  </div>
                </li>
              )
            })}
          </ol>
        )}

        {/* Voice leading */}
        <VoiceLeadingToggle chords={chords} voicings={voicings} baseOctave={display.baseOctave} on={voiceLeading} onChange={onVoiceLeading} />

        {/* Outputs */}
        <div className="flex flex-col gap-1.5">
          <OutputRow label="Nashville" text={nashville} copyLabel="Nashville numbers" />
          <OutputRow label={keyText} text={names} copyLabel="Chords" />
          <OutputRow label="Roman" text={formatRoman(chords)} copyLabel="Roman numerals" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-ink-500">Change the key to transpose — the numbers stay the same. Changing the scale re-harmonizes each step.</p>
            <div className={cx('flex items-center gap-1.5', chords.length === 0 && 'pointer-events-none opacity-35')}>
              <span className="text-[10px] font-semibold tracking-wider text-ink-500 uppercase">Copy with notes</span>
              <CopyButton
                variant="solid"
                text={formatProgressionExport(chords, 'theory', { ...display, key: keyState, numbering, voicings: voiceLeading ? voicings : undefined })}
                label="Theory"
                toastLabel="Progression (theory spelling)"
              />
              <CopyButton
                variant="solid"
                text={formatProgressionExport(chords, 'fl', { ...display, key: keyState, numbering, voicings: voiceLeading ? voicings : undefined })}
                label="FL Studio"
                toastLabel="Progression (FL Studio sharps)"
              />
            </div>
          </div>
        </div>

        <MidiExport
          chords={chords}
          keyState={keyState}
          baseOctave={display.baseOctave}
          onBaseOctave={onBaseOctave}
          voicings={voicings}
          voiceLeading={voiceLeading}
        />

        {/* Type numbers */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submitTyped()
          }}
          className="flex flex-col gap-1"
        >
          <div className="flex gap-2">
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={MODES[keyState.mode].isMinor && numbering === 'tonic' ? 'Type numbers: 1- b6 b3 b7' : 'Type numbers: 1 6- 4 5'}
              aria-label="Type a Nashville progression"
              className="num min-w-0 flex-1 rounded-lg bg-ink-900 px-3 py-1.5 text-sm text-ink-50 ring-1 ring-ink-700 placeholder:text-ink-500 focus:ring-2 focus:ring-volt-500 focus:outline-none"
            />
            <Button variant="solid" onClick={submitTyped}>Load</Button>
          </div>
          {errors.length > 0 && <p className="text-xs text-amber-300">{errors.join(' · ')}</p>}
        </form>

        {/* Presets */}
        <div>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-ink-400 uppercase">
            <Sparkles size={12} /> Starting points
          </h3>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-2 2xl:grid-cols-3">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                onClick={() => onLoadPreset(p)}
                title={p.note}
                className="rounded-lg bg-ink-800 px-2.5 py-1.5 text-left ring-1 ring-ink-700 transition-colors hover:bg-ink-700 hover:ring-ink-500"
              >
                <span className={cx('block text-[10px] font-semibold tracking-wider uppercase', GENRE_STYLE[p.genre])}>
                  {p.genre} · {MODES[p.mode].isMinor ? MODES[p.mode].short : 'Major'}
                </span>
                <span className="block truncate text-[13px] font-medium text-ink-100">{p.name}</span>
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-ink-500">Presets keep your tonic and switch the scale if needed. Treat them as sketches, not rules.</p>
        </div>
      </div>
    </Panel>
  )
}
