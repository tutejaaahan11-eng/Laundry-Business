import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCheck, Home, PackageCheck, Store, Truck, WashingMachine, type LucideIcon } from 'lucide-react'
import { Card, Chip, EmptyState, ErrorState, ListSkeleton, Section, cn } from '@/design/ui'
import { QueueBanner } from '@/design/QueueBanner'
import { useCatalog } from '@/lib/catalog'
import { useQueue } from '@/lib/offlineQueue'
import { friendlyDate, istToday, plural, slotRange } from '@/lib/format'
import { contactOf } from '@/lib/orders'
import type { OrderDetail } from '@/lib/types'
import { useAuth } from '@/lib/auth'
import { getHandedOver, useRiderOrders } from './queries'

type Kind = 'pickup' | 'drop' | 'collect' | 'deliver' | 'atdhobi'

const META: Record<Kind, { title: string; icon: LucideIcon; verb: string }> = {
  pickup: { title: 'Pickups', icon: Home, verb: 'Pick up from' },
  drop: { title: 'Drop at dhobi', icon: Store, verb: 'Take to' },
  collect: { title: 'Collect from dhobi', icon: PackageCheck, verb: 'Collect from' },
  deliver: { title: 'Deliveries', icon: Truck, verb: 'Deliver to' },
  atdhobi: { title: 'With the dhobi', icon: WashingMachine, verb: 'At' },
}

export function kindOf(o: OrderDetail, handed: string[]): Kind | null {
  switch (o.status) {
    case 'SCHEDULED': return 'pickup'
    case 'PICKED_UP': return handed.includes(o.id) ? 'atdhobi' : 'drop'
    case 'AT_DHOBI':
    case 'IN_PROCESS': return 'atdhobi'
    case 'READY': return 'collect'
    case 'OUT_FOR_DELIVERY': return 'deliver'
    default: return null
  }
}

export default function Today() {
  const nav = useNavigate()
  const { profile } = useAuth()
  const { data: catalog } = useCatalog()
  const { data, isLoading, error, refetch } = useRiderOrders()
  const { pendingOrders } = useQueue()

  const groups = useMemo(() => {
    const handed = getHandedOver()
    const out: Record<Kind, OrderDetail[]> = { pickup: [], drop: [], collect: [], deliver: [], atdhobi: [] }
    for (const o of data ?? []) {
      const k = kindOf(o, handed)
      if (k) out[k].push(o)
    }
    return out
  }, [data])

  const actionable = groups.pickup.length + groups.drop.length + groups.collect.length + groups.deliver.length
  const slotLabel = (o: OrderDetail) => {
    const s = catalog?.slots.find((x) => x.id === o.slot_id)
    return s ? `${friendlyDate(o.pickup_date)} · ${s.label} ${slotRange(s)}` : friendlyDate(o.pickup_date)
  }

  return (
    <div className="space-y-6 px-4 pb-6 pt-6 safe-top">
      <header>
        <p className="text-sm font-semibold text-muted">{friendlyDate(istToday())}</p>
        <h1 className="text-[28px] font-bold leading-tight">Hi {profile?.full_name?.split(' ')[0] ?? 'Rider'}</h1>
        <p className="text-muted">{actionable === 0 ? 'Nothing to do right now' : `${plural(actionable, 'task')} for you`}</p>
      </header>

      <QueueBanner />

      {isLoading ? <ListSkeleton /> : error ? <ErrorState message={(error as Error).message} onRetry={() => void refetch()} /> :
        actionable === 0 && groups.atdhobi.length === 0 ? (
          <EmptyState icon={<CheckCheck className="size-8" aria-hidden />} title="All clear" text="New pickups will appear here once the team assigns them to you." />
        ) : (
          (['pickup', 'drop', 'collect', 'deliver', 'atdhobi'] as Kind[]).map((k) =>
            groups[k].length === 0 ? null : (
              <Section key={k} title={<span className="flex items-center gap-2"><span className="text-brand">{(() => { const I = META[k].icon; return <I className="size-5" aria-hidden /> })()}</span>{META[k].title}<Chip dot={false}>{groups[k].length}</Chip></span>}>
                <div className="space-y-3">
                  {groups[k].map((o) => {
                    const c = contactOf(o)
                    const building = catalog?.buildings.find((b) => b.id === o.building_id)
                    const pending = pendingOrders.has(o.id)
                    const qty = o.order_items.reduce((n, i) => n + (i.verified_qty ?? i.est_qty), 0)
                    const dim = k === 'atdhobi'
                    return (
                      <Card key={o.id} onClick={() => nav(`/rider/task/${o.id}`)} className={cn('p-4', dim && 'opacity-80')}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-bold uppercase tracking-wide text-muted">{o.code}{k === 'pickup' && ` · ${slotLabel(o)}`}</p>
                            <p className="mt-0.5 text-lg font-bold leading-snug">
                              {k === 'drop' || k === 'collect' || k === 'atdhobi' ? `${META[k].verb} ${o.dhobi_name ?? 'dhobi'}` : `${META[k].verb} ${c?.customer_name.split(' ')[0] ?? 'customer'}`}
                            </p>
                            {(k === 'pickup' || k === 'deliver') && (
                              <p className="text-muted">{building?.name}{c?.room ? ` · ${c.room}` : ''}</p>
                            )}
                            <p className="mt-1 text-sm text-muted">{plural(qty, 'item')}</p>
                          </div>
                          {pending ? <Chip tone="warning">Syncing</Chip> : !dim && <ArrowRight className="mt-1 size-6 shrink-0 text-brand" aria-hidden />}
                        </div>
                      </Card>
                    )
                  })}
                </div>
              </Section>
            ))
        )}
    </div>
  )
}
