import { useEffect, useMemo, useRef } from 'react'
import { Camera, X } from 'lucide-react'
import { cn } from './ui'

/** Camera or gallery picker with thumbnails. Holds File objects; the parent uploads them. */
export function PhotoCapture({ files, onChange, max = 4, label = 'Add photo', big = false }: {
  files: File[]; onChange: (f: File[]) => void; max?: number; label?: string; big?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews])

  return (
    <div>
      <div className="grid grid-cols-3 gap-3">
        {previews.map((src, i) => (
          <div key={src} className="relative aspect-square overflow-hidden rounded-xl border border-line bg-sky">
            <img src={src} alt={`Photo ${i + 1}`} className="size-full object-cover" />
            <button type="button" aria-label={`Remove photo ${i + 1}`}
              onClick={() => onChange(files.filter((_, j) => j !== i))}
              className="absolute right-1 top-1 flex size-8 items-center justify-center rounded-full bg-ink/70 text-white">
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
        {files.length < max && (
          <button type="button" onClick={() => input.current?.click()}
            className={cn('flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand/40 bg-sky/60 text-brand-strong transition-colors active:bg-sky',
              big && 'text-base')}>
            <Camera className={big ? 'size-8' : 'size-6'} aria-hidden />
            <span className="px-1 text-center text-xs font-semibold">{label}</span>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" capture="environment" multiple className="sr-only" tabIndex={-1}
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? [])
          if (picked.length) onChange([...files, ...picked].slice(0, max))
          e.target.value = ''
        }} />
    </div>
  )
}

export function PhotoGrid({ photos }: { photos: { id: string; url: string | null; stage: string }[] }) {
  if (photos.length === 0) return null
  return (
    <div className="grid grid-cols-3 gap-2">
      {photos.map((p) => (
        <a key={p.id} href={p.url ?? undefined} target="_blank" rel="noreferrer"
          className="aspect-square overflow-hidden rounded-xl border border-line bg-sky">
          {p.url ? <img src={p.url} alt={`Photo (${p.stage.replace('_', ' ')})`} loading="lazy" className="size-full object-cover" /> : null}
        </a>
      ))}
    </div>
  )
}
