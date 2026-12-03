import { useQuery } from '@tanstack/react-query'
import { supabase, friendlyError } from './supabase'
import type { Building, Dhobi, Item, Price, Service, Settings, Slot } from './types'

export interface Catalog {
  services: Service[]
  items: Item[]
  prices: Price[]
  slots: Slot[]
  buildings: Building[]
  settings: Settings
}

const DEFAULT_SETTINGS: Settings = {
  booking_cutoff_minutes: 120,
  booking_days_ahead: 3,
  dhobi_payout_pct: 73,
  dhobi_buffer_hours: 12,
  insurance_fee: 5,
  insurance_piece_cap: 500,
}

async function fetchCatalog(): Promise<Catalog> {
  const [services, items, prices, slots, buildings, settings] = await Promise.all([
    supabase.from('services').select('*').order('sort'),
    supabase.from('items').select('*').order('sort'),
    supabase.from('prices').select('*'),
    supabase.from('slots').select('*').order('start_time'),
    supabase.from('buildings').select('*').order('name'),
    supabase.from('app_settings').select('*'),
  ])
  for (const r of [services, items, prices, slots, buildings, settings]) {
    if (r.error) throw new Error(friendlyError(r.error))
  }
  const s: Settings = { ...DEFAULT_SETTINGS }
  for (const row of settings.data ?? []) {
    ;(s as unknown as Record<string, number>)[row.key as string] = Number(row.value)
  }
  return {
    services: services.data as Service[],
    items: items.data as Item[],
    prices: prices.data as Price[],
    slots: slots.data as Slot[],
    buildings: buildings.data as Building[],
    settings: s,
  }
}

export function useCatalog() {
  return useQuery({ queryKey: ['catalog'], queryFn: fetchCatalog, staleTime: 5 * 60_000 })
}

export function useDhobis() {
  return useQuery({
    queryKey: ['dhobis'],
    queryFn: async () => {
      const { data, error } = await supabase.from('dhobis').select('*').order('name')
      if (error) throw new Error(friendlyError(error))
      return data as Dhobi[]
    },
  })
}

export const priceOf = (c: Catalog, serviceId: string, itemId: string) =>
  c.prices.find((p) => p.service_id === serviceId && p.item_id === itemId)?.price
