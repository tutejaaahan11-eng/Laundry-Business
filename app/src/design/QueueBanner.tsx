import { CloudUpload, RefreshCw, Trash2 } from 'lucide-react'
import { Banner, Button, Card } from './ui'
import { discardJob, processQueue, retryFailed, useQueue } from '@/lib/offlineQueue'

/** Shows actions waiting to sync, and any that the server rejected. */
export function QueueBanner() {
  const { pendingCount, failed, syncing } = useQueue()
  if (pendingCount === 0 && failed.length === 0) return null
  return (
    <div className="space-y-3">
      {pendingCount > 0 && (
        <Banner tone="warning" icon={<CloudUpload className="size-5" aria-hidden />}
          action={<Button size="sm" variant="secondary" loading={syncing} onClick={() => void processQueue()}>Retry</Button>}>
          {syncing ? 'Syncing…' : `${pendingCount} ${pendingCount === 1 ? 'update is' : 'updates are'} waiting for a connection. They will send automatically.`}
        </Banner>
      )}
      {failed.length > 0 && (
        <Card className="space-y-3 border-danger/30 p-4">
          <p className="font-bold text-danger">{failed.length} {failed.length === 1 ? 'update needs' : 'updates need'} attention</p>
          {failed.map((j) => (
            <div key={j.id} className="flex items-start justify-between gap-3 text-sm">
              <div className="min-w-0">
                <p className="font-semibold">{j.label}</p>
                <p className="text-danger">{j.error}</p>
              </div>
              <button type="button" aria-label="Discard" onClick={() => void discardJob(j.id)}
                className="flex size-10 shrink-0 items-center justify-center rounded-full text-faint hover:bg-danger-soft hover:text-danger">
                <Trash2 className="size-5" aria-hidden />
              </button>
            </div>
          ))}
          <Button size="sm" variant="secondary" icon={<RefreshCw className="size-4" aria-hidden />} onClick={() => void retryFailed()}>Try again</Button>
        </Card>
      )}
    </div>
  )
}
