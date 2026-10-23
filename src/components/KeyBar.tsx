import { ArrowLeftRight, Repeat2 } from 'lucide-react'
import { Note } from 'tonal'
import {
  type Key,
  type MinorNumbering,
  type Mode,
  type Spelling,
  MODES,
  MODE_ORDER,
  alteredFromSignature,
  degreeOf,
  displayNote,
  keySignature,
  normalizeKey,
  numberingReference,
  parallelKey,
  prettyNote,
  relativeKey,
  scaleNotes,
  spellingsFor,
} from '../theory'
import { Segmented, cx } from './ui'

const BLACK_KEYS = new Set([1, 3, 6, 8, 10])

function keyName(key: Key) {
  return (
    <>
      {prettyNote(key.tonic)}{' '}
      <span className="font-normal text-ink-300">{MODES[key.mode].isMinor ? MODES[key.mode].label.toLowerCase() : 'major'}</span>
    </>
  )
}

function signatureText(n: number) {
  if (n === 0) return 'no ♯/♭'
  return `${Math.abs(n)}${n > 0 ? '♯' : '♭'}`
}

export function KeySelector({ keyState, onChange }: { keyState: Key; onChange: (k: Key) => void }) {
  const chroma = Note.chroma(keyState.tonic) ?? 0
  const alternates = spellingsFor(chroma, keyState.mode)
  const altSpelling = alternates.find((s) => s !== keyState.tonic)

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-2">
        <div role="radiogroup" aria-label="Key" className="grid flex-1 grid-cols-6 gap-1 sm:flex sm:flex-none">
          {Array.from({ length: 12 }, (_, pc) => {
            const active = pc === chroma
            const label = active ? keyState.tonic : spellingsFor(pc, keyState.mode)[0]
            return (
              <button
                key={pc}
                role="radio"
                aria-checked={active}
                onClick={() => onChange(normalizeKey({ tonic: spellingsFor(pc, keyState.mode)[0], mode: keyState.mode }))}
                className={cx(
                  'num h-9 rounded-lg text-[15px] font-semibold transition-all duration-150 outline-none focus-visible:ring-2 focus-visible:ring-volt-500 sm:w-11',
                  active
                    ? 'bg-volt-600 text-white shadow-[0_0_0_1px_rgba(111,163,255,0.5),0_6px_20px_-6px_rgba(77,139,255,0.7)]'
                    : BLACK_KEYS.has(pc)
                      ? 'bg-ink-900 text-ink-200 ring-1 ring-ink-700 hover:bg-ink-700 hover:text-ink-50'
                      : 'bg-ink-750 text-ink-100 ring-1 ring-ink-600 hover:bg-ink-600',
                )}
              >
                {prettyNote(label)}
              </button>
            )
          })}
        </div>
        <button
          onClick={() => altSpelling && onChange({ tonic: altSpelling, mode: keyState.mode })}
          disabled={!altSpelling}
          title={altSpelling ? `Respell as ${prettyNote(altSpelling)}` : 'No common enharmonic spelling for this key'}
          aria-label="Switch enharmonic spelling"
          className="flex h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-300 ring-1 ring-ink-700 transition-colors hover:bg-ink-700 hover:text-ink-50 disabled:opacity-30"
        >
          <Repeat2 size={14} />
          <span className="num w-6 text-left">{altSpelling ? prettyNote(altSpelling) : '—'}</span>
        </button>
      </div>
      <Segmented<Mode>
        ariaLabel="Scale"
        value={keyState.mode}
        onChange={(mode) => onChange(normalizeKey({ tonic: keyState.tonic, mode }))}
        options={MODE_ORDER.map((m) => ({ value: m, label: MODES[m].label, title: MODES[m].description }))}
        className="max-w-full flex-wrap self-start"
      />
    </div>
  )
}

