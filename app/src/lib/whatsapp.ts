import type { Order, OrderStatus } from './types'
import { dayTime } from './format'

/** wa.me link. Phone may have spaces, +91 or a leading 0; we normalise to 91XXXXXXXXXX. */
export function whatsappLink(phone: string, text: string): string {
  let digits = phone.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length === 10) digits = '91' + digits
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

const appUrl = () => window.location.origin

export function statusMessage(o: Pick<Order, 'code' | 'status' | 'due_at' | 'final_total' | 'insurance_fee'>, name: string): string {
  const hi = `Hi ${name.split(/\s+/)[0] || 'there'}, `
  const track = ` Track it here: ${appUrl()}`
  const due = o.due_at ? ` Expected back by ${dayTime(o.due_at)}.` : ''
  const templates: Partial<Record<OrderStatus, string>> = {
    PLACED: `${hi}we have received your Spinly order ${o.code}. We will confirm your pickup shortly.`,
    SCHEDULED: `${hi}your Spinly pickup for order ${o.code} is scheduled. Please keep your clothes ready.${track}`,
    PICKED_UP: `${hi}we have picked up your clothes for order ${o.code}.${due}${track}`,
    AT_DHOBI: `${hi}your clothes for order ${o.code} have reached our dhobi.${due}`,
    IN_PROCESS: `${hi}your clothes for order ${o.code} are being washed and pressed.${due}`,
    READY: `${hi}your clothes for order ${o.code} are ready. We will deliver them soon.`,
    OUT_FOR_DELIVERY: `${hi}your Spinly order ${o.code} is out for delivery. Please keep Rs ${(o.final_total ?? 0) + o.insurance_fee} ready (cash or UPI).`,
    DELIVERED: `${hi}your Spinly order ${o.code} has been delivered. Thank you! Please rate your experience in the app.${track}`,
  }
  return templates[o.status] ?? `${hi}an update on your Spinly order ${o.code}.${track}`
}
