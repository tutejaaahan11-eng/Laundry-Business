import { useState } from 'react'
import { Plus } from 'lucide-react'
import {
  BottomBar, Button, Card, Divider, PageHeader, QtyStepper, Row, Select, Sheet, StepDots, useToast,
} from '@/design/ui'
import { PhotoCapture } from '@/design/PhotoCapture'
import { submitAction } from '@/lib/offlineQueue'
import { inr, plural } from '@/lib/format'
import type { Catalog } from '@/lib/catalog'
import type { Building, OrderContact, OrderDetail } from '@/lib/types'
import { itemName, serviceName } from '../shared/OrderBits'
import { MapsButton, PhoneButton } from './TaskPage'

const STEPS = ['Arrive', 'Count', 'Photos', 'Bill']

interface Line { key: string; serviceId: string; itemId: string; price: number; asked: number }

export default function PickupFlow({ order, contact, building, catalog, onDone, onBack }: {
  order: OrderDetail; contact: OrderContact | null; building: Building | undefined
  catalog: Catalog | undefined; onDone: () => void; onBack: () => void
}) {
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [extra, setExtra] = useState<Line[]>([])
  const base: Line[] = order.order_items.map((i) => ({
    key: `${i.service_id}|${i.item_id}`, serviceId: i.service_id, itemId: i.item_id, price: i.unit_price, asked: i.est_qty,
  }))
  const lines = [...base, ...extra]
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(order.order_items.map((i) => [`${i.service_id}|${i.item_id}`, i.est_qty])))
  const [files, setFiles] = useState<File[]>([])
  const [addOpen, setAddOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const total = lines.reduce((n, l) => n + (counts[l.key] ?? 0) * l.price, 0)
  const pieces = lines.reduce((n, l) => n + (counts[l.key] ?? 0), 0)
  const fee = order.insurance_fee
  const address = [building?.name, building?.address].filter(Boolean).join(', ')

  const submit = async (agreed: boolean) => {
    setBusy(true)
    try {
      await submitAction({
        orderId: order.id,
        label: `Pickup ${order.code}`,
        photos: files.map((file) => ({ stage: 'pickup_bag' as const, file })),
        fn: 'rider_pickup',
        args: {
          p_id: order.id,
          p_bill_agreed: agreed,
          p_counts: lines.map((l) => ({ service_id: l.serviceId, item_id: l.itemId, qty: counts[l.key] ?? 0 })),
        },
      })
      toast('Pickup saved', 'success')
      onDone()
    } catch (e) {
      toast((e as Error).message, 'danger')
      setBusy(false)
    }
  }

  return (
    <div className="pb-36">
      <PageHeader title={`Pickup ${order.code}`} onBack={step === 0 ? onBack : () => setStep(step - 1)} />
      <div className="space-y-5 px-4 pt-5">
        <StepDots step={step} total={STEPS.length} labels={STEPS} />

        {step === 0 && (
          <>
            <Card className="space-y-3 p-5">
              <p className="text-xl font-bold">{contact?.customer_name}</p>
              <p className="text-lg">{building?.name}{contact?.room ? `, ${contact.room}` : ''}</p>
              {building?.address && <p className="text-muted">{building.address}</p>}
              {contact?.landmark_note && <p className="rounded-xl bg-sky px-3 py-2 text-sm">Note: {contact.landmark_note}</p>}
              {order.customer_note && <p className="rounded-xl bg-sky px-3 py-2 text-sm">Customer note: {order.customer_note}</p>}
              <div className="flex gap-3 pt-1">
                {contact && <PhoneButton phone={contact.phone} />}
                <MapsButton query={address || 'Juhu, Mumbai'} />
              </div>
            </Card>
            <Card className="p-5">
              <p className="mb-1 font-bold">Customer booked</p>
              {order.order_items.map((i) => (
                <Row key={i.id} label={`${itemName(catalog, i.item_id)} · ${serviceName(catalog, i.service_id)}`} value={`\u00D7 ${i.est_qty}`} />
              ))}
            </Card>
          </>
        )}

        {step === 1 && (
          <>
            <p className="text-muted">Count each item with the customer. Change the number if it is different.</p>
            <Card className="divide-y divide-line">
              {lines.map((l) => (
                <div key={l.key} className="flex items-center justify-between gap-3 px-4 py-4">
                  <div className="min-w-0">
                    <p className="text-lg font-semibold">{itemName(catalog, l.itemId)}</p>
                    <p className="text-sm text-muted">{serviceName(catalog, l.serviceId)} · {inr(l.price)} · asked {l.asked}</p>
                  </div>
                  <QtyStepper size="lg" label={itemName(catalog, l.itemId)} max={200} value={counts[l.key] ?? 0}
                    onChange={(n) => setCounts({ ...counts, [l.key]: n })} />
                </div>
              ))}
            </Card>
            <Button variant="secondary" size="lg" block icon={<Plus className="size-5" aria-hidden />} onClick={() => setAddOpen(true)}>
              Add another item
            </Button>
          </>
        )}

        {step === 2 && (
          <>
            <p className="text-muted">Take a clear photo of the bag or the clothes. It protects you and the customer.</p>
            <PhotoCapture big files={files} onChange={setFiles} max={4} label="Take photo" />
            {files.length === 0 && <p className="text-sm font-semibold text-warning">At least one photo is needed.</p>}
          </>
        )}

        {step === 3 && (
          <>
            <Card className="p-5">
              {lines.filter((l) => (counts[l.key] ?? 0) > 0).map((l) => (
                <Row key={l.key} label={`${counts[l.key]} \u00D7 ${itemName(catalog, l.itemId)}`} value={inr((counts[l.key] ?? 0) * l.price)} />
              ))}
              <Divider />
              <Row label={`Items (${plural(pieces, 'piece')})`} value={inr(total)} />
              {fee > 0 && <Row label="Protection" value={inr(fee)} />}
              <Row label="Customer pays" value={inr(total + fee)} strong />
            </Card>
            <p className="text-center text-sm text-muted">Show this bill to the customer. If they agree, tap the first button.</p>
          </>
        )}
      </div>

      <BottomBar summary={step === 1 || step === 2 ? (
        <div><p className="text-xs font-semibold uppercase tracking-wide text-muted">{plural(pieces, 'item')}</p><p className="text-xl font-bold">{inr(total)}</p></div>
      ) : undefined}>
        {step < 3 ? (
          <Button size="lg" block={step === 0} className={step === 0 ? 'h-16 text-xl' : 'h-16 min-w-36 text-lg'}
            disabled={(step === 1 && pieces === 0) || (step === 2 && files.length === 0)}
            onClick={() => setStep(step + 1)}>
            {step === 0 ? "I've arrived" : 'Next'}
          </Button>
        ) : (
          <div className="grid w-full gap-3">
            <Button size="lg" loading={busy} className="h-16 text-lg" onClick={() => submit(true)}>Customer agrees · Confirm pickup</Button>
            <Button size="lg" variant="secondary" disabled={busy} onClick={() => submit(false)}>Customer will confirm in the app</Button>
          </div>
        )}
      </BottomBar>

      <AddItemSheet open={addOpen} onClose={() => setAddOpen(false)} catalog={catalog}
        onAdd={(serviceId, itemId, price) => {
          const key = `${serviceId}|${itemId}`
          if (!lines.some((l) => l.key === key)) setExtra((e) => [...e, { key, serviceId, itemId, price, asked: 0 }])
          setCounts((c) => ({ ...c, [key]: (c[key] ?? 0) + 1 }))
          setAddOpen(false)
        }} />
    </div>
  )
}

function AddItemSheet({ open, onClose, catalog, onAdd }: {
  open: boolean; onClose: () => void; catalog: Catalog | undefined
  onAdd: (serviceId: string, itemId: string, price: number) => void
}) {
  const services = catalog?.services.filter((s) => s.active) ?? []
  const [svc, setSvc] = useState('')
  const [item, setItem] = useState('')
  const sid = svc || services[0]?.id || ''
  const options = (catalog?.items ?? []).filter((i) => catalog?.prices.some((p) => p.service_id === sid && p.item_id === i.id))
  const price = catalog?.prices.find((p) => p.service_id === sid && p.item_id === item)?.price
  return (
    <Sheet open={open} onClose={onClose} title="Add an item">
      <div className="space-y-4">
        <Select aria-label="Service" value={sid} onChange={(e) => { setSvc(e.target.value); setItem('') }}>
          {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        <Select aria-label="Item" value={item} onChange={(e) => setItem(e.target.value)}>
          <option value="">Choose item…</option>
          {options.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </Select>
        <Button size="lg" block disabled={!item || price == null} onClick={() => onAdd(sid, item, price!)}>
          Add {price != null ? `· ${inr(price)}` : ''}
        </Button>
      </div>
    </Sheet>
  )
}
