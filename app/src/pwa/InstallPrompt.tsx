import { useEffect, useState } from 'react'
import { Download, Share, X } from 'lucide-react'
import { Button, Card } from '@/design/ui'

interface BIPEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'spinly-install-dismissed'

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as unknown as { standalone?: boolean }).standalone === true

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

/** Install card. Android uses the native prompt; iPhone gets a Share > Add to Home Screen guide. */
export function InstallPrompt({ alwaysShow = false }: { alwaysShow?: boolean }) {
  const [evt, setEvt] = useState<BIPEvent | null>(null)
  const [hidden, setHidden] = useState(() => !alwaysShow && localStorage.getItem(DISMISS_KEY) === '1')

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvt(e as BIPEvent)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (isStandalone() || hidden) return null
  const ios = isIOS()
  if (!evt && !ios) return null

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1')
    setHidden(true)
  }

  return (
    <Card className="relative p-4">
      {!alwaysShow && (
        <button type="button" aria-label="Dismiss" onClick={dismiss}
          className="absolute right-2 top-2 flex size-9 items-center justify-center rounded-full text-faint hover:bg-sky">
          <X className="size-4" aria-hidden />
        </button>
      )}
      <div className="flex items-start gap-3 pr-6">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sky text-brand">
          <Download className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">Add Spinly to your home screen</p>
          {ios ? (
            <p className="mt-1 text-sm text-muted">
              Tap <Share className="inline size-4 align-text-bottom" aria-label="Share" /> in Safari, then
              <strong> Add to Home Screen</strong>. You will get a full-screen app.
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted">Open Spinly like an app, in one tap.</p>
              <Button size="sm" className="mt-3" onClick={async () => {
                await evt?.prompt()
                setEvt(null)
              }}>Install app</Button>
            </>
          )}
        </div>
      </div>
    </Card>
  )
}
