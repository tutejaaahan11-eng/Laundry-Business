import { useState } from 'react'
import { Check } from 'lucide-react'
import { BottomBar, Button, Card, PageHeader, Row, Textarea, cn, useToast } from '@/design/ui'
import { PhotoCapture } from '@/design/PhotoCapture'
import { submitAction } from '@/lib/offlineQueue'
import { plural } from '@/lib/format'
import type { Catalog } from '@/lib/catalog'
import type { Dhobi, OrderDetail } from '@/lib/types'
import { MapsButton, PhoneButton } from './TaskPage'

const CHECKS = [
  'Item count matches the bill',
  'Clothes are clean, no stains',
  'Ironing and folding look good',
  'Packed neatly in the bag',
  'No damage or missing buttons',
]

export default function CollectFlow({ order, dhobi, onDone, onBack }: {
  order: OrderDetail; dhobi: Dhobi | undefined; catalog: Catalog | undefined; onDone: () => void; onBack: () => void
}) {
  const toast = useToast()
  const [checked, setChecked] = useState<boolean[]>(CHECKS.map(() => false))
  const [files, setFiles] = useState<File[]>([])
  const [problem, setProblem] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const all = checked.every(Boolean)
  const qty = order.order_items.reduce((n, i) => n + (i.verified_qty ?? 0), 0)

  const go = async (ok: boolean) => {
    setBusy(true)
    try {
      await submitAction({
        orderId: order.id,
        label: `Collect ${order.code}`,
        photos: ok ? files.map((file) => ({ stage: 'qc' as const, file })) : [],
        fn: 'rider_collect_qc',
        args: { p_id: order.id, p_ok: ok, p_note: ok ? null : note.trim() },
      })
      toast(ok ? 'Out for delivery' : 'Problem reported to the team', ok ? 'success' : 'neutral')
      onDone()
    } catch (e) {
      toast((e as Error).message, 'danger')
      setBusy(false)
    }
  }

  return (
    <div className="pb-36">
      <PageHeader title={`Collect ${order.code}`} subtitle={order.dhobi_name ?? undefined} onBack={onBack} />
      <div className="space-y-5 px-4 pt-5">
        <Card className="space-y-3 p-5">
          <p className="text-lg font-bold">{order.dhobi_name}</p>
          {dhobi?.address && <p className="text-muted">{dhobi.address}</p>}
          <Row label="Items to collect" value={plural(qty, 'item')} />
          <div className="flex gap-3">
            {dhobi?.contact_phone && <PhoneButton phone={dhobi.contact_phone} />}
            <MapsButton query={dhobi?.address || dhobi?.name || 'dhobi'} />
          </div>
        </Card>

        <div>
          <h2 className="mb-3 text-lg font-bold">Quality check</h2>
          <Card className="divide-y divide-line">
            {CHECKS.map((c, i) => (
              <button key={c} type="button" role="checkbox" aria-checked={checked[i]}
                onClick={() => setChecked(checked.map((v, j) => (j === i ? !v : v)))}
                className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left">
                <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg border-2 transition-colors',
                  checked[i] ? 'border-success bg-success text-white' : 'border-line bg-surface')}>
                  {checked[i] && <Check className="size-5" strokeWidth={3} aria-hidden />}
                </span>
                <span className="text-base font-semibold">{c}</span>
              </button>
            ))}
          </Card>
        </div>

        <div>
          <h2 className="mb-3 text-lg font-bold">Photo of the packed bag</h2>
          <PhotoCapture big files={files} onChange={setFiles} max={3} label="Take photo" />
        </div>

        {problem ? (
          <Card className="space-y-3 p-5">
            <p className="font-bold">What is wrong?</p>
            <Textarea rows={3} placeholder="e.g. Stain on 2 shirts, please re-wash" value={note} onChange={(e) => setNote(e.target.value)} />
            <Button size="lg" variant="danger" block loading={busy} disabled={note.trim().length < 3} onClick={() => go(false)}>Report to the team</Button>
            <Button variant="ghost" block onClick={() => setProblem(false)}>Cancel</Button>
          </Card>
        ) : (
          <Button variant="secondary" size="lg" block onClick={() => setProblem(true)}>Something is wrong</Button>
        )}
      </div>

      <BottomBar>
        <Button size="lg" block loading={busy && !problem} disabled={!all || files.length === 0} className="h-16 text-lg" onClick={() => go(true)}>
          All good · Start delivery
        </Button>
      </BottomBar>
    </div>
  )
}
