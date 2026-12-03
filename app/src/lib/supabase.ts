import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const isConfigured = Boolean(url && key && !url.includes('YOUR-PROJECT'))

export const supabase = createClient(
  isConfigured ? url! : 'http://localhost:54321',
  isConfigured ? key! : 'not-configured',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    realtime: { params: { eventsPerSecond: 5 } },
  },
)

/** Turn a Postgres / Supabase error into a sentence a person can act on. */
export function friendlyError(e: unknown): string {
  const raw =
    typeof e === 'string'
      ? e
      : e && typeof e === 'object' && 'message' in e
        ? String((e as { message: unknown }).message)
        : 'Something went wrong'
  if (/Failed to fetch|NetworkError|Load failed/i.test(raw)) {
    return 'No connection. Check your internet and try again.'
  }
  if (/JWT expired|not authenticated/i.test(raw)) return 'Your session expired. Please sign in again.'
  if (/permission denied|row-level security/i.test(raw)) return 'You are not allowed to do that.'
  if (/duplicate key/i.test(raw)) return 'That already exists.'
  return raw
}

/** Call an RPC and throw a friendly Error on failure. */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(friendlyError(error))
  return data as T
}
