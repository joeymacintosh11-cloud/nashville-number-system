import { Plus } from 'lucide-react'
import type { ChordInfo } from '../theory'
import { NashvilleNumber, cx } from './ui'

const GROUP_DOT: Record<ChordInfo['functionGroup'], string> = {
  Tonic: 'bg-volt-400',
  Predominant: 'bg-iris-400',
  Dominant: 'bg-amber-400',
}

export function ChordCards({
  chords,
  selectedStep,
  onSelect,
  onAdd,
}: {
  chords: ChordInfo[]
  selectedStep: number | null
  onSelect: (step: number) => void
  onAdd: (step: number) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-4 min-[680px]:grid-cols-7 min-[680px]:gap-1.5 lg:gap-2.5">
      {chords.map((c) => {
        const selected = c.step === selectedStep
        return (
          <div
            key={c.step}
            role="button"
            tabIndex={0}
            aria-pressed={selected}
            aria-label={`${c.nashville.text}, ${c.fullName}, ${c.roman}`}
            onClick={() => onSelect(c.step)}
            onDoubleClick={() => onAdd(c.step)}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault()
                e.stopPropagation()
                if (e.key === 'Enter' && selected) onAdd(c.step)
                else onSelect(c.step)
              }
            }}
            className={cx(
              'group relative flex min-h-[150px] cursor-pointer flex-col rounded-2xl px-2 pt-2.5 pb-3 lg:min-h-[168px] lg:px-3 lg:pt-3 outline-none select-none',
              'transition-all duration-200 ease-out focus-visible:ring-2 focus-visible:ring-volt-500',
              selected
                ? 'bg-gradient-to-b from-ink-700 to-ink-800 shadow-[0_0_0_1.5px_rgba(111,163,255,0.85),0_12px_32px_-12px_rgba(77,139,255,0.55)]'
                : 'bg-ink-800 ring-1 ring-ink-700 hover:-translate-y-0.5 hover:bg-ink-750 hover:ring-ink-500',
            )}
          >
            <div className="flex items-center justify-between">
              <span className="num text-[13px] font-semibold text-ink-300">{c.roman}</span>
              <span className="flex items-center gap-1.5">
                <span className={cx('h-1.5 w-1.5 rounded-full', GROUP_DOT[c.functionGroup])} title={`${c.functionGroup} function`} />
                <span className="num hidden text-[10px] text-ink-500 lg:inline">{c.step + 1}</span>
              </span>
            </div>

            <div className="flex flex-1 items-center justify-center py-2">
              <NashvilleNumber
                n={c.nashville}
                className={cx('text-[56px] transition-colors min-[680px]:text-[40px] lg:text-[52px] xl:text-[60px]', selected ? 'text-white' : 'text-ink-100')}
              />
            </div>

            <div className="text-center">
              <div className="num truncate text-lg font-semibold text-ink-50 min-[680px]:text-[15px] lg:text-lg">{c.display.symbol}</div>
              <div className="truncate text-[11px] text-ink-400 capitalize">{c.quality.name}</div>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation()
                onAdd(c.step)
              }}
              title="Add to progression"
              aria-label={`Add ${c.symbol} to progression`}
              className={cx(
                'absolute right-2 bottom-2 rounded-md p-1 text-ink-300 transition-all hover:bg-volt-600 hover:text-white',
                'opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-visible:opacity-100',
                selected && 'lg:opacity-100',
              )}
            >
              <Plus size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
