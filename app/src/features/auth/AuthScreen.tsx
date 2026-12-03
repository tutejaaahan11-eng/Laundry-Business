import { useState, type FormEvent } from 'react'
import { Button, Card, Field, Input, Segmented, Wordmark, Banner, useToast } from '@/design/ui'
import { useAuth } from '@/lib/auth'

type Mode = 'signin' | 'signup'

export default function AuthScreen() {
  const { signIn, signUp, signInWithGoogle, notice } = useAuth()
  const toast = useToast()
  const [mode, setMode] = useState<Mode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmSent, setConfirmSent] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (mode === 'signup' && name.trim().length < 2) return setError('Please enter your name.')
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.')
    if (password.length < 6) return setError('Password must be at least 6 characters.')
    setBusy(true)
    try {
      if (mode === 'signin') await signIn(email, password)
      else {
        const r = await signUp(email, password, name)
        if (r.needsConfirmation) setConfirmSent(true)
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-10 safe-top safe-bottom">
      <div className="space-y-2 text-center">
        <Wordmark className="justify-center" />
        <p className="text-muted">Washed. Pressed. At your doorstep.</p>
      </div>

      <Card className="space-y-5 p-5">
        <Segmented<Mode>
          value={mode}
          onChange={(m) => { setMode(m); setError(null); setConfirmSent(false) }}
          options={[{ value: 'signin', label: 'Sign in' }, { value: 'signup', label: 'Create account' }]}
        />

        {notice && <Banner tone="warning">{notice}</Banner>}
        {confirmSent && (
          <Banner tone="success">Check your email to confirm your account, then sign in.</Banner>
        )}

        <form onSubmit={submit} className="space-y-4" noValidate>
          {mode === 'signup' && (
            <Field label="Your name">
              {(id) => <Input id={id} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Aarav Mehta" />}
            </Field>
          )}
          <Field label="Email">
            {(id) => (
              <Input id={id} type="email" inputMode="email" autoComplete="email" autoCapitalize="none"
                value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            )}
          </Field>
          <Field label="Password" hint={mode === 'signup' ? 'At least 6 characters' : undefined}>
            {(id, d) => (
              <Input id={id} aria-describedby={d} type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password} onChange={(e) => setPassword(e.target.value)} />
            )}
          </Field>

          {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}

          <Button type="submit" size="lg" block loading={busy}>
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </Button>
        </form>

        <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-faint">
          <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
        </div>

        <Button variant="secondary" size="lg" block onClick={async () => {
          try { await signInWithGoogle() } catch (e) { toast((e as Error).message, 'danger') }
        }}>
          <svg className="size-5" viewBox="0 0 48 48" aria-hidden>
            <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/>
            <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3.1-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/>
            <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
          </svg>
          Continue with Google
        </Button>
      </Card>

      <p className="text-center text-xs text-faint">
        By continuing you agree to Spinly&rsquo;s terms. This is a pilot service in Mumbai.
      </p>
    </main>
  )
}
