import { useQuery } from '@tanstack/react-query'
import { friendlyError, supabase } from '@/lib/supabase'
import type { Order, OrderItem, Rating } from '@/lib/types'

export type DhobiOrder = Order & { order_items: OrderItem[] }

export function useDhobiOrders() {
  return useQuery({
    queryKey: ['orders', 'dhobi'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders').select('*, order_items(*)')
        .order('dhobi_due_at', { nullsFirst: false })
        .limit(200)
      if (error) throw new Error(friendlyError(error))
      return data as unknown as DhobiOrder[]
    },
  })
}

export function useDhobiStats() {
  return useQuery({
    queryKey: ['orders', 'dhobi-stats'],
    queryFn: async () => {
      const { data, error } = await supabase.from('ratings').select('*')
      if (error) throw new Error(friendlyError(error))
      return data as Rating[]
    },
  })
}

export const pieces = (o: DhobiOrder, which: 'verified' | 'dhobi' = 'verified') =>
  o.order_items.reduce((n, i) => n + ((which === 'dhobi' ? i.dhobi_qty : i.verified_qty) ?? 0), 0)
