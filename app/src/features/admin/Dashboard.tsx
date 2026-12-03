import { useNavigate } from 'react-router-dom'
import { AlertTriangle, ChevronRight } from 'lucide-react'
import { Card, Chip, EmptyState, ErrorState, ListSkeleton, Section } from '@/design/ui'
import { useCatalog } from '@/lib/catalog'
import { dayTime, friendlyDate, inr, istToday, slotRange } from '@/lib/format'
import { payable, contactOf } from '@/lib/orders'
import { StatusChip } from '../shared/OrderBits'
import { AdminTitle, Flags, Stat } from './shared'
import { isLate, useAdminOrders, useAllIssues } from './queries'

export default function Dashboard() {
  const nav = useNavigate()
  const { data: catalog } = useCatalog()
  const { data: orders, isLoading, error, refetch } = useAdminOrders()
  const issues = useAllIssues()

  if (isLoading) return <><AdminTitle title="Dashboard" /><ListSkeleton /></>
  if (error) return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />

  const all = orders ?? []
  const today = istToday()
  const open = all.filter((o) => !['COMPLETED', 'CANCELLED'].includes(o.status))
  const count = (s: string[]) => all.filter((o) => s.includes(o.status)).length
  const unassigned = all.filter((o) => o.status === 'PLACED')
  const late = open.filter((o) => isLate(o))
  const mismatches = all.filter((o) => o.count_mismatch)
  const openIssues = (issues.data ?? []).filter((i) => i.status === 'open')
  const unsettled = all.filter((o) => o.payment_status === 'paid' && !o.settled_at)
  const unsettledSum = unsettled.reduce((n, o) => n + (o.payment_amount ?? 0), 0)
  const todays = all.filter((o) => o.pickup_date === today && o.status !== 'CANCELLED')

  const row = (o: (typeof all)[number]) => {
    const c = contactOf(o)
    const slot = catalog?.slots.find((s) => s.id === o.slot_id)
    return (
      <button key={o.id} type="button" onClick={() => nav(`/admin/orders/${o.id}`)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sky/50">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{o.code} <span className="font-normal text-muted">· {c?.customer_name}</span></p>
          <p className="text-sm text-muted">{friendlyDate(o.pickup_date)}{slot ? `, ${slotRange(slot)}` : ''} · {inr(payable(o))}</p>
        </div>
        <Flags o={o} /><StatusChip status={o.status} /><ChevronRight className="size-4 text-faint" aria-hidden />
      </button>
    )
  }

  return (
    <div className="space-y-8">
      <AdminTitle title="Dashboard" subtitle="What needs you right now" />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Unassigned" value={unassigned.length} tone={unassigned.length ? 'warning' : undefined} onClick={() => nav('/admin/dispatch')} />
        <Stat label="Late" value={late.length} tone={late.length ? 'danger' : undefined} onClick={() => nav('/admin/orders')} />
        <Stat label="Open issues" value={openIssues.length} tone={openIssues.length ? 'warning' : undefined} onClick={() => nav('/admin/issues')} />
        <Stat label="Count mismatches" value={mismatches.length} tone={mismatches.length ? 'warning' : undefined} onClick={() => nav('/admin/orders')} />
        <Stat label="Pickups today" value={todays.length} />
        <Stat label="With riders" value={count(['SCHEDULED', 'PICKED_UP', 'OUT_FOR_DELIVERY'])} />
        <Stat label="At dhobi" value={count(['AT_DHOBI', 'IN_PROCESS', 'READY'])} />
        <Stat label="Cash to settle" value={inr(unsettledSum)} onClick={() => nav('/admin/cash')} />
      </div>

      {unassigned.length > 0 && (
        <Section title="Needs a rider and dhobi" action={<Chip tone="warning">{unassigned.length}</Chip>}>
          <Card className="divide-y divide-line overflow-hidden">{unassigned.slice(0, 6).map(row)}</Card>
        </Section>
      )}

      {late.length > 0 && (
        <Section title={<span className="flex items-center gap-2 text-danger"><AlertTriangle className="size-5" aria-hidden />Running late</span>}>
          <Card className="divide-y divide-line overflow-hidden">
            {late.slice(0, 6).map((o) => <div key={o.id}>{row(o)}<p className="px-4 pb-3 text-xs text-danger">Promised {dayTime(o.due_at)}</p></div>)}
          </Card>
        </Section>
      )}

      {mismatches.length > 0 && (
        <Section title="Count mismatches to resolve"><Card className="divide-y divide-line overflow-hidden">{mismatches.slice(0, 6).map(row)}</Card></Section>
      )}

      {unassigned.length + late.length + mismatches.length + openIssues.length === 0 && (
        <Card><EmptyState title="All caught up" text="Nothing needs your attention. New orders and problems will show up here." /></Card>
      )}
    </div>
  )
}
