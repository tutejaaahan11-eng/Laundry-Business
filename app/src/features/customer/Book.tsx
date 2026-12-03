import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { Clock, MapPin, ShieldCheck } from 'lucide-react'
import {
  BottomBar, Button, Card, Divider, Field, FullScreenLoader, Input, PageHeader, QtyStepper, Row, Section,
  StepDots, Switch, Textarea, cn, useToast,
} from '@/design/ui'
import { useCatalog, type Catalog } from '@/lib/catalog'
import { useAuth } from '@/lib/auth'
import { rpc } from '@/lib/supabase'
import {
  addDaysIso, friendlyDate, inr, isSlotOpen, istToday, plural, shortDate, slotRange,
} from '@/lib/format'

interface Draft {
  qty: Record<string, number>
  insured: boolean
  decl: Record<string, string>
  date: string
  slotId: string
  room: string
  note: string
}

const KEY = 'spinly-draft-v1'
const STEPS = ['Items', 'Protection', 'Pickup', 'Review']
const k = (s: string, i: string) => `${s}|${i}`

function loadDraft(room: string): Draft {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Draft | null
    if (d && d.qty) return d
  } catch { /* ignore */ }
  return { qty: {}, insured: false, decl: {}, date: '', slotId: '', room, note: '' }
}

