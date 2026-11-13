import { useCallback, useEffect, useMemo, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import {
  type ChordExtension,
  type Key,
  type MinorNumbering,
  type Preset,
  type ProgressionItem,
  type Spelling,
  EXTENSIONS,
  MODES,
  allTonics,
  buildChord,
  diatonicChords,
  maxInversionFor,
  newItem,
  normalizeKey,
  presetItems,
  prettyNote,
  realize,
  resolveVoicings,
  voice,
} from './theory'
import { usePersistentState } from './lib/storage'
import { playChord } from './lib/audio'
import { toast } from './lib/clipboard'
import type { NoteDisplayOptions } from './lib/format'
import { KeyInfo, KeySelector } from './components/KeyBar'
import { ChordCards } from './components/ChordCards'
import { ChordDetail } from './components/ChordDetail'
import { ProgressionBuilder } from './components/ProgressionBuilder'
import { TheoryPanel } from './components/TheoryPanel'
import { Panel, Segmented, Toaster, cx } from './components/ui'

type CardSize = Extract<ChordExtension, 'triad' | 'seventh' | 'ninth'>
type Selection = { kind: 'card'; step: number } | { kind: 'prog'; id: string }

const EXTENSION_IDS = EXTENSIONS.map((e) => e.id)

const isKey = (v: unknown): v is Key =>
  typeof v === 'object' && v !== null &&
  typeof (v as Key).mode === 'string' && (v as Key).mode in MODES &&
  allTonics((v as Key).mode).includes((v as Key).tonic)

const isProgression = (v: unknown): v is ProgressionItem[] =>
  Array.isArray(v) &&
  v.every(
    (i) =>
      typeof i?.id === 'string' && Number.isInteger(i.step) && i.step >= 0 && i.step <= 6 &&
      EXTENSION_IDS.includes(i.extension) && Number.isInteger(i.inversion) && i.inversion >= 0 && i.inversion <= maxInversionFor(i.extension),
  )

const oneOf = <T extends string | number>(values: readonly T[]) => (v: unknown): v is T => values.includes(v as T)

export default function App() {
  const [key, setKey] = usePersistentState<Key>('key', { tonic: 'C', mode: 'major' }, isKey)
  const [cardSize, setCardSize] = usePersistentState<CardSize>('cardSize', 'triad', oneOf(['triad', 'seventh', 'ninth'] as const))
  const [numbering, setNumbering] = usePersistentState<MinorNumbering>('numbering', 'tonic', oneOf(['tonic', 'relative'] as const))
  const [spelling, setSpelling] = usePersistentState<Spelling>('spelling', 'theory', oneOf(['theory', 'sharps'] as const))
  const [showOctaves, setShowOctaves] = usePersistentState<boolean>('octaves', false, (v): v is boolean => typeof v === 'boolean')
  const [baseOctave, setBaseOctave] = usePersistentState<number>('baseOctave', 5, oneOf([2, 3, 4, 5, 6, 7]))
  const [progression, setProgression] = usePersistentState<ProgressionItem[]>('progression', [], isProgression)
  const [voiceLeading, setVoiceLeading] = usePersistentState<boolean>('voiceLeading', false, (v): v is boolean => typeof v === 'boolean')

  const [selection, setSelection] = useState<Selection>({ kind: 'card', step: 0 })
  const [cardVoicing, setCardVoicing] = useState<{ extension: ChordExtension; inversion: number }>({ extension: cardSize, inversion: 0 })

  const display: NoteDisplayOptions = { spelling, showOctaves, baseOctave }

  const cards = useMemo(() => diatonicChords(key, { extension: cardSize, numbering }), [key, cardSize, numbering])
  const progChords = useMemo(() => realize(progression, key, numbering), [progression, key, numbering])
  // The one resolved set of pitches shared by the piano, audio preview, copy export and MIDI export.
  const voicings = useMemo(
    () => resolveVoicings(progChords, baseOctave, voiceLeading ? 'voiceLeading' : 'original'),
    [progChords, baseOctave, voiceLeading],
  )

  const selectedItem = selection.kind === 'prog' ? progression.find((i) => i.id === selection.id) : undefined
  const active = selectedItem ?? { step: selection.kind === 'card' ? selection.step : 0, ...cardVoicing }
  const activeChord = buildChord(key, active.step, { extension: active.extension, inversion: active.inversion, numbering })
  const selectedIndex = selectedItem ? progression.indexOf(selectedItem) : -1
  // A chord from the progression is shown and played with its resolved voicing; a card chord has no neighbours to lead from.
  const activeVoiced = (selectedIndex >= 0 ? voicings[selectedIndex] : undefined) ?? voice(activeChord.notes, baseOctave)

  const changeKey = useCallback((k: Key) => setKey(normalizeKey(k)), [setKey])

  const selectCard = useCallback(
    (step: number) => {
      setSelection({ kind: 'card', step })
      setCardVoicing({ extension: cardSize, inversion: 0 })
    },
    [cardSize],
  )

  const addStep = useCallback(
    (step: number) => {
      const fromSelection = selection.kind === 'card' && selection.step === step
      const item = fromSelection ? newItem(step, cardVoicing.extension, cardVoicing.inversion) : newItem(step, cardSize)
      setProgression((p) => [...p, item])
    },
    [selection, cardVoicing, cardSize, setProgression],
  )

  const addActive = useCallback(() => {
    setProgression((p) => [...p, newItem(active.step, active.extension, active.inversion)])
  }, [active.step, active.extension, active.inversion, setProgression])

  const removeItem = useCallback(
    (id: string) => {
      setProgression((p) => p.filter((i) => i.id !== id))
      if (selection.kind === 'prog' && selection.id === id) {
        const item = progression.find((i) => i.id === id)
        setSelection({ kind: 'card', step: item?.step ?? 0 })
      }
    },
    [selection, progression, setProgression],
  )

  const updateActive = (patch: Partial<{ extension: ChordExtension; inversion: number }>) => {
    const next = { extension: active.extension, inversion: active.inversion, ...patch }
    if (patch.extension) next.inversion = Math.min(next.inversion, maxInversionFor(patch.extension))
    if (selectedItem) {
      setProgression((p) => p.map((i) => (i.id === selectedItem.id ? { ...i, ...next } : i)))
    } else {
      setCardVoicing(next)
    }
  }

  const changeCardSize = (s: CardSize) => {
    setCardSize(s)
    if (selection.kind === 'card') setCardVoicing({ extension: s, inversion: 0 })
  }

  const loadPreset = (p: Preset) => {
    const target = normalizeKey({ tonic: key.tonic, mode: p.mode })
    setKey(target)
    setProgression(presetItems(p))
    setSelection({ kind: 'card', step: 0 })
    toast(`${p.name} in ${prettyNote(target.tonic)} ${MODES[p.mode].isMinor ? MODES[p.mode].label.toLowerCase() : 'major'}`)
  }

  const moveItem = (id: string, dir: -1 | 1) => {
    setProgression((p) => {
      const i = p.findIndex((x) => x.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= p.length) return p
      const next = [...p]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }

  // Keyboard shortcuts for fast use next to FL Studio.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable="true"]') || e.metaKey || e.ctrlKey || e.altKey) return
      const digit = /^Digit([1-7])$/.exec(e.code)
      if (digit) {
        e.preventDefault()
        selectCard(Number(digit[1]) - 1)
      } else if (e.key === 'Enter' && !t.closest('button, [role="button"]')) {
        e.preventDefault()
        addActive()
      } else if (e.key === 'a' || e.key === 'A') {
        addActive()
      } else if (e.key === ' ' && !t.closest('button, [role="button"]')) {
        e.preventDefault()
        playChord(activeVoiced.map((v) => v.midi))
      } else if (e.key === 'i' || e.key === 'I') {
        updateActive({ inversion: (activeChord.inversion + 1) % (activeChord.maxInversion + 1) })
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        if (progression.length) {
          e.preventDefault()
          removeItem(progression[progression.length - 1].id)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const sourceLabel = selectedItem
    ? `progression chord ${selectedIndex + 1}`
    : `${prettyNote(key.tonic)} ${MODES[key.mode].isMinor ? MODES[key.mode].label.toLowerCase() : 'major'}`

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-3 py-3 sm:px-4 sm:py-4 lg:gap-4">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="num flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-volt-500 to-iris-600 text-lg font-black text-white shadow-[0_6px_20px_-8px_rgba(77,139,255,0.9)]">
            1
          </div>
          <div className="leading-tight">
            <h1 className="text-[15px] font-semibold tracking-tight text-ink-50">Nashville Numbers</h1>
            <p className="text-[11px] text-ink-400">Chord companion for the piano roll</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented<CardSize>
            size="sm"
            ariaLabel="Card chord size"
            value={cardSize}
            onChange={changeCardSize}
            options={[
              { value: 'triad', label: 'Triads' },
              { value: 'seventh', label: '7ths' },
              { value: 'ninth', label: '9ths' },
            ]}
          />
          <Segmented<Spelling>
            size="sm"
            ariaLabel="Note spelling"
            value={spelling}
            onChange={setSpelling}
            options={[
              { value: 'theory', label: 'B♭ Theory', title: 'Correct theoretical spelling for the key' },
              { value: 'sharps', label: 'A♯ FL', title: 'Sharps only, as FL Studio’s piano roll names notes' },
            ]}
          />
          <div className="flex items-center rounded-lg bg-ink-900 p-0.5 ring-1 ring-ink-700">
            <button
              onClick={() => setShowOctaves((v) => !v)}
              aria-pressed={showOctaves}
              title="Show octave numbers (FL Studio: C5 = middle C)"
              className={cx(
                'rounded-md px-2 py-1 text-xs font-medium transition-colors',
                showOctaves ? 'bg-ink-600 text-ink-50' : 'text-ink-300 hover:text-ink-100',
              )}
            >
              Octave
            </button>
            <button
              onClick={() => setBaseOctave((o) => Math.max(2, o - 1))}
              className="rounded p-1 text-ink-300 hover:text-ink-50 disabled:opacity-30"
              disabled={baseOctave <= 2}
              aria-label="Lower octave"
            >
              <Minus size={12} />
            </button>
            <span className="num w-5 text-center text-xs font-semibold text-ink-100" title="Bass note octave (FL Studio numbering)">
              {baseOctave}
            </span>
            <button
              onClick={() => setBaseOctave((o) => Math.min(7, o + 1))}
              className="rounded p-1 text-ink-300 hover:text-ink-50 disabled:opacity-30"
              disabled={baseOctave >= 7}
              aria-label="Raise octave"
            >
              <Plus size={12} />
            </button>
          </div>
        </div>
      </header>

      {/* Key selection + relative keys */}
      <Panel>
        <div className="flex flex-col gap-4 p-3 sm:p-4">
          <KeySelector keyState={key} onChange={changeKey} />
          <div className="h-px bg-ink-700/70" />
          <KeyInfo keyState={key} onChange={changeKey} numbering={numbering} onNumbering={setNumbering} spelling={spelling} />
        </div>
      </Panel>

      {/* Seven chord cards */}
      <ChordCards
        chords={cards}
        selectedStep={selection.kind === 'card' ? selection.step : null}
        onSelect={selectCard}
        onAdd={addStep}
      />

      {/* Detail + progression */}
      <div className="grid gap-3 lg:gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <ChordDetail
          chord={activeChord}
          keyState={key}
          numbering={numbering}
          display={display}
          sourceLabel={sourceLabel}
          voiced={activeVoiced}
          voiceLed={voiceLeading && selectedIndex >= 0}
          onExtension={(extension) => updateActive({ extension })}
          onInversion={(inversion) => updateActive({ inversion })}
          onAdd={addActive}
        />
        <ProgressionBuilder
          items={progression}
          chords={progChords}
          keyState={key}
          numbering={numbering}
          display={display}
          selectedId={selectedItem?.id ?? null}
          onSelect={(id) => setSelection({ kind: 'prog', id })}
          onRemove={removeItem}
          onMove={moveItem}
          onClear={() => {
            setProgression([])
            if (selection.kind === 'prog') setSelection({ kind: 'card', step: active.step })
          }}
          onReplace={(items) => setProgression(items)}
          onLoadPreset={loadPreset}
          onBaseOctave={setBaseOctave}
          voicings={voicings}
          voiceLeading={voiceLeading}
          onVoiceLeading={setVoiceLeading}
        />
      </div>

      <TheoryPanel keyState={key} numbering={numbering} spelling={spelling} onKey={changeKey} />

      <footer className="pb-4 text-center text-[11px] text-ink-500">
        Nashville numbers follow the conventions of the Nashville Number System reference chart. Octaves use FL Studio numbering (C5 = middle C, MIDI 60).
      </footer>
      <Toaster />
    </div>
  )
}
