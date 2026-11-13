import type { VoicedNote } from '../theory'
import { cx } from './ui'

const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11]
const WHITE_NAMES = ['C', 'D', 'E', 'F', 'G', 'A', 'B']

/** Compact piano showing a voiced chord. Bass note in violet, upper notes in blue. */
export function Piano({ voiced, labels }: { voiced: VoicedNote[]; labels: string[] }) {
  if (voiced.length === 0) return null
  const lo = Math.min(...voiced.map((v) => v.midi))
  const hi = Math.max(...voiced.map((v) => v.midi))
  const start = Math.floor(lo / 12) * 12
  const end = Math.max(start + 24, Math.ceil((hi + 1) / 12) * 12) // exclusive
  const bassMidi = voiced[0].midi
  const labelFor = new Map(voiced.map((v, i) => [v.midi, labels[i]]))

  const whites: number[] = []
  for (let m = start; m < end; m++) if (WHITE_PCS.includes(m % 12)) whites.push(m)
  const W = 22
  const H = 92
  const width = whites.length * W

  const blacks: { midi: number; x: number }[] = []
  whites.forEach((m, i) => {
    const pc = m % 12
    if (pc !== 4 && pc !== 11 && m + 1 < end) blacks.push({ midi: m + 1, x: (i + 1) * W - 7 })
  })

  const fill = (m: number) => (m === bassMidi ? 'fill-iris-500' : labelFor.has(m) ? 'fill-volt-500' : '')

  return (
    <svg viewBox={`0 0 ${width} ${H}`} className="h-auto w-full max-w-[460px]" role="img" aria-label={`Piano: ${labels.join(' ')}`}>
      {whites.map((m, i) => {
        const on = labelFor.has(m)
        return (
          <g key={m}>
            <rect
              data-midi={on ? m : undefined}
              x={i * W + 0.5}
              y={0.5}
              width={W - 1}
              height={H - 1}
              rx={3}
              className={cx(on ? fill(m) : 'fill-ink-100', 'stroke-ink-900')}
            />
            {on && (
              <text x={i * W + W / 2} y={H - 10} textAnchor="middle" className="fill-white text-[9px] font-bold">
                {labelFor.get(m)}
              </text>
            )}
            {m % 12 === 0 && !on && (
              <text x={i * W + W / 2} y={H - 8} textAnchor="middle" className="fill-ink-400 text-[8px]">
                {WHITE_NAMES[0]}{Math.floor(m / 12)}
              </text>
            )}
          </g>
        )
      })}
      {blacks.map(({ midi, x }) => {
        const on = labelFor.has(midi)
        return (
          <g key={midi}>
            <rect data-midi={on ? midi : undefined} x={x} y={0} width={14} height={H * 0.6} rx={2} className={cx(on ? fill(midi) : 'fill-ink-900', 'stroke-ink-950')} />
            {on && (
              <text x={x + 7} y={H * 0.6 - 6} textAnchor="middle" className="fill-white text-[7px] font-bold">
                {labelFor.get(midi)}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
