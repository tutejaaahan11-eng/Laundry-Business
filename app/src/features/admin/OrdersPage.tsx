import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { EmptyState, ErrorState, Input, ListSkeleton, Select } from '@/design/ui'
import { useCatalog } from '@/lib/catalog'
import { contactOf, payable } from '@/lib/orders'
import { STATUS } from '@/lib/status'
import { friendlyDate, inr, shortDate } from '@/lib/format'
import type { OrderStatus } from '@/lib/types'
import { StatusChip } from '../shared/OrderBits'
import { AdminTitle, Flags, Table, Td } from './shared'
import { isLate, useAdminOrders } from './queries'

export default function OrdersPage() {
  const nav = useNavigate()
  const { data: catalog } = useCatalog()
  const { data, isLoading, error, refetch } = useAdminOrders()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'all' | 'open' | 'late' | OrderStatus>('open')
  const [building, setBuilding] = useState('')

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (data ?? []).filter((o) => {
      const c = contactOf(o)
      if (status === 'open' && ['COMPLETED', 'CANCELLED'].includes(o.status)) return false
      if (status === 'late' && !isLate(o)) return false
      if (!['all', 'open', 'late'].includes(status) && o.status !== status) return false
      if (building && o.building_id !== building) return false
      if (!needle) return true
      return [o.code, c?.customer_name, c?.phone, c?.room, o.rider_name, o.dhobi_name].some((v) => v?.toLowerCase().includes(needle))
    })
  }, [data, q, status, building])

  return (
    <div>
      <AdminTitle title="Orders" subtitle={`${rows.length} shown`} />
      <div className="mb-4 grid gap-3 md:grid-cols-[1fr_12rem_14rem]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-faint" aria-hidden />
          <Input aria-label="Search orders" className="pl-11" placeholder="Search code, name, phone, room" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="open">Open orders</option>
          <option value="all">All orders</option>
          <option value="late">Late only</option>
          {(Object.keys(STATUS) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
        </Select>
        <Select aria-label="Building" value={building} onChange={(e) => setBuilding(e.target.value)}>
          <option value="">All buildings</option>
          {catalog?.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      </div>

      {isLoading ? <ListSkeleton /> : error ? <ErrorState message={(error as Error).message} onRetry={() => void refetch()} /> : (
        <Table head={['Order', 'Customer', 'Pickup', 'Status', 'Rider', 'Dhobi', 'Total', '']}
          empty={rows.length === 0 ? <EmptyState title="No orders match" text="Try a different filter." /> : undefined}>
          {rows.map((o) => {
            const c = contactOf(o)
            const slot = catalog?.slots.find((s) => s.id === o.slot_id)
            const b = catalog?.buildings.find((x) => x.id === o.building_id)
            return (
              <tr key={o.id} onClick={() => nav(`/admin/orders/${o.id}`)} className="cursor-pointer transition-colors hover:bg-sky/50">
                <Td><span className="font-bold">{o.code}</span><span className="block text-xs text-muted">{shortDate(o.created_at.slice(0, 10))}</span></Td>
                <Td>{c?.customer_name}<span className="block text-xs text-muted">{b?.name} · {c?.room}</span></Td>
                <Td>{friendlyDate(o.pickup_date)}<span className="block text-xs text-muted">{slot?.label}</span></Td>
                <Td><StatusChip status={o.status} /></Td>
                <Td>{o.rider_name?.split(' ')[0] ?? <span className="text-faint">-</span>}</Td>
                <Td>{o.dhobi_name ?? <span className="text-faint">-</span>}</Td>
                <Td className="font-semibold tabular-nums">{inr(payable(o))}</Td>
                <Td><Flags o={o} /></Td>
              </tr>
            )
          })}
        </Table>
      )}
    </div>
  )
}
