import { useQuery } from '@tanstack/react-query'
import { friendlyError, supabase } from '@/lib/supabase'
import type { Order, OrderItem } from '@/lib/types'

export type OrderListRow = Order & { order_items: Pick<OrderItem, 'est_qty' | 'verified_qty'>[] }

export function useMyOrders() {
  return useQuery({
    queryKey: ['orders', 'mine'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(est_qty, verified_qty)')
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) throw new Error(friendlyError(error))
      return data as unknown as OrderListRow[]
    },
  })
}
