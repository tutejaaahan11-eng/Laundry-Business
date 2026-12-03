import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Banknote } from 'lucide-react'
import { Button, Card, ConfirmSheet, EmptyState, ErrorState, ListSkeleton, useToast } from '@/design/ui'
import { dateTime, inr } from '@/lib/format'
import { rpc } from '@/lib/supabase'
import { AdminTitle } from './shared'
import { nameOf, useAdminOrders, useProfiles } from './queries'

export default function CashPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const { data: profiles } = useProfiles()
  const { data, isLoading, error, refetch } = useAdminOrders()
  const [confirm, setConfirm] = useState<{ id: string; name: string; amount: number } | null>(null)
  const [busy, setBusy] = useState(false)

  if (isLoading) return <><AdminTitle title="Cash" /><ListSkeleton /></>
  if (error) return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />

  const unsettled = (data ?? []).filter((o) => o.payment_status === 'paid' && !o.settled_at && o.collected_by)
  const byRider = new Map<string, typeof unsettled>()
  for (const o of unsettled) byRider.set(o.collected_by!, [...(byRider.get(o.collected_by!) ?? []), o])
  const sum = (xs: typeof unsettled, m?: string) => xs.filter((o) => !m || o.payment_method === m).reduce((n, o) => n + (o.payment_amount ?? 0), 0)

  const settle = async () => {
    if (!confirm) return
    setBusy(true)
    try {
      const r = await rpc<{ orders: number; amount: number }>('admin_settle_rider', { p_rider: confirm.id })
      await qc.invalidateQueries()
      toast(`Settled ${r.orders} orders, ${inr(r.amount)}`, 'success')
      setConfirm(null)
    } catch (e) { toast((e as Error).message, 'danger') } finally { setBusy(false) }
  }

  return (
    <div className="space-y-6">
      <AdminTitle title="Cash" subtitle="Money riders have collected and not yet handed over" />
      {byRider.size === 0 ? <Card><EmptyState icon={<Banknote className="size-7" aria-hidden />} title="Everything is settled" text="Collections appear here after deliveries." /></Card> : (
        [...byRider.entries()].map(([rid, list]) => (
          <Card key={rid} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-4 border-b border-line p-4">
              <div className="min-w-0 flex-1"><p className="text-lg font-bold">{nameOf(profiles, rid)}</p>
                <p className="text-sm text-muted">Cash {inr(sum(list, 'cash'))} · UPI {inr(sum(list, 'upi'))} · {list.length} orders</p></div>
              <p className="text-2xl font-bold tabular-nums">{inr(sum(list))}</p>
              <Button onClick={() => setConfirm({ id: rid, name: nameOf(profiles, rid), amount: sum(list) })}>Mark settled</Button>
            </div>
            <ul className="divide-y divide-line">
              {list.map((o) => (
                <li key={o.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <span><span className="font-semibold">{o.code}</span> <span className="text-muted">· {dateTime(o.paid_at)} · {o.payment_method === 'upi' ? 'UPI' : 'Cash'}</span></span>
                  <span className="font-semibold tabular-nums">{inr(o.payment_amount)}</span>
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}
      <ConfirmSheet open={!!confirm} title="Mark as settled?" confirmLabel={`Yes, ${confirm ? inr(confirm.amount) : ''} received`} loading={busy}
        text={`Confirm you have received ${confirm ? inr(confirm.amount) : ''} from ${confirm?.name ?? 'the rider'}. This clears their balance.`}
        onClose={() => setConfirm(null)} onConfirm={settle} />
    </div>
  )
}
