import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Field, Input, Select, Wordmark, FullScreenLoader } from '@/design/ui'
import { useAuth } from '@/lib/auth'
import { useCatalog } from '@/lib/catalog'
import { friendlyError, supabase } from '@/lib/supabase'
import { homeFor } from '@/App'

export default function Onboarding() {
  const { profile, refreshProfile, signOut } = useAuth()
  const { data: catalog } = useCatalog()
  const nav = useNavigate()
  const [name, setName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [building, setBuilding] = useState(profile?.building_id ?? '')
  const [room, setRoom] = useState(profile?.room ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!profile || !catalog) return <FullScreenLoader />

  const buildings = catalog.buildings.filter((b) => b.active)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const digits = phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
    if (name.trim().length < 2) return setError('Please enter your name.')
    if (!/^[6-9]\d{9}$/.test(digits)) return setError('Enter a valid 10-digit mobile number.')
    if (!building) return setError('Choose your building.')
    if (!room.trim()) return setError('Enter your room or flat number.')
    setBusy(true)
    const { error: err } = await supabase
      .from('profiles')
      .update({ full_name: name.trim(), phone: digits, building_id: building, room: room.trim() })
      .eq('id', profile.id)
    if (err) {
      setError(friendlyError(err))
      setBusy(false)
      return
    }
    await refreshProfile()
    nav(homeFor(profile.role), { replace: true })
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-10 safe-top safe-bottom">
      <div className="space-y-2">
        <Wordmark />
        <h1 className="pt-2 text-2xl font-bold">Where should we pick up from?</h1>
        <p className="text-muted">We use this so the rider can find you. You can change it later.</p>
      </div>

      <Card className="p-5">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Your name">
            {(id) => <Input id={id} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Field label="Mobile number" hint="The rider may call you at pickup">
            {(id, d) => (
              <Input id={id} aria-describedby={d} type="tel" inputMode="tel" autoComplete="tel" placeholder="98XXXXXXXX"
                value={phone} onChange={(e) => setPhone(e.target.value)} />
            )}
          </Field>
          <Field label="Building or hostel">
            {(id) => (
              <Select id={id} value={building} onChange={(e) => setBuilding(e.target.value)}>
                <option value="">Select…</option>
                {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            )}
          </Field>
          {buildings.length === 0 && (
            <p className="text-sm text-warning">No buildings are open for pickup yet. Please check back soon.</p>
          )}
          <Field label="Room or flat number">
            {(id) => <Input id={id} placeholder="e.g. B-204" value={room} onChange={(e) => setRoom(e.target.value)} />}
          </Field>

          {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
          <Button type="submit" size="lg" block loading={busy}>Continue</Button>
        </form>
      </Card>

      <button type="button" onClick={() => void signOut()} className="mx-auto text-sm font-semibold text-muted underline-offset-4 hover:underline">
        Sign out
      </button>
    </main>
  )
}