export default function Book() {
  const nav = useNavigate()
  const loc = useLocation() as { state?: { service?: string } }
  const toast = useToast()
  const qc = useQueryClient()
  const { profile } = useAuth()
  const { data: catalog } = useCatalog()
  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<Draft>(() => loadDraft(profile?.room ?? ''))
  const [busy, setBusy] = useState(false)
  const [service, setService] = useState<string>(loc.state?.service ?? '')

  useEffect(() => { sessionStorage.setItem(KEY, JSON.stringify(draft)) }, [draft])

  const activeServices = useMemo(() => catalog?.services.filter((s) => s.active) ?? [], [catalog])
  useEffect(() => {
    if (!service && activeServices.length) setService(activeServices[0].id)
  }, [activeServices, service])

  if (!catalog || !profile) return <FullScreenLoader />
  const c: Catalog = catalog
  const cap = c.settings.insurance_piece_cap
  const fee = c.settings.insurance_fee

  const lines = Object.entries(draft.qty)
    .filter(([, q]) => q > 0)
    .map(([key, qty]) => {
      const [serviceId, itemId] = key.split('|')
      const price = c.prices.find((p) => p.service_id === serviceId && p.item_id === itemId)?.price ?? 0
      return {
        key, serviceId, itemId, qty, price,
        service: c.services.find((s) => s.id === serviceId)?.name ?? '',
        item: c.items.find((i) => i.id === itemId)?.name ?? '',
      }
    })
  const estimate = lines.reduce((n, l) => n + l.qty * l.price, 0)
  const pieces = lines.reduce((n, l) => n + l.qty, 0)
  const total = estimate + (draft.insured ? fee : 0)
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  const declOk = !draft.insured || lines.every((l) => {
    const v = Number(draft.decl[l.key])
    return Number.isInteger(v) && v >= 1 && v <= cap
  })

  const dates = Array.from({ length: c.settings.booking_days_ahead + 1 }, (_, i) => addDaysIso(istToday(), i))
  const slots = c.slots.filter((s) => s.active)
  const slotOpen = (date: string, slotId: string) => {
    const s = slots.find((x) => x.id === slotId)
    return !!s && isSlotOpen(date, s.start_time, c.settings.booking_cutoff_minutes)
  }
  const dateHasOpenSlot = (date: string) => slots.some((s) => slotOpen(date, s.id))
  const pickupOk = Boolean(draft.date && draft.slotId && slotOpen(draft.date, draft.slotId) && draft.room.trim())

  const building = c.buildings.find((b) => b.id === profile.building_id)
  const goNext = () => {
    if (step === 1 && !draft.date) {
      const d = dates.find(dateHasOpenSlot) ?? dates[0]
      const s = slots.find((x) => slotOpen(d, x.id))
      set({ date: d, slotId: s?.id ?? '' })
    }
    setStep((s) => Math.min(3, s + 1))
    window.scrollTo({ top: 0 })
  }
  const goBack = () => (step === 0 ? nav(-1) : setStep((s) => s - 1))

  const place = async () => {
    setBusy(true)
    try {
      const r = await rpc<{ id: string; code: string }>('place_order', {
        p: {
          pickup_date: draft.date,
          slot_id: draft.slotId,
          room: draft.room.trim(),
          note: draft.note.trim() || null,
          insurance_opted: draft.insured,
          lines: lines.map((l) => ({
            service_id: l.serviceId, item_id: l.itemId, qty: l.qty,
            ...(draft.insured ? { declared_value: Number(draft.decl[l.key]) } : {}),
          })),
        },
      })
      sessionStorage.removeItem(KEY)
      void qc.invalidateQueries({ queryKey: ['orders'] })
      toast(`Order ${r.code} placed`, 'success')
      nav(`/orders/${r.id}`, { replace: true, state: { placed: true } })
    } catch (e) {
      toast((e as Error).message, 'danger')
      setBusy(false)
    }
  }

  const nextDisabled =
    (step === 0 && pieces === 0) || (step === 1 && !declOk) || (step === 2 && !pickupOk)

  return (
    <div className="pb-32">
      <PageHeader title="Book a pickup" onBack={goBack} />
      <div className="space-y-6 px-4 pt-5">
        <StepDots step={step} total={STEPS.length} labels={STEPS} />

        {step === 0 && (
          <Section>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Service">
              {c.services.map((s) => (
                <button key={s.id} type="button" role="tab" aria-selected={service === s.id} disabled={!s.active}
                  onClick={() => setService(s.id)}
                  className={cn('h-11 shrink-0 rounded-full border px-5 text-sm font-semibold transition-colors',
                    service === s.id ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink',
                    !s.active && 'opacity-50')}>
                  {s.name}{!s.active && ' · soon'}
                </button>
              ))}
            </div>

            <Card className="divide-y divide-line">
              {c.items
                .filter((i) => c.prices.some((p) => p.service_id === service && p.item_id === i.id))
                .map((i) => {
                  const price = c.prices.find((p) => p.service_id === service && p.item_id === i.id)!.price
                  const q = draft.qty[k(service, i.id)] ?? 0
                  return (
                    <div key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="font-semibold">{i.name}</p>
                        <p className="text-sm text-muted">{inr(price)} each</p>
                      </div>
                      <QtyStepper label={i.name} value={q} onChange={(n) => set({ qty: { ...draft.qty, [k(service, i.id)]: n } })} />
                    </div>
                  )
                })}
            </Card>
            <p className="text-center text-sm text-muted">
              The rider counts your clothes at pickup. You only pay for what is counted.
            </p>
          </Section>
        )}

        {step === 1 && (
          <Section>
            <Card className="space-y-4 p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky text-brand">
                  <ShieldCheck className="size-6" aria-hidden />
                </span>
                <div>
                  <h2 className="text-lg font-bold">Protect your clothes</h2>
                  <p className="text-sm text-muted">
                    For {inr(fee)} an order we cover loss or damage, up to the value you declare for each item
                    (max {inr(cap)} a piece).
                  </p>
                </div>
              </div>
              <Divider />
              <Switch checked={draft.insured} onChange={(v) => set({ insured: v })}
                label={`Add protection for ${inr(fee)}`} description="Optional. Claims are reviewed by our team." />
            </Card>

            {draft.insured && (
              <Card className="space-y-4 p-5">
                <div>
                  <h3 className="font-bold">What is each item worth?</h3>
                  <p className="text-sm text-muted">Enter the value of one piece, between {inr(1)} and {inr(cap)}.</p>
                </div>
                {lines.map((l) => {
                  const v = draft.decl[l.key] ?? ''
                  const n = Number(v)
                  const bad = v !== '' && (!Number.isInteger(n) || n < 1 || n > cap)
                  return (
                    <Field key={l.key} label={`${l.item} (${l.qty}) · ${l.service}`} error={bad ? `Enter a value from 1 to ${cap}` : null}>
                      {(id, d) => (
                        <div className="relative">
                          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted">{'\u20B9'}</span>
                          <Input id={id} aria-describedby={d} inputMode="numeric" className="pl-9" placeholder="per piece" invalid={bad}
                            value={v} onChange={(e) => set({ decl: { ...draft.decl, [l.key]: e.target.value.replace(/\D/g, '').slice(0, 4) } })} />
                        </div>
                      )}
                    </Field>
                  )
                })}
              </Card>
            )}
          </Section>
        )}

        {step === 2 && (
          <Section>
            <div>
              <h2 className="mb-3 text-lg font-bold">Pickup day</h2>
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="Pickup day">
                {dates.map((d) => {
                  const ok = dateHasOpenSlot(d)
                  return (
                    <button key={d} type="button" role="radio" aria-checked={draft.date === d} disabled={!ok}
                      onClick={() => set({ date: d, slotId: slotOpen(d, draft.slotId) ? draft.slotId : (slots.find((s) => slotOpen(d, s.id))?.id ?? '') })}
                      className={cn('flex h-16 w-20 shrink-0 flex-col items-center justify-center rounded-2xl border text-sm font-semibold transition-colors',
                        draft.date === d ? 'border-ink bg-ink text-white' : 'border-line bg-surface', !ok && 'opacity-40')}>
                      <span>{friendlyDate(d).split(',')[0]}</span>
                      <span className={cn('text-xs font-medium', draft.date === d ? 'text-white/80' : 'text-muted')}>{shortDate(d)}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <h2 className="mb-3 text-lg font-bold">Time slot</h2>
              <div className="space-y-2" role="radiogroup" aria-label="Time slot">
                {slots.map((s) => {
                  const open = draft.date ? slotOpen(draft.date, s.id) : false
                  return (
                    <button key={s.id} type="button" role="radio" aria-checked={draft.slotId === s.id} disabled={!open}
                      onClick={() => set({ slotId: s.id })}
                      className={cn('flex w-full items-center gap-3 rounded-card border p-4 text-left transition-colors',
                        draft.slotId === s.id ? 'border-brand bg-sky' : 'border-line bg-surface', !open && 'opacity-50')}>
                      <Clock className="size-5 text-brand" aria-hidden />
                      <span className="flex-1">
                        <span className="block font-semibold">{s.label}</span>
                        <span className="block text-sm text-muted">{slotRange(s)}</span>
                      </span>
                      {!open && <span className="text-xs font-semibold text-muted">Closed</span>}
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 text-sm text-muted">Booking closes {c.settings.booking_cutoff_minutes / 60} hours before each slot.</p>
            </div>

            <Card className="space-y-4 p-5">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 size-5 text-brand" aria-hidden />
                <div>
                  <p className="font-semibold">{building?.name ?? 'Your building'}</p>
                  <p className="text-sm text-muted">Change your building in Profile.</p>
                </div>
              </div>
              <Field label="Room or flat number">
                {(id) => <Input id={id} value={draft.room} onChange={(e) => set({ room: e.target.value })} />}
              </Field>
              <Field label="Note for the rider (optional)">
                {(id) => <Textarea id={id} rows={2} placeholder="e.g. Call when you arrive" value={draft.note} onChange={(e) => set({ note: e.target.value })} />}
              </Field>
            </Card>
          </Section>
        )}

        {step === 3 && (
          <Section>
            <Card className="p-5">
              <h2 className="mb-2 text-lg font-bold">Your clothes</h2>
              {lines.map((l) => (
                <Row key={l.key} label={`${l.qty} \u00D7 ${l.item} (${l.service})`} value={inr(l.qty * l.price)} />
              ))}
              <Divider />
              <Row label={`Estimate for ${plural(pieces, 'item')}`} value={inr(estimate)} />
              {draft.insured && <Row label="Protection" value={inr(fee)} />}
              <Row label="Estimated total" value={inr(total)} strong />
            </Card>
            <Card className="space-y-1 p-5 text-sm">
              <p className="font-semibold">Pickup</p>
              <p className="text-muted">
                {friendlyDate(draft.date)}, {slotRange(slots.find((s) => s.id === draft.slotId)!)}
              </p>
              <p className="text-muted">{building?.name}, {draft.room}</p>
            </Card>
            <p className="text-center text-sm text-muted">
              Pay on delivery, cash or UPI. The final bill is confirmed after the rider counts your clothes.
            </p>
          </Section>
        )}
      </div>

      <BottomBar
        summary={step < 3 ? (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{plural(pieces, 'item')}</p>
            <p className="text-xl font-bold">{inr(total)}</p>
          </div>
        ) : undefined}
      >
        {step < 3
          ? <Button size="lg" block={false} disabled={nextDisabled} onClick={goNext} className="min-w-36">Continue</Button>
          : <Button size="lg" block loading={busy} onClick={place}>Place order · {inr(total)}</Button>}
      </BottomBar>
    </div>
  )
}
