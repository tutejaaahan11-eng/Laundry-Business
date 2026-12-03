-- Spinly pilot: schema
-- All money is integer rupees. All times timestamptz; display in Asia/Kolkata.


-- ---------------------------------------------------------------- catalog / config

create table dhobis (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  contact_phone text,
  address       text,
  user_id       uuid references auth.users (id) on delete set null,
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table buildings (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  address          text,
  default_dhobi_id uuid references dhobis (id) on delete set null,
  active           boolean not null default true,
  created_at       timestamptz not null default now()
);

create table profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        text not null default 'customer'
              check (role in ('customer', 'rider', 'dhobi', 'admin')),
  full_name   text,
  phone       text,
  building_id uuid references buildings (id) on delete set null,
  room        text,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table services (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null,
  active     boolean not null default true,
  tat_hours  int  not null default 48 check (tat_hours > 0),
  sort       int  not null default 0
);

create table items (
  id    uuid primary key default gen_random_uuid(),
  name  text not null unique,
  sort  int  not null default 0
);

create table prices (
  service_id uuid not null references services (id) on delete cascade,
  item_id    uuid not null references items (id) on delete cascade,
  price      int  not null check (price >= 0),
  primary key (service_id, item_id)
);

create table slots (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  start_time time not null,
  end_time   time not null,
  active     boolean not null default true,
  check (end_time > start_time)
);

create table app_settings (
  key   text primary key,
  value numeric not null
);

-- ---------------------------------------------------------------- orders

create sequence order_code_seq start 1001;

create table orders (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique
                    default ('SP-' || nextval('order_code_seq')),
  customer_id       uuid not null references profiles (id),
  building_id       uuid references buildings (id),
  pickup_date       date not null,
  slot_id           uuid not null references slots (id),
  status            text not null default 'PLACED'
                    check (status in ('PLACED', 'SCHEDULED', 'PICKED_UP', 'AT_DHOBI',
                                      'IN_PROCESS', 'READY', 'OUT_FOR_DELIVERY',
                                      'DELIVERED', 'COMPLETED', 'CANCELLED')),
  rider_id          uuid references profiles (id),
  rider_name        text,
  dhobi_id          uuid references dhobis (id),
  dhobi_name        text,
  est_total         int  not null default 0,
  final_total       int,
  insurance_opted   boolean not null default false,
  insurance_fee     int  not null default 0,
  bill_confirmed_at timestamptz,
  bill_confirmed_by uuid references profiles (id),
  payment_status    text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
  payment_method    text check (payment_method in ('cash', 'upi')),
  payment_amount    int,
  paid_at           timestamptz,
  collected_by      uuid references profiles (id),
  settled_at        timestamptz,
  picked_up_at      timestamptz,
  received_at       timestamptz,
  ready_at          timestamptz,
  delivered_at      timestamptz,
  due_at            timestamptz,
  dhobi_due_at      timestamptz,
  count_mismatch    boolean not null default false,
  has_open_issue    boolean not null default false,
  qc_ok             boolean,
  qc_note           text,
  customer_note     text,
  cancel_reason     text,
  created_at        timestamptz not null default now()
);

create index orders_customer_idx on orders (customer_id, created_at desc);
create index orders_rider_idx    on orders (rider_id) where rider_id is not null;
create index orders_dhobi_idx    on orders (dhobi_id) where dhobi_id is not null;
create index orders_status_idx   on orders (status);

-- PII lives apart from orders so dhobis can read orders without seeing it.
create table order_contacts (
  order_id      uuid primary key references orders (id) on delete cascade,
  customer_name text not null,
  phone         text not null,
  room          text,
  landmark_note text
);

create table order_items (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references orders (id) on delete cascade,
  service_id     uuid not null references services (id),
  item_id        uuid not null references items (id),
  est_qty        int  not null default 0 check (est_qty >= 0),
  verified_qty   int  check (verified_qty >= 0),
  dhobi_qty      int  check (dhobi_qty >= 0),
  unit_price     int  not null check (unit_price >= 0),
  declared_value int  not null default 0 check (declared_value between 0 and 500),
  unique (order_id, service_id, item_id)
);

create index order_items_order_idx on order_items (order_id);

create table order_events (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders (id) on delete cascade,
  actor_id    uuid references profiles (id),
  from_status text,
  to_status   text,
  note        text,
  created_at  timestamptz not null default now()
);

create index order_events_order_idx on order_events (order_id, created_at);

create table order_photos (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders (id) on delete cascade,
  stage       text not null check (stage in ('pickup_bag', 'pickup_items', 'dhobi_receipt',
                                             'ready', 'qc', 'delivery', 'issue')),
  path        text not null,
  uploaded_by uuid references profiles (id),
  created_at  timestamptz not null default now(),
  unique (order_id, path)
);

create index order_photos_order_idx on order_photos (order_id);

create table ratings (
  order_id    uuid primary key references orders (id) on delete cascade,
  dhobi_stars int not null check (dhobi_stars between 1 and 5),
  rider_stars int not null check (rider_stars between 1 and 5),
  comment     text,
  created_at  timestamptz not null default now()
);

create table issues (
  id              uuid primary key default gen_random_uuid(),
  order_id        uuid not null references orders (id) on delete cascade,
  raised_by       uuid references profiles (id),
  type            text not null check (type in ('damage', 'loss', 'rewash', 'wrong_count', 'late', 'other')),
  description     text,
  order_item_id   uuid references order_items (id) on delete set null,
  qty_affected    int  not null default 1 check (qty_affected >= 1),
  status          text not null default 'open'
                  check (status in ('open', 'approved', 'rejected', 'resolved')),
  payout_amount   int  not null default 0 check (payout_amount >= 0),
  resolution_note text,
  resolved_by     uuid references profiles (id),
  resolved_at     timestamptz,
  created_at      timestamptz not null default now()
);

create index issues_order_idx  on issues (order_id);
create index issues_status_idx on issues (status);

-- ---------------------------------------------------------------- new users

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name)
  values (new.id, nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
