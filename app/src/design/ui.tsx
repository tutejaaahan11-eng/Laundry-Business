import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import clsx from 'clsx'
import {
  AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronRight, Info, Loader2, Minus, Plus, Star, X,
} from 'lucide-react'
import type { Tone } from '@/lib/status'

export const cn = clsx

// ------------------------------------------------------------------ brand

export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={className} aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#0A2A4D" />
      <path d="M256 92c0-26 40-26 40 4 0 22-26 28-40 44" fill="none" stroke="#fff" strokeWidth="22" strokeLinecap="round" />
      <path d="M330 190c-20-34-124-46-124 18 0 62 112 36 112 112 0 68-122 74-146 24" fill="none" stroke="#fff" strokeWidth="40" strokeLinecap="round" />
      <circle cx="150" cy="392" r="16" fill="#1E88E5" />
      <circle cx="196" cy="420" r="10" fill="#1E88E5" />
      <path d="M168 438c70 26 154 8 194-44" fill="none" stroke="#1E88E5" strokeWidth="22" strokeLinecap="round" />
    </svg>
  )
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-bold tracking-tight text-ink', className)}>
      <LogoMark size={28} />
      <span className="text-xl">Spinly</span>
    </span>
  )
}

// ------------------------------------------------------------------ button

type Variant = 'primary' | 'brand' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  block?: boolean
  icon?: ReactNode
}

const BTN_VARIANT: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-ink-soft active:bg-ink-soft disabled:bg-ink/40',
  brand: 'bg-brand text-white hover:bg-brand-strong active:bg-brand-strong disabled:bg-brand/40',
  secondary: 'bg-surface text-ink border border-line hover:bg-sky active:bg-sky disabled:text-faint',
  ghost: 'bg-transparent text-brand hover:bg-sky active:bg-sky disabled:text-faint',
  danger: 'bg-danger text-white hover:opacity-90 active:opacity-90 disabled:opacity-40',
}
const BTN_SIZE: Record<Size, string> = {
  sm: 'h-10 px-4 text-sm rounded-xl',
  md: 'h-12 px-5 text-base rounded-control',
  lg: 'h-14 px-6 text-lg rounded-2xl',
}

export function Button({
  variant = 'primary', size = 'md', loading, block, icon, className, children, disabled, type = 'button', ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex select-none items-center justify-center gap-2 font-semibold transition-colors duration-150 disabled:cursor-not-allowed',
        BTN_VARIANT[variant], BTN_SIZE[size], block && 'w-full', className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
}

export function IconButton({
  label, className, children, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        'inline-flex size-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-sky active:bg-sky',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

// ------------------------------------------------------------------ surfaces

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  const base = 'rounded-card border border-line bg-surface shadow-card'
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(base, 'block w-full text-left transition-transform active:scale-[0.99]', className)}
      >
        {children}
      </button>
    )
  }
  return <div className={cn(base, className)}>{children}</div>
}

