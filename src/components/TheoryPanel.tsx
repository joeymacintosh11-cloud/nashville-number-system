import { BookOpen } from 'lucide-react'
import { Note } from 'tonal'
import {
  type Key,
  type MinorNumbering,
  type Spelling,
  MODES,
  diatonicChords,
  displayNote,
  normalizeKey,
  parallelKey,
  preferredTonic,
  prettyNote,
  relativeKey,
  sameKey,
  scaleNotes,
} from '../theory'
import { NashvilleNumber, Panel, cx } from './ui'

function keyTitle(key: Key) {
  return `${prettyNote(key.tonic)} ${MODES[key.mode].isMinor ? MODES[key.mode].label.toLowerCase() : 'major'}`
}

function ScaleRow({
  label,
  hint,
  keyState,
  current,
  spelling,
  onSelect,
}: {
  label: string
  hint: string
  keyState: Key
  current: string[]
  spelling: Spelling
  onSelect: () => void
}) {
  const notes = scaleNotes(keyState)
  const currentChromas = new Set(current.map((n) => Note.chroma(n)))
  return (
    <tr className="border-t border-ink-700/60">
      <th scope="row" className="py-2 pr-3 text-left align-middle font-normal">
        <button onClick={onSelect} className="text-left hover:text-volt-300">
          <span className="block text-[10px] font-semibold tracking-wider text-ink-500 uppercase">{label}</span>
          <span className="num block text-sm font-semibold whitespace-nowrap text-ink-100">{keyTitle(keyState)}</span>
        </button>
        <span className="hidden text-[11px] text-ink-500 xl:block">{hint}</span>
      </th>
      {notes.map((n, i) => {
        const shared = currentChromas.has(Note.chroma(n))
        return (
          <td key={i} className="px-1 py-2 text-center">
            <span
              className={cx(
                'num inline-block min-w-[2.2rem] rounded-md px-1.5 py-0.5 text-[15px] font-semibold',
                shared ? 'text-ink-100' : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30',
              )}
              title={shared ? undefined : 'Not in the current scale'}
            >
              {displayNote(n, spelling)}
            </span>
          </td>
        )
      })}
    </tr>
  )
}

