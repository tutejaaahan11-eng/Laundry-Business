import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PackageOpen } from 'lucide-react'
import { Button, EmptyState, ErrorState, ListSkeleton, Segmented } from '@/design/ui'
import { isClosed } from '@/lib/status'
import { useMyOrders } from './queries'
import { OrderCard } from './OrderCard'

export default function Orders() {
  const nav = useNavigate()
  const { data, isLoading, error, refetch } = useMyOrders()
  const [tab, setTab] = useState<'active' | 'past'>('active')
  const list = (data ?? []).filter((o) => (tab === 'active' ? !isClosed(o.status) : isClosed(o.status)))

  return (
    <div className="space-y-5 px-4 pb-6 pt-6 safe-top">
      <h1 className="text-2xl font-bold">Orders</h1>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'active', label: 'Active' }, { value: 'past', label: 'Past' }]} />
      {isLoading ? <ListSkeleton /> : error ? <ErrorState message={(error as Error).message} onRetry={() => void refetch()} /> :
        list.length === 0 ? (
          <EmptyState icon={<PackageOpen className="size-7" aria-hidden />}
            title={tab === 'active' ? 'No active orders' : 'No past orders yet'}
            text={tab === 'active' ? 'Book a pickup and it will show up here.' : 'Completed orders will appear here.'}
            action={tab === 'active' ? <Button onClick={() => nav('/book')}>Book a pickup</Button> : undefined} />
        ) : (
          <div className="space-y-3">{list.map((o) => <OrderCard key={o.id} order={o} onOpen={() => nav(`/orders/${o.id}`)} />)}</div>
        )}
    </div>
  )
}
