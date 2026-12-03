import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Card, ErrorState, Field, ListSkeleton, PageHeader, QtyStepper, Select, Textarea, useToast } from '@/design/ui'
import { PhotoCapture } from '@/design/PhotoCapture'
import { useCatalog } from '@/lib/catalog'
import { useOrderDetail } from '@/lib/orders'
import { compressPhoto, uploadPhoto } from '@/lib/photos'
import { rpc } from '@/lib/supabase'
import { ISSUE_LABEL } from '@/lib/status'
import type { IssueType } from '@/lib/types'
import { itemName, serviceName } from '../shared/OrderBits'

const TYPES: IssueType[] = ['damage', 'loss', 'rewash', 'wrong_count', 'late', 'other']

export default function IssueForm() {
  const { id } = useParams()
  const nav = useNavigate()
  const loc = useLocation() as { state?: { type?: IssueType } }
  const qc = useQueryClient()
  const toast = useToast()
  const { data: catalog } = useCatalog()
  const order = useOrderDetail(id)
  const [type, setType] = useState<IssueType>(loc.state?.type ?? 'damage')
  const [lineId, setLineId] = useState('')
  const [qty, setQty] = useState(1)
  const [desc, setDesc] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)

  if (order.isLoading) return <><PageHeader title="Report a problem" onBack={() => nav(-1)} /><div className="p-4"><ListSkeleton rows={2} /></div></>
  if (!order.data) return <ErrorState message="We could not find this order." />
  const o = order.data

  const needsItem = type === 'damage' || type === 'loss'
  const line = o.order_items.find((i) => i.id === lineId)
  const maxQty = line ? (line.verified_qty ?? line.est_qty) : 1
  const valid = (!needsItem || (line && qty >= 1 && qty <= maxQty)) && (desc.trim().length >= 3 || files.length > 0)

  const submit = async () => {
    setBusy(true)
    try {
      await rpc('raise_issue', {
        p_id: o.id, p_type: type, p_desc: desc.trim() || null,
        p_order_item: needsItem ? lineId : null, p_qty: needsItem ? qty : 1,
      })
      for (const f of files) await uploadPhoto(o.id, 'issue', await compressPhoto(f))
      void qc.invalidateQueries()
      toast('Thanks. Our team will look into it.', 'success')
      nav(`/orders/${o.id}`, { replace: true })
    } catch (e) {
      toast((e as Error).message, 'danger')
      setBusy(false)
    }
  }

  return (
    <div className="pb-10">
      <PageHeader title="Report a problem" subtitle={o.code} onBack={() => nav(-1)} />
      <div className="space-y-5 px-4 pt-5">
        <Card className="space-y-4 p-5">
          <Field label="What happened?">
            {(fid) => (
              <Select id={fid} value={type} onChange={(e) => { setType(e.target.value as IssueType); setLineId('') }}>
                {TYPES.map((t) => <option key={t} value={t}>{ISSUE_LABEL[t]}</option>)}
              </Select>
            )}
          </Field>

          {needsItem && (
            <>
              <Field label="Which item?">
                {(fid) => (
                  <Select id={fid} value={lineId} onChange={(e) => { setLineId(e.target.value); setQty(1) }}>
                    <option value="">Select an item…</option>
                    {o.order_items.filter((i) => (i.verified_qty ?? i.est_qty) > 0).map((i) => (
                      <option key={i.id} value={i.id}>{itemName(catalog, i.item_id)} · {serviceName(catalog, i.service_id)}</option>
                    ))}
                  </Select>
                )}
              </Field>
              {line && (
                <div className="flex items-center justify-between">
                  <span className="font-semibold">How many pieces?</span>
                  <QtyStepper label="Pieces affected" value={qty} min={1} max={maxQty} onChange={setQty} />
                </div>
              )}
              {!o.insurance_opted && (
                <p className="rounded-xl bg-warning-soft px-3 py-2 text-sm font-medium text-warning">
                  This order did not have protection, so we can offer a re-wash or fix but not a cash payout.
                </p>
              )}
            </>
          )}

          <Field label="Tell us more">
            {(fid) => <Textarea id={fid} rows={4} placeholder="Describe the problem" value={desc} onChange={(e) => setDesc(e.target.value)} />}
          </Field>
          <div>
            <p className="mb-2 text-sm font-semibold">Photos</p>
            <PhotoCapture files={files} onChange={setFiles} max={4} />
          </div>
        </Card>
        <Button size="lg" block loading={busy} disabled={!valid} onClick={submit}>Send report</Button>
      </div>
    </div>
  )
}
