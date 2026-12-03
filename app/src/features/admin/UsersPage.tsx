import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, Search } from 'lucide-react'
import { Button, Card, Chip, ErrorState, Field, Input, ListSkeleton, Select, Sheet, Switch, useToast } from '@/design/ui'
import { useDhobis } from '@/lib/catalog'
import { friendlyError, rpc, supabase } from '@/lib/supabase'
import { useAuth } from '@/lib/auth'
import type { Dhobi, Profile, Role } from '@/lib/types'
import { AdminTitle } from './shared'
import { useProfiles } from './queries'

const ROLES: Role[] = ['customer', 'rider', 'dhobi', 'admin']

export default function UsersPage() {
  const qc = useQueryClient()
  const toast = useToast()
  const { session } = useAuth()
  const { data: profiles, isLoading, error, refetch } = useProfiles()
  const { data: dhobis } = useDhobis()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Profile | null>(null)
  const [dhobiEdit, setDhobiEdit] = useState<Partial<Dhobi> | null>(null)
  const [busy, setBusy] = useState(false)

  const list = useMemo(() => {
    const n = q.trim().toLowerCase()
    return (profiles ?? []).filter((p) => !n || [p.full_name, p.phone, p.role].some((v) => v?.toLowerCase().includes(n)))
  }, [profiles, q])

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true)
    try { await fn(); await qc.invalidateQueries(); toast(ok, 'success') } catch (e) { toast(friendlyError(e), 'danger') } finally { setBusy(false) }
  }

  const saveDhobi = async () => {
    if (!dhobiEdit?.name?.trim()) return
    const row = { name: dhobiEdit.name.trim(), contact_phone: dhobiEdit.contact_phone?.trim() || null, address: dhobiEdit.address?.trim() || null, user_id: dhobiEdit.user_id || null, active: dhobiEdit.active ?? true }
    await run(async () => {
      const { error: e } = dhobiEdit.id ? await supabase.from('dhobis').update(row).eq('id', dhobiEdit.id) : await supabase.from('dhobis').insert(row)
      if (e) throw e
      setDhobiEdit(null)
    }, 'Dhobi saved')
  }

  if (isLoading) return <><AdminTitle title="Users & dhobis" /><ListSkeleton /></>
  if (error) return <ErrorState message={(error as Error).message} onRetry={() => void refetch()} />

  const dhobiUsers = (profiles ?? []).filter((p) => p.role === 'dhobi')

  return (
    <div className="space-y-8">
      <AdminTitle title="Users & dhobis" subtitle="Everyone signs up as a customer. Promote people here." />

      <section className="space-y-3">
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Dhobi partners</h2>
          <Button size="sm" variant="secondary" icon={<Plus className="size-4" aria-hidden />} onClick={() => setDhobiEdit({ active: true })}>Add dhobi</Button></div>
        <Card className="divide-y divide-line">
          {(dhobis ?? []).length === 0 && <p className="p-4 text-muted">No dhobis yet. Add one, then link their login so they can use the app.</p>}
          {(dhobis ?? []).map((d) => {
            const u = profiles?.find((p) => p.id === d.user_id)
            return (
              <button key={d.id} type="button" onClick={() => setDhobiEdit(d)} className="flex w-full items-center gap-4 p-4 text-left hover:bg-sky/50">
                <div className="min-w-0 flex-1"><p className="font-bold">{d.name}</p><p className="text-sm text-muted">{d.contact_phone ?? 'No phone'} · Login: {u ? (u.full_name ?? 'linked') : 'not linked'}</p></div>
                <Chip tone={d.active ? 'success' : 'neutral'}>{d.active ? 'Active' : 'Inactive'}</Chip>
              </button>
            )
          })}
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">People</h2>
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-faint" aria-hidden />
          <Input aria-label="Search people" className="pl-11" placeholder="Search name, phone or role" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Card className="divide-y divide-line">
          {list.map((p) => (
            <button key={p.id} type="button" onClick={() => setSel(p)} className="flex w-full items-center gap-4 p-4 text-left hover:bg-sky/50">
              <div className="min-w-0 flex-1"><p className="font-semibold">{p.full_name ?? 'No name yet'}{p.id === session?.user.id && <span className="font-normal text-muted"> (you)</span>}</p><p className="text-sm text-muted">{p.phone ?? 'No phone'}</p></div>
              {!p.active && <Chip tone="danger">Deactivated</Chip>}
              <Chip tone={p.role === 'customer' ? 'neutral' : 'brand'}>{p.role}</Chip>
            </button>
          ))}
        </Card>
      </section>

      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel?.full_name ?? 'User'}>
        {sel && (
          <div className="space-y-4">
            <p className="text-sm text-muted">{sel.phone ?? 'No phone'}</p>
            <Field label="Role">
              {(id) => <Select id={id} value={sel.role} disabled={sel.id === session?.user.id} onChange={(e) => run(async () => { await rpc('admin_set_role', { p_user: sel.id, p_role: e.target.value }); setSel({ ...sel, role: e.target.value as Role }) }, 'Role updated')}>{ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</Select>}
            </Field>
            <Switch checked={sel.active} onChange={(v) => run(async () => { await rpc('admin_set_active', { p_user: sel.id, p_active: v }); setSel({ ...sel, active: v }) }, v ? 'Activated' : 'Deactivated')}
              label="Account active" description="Deactivated people are signed out and cannot use the app." />
            {sel.role === 'dhobi' && <p className="rounded-xl bg-sky p-3 text-sm">Next step: open a dhobi partner above and choose this person as its login.</p>}
            <Button variant="secondary" block loading={busy} onClick={() => setSel(null)}>Done</Button>
          </div>
        )}
      </Sheet>

      <Sheet open={!!dhobiEdit} onClose={() => setDhobiEdit(null)} title={dhobiEdit?.id ? 'Edit dhobi' : 'Add dhobi'}>
        {dhobiEdit && (
          <div className="space-y-4">
            <Field label="Shop or dhobi name">{(id) => <Input id={id} value={dhobiEdit.name ?? ''} onChange={(e) => setDhobiEdit({ ...dhobiEdit, name: e.target.value })} />}</Field>
            <Field label="Phone">{(id) => <Input id={id} type="tel" value={dhobiEdit.contact_phone ?? ''} onChange={(e) => setDhobiEdit({ ...dhobiEdit, contact_phone: e.target.value })} />}</Field>
            <Field label="Address" hint="Riders open this in Maps">{(id, d) => <Input id={id} aria-describedby={d} value={dhobiEdit.address ?? ''} onChange={(e) => setDhobiEdit({ ...dhobiEdit, address: e.target.value })} />}</Field>
            <Field label="App login" hint="Promote the person to Dhobi in People first, then pick them here">
              {(id, d) => <Select id={id} aria-describedby={d} value={dhobiEdit.user_id ?? ''} onChange={(e) => setDhobiEdit({ ...dhobiEdit, user_id: e.target.value || null })}><option value="">Not linked</option>{dhobiUsers.map((u) => <option key={u.id} value={u.id}>{u.full_name ?? u.id.slice(0, 8)}</option>)}</Select>}
            </Field>
            <Switch checked={dhobiEdit.active ?? true} onChange={(v) => setDhobiEdit({ ...dhobiEdit, active: v })} label="Active" />
            <Button block size="lg" loading={busy} disabled={!dhobiEdit.name?.trim()} onClick={saveDhobi}>Save</Button>
          </div>
        )}
      </Sheet>
    </div>
  )
}
