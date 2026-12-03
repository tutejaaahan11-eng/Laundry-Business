import { Download } from 'lucide-react'
import { Button, Card, Banner } from '@/design/ui'
import { useCatalog } from '@/lib/catalog'
import { contactOf } from '@/lib/orders'
import { itemName, serviceName } from '../shared/OrderBits'
import { AdminTitle } from './shared'
import { useAdminOrders, useAllIssues } from './queries'

function csv(rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return rows.map((r) => r.map(esc).join(',')).join('\n')
}

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export default function ExportPage() {
  const { data: catalog } = useCatalog()
  const orders = useAdminOrders()
  const issues = useAllIssues()
  const o = orders.data ?? []

  const exports = [
    {
      title: 'Orders', text: 'One row per order with status, people, totals and payment.', count: o.length,
      run: () => download('spinly-orders', csv([
        ['code', 'created', 'pickup_date', 'status', 'customer', 'phone', 'building', 'room', 'rider', 'dhobi', 'estimate', 'final_total', 'protection_fee', 'payment', 'paid_at', 'settled', 'picked_up', 'ready', 'delivered', 'due'],
        ...o.map((x) => { const c = contactOf(x); return [x.code, x.created_at, x.pickup_date, x.status, c?.customer_name, c?.phone, catalog?.buildings.find((b) => b.id === x.building_id)?.name, c?.room, x.rider_name, x.dhobi_name, x.est_total, x.final_total, x.insurance_fee, x.payment_method, x.paid_at, x.settled_at ? 'yes' : 'no', x.picked_up_at, x.ready_at, x.delivered_at, x.due_at] }),
      ])),
    },
    {
      title: 'Order items', text: 'One row per item line: asked, counted by rider, counted by dhobi.', count: o.reduce((n, x) => n + x.order_items.length, 0),
      run: () => download('spinly-order-items', csv([
        ['order', 'service', 'item', 'asked', 'rider_count', 'dhobi_count', 'unit_price', 'declared_value'],
        ...o.flatMap((x) => x.order_items.map((i) => [x.code, serviceName(catalog, i.service_id), itemName(catalog, i.item_id), i.est_qty, i.verified_qty, i.dhobi_qty, i.unit_price, i.declared_value])),
      ])),
    },
    {
      title: 'Issues and claims', text: 'Every report with its outcome and payout.', count: issues.data?.length ?? 0,
      run: () => download('spinly-issues', csv([
        ['order', 'type', 'status', 'quantity', 'payout', 'description', 'resolution', 'created'],
        ...(issues.data ?? []).map((i) => [o.find((x) => x.id === i.order_id)?.code, i.type, i.status, i.qty_affected, i.payout_amount, i.description, i.resolution_note, i.created_at]),
      ])),
    },
  ]

  return (
    <div className="space-y-6">
      <AdminTitle title="Export" subtitle="Download your data as spreadsheets" />
      <Banner tone="warning">The free database has no automatic backups. Download these files once a week and keep them somewhere safe.</Banner>
      <div className="grid gap-4 md:grid-cols-3">
        {exports.map((e) => (
          <Card key={e.title} className="flex flex-col gap-3 p-5">
            <div className="flex-1"><p className="text-lg font-bold">{e.title}</p><p className="text-sm text-muted">{e.text}</p><p className="mt-2 text-sm font-semibold">{e.count} rows</p></div>
            <Button variant="secondary" icon={<Download className="size-5" aria-hidden />} disabled={orders.isLoading} onClick={e.run}>Download CSV</Button>
          </Card>
        ))}
      </div>
    </div>
  )
}
