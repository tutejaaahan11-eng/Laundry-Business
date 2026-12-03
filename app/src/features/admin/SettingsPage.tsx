import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Card, ErrorState, Field, Input, ListSkeleton, Switch, useToast } from '@/design/ui'
import { useCatalog } from '@/lib/catalog'
import { friendlyError, supabase } from '@/lib/supabase'
import { clock } from '@/lib/format'
import { AdminTitle } from './shared'

const FIELDS: { key: string; label: string; hint: string }[] = [
  { key: 'booking_cutoff_minutes', label: 'Booking cutoff (minutes)', hint: 'How long before a slot starts that booking closes. 120 = 2 hours.' },
  { key: 'booking_days_ahead', label: 'Days customers can book ahead', hint: 'Today plus this many days.' },
  { key: 'dhobi_payout_pct', label: 'Dhobi payout (%)', hint: 'Share of the item total paid to the dhobi. Used in Payouts.' },
  { key: 'dhobi_buffer_hours', label: 'Dhobi buffer (hours)', hint: 'The dhobi deadline is this many hours before the customer promise.' },
  { key: 'insurance_fee', label: 'Protection fee (\u20B9 per order)', hint: 'Charged when the customer adds protection.' },
  { key: 'insurance_piece_cap', label: 'Maximum cover per piece (\u20B9)', hint: 'Hard limit on any single item, whatever the customer declares.' },
]

export default function SettingsPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const { data: c, isLoading, error, refetch } = useCatalog()
  const [vals, setVals] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (c) setVals(Object.fromEntries(FIELDS.map((f) => [f.key, String((c.settings as unknown as Record<string, number>)[f.key])])))
  }, [c])

  if (isLoading) return <><AdminTitle title="Slots & settings" /><ListSkeleton /></>
  if (error || !c) return <ErrorState message={(error as Error)?.message ?? 'Failed'} onRetry={() => void refetch()} />

  const save = async () => {
    setBusy(true)
    const rows = FIELDS.map((f) => ({ key: f.key, value: Number(vals[f.key]) }))
    if (rows.some((r) => !Number.isFinite(r.value) || r.value < 0)) { setBusy(false); return toast('Enter valid numbers', 'danger') }
    const { error: e } = await supabase.from('app_settings').upsert(rows)
    setBusy(false)
    if (e) return toast(friendlyError(e), 'danger')
    await qc.invalidateQueries({ queryKey: ['catalog'] })
    toast('Settings saved', 'success')
  }

  const patchSlot = async (id: string, patch: Record<string, unknown>) => {
    const { error: e } = await supabase.from('slots').update(patch).eq('id', id)
    if (e) return toast(friendlyError(e), 'danger')
    await qc.invalidateQueries({ queryKey: ['catalog'] })
    toast('Slot updated', 'success')
  }

  return (
    <div className="space-y-8">
      <AdminTitle title="Slots & settings" />

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Pickup slots</h2>
        <Card className="divide-y divide-line">
          {c.slots.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{s.label}</p>
                <div className="mt-2 flex items-center gap-2 text-sm">
                  <Input aria-label={`${s.label} start`} type="time" className="h-10 w-32" defaultValue={s.start_time.slice(0, 5)}
                    onBlur={(e) => e.target.value && e.target.value !== s.start_time.slice(0, 5) && patchSlot(s.id, { start_time: e.target.value })} />
                  <span className="text-muted">to</span>
                  <Input aria-label={`${s.label} end`} type="time" className="h-10 w-32" defaultValue={s.end_time.slice(0, 5)}
                    onBlur={(e) => e.target.value && e.target.value !== s.end_time.slice(0, 5) && patchSlot(s.id, { end_time: e.target.value })} />
                  <span className="hidden text-muted sm:inline">({clock(s.start_time)} to {clock(s.end_time)})</span>
                </div>
              </div>
              <div className="w-48"><Switch checked={s.active} label={s.active ? 'Open' : 'Closed'} onChange={(v) => patchSlot(s.id, { active: v })} /></div>
            </div>
          ))}
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Rules</h2>
        <Card className="space-y-5 p-5">
          {FIELDS.map((f) => (
            <Field key={f.key} label={f.label} hint={f.hint}>
              {(id, d) => <Input id={id} aria-describedby={d} inputMode="numeric" className="max-w-xs" value={vals[f.key] ?? ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value.replace(/[^\d.]/g, '') })} />}
            </Field>
          ))}
          <Button loading={busy} onClick={save}>Save settings</Button>
        </Card>
      </section>
    </div>
  )
}
