import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Truck } from 'lucide-react'
import { Button, Card, EmptyState, ErrorState, ListSkeleton, Select, useToast } from '@/design/ui'
import { useCatalog, useDhobis } from '@/lib/catalog'
import { rpc } from '@/lib/supabase'
import { friendlyDate, inr, plural, slotRange } from '@/lib/format'
import { contactOf } from '@/lib/orders'
import type { OrderDetail } from '@/lib/types'
import { AdminTitle } from './shared'
import { useAdminOrders, useProfiles } from './queries'

export default function Dispatch() {
  const nav = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { data: catalog } = useCatalog()
  const { data: dhobis } = useDhobis()
  const { data: profiles } = useProfiles()
  const { data, isLoading, error, refetch } = useAdminOrders()
  const [rider, setRider] = useState<Record<string, string>>({})
  const [dhobi, setDhobi] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)

  const riders = (profiles ?? []).filter((p) => p.role === 'rider' && p.active)
  const activeDhobis = (dhobis ?? []).filter((d) => d.active)
  const waiting = (data ?? []).filter((o) => o.status === 'PLACED').sort((a, b) => a.pickup_date.localeCompare(b.pickup_date) || a.created_at.localeCompare(b.created_at))
  const load = (id: string) => (data ?? []).filter((o) => o.rider_id === id && ['SCHEDULED', 'PICKED_UP', 'READY', 'OUT_FOR_DELIVERY'].includes(o.status)).length

  const groups = new Map<string, OrderDetail[]>()
  for (const o of waiting) {
    const k = `${o.pickup_date}|${o.slot_id}`
    groups.set(k, [...(groups.get(k) ?? []), o])
  }

  const assign = async (o: OrderDetail) => {
    const b = catalog?.buildings.find((x) => x.id === o.building_id)
    const r = rider[o.id] ?? (riders.length === 1 ? riders[0].id : '')
    const d = dhobi[o.id] ?? b?.default_dhobi_id ?? (activeDhobis.length === 1 ? activeDhobis[0].id : '')
    if (!r || !d) return toast('Choose a rider and a dhobi', 'danger')
    setBusy(o.id)
    try {
      await rpc('assign_order', { p_id: o.id, p_rider: r, p_dhobi: d })
      toast(`${o.code} scheduled`, 'success')
      await qc.invalidateQueries()
    } catch (e) { toast((e as Error).message, 'danger') } finally { setBusy(null) }
  }

  return (
    <div className="space-y-6">
      <AdminTitle title="Dispatch" subtitle="Assign a rider and a dhobi to new orders" />

      {riders.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {riders.map((r) => <Card key={r.id} className="px-4 py-3 text-sm"><span className="font-semibold">{r.full_name ?? 'Rider'}</span> <span className="text-muted">· {plural(load(r.id), 'active order')}</span></Card>)}
        </div>
      )}
      {(riders.length === 0 || activeDhobis.length === 0) && (
        <Card className="border-warning/40 bg-warning-soft p-4 text-sm font-medium text-warning">
          {riders.length === 0 && 'No riders yet. Promote a user to Rider in Users. '}
          {activeDhobis.length === 0 && 'No dhobis yet. Add one in Users & dhobis.'}
        </Card>
      )}

      {isLoading ? <ListSkeleton /> : error ? <ErrorState message={(error as Error).message} onRetry={() => void refetch()} /> :
        waiting.length === 0 ? <Card><EmptyState icon={<Truck className="size-7" aria-hidden />} title="Nothing to assign" text="New orders appear here the moment customers place them." /></Card> : (
          [...groups.entries()].map(([k, list]) => {
            const [date, slotId] = k.split('|')
            const slot = catalog?.slots.find((s) => s.id === slotId)
            return (
              <section key={k} className="space-y-3">
                <h2 className="text-lg font-bold">{friendlyDate(date)} <span className="font-medium text-muted">· {slot?.label} {slot && slotRange(slot)}</span></h2>
                {list.map((o) => {
                  const c = contactOf(o)
                  const b = catalog?.buildings.find((x) => x.id === o.building_id)
                  return (
                    <Card key={o.id} className="grid gap-4 p-4 md:grid-cols-[1fr_auto] md:items-center">
                      <div className="min-w-0">
                        <button type="button" onClick={() => nav(`/admin/orders/${o.id}`)} className="text-left">
                          <p className="font-bold hover:underline">{o.code} <span className="font-normal text-muted">· {c?.customer_name}</span></p>
                        </button>
                        <p className="text-sm text-muted">{b?.name} · {c?.room} · {plural(o.order_items.reduce((n, i) => n + i.est_qty, 0), 'item')} · {inr(o.est_total)}{o.insurance_opted && ' · protected'}</p>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                        <Select aria-label="Rider" value={rider[o.id] ?? (riders.length === 1 ? riders[0].id : '')} onChange={(e) => setRider({ ...rider, [o.id]: e.target.value })}>
                          <option value="">Rider…</option>{riders.map((r) => <option key={r.id} value={r.id}>{r.full_name ?? 'Rider'}</option>)}
                        </Select>
                        <Select aria-label="Dhobi" value={dhobi[o.id] ?? b?.default_dhobi_id ?? (activeDhobis.length === 1 ? activeDhobis[0].id : '')} onChange={(e) => setDhobi({ ...dhobi, [o.id]: e.target.value })}>
                          <option value="">Dhobi…</option>{activeDhobis.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </Select>
                        <Button loading={busy === o.id} onClick={() => assign(o)}>Assign</Button>
                      </div>
                    </Card>
                  )
                })}
              </section>
            )
          })
        )}
    </div>
  )
}
