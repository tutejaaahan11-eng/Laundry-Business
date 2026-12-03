import { Banknote, Smartphone } from 'lucide-react'
import { Card, EmptyState, ErrorState, ListSkeleton, Row } from '@/design/ui'
import { dateTime, inr } from '@/lib/format'
import { useAuth } from '@/lib/auth'
import { useRiderOrders } from './queries'

export default function Cash() {
  const { session } = useAuth()
  const { data, isLoading, error, refetch } = useRiderOrders()
  const mine = (data ?? []).filter((o) => o.payment_status === 'paid' && o.collected_by === session?.user.id && !o.settled_at)
  const cash = mine.filter((o) => o.payment_method === 'cash').reduce((n, o) => n + (o.payment_amount ?? 0), 0)
  const upi = mine.filter((o) => o.payment_method === 'upi').reduce((n, o) => n + (o.payment_amount ?? 0), 0)

  return (
    <div className="space-y-5 px-4 pb-6 pt-6 safe-top">
      <header>
        <h1 className="text-[28px] font-bold">Cash</h1>
        <p className="text-muted">Money you have collected and not yet handed to Spinly.</p>
      </header>
      {isLoading ? <ListSkeleton rows={2} /> : error ? <ErrorState message={(error as Error).message} onRetry={() => void refetch()} /> : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Card className="space-y-1 p-4"><Banknote className="size-6 text-success" aria-hidden /><p className="text-sm text-muted">Cash in hand</p><p className="text-2xl font-bold">{inr(cash)}</p></Card>
            <Card className="space-y-1 p-4"><Smartphone className="size-6 text-brand" aria-hidden /><p className="text-sm text-muted">Paid by UPI</p><p className="text-2xl font-bold">{inr(upi)}</p></Card>
          </div>
          {mine.length === 0 ? (
            <EmptyState title="Nothing to hand over" text="Collections will show up here until the team settles them with you." />
          ) : (
            <Card className="divide-y divide-line px-4">
              {mine.map((o) => <Row key={o.id} className="py-3" label={<span>{o.code}<span className="block text-xs">{dateTime(o.paid_at)} · {o.payment_method === 'upi' ? 'UPI' : 'Cash'}</span></span>} value={inr(o.payment_amount)} />)}
            </Card>
          )}
        </>
      )}
    </div>
  )
}
