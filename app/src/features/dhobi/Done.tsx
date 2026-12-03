import { CheckCircle2, Clock, Star } from 'lucide-react'
import { Card, Chip, EmptyState, ErrorState, ListSkeleton } from '@/design/ui'
import { dateTime, plural } from '@/lib/format'
import { pieces, useDhobiOrders, useDhobiStats } from './queries'

export default function Done() {
  const { data, isLoading, error, refetch } = useDhobiOrders()
  const stats = useDhobiStats()
  const done = (data ?? []).filter((o) => ['READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'].includes(o.status))
    .sort((a, b) => (b.ready_at ?? '').localeCompare(a.ready_at ?? ''))
  const onTime = done.filter((o) => o.ready_at && o.dhobi_due_at && o.ready_at <= o.dhobi_due_at).length
  const withTime = done.filter((o) => o.ready_at && o.dhobi_due_at).length
  const pct = withTime ? Math.round((onTime / withTime) * 100) : null
  const ratings = stats.data ?? []
  const avg = ratings.length ? (ratings.reduce((n, r) => n + r.dhobi_stars, 0) / ratings.length).toFixed(1) : null

  return (
    <div className="space-y-5 px-4 pb-6 pt-6 safe-top">
      <h1 className="text-[28px] font-bold">Done</h1>
      <div className="grid grid-cols-3 gap-3">
        <Card className="space-y-1 p-3 text-center"><Clock className="mx-auto size-5 text-brand" aria-hidden /><p className="text-2xl font-bold">{pct != null ? `${pct}%` : '-'}</p><p className="text-xs text-muted">On time</p></Card>
        <Card className="space-y-1 p-3 text-center"><Star className="mx-auto size-5 text-warning" aria-hidden /><p className="text-2xl font-bold">{avg ?? '-'}</p><p className="text-xs text-muted">Rating</p></Card>
        <Card className="space-y-1 p-3 text-center"><CheckCircle2 className="mx-auto size-5 text-success" aria-hidden /><p className="text-2xl font-bold">{done.length}</p><p className="text-xs text-muted">Orders</p></Card>
      </div>
      {isLoading ? <ListSkeleton /> : error ? <ErrorState message={(error as Error).message} onRetry={() => void refetch()} /> :
        done.length === 0 ? <EmptyState title="Nothing finished yet" text="Orders you mark as ready show up here." /> : (
          <div className="space-y-3">
            {done.map((o) => {
              const ontime = o.ready_at && o.dhobi_due_at ? o.ready_at <= o.dhobi_due_at : null
              return (
                <Card key={o.id} className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-bold">{o.code}</p>
                    <p className="text-sm text-muted">{plural(pieces(o), 'piece')} · ready {dateTime(o.ready_at)}</p>
                  </div>
                  {ontime != null && <Chip tone={ontime ? 'success' : 'danger'}>{ontime ? 'On time' : 'Late'}</Chip>}
                </Card>
              )
            })}
          </div>
        )}
    </div>
  )
}
