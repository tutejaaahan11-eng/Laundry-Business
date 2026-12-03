import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Button, Card, Chip, ErrorState, Field, Input, ListSkeleton, Select, Sheet, Switch, useToast } from '@/design/ui'
import { useCatalog, useDhobis } from '@/lib/catalog'
import { friendlyError, supabase } from '@/lib/supabase'
import type { Building } from '@/lib/types'
import { AdminTitle } from './shared'

export default function BuildingsPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const { data: c, isLoading, error, refetch } = useCatalog()
  const { data: dhobis } = useDhobis()
  const [edit, setEdit] = useState<Partial<Building> | null>(null)
  const [busy, setBusy] = useState(false)

  if (isLoading) return <><AdminTitle title="Buildings" /><ListSkeleton /></>
  if (error || !c) return <ErrorState message={(error as Error)?.message ?? 'Failed'} onRetry={() => void refetch()} />

  const save = async () => {
    if (!edit?.name?.trim()) return
    setBusy(true)
    const row = { name: edit.name.trim(), address: edit.address?.trim() || null, default_dhobi_id: edit.default_dhobi_id || null, active: edit.active ?? true }
    const { error: e } = edit.id ? await supabase.from('buildings').update(row).eq('id', edit.id) : await supabase.from('buildings').insert(row)
    setBusy(false)
    if (e) return toast(friendlyError(e), 'danger')
    await qc.invalidateQueries({ queryKey: ['catalog'] })
    toast('Building saved', 'success')
    setEdit(null)
  }

  return (
    <div className="space-y-6">
      <AdminTitle title="Buildings" subtitle="Where we pick up. Customers choose from this list."
        right={<Button icon={<Plus className="size-5" aria-hidden />} onClick={() => setEdit({ active: true })}>Add building</Button>} />
      <Card className="divide-y divide-line">
        {c.buildings.map((b) => (
          <button key={b.id} type="button" onClick={() => setEdit(b)} className="flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-sky/50">
            <div className="min-w-0 flex-1">
              <p className="font-bold">{b.name}</p>
              <p className="text-sm text-muted">{b.address ?? 'No address'} · Default dhobi: {dhobis?.find((d) => d.id === b.default_dhobi_id)?.name ?? 'none'}</p>
            </div>
            <Chip tone={b.active ? 'success' : 'neutral'}>{b.active ? 'Active' : 'Closed'}</Chip>
          </button>
        ))}
      </Card>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit building' : 'Add building'}>
        {edit && (
          <div className="space-y-4">
            <Field label="Name">{(id) => <Input id={id} value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />}</Field>
            <Field label="Address or landmark" hint="Shown to riders and used for Maps">{(id, d) => <Input id={id} aria-describedby={d} value={edit.address ?? ''} onChange={(e) => setEdit({ ...edit, address: e.target.value })} />}</Field>
            <Field label="Default dhobi" hint="New orders from this building are suggested to this dhobi">
              {(id, d) => <Select id={id} aria-describedby={d} value={edit.default_dhobi_id ?? ''} onChange={(e) => setEdit({ ...edit, default_dhobi_id: e.target.value || null })}><option value="">None</option>{dhobis?.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}
            </Field>
            <Switch checked={edit.active ?? true} onChange={(v) => setEdit({ ...edit, active: v })} label="Open for pickups" />
            <Button block size="lg" loading={busy} disabled={!edit.name?.trim()} onClick={save}>Save</Button>
          </div>
        )}
      </Sheet>
    </div>
  )
}
