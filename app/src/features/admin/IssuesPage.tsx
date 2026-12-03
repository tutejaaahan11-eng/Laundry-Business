import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Flag } from 'lucide-react'
import { Banner, Button, Card, Chip, EmptyState, ErrorState, Field, Input, ListSkeleton, Segmented, Sheet, Textarea, useToast } from '@/design/ui'
import { PhotoGrid } from '@/design/PhotoCapture'
import { useCatalog } from '@/lib/catalog'
import { contactOf, useOrderDetail, useOrderPhotos } from '@/lib/orders'
import { rpc } from '@/lib/supabase'
import { ISSUE_LABEL } from '@/lib/status'
import { dateTime, inr } from '@/lib/format'
import type { Issue } from '@/lib/types'
import { itemName } from '../shared/OrderBits'
import { AdminTitle } from './shared'
import { useAllIssues } from './queries'

export default function IssuesPage() {
  const nav = useNavigate()
  const { data, isLoading, error, refetch } = useAllIssues()
  const [tab, setTab] = useState<'open' | 'closed'>('open')
  const [sel, setSel] = useState<Issue | null>(null)
  const list = (data ?? []).filter((i) => (tab === 'open' ? i.status === 'open' : i.status !== 'open'))

  return (
    <div>
      <AdminTitle title="Issues & claims" subtitle="Review reports, photos and protection claims" />
      <div className="mb-4 max-w-xs"><Segmented value={tab} onChange={setTab} options={[{ value: 'open', label: `Open (${(data ?? []).filter((i) => i.status === 'open').length})` }, { value: 'closed', label: 'Closed' }]} /></div>
      {isLoading ? <ListSkeleton /> : error ? <ErrorState message={(error as Error).message} onRetry={() => void refetch()} /> :
        list.length === 0 ? <Card><EmptyState icon={<Flag className="size-7" aria-hidden />} title={tab === 'open' ? 'No open issues' : 'Nothing closed yet'} /></Card> : (
          <div className="space-y-3">
            {list.map((i) => (
              <Card key={i.id} onClick={() => setSel(i)} className="flex items-center justify-between gap-4 p-4">
                <div className="min-w-0">
                  <p className="font-bold">{ISSUE_LABEL[i.type]}</p>
                  <p className="truncate text-sm text-muted">{i.description ?? 'No description'}</p>
                  <p className="text-xs text-faint">{dateTime(i.created_at)}</p>
                </div>
                <Chip tone={i.status === 'open' ? 'warning' : i.status === 'rejected' ? 'danger' : 'success'}>{i.status}{i.payout_amount > 0 ? ` · ${inr(i.payout_amount)}` : ''}</Chip>
              </Card>
            ))}
          </div>
        )}
      {sel && <IssueSheet issue={sel} onClose={() => setSel(null)} onOpenOrder={() => nav(`/admin/orders/${sel.order_id}`)} />}
    </div>
  )
}

function IssueSheet({ issue, onClose, onOpenOrder }: { issue: Issue; onClose: () => void; onOpenOrder: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const { data: catalog } = useCatalog()
  const order = useOrderDetail(issue.order_id)
  const photos = useOrderPhotos(issue.order_id)
  const [payout, setPayout] = useState('')
  const [note, setNote] = useState(issue.resolution_note ?? '')
  const [busy, setBusy] = useState(false)

  const o = order.data
  const line = o?.order_items.find((i) => i.id === issue.order_item_id)
  const hard = catalog?.settings.insurance_piece_cap ?? 500
  const cap = line && o?.insurance_opted ? Math.min(line.declared_value, hard) * issue.qty_affected : 0
  const isOpen = issue.status === 'open'

  const resolve = async (status: 'approved' | 'rejected' | 'resolved') => {
    setBusy(true)
    try {
      await rpc('resolve_issue', { p_id: issue.id, p_status: status, p_payout: status === 'approved' ? Number(payout || 0) : 0, p_note: note || null })
      await qc.invalidateQueries()
      toast('Issue updated', 'success')
      onClose()
    } catch (e) { toast((e as Error).message, 'danger'); setBusy(false) }
  }

  return (
    <Sheet open onClose={onClose} title={ISSUE_LABEL[issue.type]}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{dateTime(issue.created_at)} · Order <button type="button" className="font-semibold text-brand underline" onClick={onOpenOrder}>{o?.code ?? '...'}</button> · {o ? contactOf(o)?.customer_name : ''}</p>
        {issue.description && <p className="rounded-xl bg-sky p-3">{issue.description}</p>}
        {line && (
          <Card className="p-4 text-sm">
            <p className="font-semibold">{itemName(catalog, line.item_id)} × {issue.qty_affected}</p>
            <p className="text-muted">Declared value {inr(line.declared_value)} per piece · {o?.insurance_opted ? 'protected' : 'not protected'}</p>
            {o?.insurance_opted && <p className="mt-1 font-semibold">Maximum payout {inr(cap)}</p>}
          </Card>
        )}
        <PhotoGrid photos={(photos.data ?? []).filter((p) => p.stage === 'issue' || p.stage === 'pickup_bag' || p.stage === 'pickup_items')} />
        {isOpen ? (
          <>
            {o && !o.insurance_opted && (issue.type === 'damage' || issue.type === 'loss') && <Banner tone="warning">Not protected. You can only mark this resolved (re-wash or goodwill), not pay money.</Banner>}
            {cap > 0 && (
              <Field label={`Payout (up to ${inr(cap)})`}>
                {(fid) => <Input id={fid} inputMode="numeric" placeholder="0" value={payout} onChange={(e) => setPayout(e.target.value.replace(/\D/g, ''))} />}
              </Field>
            )}
            <Field label="Note to customer">{(fid) => <Textarea id={fid} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Button loading={busy} disabled={cap === 0 || !Number(payout)} onClick={() => resolve('approved')}>Approve payout</Button>
              <Button variant="secondary" loading={busy} onClick={() => resolve('resolved')}>Mark resolved</Button>
              <Button variant="danger" loading={busy} onClick={() => resolve('rejected')}>Reject</Button>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">Closed as <strong>{issue.status}</strong>{issue.payout_amount > 0 ? ` with ${inr(issue.payout_amount)} payout` : ''}.{issue.resolution_note ? ` ${issue.resolution_note}` : ''}</p>
        )}
      </div>
    </Sheet>
  )
}
