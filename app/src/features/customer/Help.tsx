import { MessageCircle, Phone } from 'lucide-react'
import { Card, ListRow } from '@/design/ui'
import { whatsappLink } from '@/lib/whatsapp'

// Pilot support number. Replace with your own before sharing the app.
export const SUPPORT_PHONE = import.meta.env.VITE_SUPPORT_PHONE ?? ''

const FAQ = [
  ['How does pricing work?', 'You pay per item. You pick an estimate when you book. The rider counts your clothes at pickup and the final bill is based on that count.'],
  ['When do I pay?', 'On delivery, by cash or UPI, to the rider.'],
  ['How long does it take?', 'Usually 48 hours from pickup. Your order page shows the expected time.'],
  ['What does protection cover?', 'For \u20B95 an order, we cover loss or damage up to the value you declare for each item, up to \u20B9500 a piece. Claims are reviewed by our team.'],
  ['Can I cancel?', 'Yes, until the rider picks up your clothes.'],
]

export default function Help() {
  return (
    <div className="space-y-5 px-4 pb-6 pt-6 safe-top">
      <h1 className="text-2xl font-bold">Help</h1>

      {SUPPORT_PHONE && (
        <Card className="divide-y divide-line overflow-hidden">
          <ListRow icon={<MessageCircle className="size-5" aria-hidden />} title="Chat on WhatsApp" subtitle="Usually replies within the hour"
            onClick={() => window.open(whatsappLink(SUPPORT_PHONE, 'Hi Spinly, I need help with my order.'), '_blank')} />
          <ListRow icon={<Phone className="size-5" aria-hidden />} title="Call us" subtitle={SUPPORT_PHONE}
            onClick={() => { window.location.href = `tel:${SUPPORT_PHONE}` }} />
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Common questions</h2>
        {FAQ.map(([q, a]) => (
          <details key={q} className="group rounded-card border border-line bg-surface p-4 shadow-card">
            <summary className="flex min-h-6 cursor-pointer list-none items-center justify-between font-semibold">
              {q}<span aria-hidden className="ml-3 text-brand transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2 text-muted">{a}</p>
          </details>
        ))}
      </section>
    </div>
  )
}
