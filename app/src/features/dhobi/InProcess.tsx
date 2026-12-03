import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { RotateCcw, WashingMachine } from 'lucide-react'
import { Button, Card, Chip, EmptyState, ErrorState, ListSkeleton, Section, cn, useToast } from '@/design/ui'
import { DueTimer, dueTone, useNow } from '@/design/DueTimer'
import { QueueBanner } from '@/design/QueueBanner'
import { useCatalog } from '@/lib/catalog'
import { submitAction, useQueue } from '@/lib/offlineQueue'
import { friendlyError, supabase } from '@/lib/supabase'
import { plural } from '@/lib/format'
import type { Issue } from '@/lib/types'
import { ItemSummary } from './Incoming'
import { pieces, useDhobiOrders } from './queries'

export default function InProcess() {
  const nav = useNavigate()
  const toast = useToast()
  const now = useNow()
  const { data: catalog } = useCatalog()
  const { data, isLoading, error, refetch } = useDhobiOrders()
  const { pendingOrders } = useQueue()
  const rewash = useQuery({
    queryKey: ['issues', 'rewash'],
    queryFn: async () => {
      const { data: d, error: e } = await supabase.from('issues').select('*').eq('type', 'rewash').eq('status', 'open')
      if (e) throw new Error(friendlyError(e))
      return d as Issue[]
    },
  })

  const work = (data ?? [])
    .filter((o) => o.status === 'AT_DHOBI' || o.status === 'IN_PROCESS')
    .sort((a, b) => (a.dhobi_due_at ?? '9').localeCompare(b.dhobi_due_at ?? '9'))
  const late = work.filter((o) => o.dhobi_due_at && dueTone(o.dhobi_due_at, now) === 'danger').length
  const codeOf = (orderId: string) => data?.find((o) => o.id === orderId)?.code ?? ''

  return (
    <div className="space-y-6 px-4 pb-6 pt-6 safe-top">
      <header>
        <h1 className="text-[28px] font-bold">In process</h1>
        <p className="text-muted">{work.length === 0 ? 'No orders in process' : `${plural(work.length, 'order')}${late ? ` · ${late} late` : ''}`}</p>
      </header>
      <QueueBanner />

      {(rewash.data?.length ?? 0) > 0 && (
        <Section title={<span className="flex items-center gap-2"><RotateCcw className="size-5 text-danger" aria-hidden />Re-wash requests</span>}>
          <div className="space-y-3">
            {rewash.data!.map((i) => (
              <Card key={i.id} className="space-y-1 border-danger/30 p-4">
                <p className="font-bold">{codeOf(i.order_id)}</p>
                <p className="text-sm text-muted">{i.description ?? 'The customer asked for a re-wash.'}</p>
                <p className="text-xs font-semibold text-danger">The team will contact you about this.</p>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {isLoading ? <ListSkeleton /> : error ? <ErrorState message={(error as Error).message} onRetry={() => void refetch()} /> :
        work.length === 0 ? (
          <EmptyState icon={<WashingMachine className="size-8" aria-hidden />} title="Nothing in process" text="Received orders appear here with a timer so nothing runs late." />
        ) : (
          <div className="space-y-3">
            {work.map((o) => {
              const isLate = o.dhobi_due_at && dueTone(o.dhobi_due_at, now) === 'danger'
              const pending = pendingOrders.has(o.id)
              return (
                <Card key={o.id} className={cn('space-y-3 p-4', isLate && 'border-danger/40 bg-danger-soft/40')}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-lg font-bold">{o.code}</p>
                      <p className="text-sm font-semibold">{plural(pieces(o, 'dhobi') || pieces(o), 'piece')}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <DueTimer due={o.dhobi_due_at} />
                      <Chip tone={o.status === 'IN_PROCESS' ? 'brand' : 'neutral'} dot={false}>{o.status === 'IN_PROCESS' ? 'Working' : 'Received'}</Chip>
                    </div>
                  </div>
                  <ItemSummary o={o} catalog={catalog} />
                  {pending ? <Chip tone="warning">Syncing</Chip> : o.status === 'AT_DHOBI' ? (
                    <div className="grid grid-cols-2 gap-3">
                      <Button size="lg" variant="secondary" onClick={() => nav(`/dhobi/work/${o.id}`)}>Details</Button>
                      <Button size="lg" onClick={async () => {
                        await submitAction({ orderId: o.id, label: `Start ${o.code}`, fn: 'dhobi_set_status', args: { p_id: o.id, p_to: 'IN_PROCESS' } })
                        toast('Started', 'success')
                      }}>Start work</Button>
                    </div>
                  ) : (
                    <Button size="lg" block onClick={() => nav(`/dhobi/work/${o.id}`)}>Mark as ready</Button>
                  )}
                </Card>
              )
            })}
          </div>
        )}
    </div>
  )
}
