import type { ReactNode } from 'react'
import { Chip, Row, cn } from '@/design/ui'
import { STATUS } from '@/lib/status'
import type { Catalog } from '@/lib/catalog'
import type { Order, OrderItem, OrderStatus } from '@/lib/types'
import { inr } from '@/lib/format'

export function StatusChip({ status, customer }: { status: OrderStatus; customer?: boolean }) {
  const m = STATUS[status]
  return <Chip tone={m.tone}>{customer ? m.customer : m.label}</Chip>
}

export const itemName = (c: Catalog | undefined, id: string) => c?.items.find((i) => i.id === id)?.name ?? 'Item'
export const serviceName = (c: Catalog | undefined, id: string) => c?.services.find((s) => s.id === id)?.name ?? ''

/** Items with estimated, counted and (optionally) dhobi counts side by side. */
export function ItemsTable({ items, catalog, showDhobi }: { items: OrderItem[]; catalog: Catalog | undefined; showDhobi?: boolean }) {
  const counted = items.some((i) => i.verified_qty != null)
  const sorted = [...items].sort((a, b) => itemName(catalog, a.item_id).localeCompare(itemName(catalog, b.item_id)))
  const cols = showDhobi && items.some((i) => i.dhobi_qty != null)
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead className="bg-sky text-left text-xs font-semibold uppercase tracking-wide text-muted">
          <tr>
            <th className="px-3 py-2">Item</th>
            <th className="px-2 py-2 text-right">Asked</th>
            {counted && <th className="px-2 py-2 text-right">Counted</th>}
            {cols && <th className="px-2 py-2 text-right">Dhobi</th>}
            <th className="px-3 py-2 text-right">Rate</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sorted.map((i) => {
            const diff = counted && (i.verified_qty ?? 0) !== i.est_qty
            const mism = cols && i.dhobi_qty != null && i.dhobi_qty !== (i.verified_qty ?? 0)
            return (
              <tr key={i.id}>
                <td className="px-3 py-2.5">
                  <span className="font-semibold">{itemName(catalog, i.item_id)}</span>
                  <span className="block text-xs text-muted">{serviceName(catalog, i.service_id)}</span>
                </td>
                <td className="px-2 py-2.5 text-right tabular-nums">{i.est_qty}</td>
                {counted && <td className={cn('px-2 py-2.5 text-right font-bold tabular-nums', diff && 'text-warning')}>{i.verified_qty ?? '-'}</td>}
                {cols && <td className={cn('px-2 py-2.5 text-right font-bold tabular-nums', mism && 'text-danger')}>{i.dhobi_qty ?? '-'}</td>}
                <td className="px-3 py-2.5 text-right tabular-nums text-muted">{inr(i.unit_price)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function BillSummary({ order, extra }: { order: Order; extra?: ReactNode }) {
  const counted = order.final_total != null
  const items = order.final_total ?? order.est_total
  return (
    <div>
      <Row label={counted ? 'Items (as counted)' : 'Items (estimate)'} value={inr(items)} />
      {counted && order.final_total !== order.est_total && (
        <Row label="Your estimate was" value={<span className="text-muted line-through">{inr(order.est_total)}</span>} />
      )}
      {order.insurance_opted && <Row label="Protection" value={inr(order.insurance_fee)} />}
      <Row label={counted ? 'Total to pay' : 'Estimated total'} value={inr(items + order.insurance_fee)} strong />
      {order.payment_status === 'paid' && (
        <Row label="Paid" value={`${inr(order.payment_amount)} by ${order.payment_method === 'upi' ? 'UPI' : 'cash'}`} />
      )}
      {extra}
    </div>
  )
}

export function itemCount(items: OrderItem[] | undefined, counted: boolean): number {
  return (items ?? []).reduce((n, i) => n + (counted ? (i.verified_qty ?? 0) : i.est_qty), 0)
}
