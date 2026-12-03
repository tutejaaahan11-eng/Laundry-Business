import { useNavigate, useParams } from 'react-router-dom'
import { CloudUpload, Phone, MapPin, Navigation } from 'lucide-react'
import { Button, Card, EmptyState, ErrorState, ListSkeleton, PageHeader, Row } from '@/design/ui'
import { useCatalog } from '@/lib/catalog'
import { useDhobis } from '@/lib/catalog'
import { contactOf, useOrderDetail } from '@/lib/orders'
import { useQueue } from '@/lib/offlineQueue'
import { plural } from '@/lib/format'
import { markHandedOver, mapsLink } from './queries'
import PickupFlow from './PickupFlow'
import CollectFlow from './CollectFlow'
import DeliverFlow from './DeliverFlow'
import { StatusChip } from '../shared/OrderBits'

export function PhoneButton({ phone, label = 'Call' }: { phone: string; label?: string }) {
  return (
    <a href={`tel:${phone}`}
      className="inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-surface text-lg font-semibold text-ink active:bg-sky">
      <Phone className="size-5" aria-hidden /> {label}
    </a>
  )
}

export function MapsButton({ query }: { query: string }) {
  return (
    <a href={mapsLink(query)} target="_blank" rel="noreferrer"
      className="inline-flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand text-lg font-semibold text-white active:bg-brand-strong">
      <Navigation className="size-5" aria-hidden /> Open in Maps
    </a>
  )
}

export default function TaskPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data: catalog } = useCatalog()
  const { data: dhobis } = useDhobis()
  const { data: o, isLoading, error, refetch } = useOrderDetail(id)
  const { pendingOrders } = useQueue()
  const back = () => nav('/rider')

  if (isLoading) return <><PageHeader title="Task" onBack={back} /><div className="p-4"><ListSkeleton rows={2} /></div></>
  if (error || !o) return <><PageHeader title="Task" onBack={back} /><ErrorState message={(error as Error)?.message ?? 'Not found'} onRetry={() => void refetch()} /></>

  const c = contactOf(o)
  const building = catalog?.buildings.find((b) => b.id === o.building_id)
  const dhobi = dhobis?.find((d) => d.id === o.dhobi_id)

  if (pendingOrders.has(o.id)) {
    return (
      <>
        <PageHeader title={o.code} onBack={back} />
        <EmptyState icon={<CloudUpload className="size-8" aria-hidden />} title="Saved. Waiting to sync"
          text="Your update is stored on this phone and will send as soon as you have a connection." action={<Button onClick={back}>Back to tasks</Button>} />
      </>
    )
  }

  switch (o.status) {
    case 'SCHEDULED':
      return <PickupFlow order={o} contact={c} building={building} onDone={back} onBack={back} catalog={catalog} />
    case 'READY':
      return <CollectFlow order={o} dhobi={dhobi} onDone={back} onBack={back} catalog={catalog} />
    case 'OUT_FOR_DELIVERY':
      return <DeliverFlow order={o} contact={c} building={building} onDone={back} onBack={back} />
    case 'PICKED_UP':
      return (
        <div className="pb-10">
          <PageHeader title={`Take to ${o.dhobi_name ?? 'dhobi'}`} subtitle={o.code} onBack={back} />
          <div className="space-y-4 px-4 pt-5">
            <Card className="space-y-3 p-5">
              <p className="text-lg font-bold">{o.dhobi_name}</p>
              {dhobi?.address && <p className="flex items-start gap-2 text-muted"><MapPin className="mt-0.5 size-5 shrink-0" aria-hidden />{dhobi.address}</p>}
              <Row label="Bag" value={plural(o.order_items.reduce((n, i) => n + (i.verified_qty ?? 0), 0), 'item')} />
              <div className="flex gap-3">
                {dhobi?.contact_phone && <PhoneButton phone={dhobi.contact_phone} />}
                <MapsButton query={dhobi?.address || dhobi?.name || 'dhobi'} />
              </div>
            </Card>
            <p className="text-center text-sm text-muted">The dhobi confirms the count in their own app when you hand the bag over.</p>
            <Button size="lg" block onClick={() => { markHandedOver(o.id); back() }}>I have handed it over</Button>
          </div>
        </div>
      )
    default:
      return (
        <>
          <PageHeader title={o.code} onBack={back} right={<div className="pr-2"><StatusChip status={o.status} /></div>} />
          <EmptyState title="Nothing to do here" text="This order is with the dhobi or already finished. You will see it here when it needs you." action={<Button onClick={back}>Back to tasks</Button>} />
        </>
      )
  }
}
