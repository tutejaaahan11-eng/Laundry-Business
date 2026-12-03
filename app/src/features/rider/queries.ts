import { useQuery } from '@tanstack/react-query'
import { friendlyError, supabase } from '@/lib/supabase'
import { ORDER_DETAIL_SELECT } from '@/lib/orders'
import type { OrderDetail } from '@/lib/types'

export function useRiderOrders() {
  return useQuery({
    queryKey: ['orders', 'rider'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders').select(ORDER_DETAIL_SELECT)
        .order('pickup_date').order('created_at')
        .limit(200)
      if (error) throw new Error(friendlyError(error))
      return data as unknown as OrderDetail[]
    },
  })
}

const KEY = 'spinly-handed-over'
export const getHandedOver = (): string[] => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] }
}
export const markHandedOver = (id: string) =>
  localStorage.setItem(KEY, JSON.stringify([...new Set([...getHandedOver(), id])].slice(-100)))

export const mapsLink = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
