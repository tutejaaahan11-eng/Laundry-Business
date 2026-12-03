import { format, isToday, isTomorrow, formatDistanceToNowStrict } from 'date-fns'

const IST = 'Asia/Kolkata'

export const inr = (n: number | null | undefined): string =>
  n == null ? '-' : '\u20B9' + Math.round(n).toLocaleString('en-IN')

/** Date parts as seen in India, whatever the device time zone is. */
function istParts(d: Date) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const o: Record<string, string> = {}
  for (const p of f.formatToParts(d)) o[p.type] = p.value
  return o
}

/** YYYY-MM-DD for today in India. */
export function istToday(now = new Date()): string {
  const p = istParts(now)
  return `${p.year}-${p.month}-${p.day}`
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + days))
  return dt.toISOString().slice(0, 10)
}

/** The instant a slot starts (IST is a fixed +05:30 offset, no DST). */
export function slotStart(dateIso: string, startTime: string): Date {
  const t = startTime.length === 5 ? startTime + ':00' : startTime
  return new Date(`${dateIso}T${t}+05:30`)
}

export function isSlotOpen(dateIso: string, startTime: string, cutoffMinutes: number, now = new Date()): boolean {
  return slotStart(dateIso, startTime).getTime() - now.getTime() >= cutoffMinutes * 60_000
}

const localDate = (iso: string) => new Date(iso + 'T00:00:00')

export function friendlyDate(iso: string): string {
  const d = localDate(iso)
  if (isToday(d)) return 'Today'
  if (isTomorrow(d)) return 'Tomorrow'
  return format(d, 'EEE, d MMM')
}

export function shortDate(iso: string): string {
  return format(localDate(iso), 'd MMM')
}

export function dateTime(ts: string | null | undefined): string {
  if (!ts) return '-'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(ts))
}

export function timeOnly(ts: string | null | undefined): string {
  if (!ts) return '-'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(ts))
}

export function dayTime(ts: string | null | undefined): string {
  if (!ts) return '-'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true,
  }).format(new Date(ts))
}

export function ago(ts: string): string {
  return formatDistanceToNowStrict(new Date(ts), { addSuffix: true })
}

/** "5:30 PM" from "17:30:00". */
export function clock(t: string): string {
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  const hh = h % 12 === 0 ? 12 : h % 12
  return m ? `${hh}:${String(m).padStart(2, '0')} ${ap}` : `${hh} ${ap}`
}

export const slotRange = (s: { start_time: string; end_time: string }) =>
  `${clock(s.start_time)} \u2013 ${clock(s.end_time)}`

export const firstName = (n: string | null | undefined) => (n ?? '').trim().split(/\s+/)[0] || 'there'

/** Hours until a timestamp (negative when past). */
export function hoursUntil(ts: string, now = Date.now()): number {
  return (new Date(ts).getTime() - now) / 3_600_000
}

export function plural(n: number, one: string, many = one + 's') {
  return `${n} ${n === 1 ? one : many}`
}
