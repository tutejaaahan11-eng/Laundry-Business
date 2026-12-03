import { ChevronRight } from 'lucide-react'
import { Card } from '@/design/ui'
import { StatusChip, itemCount } from '../shared/OrderBits'
import { inr, friendlyDate, plural, dayTime } from '@/lib/format'
import { payable } from '@/lib/orders'
import { useCatalog } from '@/lib/catalog'
import type { OrderListRow } from './queries'

export function OrderCard({ order, onOpen }: { order: OrderListRow; onOpen: () => void }) {
  const { data: catalog } = useCatalog()
  const slot = catalog?.slots.find((s) => s.id === order.slot_id)
  const counted = order.final_total != null
  const n = itemCount(order.order_items as never, counted)
  const closed = order.status === 'COMPLETED' || order.status === 'CANCELLED'
  return (
    <Card onClick={onOpen} className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">{order.code}</p>
          <p className="text-sm text-muted">
            {plural(n, 'item')} · {inr(payable(order))}{counted ? '' : ' (est.)'}
          </p>
        </div>
        <StatusChip status={order.status} customer />
      </div>
      <div className="mt-3 flex items-center justify-between text-sm">
        <span className="text-muted">
          {order.status === 'PLACED' || order.status === 'SCHEDULED'
            ? `Pickup ${friendlyDate(order.pickup_date)}${slot ? `, ${slot.label.toLowerCase()}` : ''}`
            : !closed && order.due_at
              ? `Back by ${dayTime(order.due_at)}`
              : friendlyDate(order.pickup_date)}
        </span>
        <span className="flex items-center gap-1 font-semibold text-brand">
          {closed ? 'View' : 'Track'} <ChevronRight className="size-4" aria-hidden />
        </span>
      </div>
    </Card>
  )
}
