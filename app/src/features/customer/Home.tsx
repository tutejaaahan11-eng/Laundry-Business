import { useNavigate } from 'react-router-dom'
import { ArrowRight, Shirt, Sparkles, Footprints, WashingMachine, ShieldCheck, Truck } from 'lucide-react'
import { Button, Card, Chip, Section, Skeleton, cn } from '@/design/ui'
import { useAuth } from '@/lib/auth'
import { useCatalog } from '@/lib/catalog'
import { firstName, inr } from '@/lib/format'
import { isClosed } from '@/lib/status'
import { InstallPrompt } from '@/pwa/InstallPrompt'
import { useMyOrders } from './queries'
import { OrderCard } from './OrderCard'

const ICONS: Record<string, typeof Shirt> = {
  wash_iron: WashingMachine, iron: Shirt, dry_clean: Sparkles, sneaker_care: Footprints,
}

export default function Home() {
  const { profile } = useAuth()
  const nav = useNavigate()
  const { data: catalog } = useCatalog()
  const { data: orders } = useMyOrders()
  const active = (orders ?? []).filter((o) => !isClosed(o.status))
  const building = catalog?.buildings.find((b) => b.id === profile?.building_id)

  const fromPrice = (serviceId: string) => {
    const ps = catalog?.prices.filter((p) => p.service_id === serviceId).map((p) => p.price) ?? []
    return ps.length ? Math.min(...ps) : null
  }

  return (
    <div className="space-y-7 px-4 pb-6 pt-6 safe-top">
      <header className="space-y-1">
        <p className="text-sm font-medium text-muted">
          {building ? `${building.name}${profile?.room ? ` · ${profile.room}` : ''}` : 'Spinly'}
        </p>
        <h1 className="text-[28px] font-bold leading-tight tracking-tight">
          Hi {firstName(profile?.full_name)},<br />
          <span className="text-brand">laundry day, minus the laundry.</span>
        </h1>
      </header>

      {active.length > 0 && (
        <Section title={active.length > 1 ? 'Your orders' : 'Your order'}>
          <div className="space-y-3">
            {active.slice(0, 3).map((o) => <OrderCard key={o.id} order={o} onOpen={() => nav(`/orders/${o.id}`)} />)}
            {active.length > 3 && (
              <Button variant="ghost" block onClick={() => nav('/orders')}>See all orders</Button>
            )}
          </div>
        </Section>
      )}

      <Section title="What can we spin?">
        {!catalog ? (
          <div className="grid grid-cols-2 gap-3"><Skeleton className="h-28" /><Skeleton className="h-28" /></div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {catalog.services.map((s) => {
              const Icon = ICONS[s.code] ?? Shirt
              const from = fromPrice(s.id)
              return (
                <button key={s.id} type="button" disabled={!s.active}
                  onClick={() => nav('/book', { state: { service: s.id } })}
                  className={cn('flex flex-col items-start gap-3 rounded-card border border-line bg-surface p-4 text-left shadow-card transition-transform',
                    s.active ? 'active:scale-[0.98]' : 'opacity-60')}>
                  <span className="flex size-11 items-center justify-center rounded-xl bg-sky text-brand">
                    <Icon className="size-6" aria-hidden />
                  </span>
                  <span>
                    <span className="block font-bold">{s.name}</span>
                    {s.active
                      ? <span className="block text-sm text-muted">{from != null ? `From ${inr(from)} / item` : ' '}</span>
                      : <Chip dot={false} className="mt-1">Coming soon</Chip>}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </Section>

      <Button size="lg" block onClick={() => nav('/book')} icon={<ArrowRight className="size-5" aria-hidden />}
        className="flex-row-reverse">
        Book a pickup
      </Button>

      <InstallPrompt />

      <Card className="divide-y divide-line">
        {[
          { icon: Truck, title: 'Free pickup and delivery', text: 'Pick a slot, we do the rest.' },
          { icon: ShieldCheck, title: 'Protect your clothes', text: 'Add cover for just \u20B95 an order.' },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex items-center gap-3 p-4">
            <span className="flex size-10 items-center justify-center rounded-xl bg-sky text-brand"><Icon className="size-5" aria-hidden /></span>
            <div><p className="font-semibold">{title}</p><p className="text-sm text-muted">{text}</p></div>
          </div>
        ))}
      </Card>
    </div>
  )
}
