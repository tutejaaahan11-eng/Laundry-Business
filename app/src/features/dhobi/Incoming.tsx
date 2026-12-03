import { useNavigate } from 'react-router-dom'
import { Inbox } from 'lucide-react'
import { Button, Card, Chip, EmptyState, ErrorState, ListSkeleton, Section } from '@/design/ui'
import { QueueBanner } from '@/design/QueueBanner'
import { useCatalog } from '@/lib/catalog'
import { useQueue } from '@/lib/offlineQueue'
import { useAuth } from '@/lib/auth'
import { dayTime, friendlyDate, plural, slotRange } from '@/lib/format'
import { itemName } from '../shared/OrderBits'
import { pieces, useDhobiOrders, type DhobiOrder } from './queries'

export function ItemSummary({ o, catalog }: { o: DhobiOrder; catalog: ReturnType<typeof useCatalog>['data'] }) {
  const lines = o.order_items.filter((i) => (i.verified_qty ?? i.est_qty) > 0)
  return (
    <p className="text-sm text-muted">
      {lines.map((i) => `${i.verified_qty ?? i.est_qty} ${itemName(catalog, i.item_id)}`).join(' · ')}
    </p>
  )
}

export default function Incoming() {
  const nav = useNavigate()
  const { profile } = useAuth()
  const { data: catalog } = useCatalog()
  const { data, isLoading, error, refetch } = useDhobiOrders()
  const { pendingOrders } = useQueue()
  const arriving = (data ?? []).filter((o) => o.status === 'PICKED_UP')
  const expected = (data ?? []).filter((o) => o.status === 'SCHEDULED')

  return (
    <div className="space-y-6 px-4 pb-6 pt-6 safe-top">
      <header>
        <h1 className="text-[28px] font-bold leading-tight">Hi {profile?.full_name?.split(' ')[0] ?? 'there'}</h1>
        <p className="text-muted">{arriving.length === 0 ? 'No bags waiting to be received' : `${plural(arriving.length, 'bag')} to receive`}</p>
      </header>

      <QueueBanner />

      {isLoading ? <ListSkeleton /> : error ? <ErrorState message={(error as Error).message} onRetry={() => void refetch()} /> : (
        <>
          {arriving.length === 0 && expected.length === 0 && (
            <EmptyState icon={<Inbox className="size-8" aria-hidden />} title="Nothing incoming" text="When the rider brings clothes, they appear here to receive and count." />
          )}

          {arriving.length > 0 && (
            <Section title="Ready to receive">
              <div className="space-y-3">
                {arriving.map((o) => (
                  <Card key={o.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-lg font-bold">{o.code}</p>
                        <p className="text-sm font-semibold">{plural(pieces(o), 'piece')}</p>
                      </div>
                      {pendingOrders.has(o.id) ? <Chip tone="warning">Syncing</Chip> : <Chip tone="brand">Picked up {dayTime(o.picked_up_at).split(',').pop()}</Chip>}
                    </div>
                    <ItemSummary o={o} catalog={catalog} />
                    <Button size="lg" block disabled={pendingOrders.has(o.id)} onClick={() => nav(`/dhobi/receive/${o.id}`)}>Receive and count</Button>
                  </Card>
                ))}
              </div>
            </Section>
          )}

          {expected.length > 0 && (
            <Section title="On the way later">
              <div className="space-y-3">
                {expected.map((o) => {
                  const s = catalog?.slots.find((x) => x.id === o.slot_id)
                  return (
                    <Card key={o.id} className="flex items-center justify-between gap-3 p-4">
                      <div>
                        <p className="font-bold">{o.code}</p>
                        <p className="text-sm text-muted">{plural(o.order_items.reduce((n, i) => n + i.est_qty, 0), 'piece')} · pickup {friendlyDate(o.pickup_date)}{s ? `, ${slotRange(s)}` : ''}</p>
                      </div>
                      <Chip>Scheduled</Chip>
                    </Card>
                  )
                })}
              </div>
            </Section>
          )}
        </>
      )}
    </div>
  )
}
