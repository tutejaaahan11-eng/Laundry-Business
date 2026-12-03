import type { ReactNode } from 'react'
import { Chip } from '@/design/ui'
import type { OrderDetail } from '@/lib/types'
import { isLate } from './queries'

export function AdminTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight md:text-[28px]">{title}</h1>
        {subtitle && <p className="text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  )
}

export function Flags({ o }: { o: OrderDetail }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {isLate(o) && <Chip tone="danger" dot={false}>Late</Chip>}
      {o.count_mismatch && <Chip tone="warning" dot={false}>Mismatch</Chip>}
      {o.has_open_issue && <Chip tone="warning" dot={false}>Issue</Chip>}
    </span>
  )
}

export function Table({ head, children, empty }: { head: string[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-surface shadow-card">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="border-b border-line bg-sky/60 text-xs font-semibold uppercase tracking-wide text-muted">
          <tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-4 py-3">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
      {empty}
    </div>
  )
}

export const Td = ({ children, className }: { children?: ReactNode; className?: string }) =>
  <td className={'px-4 py-3 align-middle ' + (className ?? '')}>{children}</td>

export function Stat({ label, value, tone, onClick }: { label: string; value: ReactNode; tone?: 'danger' | 'warning' | 'success'; onClick?: () => void }) {
  const color = tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : tone === 'success' ? 'text-success' : 'text-ink'
  const inner = (
    <>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className={'mt-1 text-3xl font-bold tabular-nums ' + color}>{value}</p>
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className="rounded-card border border-line bg-surface p-4 text-left shadow-card transition-transform active:scale-[0.98]">{inner}</button>
  ) : (
    <div className="rounded-card border border-line bg-surface p-4 shadow-card">{inner}</div>
  )
}
