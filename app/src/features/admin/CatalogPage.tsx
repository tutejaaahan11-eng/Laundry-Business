import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Button, Card, Chip, ErrorState, Field, Input, ListSkeleton, Sheet, Switch, useToast } from '@/design/ui'
import { useCatalog } from '@/lib/catalog'
import { friendlyError, supabase } from '@/lib/supabase'
import { AdminTitle } from './shared'

export default function CatalogPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const { data: c, isLoading, error, refetch } = useCatalog()
  const [cell, setCell] = useState<{ service: string; item: string; value: string } | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [newItem, setNewItem] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = () => qc.invalidateQueries({ queryKey: ['catalog'] })
  const run = async (fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    setBusy(true)
    const { error: e } = await fn()
    setBusy(false)
    if (e) return toast(friendlyError(e), 'danger')
    await refresh()
    toast(ok, 'success')
  }

  if (isLoading) return <><AdminTitle title="Catalog & prices" /><ListSkeleton /></>
  if (error || !c) return <ErrorState message={(error as Error)?.message ?? 'Failed'} onRetry={() => void refetch()} />

  const price = (s: string, i: string) => c.prices.find((p) => p.service_id === s && p.item_id === i)?.price

  return (
    <div className="space-y-6">
      <AdminTitle title="Catalog & prices" subtitle="Price changes apply to new orders only"
        right={<Button variant="secondary" icon={<Plus className="size-5" aria-hidden />} onClick={() => setAddOpen(true)}>Add item</Button>} />

      <Card className="divide-y divide-line">
        {c.services.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-4 p-4">
            <div className="min-w-0 flex-1"><p className="font-bold">{s.name}</p><p className="text-sm text-muted">Turnaround {s.tat_hours} h</p></div>
            <div className="w-56"><Switch checked={s.active} label={s.active ? 'Live' : 'Switched off'}
              onChange={(v) => run(() => supabase.from('services').update({ active: v }).eq('id', s.id), v ? `${s.name} is live` : `${s.name} switched off`)} /></div>
          </div>
        ))}
      </Card>

      <div className="overflow-x-auto rounded-card border border-line bg-surface shadow-card">
        <table className="w-full min-w-[34rem] text-sm">
          <thead className="border-b border-line bg-sky/60 text-xs font-semibold uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3 text-left">Item</th>
              {c.services.map((s) => <th key={s.id} className="px-4 py-3 text-right">{s.name}{!s.active && <Chip dot={false} className="ml-2">off</Chip>}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {c.items.map((i) => (
              <tr key={i.id}>
                <td className="px-4 py-2 font-semibold">{i.name}</td>
                {c.services.map((s) => {
                  const p = price(s.id, i.id)
                  return (
                    <td key={s.id} className="px-2 py-1 text-right">
                      <button type="button" aria-label={`Edit ${i.name} ${s.name} price`} onClick={() => setCell({ service: s.id, item: i.id, value: p != null ? String(p) : '' })}
                        className="h-11 min-w-16 rounded-lg px-3 font-semibold tabular-nums transition-colors hover:bg-sky">
                        {p != null ? `\u20B9${p}` : <span className="text-faint">add</span>}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Sheet open={!!cell} onClose={() => setCell(null)} title="Edit price">
        {cell && (
          <div className="space-y-4">
            <p className="text-muted">{c.items.find((i) => i.id === cell.item)?.name} · {c.services.find((s) => s.id === cell.service)?.name}</p>
            <Field label="Price per item (\u20B9)">{(id) => <Input id={id} inputMode="numeric" autoFocus value={cell.value} onChange={(e) => setCell({ ...cell, value: e.target.value.replace(/\D/g, '') })} />}</Field>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" loading={busy} disabled={price(cell.service, cell.item) == null}
                onClick={() => run(() => supabase.from('prices').delete().match({ service_id: cell.service, item_id: cell.item }), 'Price removed').then(() => setCell(null))}>Remove</Button>
              <Button loading={busy} disabled={cell.value === ''}
                onClick={() => run(() => supabase.from('prices').upsert({ service_id: cell.service, item_id: cell.item, price: Number(cell.value) }), 'Price saved').then(() => setCell(null))}>Save</Button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add an item">
        <div className="space-y-4">
          <Field label="Item name">{(id) => <Input id={id} placeholder="e.g. Jacket" value={newItem} onChange={(e) => setNewItem(e.target.value)} />}</Field>
          <p className="text-sm text-muted">After adding, set its price for each service in the table.</p>
          <Button block loading={busy} disabled={newItem.trim().length < 2}
            onClick={() => run(() => supabase.from('items').insert({ name: newItem.trim(), sort: c.items.length + 1 }), 'Item added').then(() => { setNewItem(''); setAddOpen(false) })}>Add item</Button>
        </div>
      </Sheet>
    </div>
  )
}
