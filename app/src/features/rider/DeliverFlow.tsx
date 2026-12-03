import { useState } from 'react'
import { BottomBar, Button, Card, Divider, PageHeader, Row, Segmented, useToast } from '@/design/ui'
import { PhotoCapture } from '@/design/PhotoCapture'
import { submitAction } from '@/lib/offlineQueue'
import { inr } from '@/lib/format'
import type { Building, OrderContact, OrderDetail } from '@/lib/types'
import { MapsButton, PhoneButton } from './TaskPage'

export default function DeliverFlow({ order, contact, building, onDone, onBack }: {
  order: OrderDetail; contact: OrderContact | null; building: Building | undefined; onDone: () => void; onBack: () => void
}) {
  const toast = useToast()
  const [method, setMethod] = useState<'cash' | 'upi'>('cash')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const items = order.final_total ?? order.est_total
  const owed = items + order.insurance_fee
  const address = [building?.name, building?.address].filter(Boolean).join(', ')

  const submit = async () => {
    setBusy(true)
    try {
      await submitAction({
        orderId: order.id,
        label: `Delivery ${order.code}`,
        photos: files.map((file) => ({ stage: 'delivery' as const, file })),
        fn: 'rider_deliver',
        args: { p_id: order.id, p_method: method, p_amount: owed },
      })
      toast(`Delivered. ${inr(owed)} collected`, 'success')
      onDone()
    } catch (e) {
      toast((e as Error).message, 'danger')
      setBusy(false)
    }
  }

  return (
    <div className="pb-36">
      <PageHeader title={`Deliver ${order.code}`} onBack={onBack} />
      <div className="space-y-5 px-4 pt-5">
        <Card className="space-y-3 p-5">
          <p className="text-xl font-bold">{contact?.customer_name}</p>
          <p className="text-lg">{building?.name}{contact?.room ? `, ${contact.room}` : ''}</p>
          {contact?.landmark_note && <p className="rounded-xl bg-sky px-3 py-2 text-sm">Note: {contact.landmark_note}</p>}
          <div className="flex gap-3 pt-1">
            {contact && <PhoneButton phone={contact.phone} />}
            <MapsButton query={address || 'Juhu, Mumbai'} />
          </div>
        </Card>

        <Card className="p-5">
          <Row label="Items" value={inr(items)} />
          {order.insurance_fee > 0 && <Row label="Protection" value={inr(order.insurance_fee)} />}
          <Divider />
          <div className="flex items-baseline justify-between py-2">
            <span className="font-semibold">Collect</span>
            <span className="text-4xl font-bold tabular-nums">{inr(owed)}</span>
          </div>
          <Segmented value={method} onChange={setMethod} options={[{ value: 'cash', label: 'Cash' }, { value: 'upi', label: 'UPI' }]} />
          {method === 'upi' && <p className="mt-3 text-sm text-muted">Confirm the UPI payment has arrived before you tap Delivered.</p>}
        </Card>

        <div>
          <h2 className="mb-1 text-lg font-bold">Delivery photo <span className="text-sm font-medium text-muted">(optional)</span></h2>
          <p className="mb-3 text-sm text-muted">A photo of the bag at the door helps if there is a question later.</p>
          <PhotoCapture big files={files} onChange={setFiles} max={2} label="Take photo" />
        </div>
      </div>
      <BottomBar>
        <Button size="lg" block loading={busy} className="h-16 text-lg" onClick={submit}>
          Delivered · {inr(owed)} collected
        </Button>
      </BottomBar>
    </div>
  )
}
