import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { friendlyError, supabase } from './supabase'
import type { Profile } from './types'

interface AuthState {
  session: Session | null
  profile: Profile | null
  loading: boolean
  notice: string | null
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsConfirmation: boolean }>
  signInWithGoogle: () => Promise<void>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      setSession(data.session)
      if (!data.session) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      if (!s) {
        setProfile(null)
        setLoading(false)
      }
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const userId = session?.user.id

  const loadProfile = useCallback(async () => {
    if (!userId) return
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (error) {
      setNotice(friendlyError(error))
      setLoading(false)
      return
    }
    if (data && !data.active) {
      setNotice('This account has been deactivated. Please contact Spinly.')
      await supabase.auth.signOut()
      setProfile(null)
      setLoading(false)
      return
    }
    setProfile(data as Profile | null)
    setLoading(false)
  }, [userId])

  useEffect(() => {
    if (userId) {
      setLoading(true)
      void loadProfile()
    }
  }, [userId, loadProfile])

  const value = useMemo<AuthState>(
    () => ({
      session,
      profile,
      loading,
      notice,
      refreshProfile: loadProfile,
      async signIn(email, password) {
        setNotice(null)
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) {
          throw new Error(
            /invalid login/i.test(error.message) ? 'Wrong email or password.' : friendlyError(error),
          )
        }
      },
      async signUp(email, password, fullName) {
        setNotice(null)
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() } },
        })
        if (error) throw new Error(friendlyError(error))
        return { needsConfirmation: !data.session }
      },
      async signInWithGoogle() {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: window.location.origin },
        })
        if (error) throw new Error(friendlyError(error))
      },
      async signOut() {
        await supabase.auth.signOut()
        setProfile(null)
      },
    }),
    [session, profile, loading, notice, loadProfile],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth(): AuthState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth must be used inside AuthProvider')
  return v
}
