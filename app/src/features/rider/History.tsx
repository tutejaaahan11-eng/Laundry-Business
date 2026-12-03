import { Card, EmptyState, ErrorState, ListSkeleton, Row } from '@/design/ui'
import { dateTime, inr } from '@/lib/format'
import { useRiderOrders } from './queries'
import { contactOf } from '@/lib/orders'

export default function History() {
  const { data, isLoading, error, refetch } = useRiderOrders()
  const done = (data ?? []).filter((o) => o.status === 'DELIVERED' || o.status === 'COMPLETED')
    .sort((a, b) => (b.delivered_at ?? '').localeCompare(a.delivered_at ?? ''))
  return (
    <div className="space-y-5 px-4 pb-6 pt-6 safe-top">
      <h1 className="text-[28px] font-bold">History</h1>
      {isLoading ? <ListSkeleton /> : error ? <ErrorState message={(error as Error).message} onRetry={() => void refetch()} /> :
        done.length === 0 ? <EmptyState title="No deliveries yet" text="Finished deliveries show up here." /> : (
          <Card className="divide-y divide-line px-4">
            {done.map((o) => (
              <Row key={o.id} className="py-3"
                label={<span className="text-ink">{o.code} · {contactOf(o)?.customer_name.split(' ')[0] ?? ''}<span className="block text-xs text-muted">{dateTime(o.delivered_at)}</span></span>}
                value={inr(o.payment_amount)} />
            ))}
          </Card>
        )}
    </div>
  )
}
