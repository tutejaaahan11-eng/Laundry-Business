import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'

const KEYS = ['orders', 'order', 'events', 'photos', 'issues', 'admin']

/** Refresh cached data whenever an order-related row changes. RLS decides what each user receives. */
export function useRealtimeSync(enabled = true) {
  const qc = useQueryClient()

  useEffect(() => {
    if (!enabled) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        void qc.invalidateQueries({ predicate: (q) => KEYS.includes(String(q.queryKey[0])) })
      }, 250)
    }

    const channel = supabase
      .channel('spinly-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_events' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_photos' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'issues' }, refresh)
      .subscribe()

    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', refresh)

    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', refresh)
      void supabase.removeChannel(channel)
    }
  }, [enabled, qc])
}
