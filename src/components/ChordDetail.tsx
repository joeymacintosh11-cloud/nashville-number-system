import { ListPlus, Play, Music2 } from 'lucide-react'
import {
  type ChordExtension,
  type ChordInfo,
  type Key,
  type MinorNumbering,
  EXTENSIONS,
  INVERSION_NAMES,
  inversionsOf,
  voice,
} from '../theory'
import { type NoteDisplayOptions, notesText, voicedLabel } from '../lib/format'
import { playChord } from '../lib/audio'
import { Piano } from './Piano'
import { Button, CopyButton, Kbd, NashvilleNumber, Panel, Segmented, cx } from './ui'

const GROUP_STYLE: Record<ChordInfo['functionGroup'], string> = {
  Tonic: 'text-volt-300 bg-volt-500/10 ring-volt-500/30',
  Predominant: 'text-iris-300 bg-iris-500/10 ring-iris-500/30',
  Dominant: 'text-amber-300 bg-amber-500/10 ring-amber-500/30',
}

export function ChordDetail({
  chord,
  keyState,
  numbering,
  display,
  sourceLabel,
  onExtension,
  onInversion,
  onAdd,
}: {
  chord: ChordInfo
  keyState: Key
  numbering: MinorNumbering
  display: NoteDisplayOptions
  sourceLabel: string
  onExtension: (e: ChordExtension) => void
  onInversion: (i: number) => void
  onAdd: () => void
}) {
  const voiced = voice(chord.notes, display.baseOctave)
  const labels = voiced.map((v) => voicedLabel(v, { ...display, showOctaves: false }))
  const inversions = inversionsOf(keyState, chord.step, { extension: chord.extension, numbering })
  const toneByNote = new Map(chord.tones.map((t) => [t.note, t]))
  const intervals = chord.tones.filter((t) => t.role !== 'R')

  return (
    <Panel
      title={<>Chord detail <span className="font-normal tracking-normal text-ink-500 normal-case">· {sourceLabel}</span></>}
      icon={<Music2 size={13} />}
      actions={
        <>
          <Button variant="solid" onClick={() => playChord(voiced.map((v) => v.midi))} title="Play chord (Space)">
            <Play size={14} /> Play
          </Button>
          <CopyButton variant="solid" text={notesText(chord, display)} label="Notes" toastLabel={`${chord.symbol} notes`} />
          <Button variant="accent" onClick={onAdd} title="Add to progression (Enter)">
            <ListPlus size={14} /> Add
          </Button>
        </>
      }
    >
      <div key={`${chord.step}-${chord.extension}-${chord.inversion}`} className="animate-pop grid gap-5 p-4 md:grid-cols-[auto_minmax(0,1fr)] md:gap-6">
        {/* Identity */}
        <div className="flex flex-row items-center gap-5 md:flex-col md:items-start md:gap-2">
          <NashvilleNumber n={chord.nashville} className="text-[84px] text-white md:text-[96px]" />
          <div>
            <div className="num text-3xl font-bold text-ink-50">{chord.display.symbol}</div>
            <div className="text-sm text-ink-300">{chord.fullName}</div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="num rounded-md bg-ink-800 px-2 py-0.5 text-sm font-semibold text-ink-100 ring-1 ring-ink-700">{chord.roman}</span>
              <span className={cx('rounded-md px-2 py-0.5 text-xs font-medium ring-1', GROUP_STYLE[chord.functionGroup])}>
                {chord.functionName === chord.functionGroup ? chord.functionName : `${chord.functionName} · ${chord.functionGroup}`}
              </span>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {/* Modifiers */}
          <div className="flex flex-wrap items-center gap-2">
            <Segmented<ChordExtension>
              size="sm"
              ariaLabel="Chord type"
              value={chord.extension}
              onChange={onExtension}
              options={EXTENSIONS.map((e) => ({ value: e.id, label: e.label, title: e.hint }))}
            />
          </div>

          {/* Notes */}
          <div className="flex flex-wrap gap-2">
            {voiced.map((v, i) => {
              const tone = toneByNote.get(v.note)!
              return (
                <div
                  key={`${v.note}-${i}`}
                  title={`${tone.name} · ${tone.semitones} semitones${tone.inKey ? '' : ' · outside the key'}`}
                  className={cx(
                    'relative flex min-w-[64px] flex-col items-center rounded-xl px-3 py-2 ring-1',
                    i === 0 ? 'bg-iris-500/12 ring-iris-500/40' : 'bg-ink-800 ring-ink-700',
                  )}
                >
                  <span className="num text-2xl font-bold text-ink-50">{voicedLabel(v, display)}</span>
                  <span className="num text-xs font-semibold text-ink-300">{tone.label}</span>
                  {!tone.inKey && <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-amber-400" />}
                  {i === 0 && <span className="text-[9px] font-semibold tracking-wider text-iris-300 uppercase">bass</span>}
                </div>
              )
            })}
          </div>
          {chord.tones.some((t) => !t.inKey) && (
            <p className="-mt-2 text-xs text-amber-300/90">
              <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-amber-400 align-middle" />
              Outside the {keyState.tonic} scale — {chord.tones.filter((t) => !t.inKey).map((t) => t.note).join(', ')}
            </p>
          )}

          {/* Intervals */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] sm:grid-cols-4">
            {intervals.map((t) => (
              <div key={t.role}>
                <dt className="text-[10px] font-semibold tracking-wider text-ink-500 uppercase">
                  {t.role === '3' ? 'Third' : t.role === '5' ? 'Fifth' : t.role === '7' ? 'Seventh' : t.role === '9' ? 'Ninth' : t.role === '2' ? 'Second' : 'Fourth'}
                </dt>
                <dd className="text-ink-200">
                  {t.name} <span className="num text-ink-500">({t.semitones} st)</span>
                </dd>
              </div>
            ))}
          </dl>

          <Piano voiced={voiced} labels={labels} />
        </div>
      </div>

      {/* Inversions */}
      <div className="border-t border-ink-700/70 px-4 py-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[11px] font-semibold tracking-[0.14em] text-ink-400 uppercase">Inversions</h3>
          <span className="hidden text-[11px] text-ink-500 sm:inline">
            Bass note first{display.showOctaves ? ` · FL Studio octaves (C5 = middle C)` : ''}
          </span>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {inversions.map((inv) => {
            const active = inv.inversion === chord.inversion
            const v = voice(inv.notes, display.baseOctave)
            return (
              <div
                key={inv.inversion}
                className={cx(
                  'flex items-center gap-3 rounded-xl px-3 py-2 ring-1 transition-colors',
                  active ? 'bg-volt-500/10 ring-volt-500/40' : 'bg-ink-800/70 ring-ink-700 hover:bg-ink-750',
                )}
              >
                <button onClick={() => onInversion(inv.inversion)} className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none">
                  <NashvilleNumber n={inv.nashville} className="w-16 shrink-0 text-2xl text-ink-50" />
                  <span className="min-w-0">
                    <span className="block text-[11px] text-ink-400">
                      {INVERSION_NAMES[inv.inversion]} · <span className="num">{inv.display.symbol}</span>
                    </span>
                    <span className="num block truncate text-[15px] font-semibold text-ink-100">
                      {v.map((n) => voicedLabel(n, display)).join('  ')}
                    </span>
                  </span>
                </button>
                <CopyButton text={notesText(inv, display)} toastLabel={`${inv.symbol} notes`} />
              </div>
            )
          })}
        </div>
        <p className="mt-2 hidden text-[11px] text-ink-500 lg:block">
          <Kbd>1</Kbd>–<Kbd>7</Kbd> select · <Kbd>Enter</Kbd> add · <Kbd>Space</Kbd> play · <Kbd>I</Kbd> next inversion · <Kbd>⌫</Kbd> remove last
        </p>
      </div>
    </Panel>
  )
}
