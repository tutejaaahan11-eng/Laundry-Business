import { useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Card, Field, Input, Select, useToast } from '@/design/ui'
import { InstallPrompt } from '@/pwa/InstallPrompt'
import { useAuth } from '@/lib/auth'
import { useCatalog } from '@/lib/catalog'
import { friendlyError, supabase } from '@/lib/supabase'

export default function Profile() {
  const { profile, session, refreshProfile, signOut } = useAuth()
  const { data: catalog } = useCatalog()
  const toast = useToast()
  const qc = useQueryClient()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [building, setBuilding] = useState(profile?.building_id ?? '')
  const [room, setRoom] = useState(profile?.room ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const digits = phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
    if (name.trim().length < 2) return setError('Please enter your name.')
    if (!/^[6-9]\d{9}$/.test(digits)) return setError('Enter a valid 10-digit mobile number.')
    if (!building || !room.trim()) return setError('Choose your building and enter your room.')
    setBusy(true)
    const { error: err } = await supabase.from('profiles')
      .update({ full_name: name.trim(), phone: digits, building_id: building, room: room.trim() })
      .eq('id', profile!.id)
    setBusy(false)
    if (err) return setError(friendlyError(err))
    await refreshProfile()
    void qc.invalidateQueries({ queryKey: ['orders'] })
    toast('Saved', 'success')
  }

  return (
    <div className="space-y-5 px-4 pb-6 pt-6 safe-top">
      <h1 className="text-2xl font-bold">Profile</h1>
      <Card className="p-5">
        <form onSubmit={save} className="space-y-4" noValidate>
          <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}</Field>
          <Field label="Mobile number">{(id) => <Input id={id} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field>
          <Field label="Building or hostel">
            {(id) => (
              <Select id={id} value={building} onChange={(e) => setBuilding(e.target.value)}>
                <option value="">Select…</option>
                {catalog?.buildings.filter((b) => b.active || b.id === building).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Room or flat number">{(id) => <Input id={id} value={room} onChange={(e) => setRoom(e.target.value)} />}</Field>
          {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
          <Button type="submit" block loading={busy}>Save changes</Button>
        </form>
      </Card>

      <InstallPrompt alwaysShow />

      <Card className="space-y-3 p-5">
        <p className="text-sm text-muted">Signed in as <strong className="text-ink">{session?.user.email}</strong></p>
        <Button variant="secondary" block onClick={() => void signOut()}>Sign out</Button>
      </Card>
    </div>
  )
}
