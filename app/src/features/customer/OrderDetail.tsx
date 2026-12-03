import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Flag, MessageCircle, Star, XCircle } from 'lucide-react'
import {
  Banner, Button, Card, Chip, ConfirmSheet, ErrorState, ListSkeleton, PageHeader, Row, Section, Sheet,
  StarInput, Textarea, Timeline, useToast, type TimelineStep,
} from '@/design/ui'
import { PhotoGrid } from '@/design/PhotoCapture'
import { useCatalog } from '@/lib/catalog'
import {
  statusTimes, useOrderDetail, useOrderEvents, useOrderIssues, useOrderPhotos, useOrderRating,
} from '@/lib/orders'
import { rpc } from '@/lib/supabase'
import { CUSTOMER_STEPS, ISSUE_LABEL, STATUS, customerStepIndex } from '@/lib/status'
import { dateTime, dayTime, friendlyDate, inr, slotRange } from '@/lib/format'
import { whatsappLink } from '@/lib/whatsapp'
import { BillSummary, ItemsTable, StatusChip, itemName } from '../shared/OrderBits'
import { SUPPORT_PHONE } from './Help'

export default function OrderDetailPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const loc = useLocation() as { state?: { placed?: boolean } }
  const qc = useQueryClient()
  const toast = useToast()
  const { data: catalog } = useCatalog()
  const order = useOrderDetail(id)
  const events = useOrderEvents(id)
  const photos = useOrderPhotos(id)
  const issues = useOrderIssues(id)
  const rating = useOrderRating(id)

  const [confirmCancel, setConfirmCancel] = useState(false)
  const [rateOpen, setRateOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const refresh = () => qc.invalidateQueries({ predicate: (q) => ['orders', 'order', 'events', 'issues'].includes(String(q.queryKey[0])) })
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true)
    try { await fn(); await refresh(); if (ok) toast(ok, 'success') }
    catch (e) { toast((e as Error).message, 'danger') }
    finally { setBusy(false) }
  }

  if (order.isLoading) return <><PageHeader title="Order" onBack={() => nav('/orders')} /><div className="p-4"><ListSkeleton /></div></>
  if (order.error || !order.data) {
    return <><PageHeader title="Order" onBack={() => nav('/orders')} /><ErrorState message={(order.error as Error)?.message ?? 'Order not found'} onRetry={() => void order.refetch()} /></>
  }

  const o = order.data
  const slot = catalog?.slots.find((s) => s.id === o.slot_id)
  const times = statusTimes(events.data)
  const cancelled = o.status === 'CANCELLED'
  const idx = customerStepIndex(o.status)
  const pickedUp = !['PLACED', 'SCHEDULED', 'CANCELLED'].includes(o.status)
  const delivered = o.status === 'DELIVERED' || o.status === 'COMPLETED'
  const needsBill = o.final_total != null && !o.bill_confirmed_at && !cancelled
  const canCancel = o.status === 'PLACED' || o.status === 'SCHEDULED'

  const steps: TimelineStep[] = CUSTOMER_STEPS.map((s, i) => {
    const t = s.status === 'IN_PROCESS' ? (times.IN_PROCESS ?? times.AT_DHOBI) : times[s.status]
    return {
      label: s.label,
      time: t ? dayTime(t) : s.status === 'SCHEDULED' && !times.SCHEDULED ? 'We will confirm shortly' : null,
      note: s.status === 'SCHEDULED' && !times.PICKED_UP ? `${friendlyDate(o.pickup_date)}${slot ? `, ${slotRange(slot)}` : ''}` : null,
      state: delivered ? 'done' : i < idx ? 'done' : i === idx ? 'current' : 'todo',
    }
  })

  return (
    <div className="pb-10">
      <PageHeader title={o.code} subtitle={STATUS[o.status].customer} onBack={() => nav('/orders')} right={<div className="pr-2"><StatusChip status={o.status} customer /></div>} />
      <div className="space-y-6 px-4 pt-5">
        {loc.state?.placed && (
          <Banner tone="success">Order placed. We will confirm your pickup shortly.</Banner>
        )}

        {needsBill && (
          <Card className="space-y-3 border-brand/30 bg-sky/50 p-5">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 size-5 text-brand" aria-hidden />
              <div>
                <p className="font-bold">Please confirm your bill</p>
                <p className="text-sm text-muted">
                  The rider counted your clothes. Your total is <strong className="text-ink">{inr((o.final_total ?? 0) + o.insurance_fee)}</strong>
                  {o.final_total !== o.est_total && <> (you estimated {inr(o.est_total + o.insurance_fee)})</>}.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button loading={busy} onClick={() => act(() => rpc('confirm_bill', { p_id: o.id }), 'Bill confirmed')}>Confirm</Button>
              <Button variant="secondary" onClick={() => nav(`/orders/${o.id}/issue`, { state: { type: 'wrong_count' } })}>Something is wrong</Button>
            </div>
          </Card>
        )}

        {delivered && !rating.data && (
          <Card className="flex items-center gap-4 p-5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning"><Star className="size-6" aria-hidden /></span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">How did we do?</p>
              <p className="text-sm text-muted">Rate your clothes and the rider.</p>
            </div>
            <Button size="sm" onClick={() => setRateOpen(true)}>Rate</Button>
          </Card>
        )}

        {cancelled ? (
          <Card className="flex items-start gap-3 p-5">
            <XCircle className="mt-0.5 size-6 text-danger" aria-hidden />
            <div>
              <p className="font-bold">This order was cancelled</p>
              {o.cancel_reason && <p className="text-sm text-muted">{o.cancel_reason}</p>}
            </div>
          </Card>
        ) : (
          <Section title="Status">
            <Card className="space-y-5 p-5">
              {o.due_at && !delivered && (
                <div className="rounded-xl bg-sky px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Expected back by</p>
                  <p className="text-lg font-bold">{dayTime(o.due_at)}</p>
                </div>
              )}
              <Timeline steps={steps} />
            </Card>
          </Section>
        )}

        {(o.rider_name || o.dhobi_name) && !cancelled && (
          <Card className="p-5">
            {o.rider_name && <Row label="Rider" value={o.rider_name.split(' ')[0]} />}
            {o.dhobi_name && <Row label="Washed by" value={o.dhobi_name} />}
          </Card>
        )}

        <Section title="Your clothes">
          <ItemsTable items={o.order_items} catalog={catalog} />
          {o.order_items.some((i) => i.verified_qty != null && i.verified_qty !== i.est_qty) && (
            <p className="text-sm text-muted">Highlighted counts differ from what you booked. We bill what the rider counted.</p>
          )}
          {o.insurance_opted && (
            <Card className="space-y-1 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold"><CheckCircle2 className="size-4 text-success" aria-hidden /> Protection added</p>
              <p className="text-sm text-muted">
                Covered up to your declared values:{' '}
                {o.order_items.filter((i) => i.declared_value > 0).map((i) => `${itemName(catalog, i.item_id)} ${inr(i.declared_value)}`).join(', ')}
              </p>
            </Card>
          )}
          <Card className="p-5"><BillSummary order={o} /></Card>
        </Section>

        {(photos.data?.length ?? 0) > 0 && (
          <Section title="Photos">
            <PhotoGrid photos={(photos.data ?? []).filter((p) => p.stage !== 'dhobi_receipt')} />
          </Section>
        )}

        {(issues.data?.length ?? 0) > 0 && (
          <Section title="Your reports">
            <div className="space-y-3">
              {issues.data!.map((i) => (
                <Card key={i.id} className="space-y-2 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold">{ISSUE_LABEL[i.type]}</p>
                    <Chip tone={i.status === 'open' ? 'warning' : i.status === 'rejected' ? 'danger' : 'success'}>
                      {i.status === 'open' ? 'In review' : i.status === 'approved' ? 'Approved' : i.status === 'rejected' ? 'Not approved' : 'Resolved'}
                    </Chip>
                  </div>
                  {i.description && <p className="text-sm text-muted">{i.description}</p>}
                  {i.payout_amount > 0 && <p className="text-sm font-semibold text-success">Compensation: {inr(i.payout_amount)}</p>}
                  {i.resolution_note && <p className="text-sm text-muted">Our note: {i.resolution_note}</p>}
                  <p className="text-xs text-faint">Reported {dateTime(i.created_at)}</p>
                </Card>
              ))}
            </div>
          </Section>
        )}

        <Section>
          <div className="space-y-3">
            {pickedUp && !cancelled && (
              <Button variant="secondary" block icon={<Flag className="size-5" aria-hidden />} onClick={() => nav(`/orders/${o.id}/issue`)}>
                Report a problem
              </Button>
            )}
            {SUPPORT_PHONE && (
              <Button variant="secondary" block icon={<MessageCircle className="size-5" aria-hidden />}
                onClick={() => window.open(whatsappLink(SUPPORT_PHONE, `Hi Spinly, about my order ${o.code}: `), '_blank')}>
                Message us on WhatsApp
              </Button>
            )}
            {canCancel && <Button variant="ghost" block className="text-danger" onClick={() => setConfirmCancel(true)}>Cancel order</Button>}
          </div>
        </Section>
      </div>

      <ConfirmSheet open={confirmCancel} danger title="Cancel this order?" text="We will not pick up your clothes. You can book again any time."
        confirmLabel="Yes, cancel order" loading={busy} onClose={() => setConfirmCancel(false)}
        onConfirm={() => act(async () => { await rpc('cancel_order', { p_id: o.id, p_reason: 'Cancelled by customer' }); setConfirmCancel(false) }, 'Order cancelled')} />

      <RateSheet open={rateOpen} onClose={() => setRateOpen(false)} busy={busy}
        onSubmit={(d, r, c) => act(async () => { await rpc('rate_order', { p_id: o.id, p_dhobi: d, p_rider: r, p_comment: c || null }); setRateOpen(false) }, 'Thanks for your feedback')} />
    </div>
  )
}

function RateSheet({ open, onClose, onSubmit, busy }: {
  open: boolean; onClose: () => void; busy: boolean; onSubmit: (dhobi: number, rider: number, comment: string) => void
}) {
  const [d, setD] = useState(0)
  const [r, setR] = useState(0)
  const [c, setC] = useState('')
  return (
    <Sheet open={open} onClose={onClose} title="Rate your order">
      <div className="space-y-5">
        <div><p className="mb-1 font-semibold">How clean and well pressed were your clothes?</p><StarInput label="Clothes quality" value={d} onChange={setD} /></div>
        <div><p className="mb-1 font-semibold">How was the rider?</p><StarInput label="Rider" value={r} onChange={setR} /></div>
        <Textarea placeholder="Anything else? (optional)" rows={3} value={c} onChange={(e) => setC(e.target.value)} />
        <Button size="lg" block loading={busy} disabled={!d || !r} onClick={() => onSubmit(d, r, c)}>Submit</Button>
      </div>
    </Sheet>
  )
}