export function TheoryPanel({
  keyState,
  numbering,
  spelling,
  onKey,
}: {
  keyState: Key
  numbering: MinorNumbering
  spelling: Spelling
  onKey: (k: Key) => void
}) {
  const current = scaleNotes(keyState)
  const relative = relativeKey(keyState)
  const parallel = parallelKey(keyState)
  const isMinor = MODES[keyState.mode].isMinor
  const chartKeys = Array.from({ length: 12 }, (_, pc) => ({ tonic: preferredTonic(pc, keyState.mode), mode: keyState.mode }))
  const header = diatonicChords(keyState, { numbering })

  return (
    <Panel title="Theory reference" icon={<BookOpen size={13} />}>
      <div className="grid gap-6 p-4 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          {/* Scale comparison */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className="pb-1 text-left text-[10px] font-semibold tracking-wider text-ink-500 uppercase">Scale</th>
                  {current.map((_, i) => (
                    <th key={i} className="num pb-1 text-center text-[11px] font-semibold text-ink-400">
                      {i + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <ScaleRow label="Current" hint="" keyState={keyState} current={current} spelling={spelling} onSelect={() => undefined} />
                <ScaleRow
                  label="Relative"
                  hint={keyState.mode === 'harmonicMinor' || keyState.mode === 'melodicMinor' ? 'Same signature, new home' : 'Same notes, new home'}
                  keyState={relative}
                  current={current}
                  spelling={spelling}
                  onSelect={() => onKey(relative)}
                />
                <ScaleRow
                  label="Parallel"
                  hint="Same home, new notes"
                  keyState={{ tonic: parallel.tonic, mode: parallel.mode }}
                  current={current}
                  spelling={spelling}
                  onSelect={() => onKey({ tonic: parallel.tonic, mode: parallel.mode })}
                />
              </tbody>
            </table>
            <p className="mt-2 text-xs text-ink-400">
              Columns are scale positions from each row’s tonic.{' '}
              <span className="text-ink-200">Relative</span> keys share a key signature but have different tonal centers
              {' '}({keyTitle(isMinor ? { tonic: keyState.tonic, mode: 'naturalMinor' } : keyState)} ↔ {keyTitle(relative)}).
              {' '}<span className="text-ink-200">Parallel</span> keys share a tonic but not their notes.
              {' '}<span className="text-amber-300">Highlighted</span> notes are not in the current scale.
            </p>
          </div>

          {/* Conventions */}
          <div className="rounded-xl bg-ink-900/60 p-3 text-[13px] leading-relaxed text-ink-300 ring-1 ring-ink-700">
            <h3 className="mb-1 text-[11px] font-semibold tracking-[0.14em] text-ink-400 uppercase">Numbering convention</h3>
            <p>
              Every number is measured against a <span className="text-ink-100">major scale</span>. In major keys that is the key itself.
              {isMinor ? (
                numbering === 'tonic' ? (
                  <> In minor keys (current setting) the reference is the <span className="text-ink-100">parallel major</span>, so the
                    tonic is <span className="num text-ink-100">1-</span> and lowered degrees get a flat. For natural minor:
                    {' '}<span className="num text-ink-100">1- 2° ♭3 4- 5- ♭6 ♭7</span>. Switch to <em>6- = tonic</em> to number from the relative major instead.</>
                ) : (
                  <> Currently numbering from the <span className="text-ink-100">relative major</span> ({keyTitle(relative)}), so the minor
                    tonic is <span className="num text-ink-100">6-</span>. Altered notes from harmonic/melodic minor show as sharps (e.g. <span className="num">♯5</span>).</>
                )
              ) : (
                <> For minor keys you can choose between tonic-based (<span className="num">1-</span>) and relative-major (<span className="num">6-</span>) numbering.</>
              )}
              {' '}Roman numerals are always measured from the tonic.
            </p>
          </div>

          {/* Legend */}
          <div>
            <h3 className="mb-1.5 text-[11px] font-semibold tracking-[0.14em] text-ink-400 uppercase">Chart symbols</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[13px] sm:grid-cols-3">
              {[
                ['1', 'major'],
                ['2-', 'minor'],
                ['7°', 'diminished'],
                ['3+', 'augmented'],
                ['7ø7', 'half-diminished 7th'],
                ['5⁷', 'dominant 7th'],
                ['1Δ7', 'major 7th'],
                ['2-7', 'minor 7th'],
                ['5sus', 'sus4'],
                ['1/3', '1 chord, 3 in bass'],
                ['♭7', 'lowered degree'],
                ['|', 'bar line / next chord'],
              ].map(([sym, desc]) => (
                <div key={sym} className="flex items-baseline gap-2">
                  <dt className="num w-10 shrink-0 font-bold text-ink-50">{sym}</dt>
                  <dd className="text-ink-400">{desc}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* Chords in every key */}
        <div className="min-w-0">
          <h3 className="mb-1.5 text-[11px] font-semibold tracking-[0.14em] text-ink-400 uppercase">
            Chords in every {isMinor ? MODES[keyState.mode].label.toLowerCase() : 'major'} key
          </h3>
          <div className="overflow-x-auto rounded-xl ring-1 ring-ink-700">
            <table className="w-full border-collapse text-[13px]">
              <thead className="bg-ink-800">
                <tr>
                  <th className="px-2 py-1.5 text-left text-[10px] font-semibold tracking-wider text-ink-500 uppercase">Key</th>
                  {header.map((c) => (
                    <th key={c.step} className="px-1 py-1 text-center">
                      <NashvilleNumber n={c.nashville} className="text-base text-ink-100" />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {chartKeys.map((k) => {
                  const active = Note.chroma(k.tonic) === Note.chroma(keyState.tonic)
                  const shown = active ? keyState : k
                  const chords = diatonicChords(shown)
                  return (
                    <tr
                      key={k.tonic}
                      onClick={() => !sameKey(shown, keyState) && onKey(normalizeKey(shown))}
                      className={cx(
                        'cursor-pointer border-t border-ink-700/60 transition-colors',
                        active ? 'bg-volt-500/12 text-ink-50' : 'text-ink-300 hover:bg-ink-750',
                      )}
                    >
                      <th scope="row" className={cx('num px-2 py-1 text-left font-semibold', active ? 'text-volt-300' : 'text-ink-200')}>
                        {prettyNote(shown.tonic)}
                      </th>
                      {chords.map((c) => (
                        <td key={c.step} className="num px-1 py-1 text-center whitespace-nowrap">
                          {c.display.symbol}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-1.5 text-[11px] text-ink-500">Click a row to switch key. Triads shown; enharmonic alternates available from the key selector.</p>
        </div>
      </div>
    </Panel>
  )
}
