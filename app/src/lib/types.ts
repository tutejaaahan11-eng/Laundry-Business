export type Role = 'customer' | 'rider' | 'dhobi' | 'admin'

export type OrderStatus =
  | 'PLACED'
  | 'SCHEDULED'
  | 'PICKED_UP'
  | 'AT_DHOBI'
  | 'IN_PROCESS'
  | 'READY'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'

export type PhotoStage =
  | 'pickup_bag'
  | 'pickup_items'
  | 'dhobi_receipt'
  | 'ready'
  | 'qc'
  | 'delivery'
  | 'issue'

export type IssueType = 'damage' | 'loss' | 'rewash' | 'wrong_count' | 'late' | 'other'
export type IssueStatus = 'open' | 'approved' | 'rejected' | 'resolved'

export interface Profile {
  id: string
  role: Role
  full_name: string | null
  phone: string | null
  building_id: string | null
  room: string | null
  active: boolean
  created_at: string
}

export interface Building {
  id: string
  name: string
  address: string | null
  default_dhobi_id: string | null
  active: boolean
}

export interface Dhobi {
  id: string
  name: string
  contact_phone: string | null
  address: string | null
  user_id: string | null
  active: boolean
}

export interface Service {
  id: string
  code: string
  name: string
  active: boolean
  tat_hours: number
  sort: number
}

export interface Item {
  id: string
  name: string
  sort: number
}

export interface Price {
  service_id: string
  item_id: string
  price: number
}

export interface Slot {
  id: string
  label: string
  start_time: string
  end_time: string
  active: boolean
}

export interface Order {
  id: string
  code: string
  customer_id: string
  building_id: string | null
  pickup_date: string
  slot_id: string
  status: OrderStatus
  rider_id: string | null
  rider_name: string | null
  dhobi_id: string | null
  dhobi_name: string | null
  est_total: number
  final_total: number | null
  insurance_opted: boolean
  insurance_fee: number
  bill_confirmed_at: string | null
  bill_confirmed_by: string | null
  payment_status: 'unpaid' | 'paid'
  payment_method: 'cash' | 'upi' | null
  payment_amount: number | null
  paid_at: string | null
  collected_by: string | null
  settled_at: string | null
  picked_up_at: string | null
  received_at: string | null
  ready_at: string | null
  delivered_at: string | null
  due_at: string | null
  dhobi_due_at: string | null
  count_mismatch: boolean
  has_open_issue: boolean
  qc_ok: boolean | null
  qc_note: string | null
  customer_note: string | null
  cancel_reason: string | null
  created_at: string
}

export interface OrderContact {
  order_id: string
  customer_name: string
  phone: string
  room: string | null
  landmark_note: string | null
}

export interface OrderItem {
  id: string
  order_id: string
  service_id: string
  item_id: string
  est_qty: number
  verified_qty: number | null
  dhobi_qty: number | null
  unit_price: number
  declared_value: number
}

export interface OrderEvent {
  id: string
  order_id: string
  actor_id: string | null
  from_status: string | null
  to_status: string | null
  note: string | null
  created_at: string
}

export interface OrderPhoto {
  id: string
  order_id: string
  stage: PhotoStage
  path: string
  uploaded_by: string | null
  created_at: string
}

export interface Rating {
  order_id: string
  dhobi_stars: number
  rider_stars: number
  comment: string | null
  created_at: string
}

export interface Issue {
  id: string
  order_id: string
  raised_by: string | null
  type: IssueType
  description: string | null
  order_item_id: string | null
  qty_affected: number
  status: IssueStatus
  payout_amount: number
  resolution_note: string | null
  resolved_by: string | null
  resolved_at: string | null
  created_at: string
}

export interface Settings {
  booking_cutoff_minutes: number
  booking_days_ahead: number
  dhobi_payout_pct: number
  dhobi_buffer_hours: number
  insurance_fee: number
  insurance_piece_cap: number
}

/** Order with its lines and contact, as returned by the detail queries. */
export interface OrderDetail extends Order {
  order_items: OrderItem[]
  order_contacts: OrderContact | OrderContact[] | null
}
