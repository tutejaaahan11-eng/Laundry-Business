import { Card, Wordmark } from '@/design/ui'

export default function SetupScreen() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center p-6">
      <Card className="space-y-4 p-6">
        <Wordmark />
        <h1 className="text-xl font-bold">Almost there</h1>
        <p className="text-muted">
          This app is not connected to its database yet. Create a file named <code className="rounded bg-sky px-1.5 py-0.5 text-sm">.env.local</code> in
          the app folder with:
        </p>
        <pre className="overflow-x-auto rounded-xl bg-ink p-4 text-xs leading-relaxed text-white">{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key`}</pre>
        <p className="text-sm text-muted">Then restart the dev server. Steps are in README.md.</p>
      </Card>
    </main>
  )
}