export function Section({ title, action, children, className }: {
  title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section className={cn('space-y-3', className)}>
      {(title || action) && (
        <div className="flex items-center justify-between">
          {title && <h2 className="text-lg font-bold text-ink">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Divider() {
  return <hr className="border-0 border-t border-line" />
}

export function Row({ label, value, strong, className }: {
  label: ReactNode; value: ReactNode; strong?: boolean; className?: string
}) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4 py-1.5', className)}>
      <span className={cn('text-sm', strong ? 'font-semibold text-ink' : 'text-muted')}>{label}</span>
      <span className={cn('text-right', strong ? 'text-lg font-bold text-ink' : 'text-sm font-medium text-ink')}>{value}</span>
    </div>
  )
}

export function ListRow({ icon, title, subtitle, right, onClick }: {
  icon?: ReactNode; title: ReactNode; subtitle?: ReactNode; right?: ReactNode; onClick?: () => void
}) {
  const inner = (
    <div className="flex min-h-14 items-center gap-3 px-4 py-3">
      {icon && <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky text-brand">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold text-ink">{title}</span>
        {subtitle && <span className="block truncate text-sm text-muted">{subtitle}</span>}
      </span>
      {right ?? (onClick ? <ChevronRight className="size-5 text-faint" aria-hidden /> : null)}
    </div>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className="block w-full text-left transition-colors hover:bg-sky/50 active:bg-sky">
      {inner}
    </button>
  ) : inner
}

// ------------------------------------------------------------------ chips

const TONE: Record<Tone, string> = {
  neutral: 'bg-sky text-ink-soft',
  brand: 'bg-sky text-brand-strong',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
}
const TONE_DOT: Record<Tone, string> = {
  neutral: 'bg-faint', brand: 'bg-brand', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger',
}

export function Chip({ tone = 'neutral', children, dot = true, className }: {
  tone?: Tone; children: ReactNode; dot?: boolean; className?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold', TONE[tone], className)}>
      {dot && <span className={cn('size-1.5 rounded-full', TONE_DOT[tone])} aria-hidden />}
      {children}
    </span>
  )
}

// ------------------------------------------------------------------ forms

interface FieldProps {
  label: string
  hint?: string
  error?: string | null
  children: (id: string, describedBy: string | undefined) => ReactNode
}

export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId()
  const hintId = hint || error ? id + '-d' : undefined
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-ink">{label}</label>
      {children(id, hintId)}
      {error ? (
        <p id={hintId} role="alert" className="text-sm text-danger">{error}</p>
      ) : hint ? (
        <p id={hintId} className="text-sm text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

const CONTROL =
  'block h-12 w-full rounded-control border border-line bg-surface px-4 text-ink placeholder:text-faint transition-colors focus:border-brand disabled:bg-page disabled:text-faint'

export function Input({ className, invalid, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={cn(CONTROL, invalid && 'border-danger', className)} {...rest} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(CONTROL, 'appearance-none bg-[length:20px] bg-[right_14px_center] bg-no-repeat pr-11', className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235b6b7f' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
      }}
      {...rest}>
      {children}
    </select>
  )
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(CONTROL, 'h-auto min-h-24 resize-none py-3', className)} {...rest} />
}

export function Switch({ checked, onChange, label, description }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; description?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-4 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{label}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </span>
      <span className={cn('relative h-8 w-14 shrink-0 rounded-full transition-colors', checked ? 'bg-brand' : 'bg-line')}>
        <span className={cn('absolute left-1 top-1 size-6 rounded-full bg-white shadow transition-transform', checked && 'translate-x-6')} />
      </span>
    </button>
  )
}

export function QtyStepper({ value, onChange, min = 0, max = 99, label, size = 'md' }: {
  value: number; onChange: (n: number) => void; min?: number; max?: number; label: string; size?: 'md' | 'lg'
}) {
  const dim = size === 'lg' ? 'size-14' : 'size-11'
  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className={cn(dim, 'flex items-center justify-center rounded-full border border-line bg-surface text-ink transition-colors active:bg-sky disabled:text-faint/60')}>
        <Minus className="size-5" aria-hidden />
      </button>
      <span className={cn('text-center font-bold tabular-nums', size === 'lg' ? 'w-12 text-xl' : 'w-9 text-lg')} aria-live="polite">{value}</span>
      <button type="button" aria-label={`Increase ${label}`} disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className={cn(dim, 'flex items-center justify-center rounded-full bg-ink text-white transition-colors active:bg-ink-soft disabled:bg-ink/30')}>
        <Plus className="size-5" aria-hidden />
      </button>
    </div>
  )
}

export function StarInput({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onClick={() => onChange(n)} className="flex size-11 items-center justify-center rounded-full">
          <Star className={cn('size-8 transition-colors', n <= value ? 'fill-amber-400 text-amber-400' : 'text-line')} aria-hidden />
        </button>
      ))}
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]
}) {
  return (
    <div role="tablist" className="grid auto-cols-fr grid-flow-col gap-1 rounded-control bg-sky p-1">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={cn('h-10 rounded-[10px] px-3 text-sm font-semibold transition-colors',
            value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-muted')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ progress and timeline

export function StepDots({ step, total, labels }: { step: number; total: number; labels?: string[] }) {
  return (
    <div aria-label={`Step ${step + 1} of ${total}`}>
      <div className="flex gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors', i <= step ? 'bg-brand' : 'bg-line')} />
        ))}
      </div>
      {labels && <p className="mt-2 text-sm font-semibold text-muted">Step {step + 1} of {total} · {labels[step]}</p>}
    </div>
  )
}

export interface TimelineStep {
  label: string
  time?: string | null
  note?: string | null
  state: 'done' | 'current' | 'todo'
}

export function Timeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <ol className="relative">
      {steps.map((s, i) => (
        <li key={i} className="relative flex gap-4 pb-6 last:pb-0">
          {i < steps.length - 1 && (
            <span aria-hidden className={cn('absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5', s.state === 'done' ? 'bg-brand' : 'bg-line')} />
          )}
          <span aria-hidden className={cn('z-10 mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border-2',
            s.state === 'done' && 'border-brand bg-brand text-white',
            s.state === 'current' && 'border-brand bg-surface',
            s.state === 'todo' && 'border-line bg-surface')}>
            {s.state === 'done' ? <Check className="size-4" strokeWidth={3} /> : s.state === 'current' ? <span className="size-2.5 animate-pulse rounded-full bg-brand" /> : null}
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className={cn('font-semibold leading-snug', s.state === 'todo' ? 'text-faint' : 'text-ink')}>
              {s.label}
              <span className="sr-only">{s.state === 'done' ? ' (done)' : s.state === 'current' ? ' (in progress)' : ' (upcoming)'}</span>
            </p>
            {s.time && <p className="text-sm text-muted">{s.time}</p>}
            {s.note && <p className="mt-0.5 text-sm text-muted">{s.note}</p>}
          </div>
        </li>
      ))}
    </ol>
  )
}

