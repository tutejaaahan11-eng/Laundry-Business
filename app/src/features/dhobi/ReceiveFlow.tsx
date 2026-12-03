import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { Banner, BottomBar, Button, Card, ErrorState, ListSkeleton, PageHeader, QtyStepper, cn, useToast } from '@/design/ui'
import { PhotoCapture } from '@/design/PhotoCapture'
import { useCatalog } from '@/lib/catalog'
import { useOrderDetail } from '@/lib/orders'
import { submitAction } from '@/lib/offlineQueue'
import { plural } from '@/lib/format'
import { itemName, serviceName } from '../shared/OrderBits'

export default function ReceiveFlow() {
  const { id } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const { data: catalog } = useCatalog()
  const { data: o, isLoading, error, refetch } = useOrderDetail(id)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const back = () => nav('/dhobi')

  if (isLoading) return <><PageHeader title="Receive" onBack={back} /><div className="p-4"><ListSkeleton rows={2} /></div></>
  if (error || !o) return <><PageHeader title="Receive" onBack={back} /><ErrorState message={(error as Error)?.message ?? 'Not found'} onRetry={() => void refetch()} /></>

  const lines = o.order_items.filter((i) => (i.verified_qty ?? 0) > 0)
  const val = (lineId: string, fallback: number) => counts[lineId] ?? fallback
  const mismatch = lines.some((l) => val(l.id, l.verified_qty ?? 0) !== (l.verified_qty ?? 0))
  const total = lines.reduce((n, l) => n + val(l.id, l.verified_qty ?? 0), 0)
  const expected = lines.reduce((n, l) => n + (l.verified_qty ?? 0), 0)
  const ready = !mismatch || files.length > 0

  const submit = async () => {
    setBusy(true)
    try {
      await submitAction({
        orderId: o.id, label: `Receive ${o.code}`,
        photos: files.map((file) => ({ stage: 'dhobi_receipt' as const, file })),
        fn: 'dhobi_receive',
        args: { p_id: o.id, p_counts: lines.map((l) => ({ order_item_id: l.id, qty: val(l.id, l.verified_qty ?? 0) })) },
      })
      toast(mismatch ? 'Received. Count mismatch sent to the team' : 'Received', mismatch ? 'neutral' : 'success')
      back()
    } catch (e) {
      toast((e as Error).message, 'danger')
      setBusy(false)
    }
  }

  return (
    <div className="pb-36">
      <PageHeader title={`Receive ${o.code}`} onBack={back} />
      <div className="space-y-5 px-4 pt-5">
        <p className="text-muted">Count each item as you take it from the rider. The rider counted <strong className="text-ink">{plural(expected, 'piece')}</strong>.</p>

        <Card className="divide-y divide-line">
          {lines.map((l) => {
            const v = val(l.id, l.verified_qty ?? 0)
            const diff = v !== (l.verified_qty ?? 0)
            return (
              <div key={l.id} className="flex items-center justify-between gap-3 px-4 py-4">
                <div className="min-w-0">
                  <p className="text-lg font-semibold">{itemName(catalog, l.item_id)}</p>
                  <p className="text-sm text-muted">{serviceName(catalog, l.service_id)} · rider counted <strong className={cn(diff && 'text-danger')}>{l.verified_qty}</strong></p>
                </div>
                <QtyStepper size="lg" label={itemName(catalog, l.item_id)} max={200} value={v} onChange={(n) => setCounts({ ...counts, [l.id]: n })} />
              </div>
            )
          })}
        </Card>

        {mismatch && (
          <>
            <Banner tone="danger" icon={<AlertTriangle className="size-5" aria-hidden />}>
              Your count ({total}) is different from the rider&rsquo;s ({expected}). Take a photo of what you received. The team will sort it out.
            </Banner>
            <PhotoCapture big files={files} onChange={setFiles} max={4} label="Photo of clothes" />
          </>
        )}
      </div>
      <BottomBar>
        <Button size="lg" block loading={busy} disabled={!ready} className="h-16 text-lg" onClick={submit}>
          {mismatch ? 'Receive with mismatch' : `Confirm ${plural(total, 'piece')} received`}
        </Button>
      </BottomBar>
    </div>
  )
}
