import { type ReactNode, useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { TOAST_EVENT, copyText } from '../lib/clipboard'
import type { ChordInfo } from '../theory'

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}

export interface SegmentOption<T> {
  value: T
  label: ReactNode
  title?: string
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  size = 'md',
  className,
  ariaLabel,
}: {
  value: T
  options: SegmentOption<T>[]
  onChange: (v: T) => void
  size?: 'sm' | 'md'
  className?: string
  ariaLabel?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cx('inline-flex rounded-lg bg-ink-900 p-0.5 ring-1 ring-ink-700', className)}
    >
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cx(
              'rounded-md font-medium whitespace-nowrap transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-volt-500',
              size === 'sm' ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-[13px]',
              active
                ? 'bg-ink-600 text-ink-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                : 'text-ink-300 hover:text-ink-100',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Panel({
  title,
  icon,
  actions,
  children,
  className,
}: {
  title?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cx('rounded-2xl bg-ink-850/80 ring-1 ring-ink-700/80 backdrop-blur-sm', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-700/70 px-4 py-2.5">
          <h2 className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-ink-300 uppercase">
            {icon}
            {title}
          </h2>
          {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

export function Button({
  children,
  onClick,
  variant = 'ghost',
  title,
  disabled,
  className,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'ghost' | 'solid' | 'accent' | 'danger'
  title?: string
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      disabled={disabled}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-volt-500 disabled:pointer-events-none disabled:opacity-35',
        variant === 'ghost' && 'text-ink-200 hover:bg-ink-700 hover:text-ink-50',
        variant === 'solid' && 'bg-ink-700 text-ink-100 ring-1 ring-ink-600 hover:bg-ink-600',
        variant === 'accent' && 'bg-volt-600 text-white hover:bg-volt-500',
        variant === 'danger' && 'text-ink-300 hover:bg-rose-500/15 hover:text-rose-300',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Copy button that flips to a check mark briefly. */
export function CopyButton({
  text,
  label,
  toastLabel,
  className,
  variant = 'ghost',
}: {
  text: string
  label?: ReactNode
  toastLabel?: string
  className?: string
  variant?: 'ghost' | 'solid'
}) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 1200)
    return () => clearTimeout(t)
  }, [done])
  return (
    <Button
      variant={variant}
      title={typeof label === 'string' ? label : 'Copy'}
      className={className}
      onClick={() => {
        void copyText(text, toastLabel)
        setDone(true)
      }}
    >
      {done ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
      {label && <span>{label}</span>}
    </Button>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-ink-600 bg-ink-800 px-1 py-px font-mono text-[10px] leading-none text-ink-300">
      {children}
    </kbd>
  )
}

/** Nashville number with accidental, quality mark, superscript extension and slash bass. */
export function NashvilleNumber({
  n,
  className,
}: {
  n: ChordInfo['nashville']
  className?: string
}) {
  const acc = n.number.replace(/[0-9]/g, '')
  const num = n.number.replace(/[^0-9]/g, '')
  return (
    <span className={cx('num inline-flex items-start leading-none font-extrabold tracking-tight', className)}>
      {acc && <span className="mt-[0.08em] mr-[0.02em] text-[0.55em] font-bold text-ink-200">{acc}</span>}
      <span>{num}</span>
      {n.mark && (
        <span className={cx('font-bold', n.mark === '-' ? 'ml-[0.02em] text-[0.9em]' : 'mt-[0.02em] text-[0.6em]')}>
          {n.mark === '-' ? '–' : n.mark}
        </span>
      )}
      {n.ext && <span className="mt-[0.04em] ml-[0.04em] text-[0.38em] font-bold text-volt-300">{n.ext}</span>}
      {n.slash && (
        <span className="ml-[0.06em] self-end text-[0.5em] font-bold text-iris-300">/{n.slash}</span>
      )}
    </span>
  )
}

export function Toaster() {
  const [msg, setMsg] = useState<{ text: string; id: number } | null>(null)
  useEffect(() => {
    const onToast = (e: Event) => setMsg({ text: (e as CustomEvent<string>).detail, id: Date.now() })
    window.addEventListener(TOAST_EVENT, onToast)
    return () => window.removeEventListener(TOAST_EVENT, onToast)
  }, [])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 1800)
    return () => clearTimeout(t)
  }, [msg])
  if (!msg) return null
  return (
    <div
      key={msg.id}
      role="status"
      className="animate-toast fixed bottom-5 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 truncate rounded-xl bg-ink-700 px-4 py-2 text-sm text-ink-50 shadow-2xl ring-1 ring-ink-500"
    >
      {msg.text}
    </div>
  )
}
