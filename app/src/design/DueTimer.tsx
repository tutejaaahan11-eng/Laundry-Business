import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import { Chip } from './ui'
import { hoursUntil } from '@/lib/format'

export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(t)
  }, [everyMs])
  return now
}

export function dueTone(ts: string | null, now = Date.now()): 'success' | 'warning' | 'danger' | 'neutral' {
  if (!ts) return 'neutral'
  const h = hoursUntil(ts, now)
  return h < 0 ? 'danger' : h <= 6 ? 'warning' : 'success'
}

export function humanHours(h: number): string {
  const a = Math.abs(h)
  if (a < 1) return `${Math.max(1, Math.round(a * 60))} min`
  if (a < 48) return `${Math.round(a)} h`
  return `${Math.round(a / 24)} days`
}

/** Green when there is time, amber under 6 hours, red once late. Colour is never the only signal. */
export function DueTimer({ due, className }: { due: string | null; className?: string }) {
  const now = useNow()
  if (!due) return null
  const h = hoursUntil(due, now)
  const tone = dueTone(due, now)
  return (
    <Chip tone={tone} dot={false} className={className}>
      <Clock className="size-3.5" aria-hidden />
      {h < 0 ? `Late by ${humanHours(h)}` : `Due in ${humanHours(h)}`}
    </Chip>
  )
}
