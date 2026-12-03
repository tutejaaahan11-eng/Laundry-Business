import { useQuery } from '@tanstack/react-query'
import { friendlyError, supabase } from '@/lib/supabase'
import { ORDER_DETAIL_SELECT } from '@/lib/orders'
import type { Issue, OrderDetail, Profile, Rating } from '@/lib/types'

async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(friendlyError(error))
  return (data ?? []) as T
}

export function useAdminOrders() {
  return useQuery({
    queryKey: ['admin', 'orders'],
    queryFn: async () =>
      (await must(
        supabase.from('orders').select(ORDER_DETAIL_SELECT).order('created_at', { ascending: false }).limit(1000),
      )) as unknown as OrderDetail[],
  })
}

export function useProfiles() {
  return useQuery({
    queryKey: ['admin', 'profiles'],
    queryFn: async () => (await must(supabase.from('profiles').select('*').order('created_at', { ascending: false }))) as Profile[],
  })
}

export function useAllIssues() {
  return useQuery({
    queryKey: ['admin', 'issues'],
    queryFn: async () => (await must(supabase.from('issues').select('*').order('created_at', { ascending: false }))) as Issue[],
  })
}

export function useAllRatings() {
  return useQuery({
    queryKey: ['admin', 'ratings'],
    queryFn: async () => (await must(supabase.from('ratings').select('*'))) as Rating[],
  })
}

export const nameOf = (profiles: Profile[] | undefined, id: string | null | undefined) =>
  profiles?.find((p) => p.id === id)?.full_name ?? (id ? 'Unknown' : 'System')

export function isLate(o: { status: string; due_at: string | null }, now = Date.now()) {
  return Boolean(o.due_at) && !['DELIVERED', 'COMPLETED', 'CANCELLED'].includes(o.status) && new Date(o.due_at!).getTime() < now
}
