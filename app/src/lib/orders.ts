import { useQuery } from '@tanstack/react-query'
import { friendlyError, supabase } from './supabase'
import type {
  Issue, Order, OrderContact, OrderDetail, OrderEvent, OrderPhoto, Rating,
} from './types'

export const ORDER_DETAIL_SELECT = '*, order_items(*), order_contacts(*)'

/** Items + contacts come back nested. order_contacts is one row, but PostgREST may return an array. */
export function contactOf(o: Pick<OrderDetail, 'order_contacts'>): OrderContact | null {
  const c = o.order_contacts
  if (!c) return null
  return Array.isArray(c) ? (c[0] ?? null) : c
}

export const payable = (o: Pick<Order, 'final_total' | 'est_total' | 'insurance_fee'>) =>
  (o.final_total ?? o.est_total) + o.insurance_fee

export function useOrderDetail(id: string | undefined) {
  return useQuery({
    queryKey: ['order', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select(ORDER_DETAIL_SELECT)
        .eq('id', id!)
        .maybeSingle()
      if (error) throw new Error(friendlyError(error))
      if (!data) throw new Error('Order not found')
      return data as unknown as OrderDetail
    },
  })
}

export function useOrderEvents(id: string | undefined) {
  return useQuery({
    queryKey: ['events', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('order_events').select('*').eq('order_id', id!).order('created_at').order('id')
      if (error) throw new Error(friendlyError(error))
      return data as OrderEvent[]
    },
  })
}

export interface SignedPhoto extends OrderPhoto {
  url: string | null
}

export function useOrderPhotos(id: string | undefined) {
  return useQuery({
    queryKey: ['photos', id],
    enabled: Boolean(id),
    staleTime: 30 * 60_000, // signed links last an hour
    queryFn: async () => {
      const { data, error } = await supabase
        .from('order_photos').select('*').eq('order_id', id!).order('created_at')
      if (error) throw new Error(friendlyError(error))
      const rows = data as OrderPhoto[]
      if (rows.length === 0) return [] as SignedPhoto[]
      const { data: signed } = await supabase.storage
        .from('order-photos')
        .createSignedUrls(rows.map((r) => r.path), 3600)
      const map = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]))
      return rows.map((r) => ({ ...r, url: map.get(r.path) ?? null })) as SignedPhoto[]
    },
  })
}

export function useOrderIssues(id: string | undefined) {
  return useQuery({
    queryKey: ['issues', id],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('issues').select('*').eq('order_id', id!).order('created_at', { ascending: false })
      if (error) throw new Error(friendlyError(error))
      return data as Issue[]
    },
  })
}

export function useOrderRating(id: string | undefined) {
  return useQuery({
    queryKey: ['order', id, 'rating'],
    enabled: Boolean(id),
    queryFn: async () => {
      const { data, error } = await supabase.from('ratings').select('*').eq('order_id', id!).maybeSingle()
      if (error) throw new Error(friendlyError(error))
      return (data as Rating | null) ?? null
    },
  })
}

/** First time each status was reached, from the event log. */
export function statusTimes(events: OrderEvent[] | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const e of events ?? []) {
    if (e.to_status && e.from_status !== e.to_status && !out[e.to_status]) out[e.to_status] = e.created_at
  }
  return out
}