export function KeyInfo({
  keyState,
  onChange,
  numbering,
  onNumbering,
  spelling,
}: {
  keyState: Key
  onChange: (k: Key) => void
  numbering: MinorNumbering
  onNumbering: (n: MinorNumbering) => void
  spelling: Spelling
}) {
  const isMinor = MODES[keyState.mode].isMinor
  const relative = relativeKey(keyState)
  const parallel = parallelKey(keyState)
  const notes = scaleNotes(keyState)
  const reference = numberingReference(keyState, numbering)
  const altered = alteredFromSignature(keyState)

  return (
    <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.14em] text-ink-400 uppercase">Key</div>
          <div className="num text-2xl font-bold text-ink-50">{keyName(keyState)}</div>
        </div>
        <span className="num rounded-md bg-ink-800 px-2 py-0.5 text-xs text-ink-300 ring-1 ring-ink-700">
          {signatureText(keySignature(keyState))}
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onChange(relative)}
            className="group flex items-center gap-2 rounded-xl bg-iris-500/10 px-3 py-1.5 text-left ring-1 ring-iris-500/30 transition-colors hover:bg-iris-500/20"
            title="Relative key: same key signature as the natural scale, different tonal center"
          >
            <ArrowLeftRight size={14} className="text-iris-300" />
            <span>
              <span className="block text-[10px] font-semibold tracking-wider text-iris-300/80 uppercase">Relative</span>
              <span className="num block text-sm font-semibold text-ink-50">{keyName(relative)}</span>
            </span>
          </button>
          <button
            onClick={() => onChange({ tonic: parallel.tonic, mode: parallel.mode })}
            className="flex items-center gap-2 rounded-xl bg-ink-800 px-3 py-1.5 text-left ring-1 ring-ink-700 transition-colors hover:bg-ink-700"
            title="Parallel key: same tonic, different notes"
          >
            <span>
              <span className="block text-[10px] font-semibold tracking-wider text-ink-400 uppercase">
                Parallel{parallel.respelled ? ' (respelled)' : ''}
              </span>
              <span className="num block text-sm font-semibold text-ink-100">{keyName(parallel)}</span>
            </span>
          </button>
        </div>
      </div>

      {isMinor && (
        <div className="flex flex-col gap-1 md:items-end">
          <span className="text-[10px] font-semibold tracking-wider text-ink-400 uppercase">Minor numbering</span>
          <Segmented<MinorNumbering>
            size="sm"
            ariaLabel="Minor-key numbering convention"
            value={numbering}
            onChange={onNumbering}
            options={[
              { value: 'tonic', label: '1- = tonic', title: 'Numbers measured from the minor tonic (parallel major reference): 1- 2° ♭3 4- 5- ♭6 ♭7' },
              { value: 'relative', label: '6- = tonic', title: 'Numbers measured from the relative major: 6- 7° 1 2- 3- 4 5' },
            ]}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 md:col-span-2">
        <span className="mr-1 text-[11px] font-semibold tracking-[0.14em] text-ink-400 uppercase">
          {MODES[keyState.mode].label} scale
        </span>
        {notes.map((n) => {
          const isAltered = altered.includes(n)
          return (
            <span
              key={n}
              className={cx(
                'flex items-baseline gap-1 rounded-md px-2 py-0.5 ring-1',
                isAltered ? 'bg-iris-500/10 ring-iris-500/40' : 'bg-ink-800 ring-ink-700',
              )}
              title={isAltered ? 'Raised from the natural minor key signature' : undefined}
            >
              <span className="num text-[15px] font-semibold text-ink-50">{displayNote(n, spelling)}</span>
              <span className="num text-[11px] text-ink-400">{degreeOf(n, reference).text}</span>
            </span>
          )
        })}
        {altered.length > 0 && (
          <span className="ml-1 text-xs text-iris-300">
            raised {altered.map((n) => prettyNote(n)).join(', ')} vs. key signature
          </span>
        )}
      </div>
    </div>
  )
}