// ------------------------------------------------------------------ feedback

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-shimmer rounded-xl bg-line/70', className)} />
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-24 w-full rounded-card" />)}
    </div>
  )
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {icon && <div className="mb-4 flex size-16 items-center justify-center rounded-full bg-sky text-brand">{icon}</div>}
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      {text && <p className="mt-1 max-w-xs text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Banner({ tone = 'neutral', icon, children, action }: {
  tone?: Tone; icon?: ReactNode; children: ReactNode; action?: ReactNode
}) {
  const Icon = tone === 'danger' || tone === 'warning' ? AlertTriangle : tone === 'success' ? CheckCircle2 : Info
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-card p-4 text-sm', TONE[tone])}>
      <span className="mt-0.5 shrink-0">{icon ?? <Icon className="size-5" aria-hidden />}</span>
      <div className="min-w-0 flex-1 font-medium leading-snug">{children}</div>
      {action}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <EmptyState
      icon={<AlertTriangle className="size-7" aria-hidden />}
      title="Could not load this"
      text={message}
      action={onRetry && <Button variant="secondary" onClick={onRetry}>Try again</Button>}
    />
  )
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-6 animate-spin text-brand', className)} aria-label="Loading" />
}

export function FullScreenLoader() {
  return (
    <div className="grid min-h-dvh place-items-center bg-page">
      <div className="flex flex-col items-center gap-4">
        <LogoMark size={56} className="animate-pulse" />
        <Spinner />
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ toast

interface ToastItem { id: number; message: string; tone: Tone }
const ToastCtx = createContext<(message: string, tone?: Tone) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const seq = useRef(0)

  const show = useCallback((message: string, tone: Tone = 'neutral') => {
    const id = ++seq.current
    setItems((x) => [...x.slice(-2), { id, message, tone }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), tone === 'danger' ? 6000 : 3500)
  }, [])

  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex flex-col items-center gap-2 p-4 safe-top" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} role={t.tone === 'danger' ? 'alert' : 'status'}
            className={cn('pointer-events-auto flex max-w-md animate-rise items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-pop',
              t.tone === 'danger' ? 'bg-danger' : t.tone === 'success' ? 'bg-success' : 'bg-ink')}>
            {t.tone === 'success' && <CheckCircle2 className="size-5 shrink-0" aria-hidden />}
            {t.tone === 'danger' && <AlertTriangle className="size-5 shrink-0" aria-hidden />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)

// ------------------------------------------------------------------ overlays

export function Sheet({ open, onClose, title, children }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close" className="absolute inset-0 animate-fade bg-ink/50" onClick={onClose} />
      <div className="relative z-10 flex max-h-[88dvh] w-full max-w-lg animate-rise flex-col rounded-t-3xl bg-surface shadow-pop sm:rounded-3xl">
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <IconButton label="Close" onClick={onClose}><X className="size-5" aria-hidden /></IconButton>
        </div>
        <div className="overflow-y-auto px-5 pb-6 safe-bottom">{children}</div>
      </div>
    </div>
  )
}

export function ConfirmSheet({ open, title, text, confirmLabel, danger, loading, onConfirm, onClose }: {
  open: boolean; title: string; text: string; confirmLabel: string; danger?: boolean; loading?: boolean
  onConfirm: () => void; onClose: () => void
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="mb-5 text-muted">{text}</p>
      <div className="grid gap-3">
        <Button variant={danger ? 'danger' : 'primary'} size="lg" loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        <Button variant="ghost" size="lg" onClick={onClose}>Not now</Button>
      </div>
    </Sheet>
  )
}

// ------------------------------------------------------------------ layout helpers

/** Sticky action bar pinned above the bottom tab bar or the screen edge. */
export function BottomBar({ children, summary, raised }: { children: ReactNode; summary?: ReactNode; raised?: boolean }) {
  return (
    <div className={cn('fixed inset-x-0 z-30 border-t border-line bg-surface/95 backdrop-blur', raised ? 'bottom-[calc(4rem+env(safe-area-inset-bottom))]' : 'bottom-0 safe-bottom')}>
      <div className="mx-auto flex w-full max-w-md items-center gap-4 px-4 py-3">
        {summary && <div className="min-w-0 flex-1">{summary}</div>}
        <div className={summary ? 'shrink-0' : 'w-full'}>{children}</div>
      </div>
    </div>
  )
}

export function PageHeader({ title, subtitle, onBack, right }: {
  title: string; subtitle?: string; onBack?: () => void; right?: ReactNode
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur safe-top">
      <div className="mx-auto flex h-14 w-full max-w-md items-center gap-1 px-2">
        {onBack ? (
          <IconButton label="Back" onClick={onBack}><ArrowLeft className="size-5" aria-hidden /></IconButton>
        ) : <span className="w-2" />}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold leading-tight">{title}</h1>
          {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
        </div>
        {right}
      </div>
    </header>
  )
}
