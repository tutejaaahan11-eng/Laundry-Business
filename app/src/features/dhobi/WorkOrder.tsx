import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { BottomBar, Button, Card, ErrorState, ListSkeleton, PageHeader, Row, useToast } from '@/design/ui'
import { PhotoCapture } from '@/design/PhotoCapture'
import { DueTimer } from '@/design/DueTimer'
import { useCatalog } from '@/lib/catalog'
import { useOrderDetail } from '@/lib/orders'
import { submitAction } from '@/lib/offlineQueue'
import { dayTime } from '@/lib/format'
import { ItemsTable, StatusChip } from '../shared/OrderBits'

export default function WorkOrder() {
  const { id } = useParams()
  const nav = useNavigate()
  const toast = useToast()
  const { data: catalog } = useCatalog()
  const { data: o, isLoading, error, refetch } = useOrderDetail(id)
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const back = () => nav('/dhobi/work')

  if (isLoading) return <><PageHeader title="Order" onBack={back} /><div className="p-4"><ListSkeleton rows={2} /></div></>
  if (error || !o) return <><PageHeader title="Order" onBack={back} /><ErrorState message={(error as Error)?.message ?? 'Not found'} onRetry={() => void refetch()} /></>

  const lines = o.order_items.filter((i) => (i.verified_qty ?? 0) > 0)
  const act = async (to: 'IN_PROCESS' | 'READY') => {
    setBusy(true)
    try {
      await submitAction({
        orderId: o.id, label: `${to === 'READY' ? 'Ready' : 'Start'} ${o.code}`,
        photos: to === 'READY' ? files.map((file) => ({ stage: 'ready' as const, file })) : [],
        fn: 'dhobi_set_status', args: { p_id: o.id, p_to: to },
      })
      toast(to === 'READY' ? 'Marked ready' : 'Started', 'success')
      back()
    } catch (e) {
      toast((e as Error).message, 'danger')
      setBusy(false)
    }
  }

  return (
    <div className="pb-36">
      <PageHeader title={o.code} onBack={back} right={<div className="pr-2"><StatusChip status={o.status} /></div>} />
      <div className="space-y-5 px-4 pt-5">
        <Card className="p-5">
          <Row label="Due at dhobi" value={<span className="flex items-center gap-2">{dayTime(o.dhobi_due_at)} <DueTimer due={o.dhobi_due_at} /></span>} />
          <Row label="Customer promise" value={dayTime(o.due_at)} />
        </Card>
        <ItemsTable items={lines} catalog={catalog} showDhobi />
        {o.status === 'IN_PROCESS' && (
          <div>
            <h2 className="mb-1 text-lg font-bold">Photo of finished clothes</h2>
            <p className="mb-3 text-sm text-muted">Lay the clothes out neatly and take one clear photo.</p>
            <PhotoCapture big files={files} onChange={setFiles} max={3} label="Take photo" />
          </div>
        )}
      </div>
      <BottomBar>
        {o.status === 'AT_DHOBI' ? (
          <Button size="lg" block loading={busy} className="h-16 text-lg" onClick={() => act('IN_PROCESS')}>Start work</Button>
        ) : o.status === 'IN_PROCESS' ? (
          <Button size="lg" block loading={busy} disabled={files.length === 0} className="h-16 text-lg" onClick={() => act('READY')}>Mark as ready</Button>
        ) : (
          <Button size="lg" block variant="secondary" onClick={back}>Back</Button>
        )}
      </BottomBar>
    </div>
  )
}
