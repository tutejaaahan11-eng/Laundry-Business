import type { OrderStatus } from './types'

export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger'

interface StatusMeta {
  label: string
  customer: string
  tone: Tone
}

export const STATUS: Record<OrderStatus, StatusMeta> = {
  PLACED:           { label: 'Placed',            customer: 'Order placed',                tone: 'neutral' },
  SCHEDULED:        { label: 'Scheduled',         customer: 'Pickup scheduled',            tone: 'brand' },
  PICKED_UP:        { label: 'Picked up',         customer: 'Picked up',                   tone: 'brand' },
  AT_DHOBI:         { label: 'At dhobi',          customer: 'Reached our dhobi',           tone: 'brand' },
  IN_PROCESS:       { label: 'In process',        customer: 'Being washed and pressed',    tone: 'brand' },
  READY:            { label: 'Ready',             customer: 'Ready, awaiting delivery',    tone: 'success' },
  OUT_FOR_DELIVERY: { label: 'Out for delivery',  customer: 'Out for delivery',            tone: 'brand' },
  DELIVERED:        { label: 'Delivered',         customer: 'Delivered',                   tone: 'success' },
  COMPLETED:        { label: 'Completed',         customer: 'Completed',                   tone: 'success' },
  CANCELLED:        { label: 'Cancelled',         customer: 'Cancelled',                   tone: 'danger' },
}

/** The happy path, in order, for timelines and progress bars. */
export const FLOW: OrderStatus[] = [
  'PLACED', 'SCHEDULED', 'PICKED_UP', 'AT_DHOBI', 'IN_PROCESS', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED',
]

export const CUSTOMER_STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'PLACED', label: 'Order placed' },
  { status: 'SCHEDULED', label: 'Pickup scheduled' },
  { status: 'PICKED_UP', label: 'Picked up' },
  { status: 'IN_PROCESS', label: 'Being washed and pressed' },
  { status: 'READY', label: 'Ready' },
  { status: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
  { status: 'DELIVERED', label: 'Delivered' },
]

/** Map statuses to the customer-facing step they sit inside. */
export function customerStepIndex(s: OrderStatus): number {
  switch (s) {
    case 'PLACED': return 0
    case 'SCHEDULED': return 1
    case 'PICKED_UP': return 2
    case 'AT_DHOBI':
    case 'IN_PROCESS': return 3
    case 'READY': return 4
    case 'OUT_FOR_DELIVERY': return 5
    case 'DELIVERED':
    case 'COMPLETED': return 6
    default: return 0
  }
}

export const ACTIVE_STATUSES: OrderStatus[] = [
  'PLACED', 'SCHEDULED', 'PICKED_UP', 'AT_DHOBI', 'IN_PROCESS', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED',
]

export const isClosed = (s: OrderStatus) => s === 'COMPLETED' || s === 'CANCELLED'

export const ISSUE_LABEL: Record<string, string> = {
  damage: 'Damaged item',
  loss: 'Missing item',
  rewash: 'Needs a re-wash',
  wrong_count: 'Wrong item count',
  late: 'Late delivery',
  other: 'Something else',
}
