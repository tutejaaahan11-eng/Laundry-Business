import { useMemo, useState } from 'react'
import { Card, ErrorState, ListSkeleton, Segmented } from '@/design/ui'
import { useCatalog, useDhobis } from '@/lib/catalog'
import { inr } from '@/lib/format'
import { AdminTitle, Table, Td } from './shared'
import { useAdminOrders, useAllIssues, useAllRatings, useProfiles } from './queries'

type Range = 'week' | 'month' | 'all'
const DONE = ['DELIVERED', 'COMPLETED']

function since(r: Range): number {
  const now = Date.now()
  return r === 'week' ? now - 7 * 864e5 : r === 'month' ? now - 30 * 864e5 : 0
}

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '-')
const avg = (xs: number[]) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : '-')

export default function Payouts() {
  const { data: catalog } = useCatalog()
  const { data: dhobis } = useDhobis()
  const { data: profiles } = useProfiles()
  const orders = useAdminOrders()
  const issues = useAllIssues()
  const ratings = useAllRatings()
  const [range, setRange] = useState<Range>('week')

  const payoutPct = catalog?.settings.dhobi_payout_pct ?? 73

  const done = useMemo(() => {
    const from = since(range)
    return (orders.data ?? []).filter((o) => DONE.includes(o.status) && o.delivered_at && new Date(o.delivered_at).getTime() >= from)
  }, [orders.data, range])

  const rating = (id: string) => new Map((ratings.data ?? []).map((r) => [r.order_id, r])).get(id)

  const dhobiRows = (dhobis ?? []).map((d) => {
    const mine = done.filter((o) => o.dhobi_id === d.id)
    const revenue = mine.reduce((n, o) => n + (o.final_total ?? 0), 0)
    const withTimes = mine.filter((o) => o.ready_at && o.dhobi_due_at)
    const onTime = withTimes.filter((o) => o.ready_at! <= o.dhobi_due_at!).length
    const ids = new Set(mine.map((o) => o.id))
    const rewash = (issues.data ?? []).filter((i) => ids.has(i.order_id) && i.type === 'rewash').length
    const claims = (issues.data ?? []).filter((i) => ids.has(i.order_id) && i.status === 'approved').reduce((n, i) => n + i.payout_amount, 0)
    const issueCount = (issues.data ?? []).filter((i) => ids.has(i.order_id)).length
    const stars = mine.map((o) => rating(o.id)?.dhobi_stars).filter((x): x is number => x != null)
    return {
      d, orders: mine.length, revenue, payout: Math.round((revenue * payoutPct) / 100), claims,
      onTime: pct(onTime, withTimes.length), rewash: pct(rewash, mine.length), issues: mine.length ? ((issueCount / mine.length) * 100).toFixed(0) : '-', stars: avg(stars),
    }
  })

  const riderRows = (profiles ?? []).filter((p) => p.role === 'rider').map((r) => {
    const mine = done.filter((o) => o.rider_id === r.id)
    const stars = mine.map((o) => rating(o.id)?.rider_stars).filter((x): x is number => x != null)
    return { r, orders: mine.length, stars: avg(stars) }
  })

  const totals = {
    orders: done.length,
    revenue: done.reduce((n, o) => n + (o.final_total ?? 0), 0),
    fees: done.reduce((n, o) => n + o.insurance_fee, 0),
  }
  const payoutTotal = dhobiRows.reduce((n, r) => n + r.payout, 0)
  const claimTotal = dhobiRows.reduce((n, r) => n + r.claims, 0)
  const margin = totals.revenue + totals.fees - payoutTotal - claimTotal

  if (orders.isLoading) return <><AdminTitle title="Payouts & scores" /><ListSkeleton /></>
  if (orders.error) return <ErrorState message={(orders.error as Error).message} onRetry={() => void orders.refetch()} />

  return (
    <div className="space-y-8">
      <AdminTitle title="Payouts & scores" subtitle={`Dhobi payout is ${payoutPct}% of the item total. Change it in Slots & settings.`}
        right={<div className="w-64"><Segmented value={range} onChange={setRange} options={[{ value: 'week', label: '7 days' }, { value: 'month', label: '30 days' }, { value: 'all', label: 'All' }]} /></div>} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Delivered orders', String(totals.orders)],
          ['Item revenue', inr(totals.revenue)],
          ['Owed to dhobis', inr(payoutTotal)],
          ['Left after dhobis and claims', inr(margin)],
        ].map(([l, v]) => (
          <Card key={l} className="p-4"><p className="text-sm font-medium text-muted">{l}</p><p className="mt-1 text-2xl font-bold tabular-nums">{v}</p></Card>
        ))}
      </div>
      <p className="-mt-4 text-sm text-muted">&ldquo;Left after&rdquo; adds protection fees ({inr(totals.fees)}) and subtracts dhobi payouts and approved claims ({inr(claimTotal)}). Rider pay, fuel and other costs are not included.</p>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Dhobis</h2>
        <Table head={['Dhobi', 'Orders', 'Revenue', `Payout (${payoutPct}%)`, 'Claims paid', 'On time', 'Rewash', 'Issues / 100', 'Rating']}>
          {dhobiRows.map((r) => (
            <tr key={r.d.id}>
              <Td className="font-semibold">{r.d.name}</Td><Td>{r.orders}</Td><Td className="tabular-nums">{inr(r.revenue)}</Td>
              <Td className="font-bold tabular-nums">{inr(r.payout)}</Td><Td className="tabular-nums">{inr(r.claims)}</Td>
              <Td>{r.onTime}</Td><Td>{r.rewash}</Td><Td>{r.issues}</Td><Td>{r.stars}</Td>
            </tr>
          ))}
        </Table>
        <p className="text-sm text-muted">Targets: on time above 95%, rewash below 2%.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Riders</h2>
        <Table head={['Rider', 'Deliveries', 'Rating']}>
          {riderRows.map((r) => <tr key={r.r.id}><Td className="font-semibold">{r.r.full_name}</Td><Td>{r.orders}</Td><Td>{r.stars}</Td></tr>)}
        </Table>
      </section>
    </div>
  )
}
