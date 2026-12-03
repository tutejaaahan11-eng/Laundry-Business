import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, MessageCircle } from 'lucide-react'
import {
  Banner, Button, Card, Chip, ErrorState, Field, IconButton, Input, ListSkeleton, Row, Section, Select, Sheet,
  Textarea, useToast,
} from '@/design/ui'
import { PhotoGrid } from '@/design/PhotoCapture'
import { useCatalog, useDhobis } from '@/lib/catalog'
import { contactOf, payable, useOrderDetail, useOrderEvents, useOrderIssues, useOrderPhotos, useOrderRating } from '@/lib/orders'
import { rpc } from '@/lib/supabase'
import { ISSUE_LABEL, STATUS } from '@/lib/status'
import { dateTime, dayTime, friendlyDate, inr, slotRange } from '@/lib/format'
import { statusMessage, whatsappLink } from '@/lib/whatsapp'
import type { OrderStatus } from '@/lib/types'
import { BillSummary, ItemsTable, StatusChip } from '../shared/OrderBits'
import { nameOf, useProfiles } from './queries'

export default function AdminOrderDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { data: catalog } = useCatalog()
  const { data: dhobis } = useDhobis()
  const { data: profiles } = useProfiles()
  const order = useOrderDetail(id)
  const events = useOrderEvents(id)
  const photos = useOrderPhotos(id)
  const issues = useOrderIssues(id)
  const rating = useOrderRating(id)

  const [riderSel, setRiderSel] = useState('')
  const [dhobiSel, setDhobiSel] = useState('')
  const [forceOpen, setForceOpen] = useState(false)
  const [forceTo, setForceTo] = useState<OrderStatus>('SCHEDULED')
  const [forceWhy, setForceWhy] = useState('')
  const [busy, setBusy] = useState(false)

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try { await fn(); await qc.invalidateQueries(); toast(ok, 'success') }
    catch (e) { toast((e as Error).message, 'danger') }
    finally { setBusy(false) }
  }

  if (order.isLoading) return <ListSkeleton />
  if (order.error || !order.data) return <ErrorState message={(order.error as Error)?.message ?? 'Order not found'} onRetry={() => void order.refetch()} />

  const o = order.data
  const c = contactOf(o)
  const slot = catalog?.slots.find((s) => s.id === o.slot_id)
  const building = catalog?.buildings.find((b) => b.id === o.building_id)
  const riders = (profiles ?? []).filter((p) => p.role === 'rider' && p.active)
  const activeDhobis = (dhobis ?? []).filter((d) => d.active)
  const closed = ['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(o.status)
  const msg = c ? whatsappLink(c.phone, statusMessage(o, c.customer_name)) : null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <IconButton label="Back to orders" onClick={() => nav('/admin/orders')}><ArrowLeft className="size-5" aria-hidden /></IconButton>
        <h1 className="text-2xl font-bold">{o.code}</h1>
        <StatusChip status={o.status} />
        {o.count_mismatch && <Chip tone="warning">Count mismatch</Chip>}
        {o.has_open_issue && <Chip tone="warning">Open issue</Chip>}
        <div className="ml-auto flex gap-2">
          {msg && <a href={msg} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl bg-success px-4 text-sm font-semibold text-white"><MessageCircle className="size-4" aria-hidden />WhatsApp update</a>}
          <Button size="sm" variant="secondary" onClick={() => { setForceTo(o.status); setForceOpen(true) }}>Override status</Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          {o.count_mismatch && (
            <Banner tone="warning" icon={<AlertTriangle className="size-5" aria-hidden />}
              action={<div className="flex shrink-0 gap-2">
                <Button size="sm" variant="secondary" loading={busy} onClick={() => act(() => rpc('admin_resolve_mismatch', { p_id: o.id, p_accept: 'rider' }), 'Rider count accepted')}>Accept rider</Button>
                <Button size="sm" variant="secondary" loading={busy} onClick={() => act(() => rpc('admin_resolve_mismatch', { p_id: o.id, p_accept: 'dhobi' }), 'Dhobi count accepted. Bill updated')}>Accept dhobi</Button>
              </div>}>
              The dhobi counted differently from the rider. Compare the photos and choose whose count to accept. Accepting the dhobi count re-bills the customer.
            </Banner>
          )}

          <Section title="Items">
            <ItemsTable items={o.order_items} catalog={catalog} showDhobi />
            <Card className="p-5"><BillSummary order={o} /></Card>
          </Section>

          {(photos.data?.length ?? 0) > 0 && (
            <Section title="Photos">
              {(['pickup_bag', 'pickup_items', 'dhobi_receipt', 'ready', 'qc', 'delivery', 'issue'] as const).map((st) => {
                const list = (photos.data ?? []).filter((p) => p.stage === st)
                return list.length ? (
                  <div key={st} className="space-y-2"><p className="text-sm font-semibold capitalize text-muted">{st.replace('_', ' ')}</p><PhotoGrid photos={list} /></div>
                ) : null
              })}
            </Section>
          )}

          <Section title="Issues">
            {(issues.data?.length ?? 0) === 0 ? <p className="text-muted">No issues on this order.</p> : issues.data!.map((i) => (
              <Card key={i.id} className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-semibold">{ISSUE_LABEL[i.type]}</p>
                  {i.description && <p className="text-sm text-muted">{i.description}</p>}
                  <p className="text-xs text-faint">{dateTime(i.created_at)}</p>
                </div>
                <div className="text-right">
                  <Chip tone={i.status === 'open' ? 'warning' : i.status === 'rejected' ? 'danger' : 'success'}>{i.status}</Chip>
                  {i.payout_amount > 0 && <p className="mt-1 text-sm font-semibold">{inr(i.payout_amount)}</p>}
                </div>
              </Card>
            ))}
            <Button variant="secondary" onClick={() => nav('/admin/issues')}>Open issues board</Button>
          </Section>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-2 text-lg font-bold">Customer</h2>
            <Row label="Name" value={c?.customer_name} />
            <Row label="Phone" value={c ? <a className="text-brand underline" href={`tel:${c.phone}`}>{c.phone}</a> : '-'} />
            <Row label="Address" value={`${building?.name ?? ''}, ${c?.room ?? ''}`} />
            {c?.landmark_note && <Row label="Landmark" value={c.landmark_note} />}
            {o.customer_note && <Row label="Note" value={o.customer_note} />}
            <Row label="Pickup" value={`${friendlyDate(o.pickup_date)}${slot ? `, ${slotRange(slot)}` : ''}`} />
            <Row label="Protection" value={o.insurance_opted ? `Yes (${inr(o.insurance_fee)})` : 'No'} />
            <Row label="Bill confirmed" value={o.bill_confirmed_at ? dateTime(o.bill_confirmed_at) : 'Not yet'} />
            <Row label="Total" value={inr(payable(o))} />
          </Card>

          <Card className="space-y-4 p-5">
            <h2 className="text-lg font-bold">Assignment</h2>
            <Row label="Rider" value={o.rider_name ?? '-'} />
            <Row label="Dhobi" value={o.dhobi_name ?? '-'} />
            <Row label="Customer due" value={o.due_at ? dayTime(o.due_at) : '-'} />
            <Row label="Dhobi due" value={o.dhobi_due_at ? dayTime(o.dhobi_due_at) : '-'} />
            {!closed && (
              <div className="space-y-3 border-t border-line pt-4">
                <Field label={o.rider_id ? 'Change rider' : 'Rider'}>
                  {(fid) => <Select id={fid} value={riderSel} onChange={(e) => setRiderSel(e.target.value)}><option value="">Keep current</option>{riders.map((r) => <option key={r.id} value={r.id}>{r.full_name}</option>)}</Select>}
                </Field>
                <Field label={o.dhobi_id ? 'Change dhobi' : 'Dhobi'}>
                  {(fid) => <Select id={fid} value={dhobiSel || (!o.dhobi_id ? building?.default_dhobi_id ?? '' : '')} onChange={(e) => setDhobiSel(e.target.value)}><option value="">Keep current</option>{activeDhobis.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>}
                </Field>
                <Button block loading={busy} disabled={!riderSel && !dhobiSel && !(building?.default_dhobi_id && !o.dhobi_id)}
                  onClick={() => act(async () => {
                    await rpc('assign_order', { p_id: o.id, p_rider: riderSel || null, p_dhobi: dhobiSel || (!o.dhobi_id ? building?.default_dhobi_id : null) || null })
                    setRiderSel(''); setDhobiSel('')
                  }, 'Assignment saved')}>{o.status === 'PLACED' ? 'Assign and schedule' : 'Save changes'}</Button>
              </div>
            )}
          </Card>

          {rating.data && (
            <Card className="p-5">
              <h2 className="mb-2 text-lg font-bold">Rating</h2>
              <Row label="Clothes" value={`${rating.data.dhobi_stars} / 5`} />
              <Row label="Rider" value={`${rating.data.rider_stars} / 5`} />
              {rating.data.comment && <p className="mt-2 text-sm text-muted">&ldquo;{rating.data.comment}&rdquo;</p>}
            </Card>
          )}

          <Card className="p-5">
            <h2 className="mb-4 text-lg font-bold">History</h2>
            <ol className="space-y-3">
              {(events.data ?? []).map((e) => (
                <li key={e.id} className="text-sm">
                  <p className="font-semibold">{e.note ?? (e.to_status ? STATUS[e.to_status as OrderStatus]?.label : '')}</p>
                  <p className="text-xs text-muted">{dateTime(e.created_at)} · {nameOf(profiles, e.actor_id)}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <Sheet open={forceOpen} onClose={() => setForceOpen(false)} title="Override status">
        <div className="space-y-4">
          <Banner tone="warning">Use this only to fix a mistake. It skips the normal checks and is recorded in the history.</Banner>
          <Field label="Set status to">
            {(fid) => <Select id={fid} value={forceTo} onChange={(e) => setForceTo(e.target.value as OrderStatus)}>{(Object.keys(STATUS) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}</Select>}
          </Field>
          <Field label="Reason (required)">{(fid) => <Textarea id={fid} rows={3} value={forceWhy} onChange={(e) => setForceWhy(e.target.value)} />}</Field>
          <Button block size="lg" loading={busy} disabled={forceWhy.trim().length < 3}
            onClick={() => act(async () => { await rpc('admin_force_status', { p_id: o.id, p_to: forceTo, p_reason: forceWhy }); setForceOpen(false); setForceWhy('') }, 'Status updated')}>Apply</Button>
        </div>
      </Sheet>
    </div>
  )
}

export { Input }
