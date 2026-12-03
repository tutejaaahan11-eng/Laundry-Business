-- Spinly pilot: business rules as RPC functions.
-- Every function is SECURITY DEFINER and checks the caller's role and ownership itself.

-- ---------------------------------------------------------------- internal helpers (not callable by clients)

create or replace function setting(p_key text, p_default numeric default null) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce((select value from app_settings where key = p_key), p_default)
$$;

create or replace function ist_today() returns date
language sql stable as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;

create or replace function require_role(variadic p_roles text[]) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  r text := auth_role();
begin
  if r is null or not (r = any (p_roles)) then
    raise exception 'You are not allowed to do this';
  end if;
  return r;
end;
$$;

create or replace function log_event(p_order uuid, p_from text, p_to text, p_note text) returns void
language sql security definer set search_path = public as $$
  insert into order_events (order_id, actor_id, from_status, to_status, note)
  values (p_order, auth.uid(), p_from, p_to, p_note)
$$;

create or replace function has_photo(p_order uuid, p_stages text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from order_photos where order_id = p_order and stage = any (p_stages))
$$;

create or replace function refresh_open_issue(p_order uuid) returns void
language sql security definer set search_path = public as $$
  update orders
  set has_open_issue = exists (select 1 from issues where order_id = p_order and status = 'open')
  where id = p_order
$$;

-- ---------------------------------------------------------------- customer

-- payload: { pickup_date, slot_id, building_id?, room?, landmark_note?, note?,
--            insurance_opted, lines: [{ service_id, item_id, qty, declared_value? }] }
create or replace function place_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_prof     profiles%rowtype;
  v_building uuid;
  v_room     text;
  v_slot     slots%rowtype;
  v_date     date;
  v_start    timestamptz;
  v_cutoff   int := setting('booking_cutoff_minutes', 120)::int;
  v_days     int := setting('booking_days_ahead', 3)::int;
  v_cap      int := setting('insurance_piece_cap', 500)::int;
  v_opted    boolean := coalesce((p ->> 'insurance_opted')::boolean, false);
  v_fee      int := 0;
  v_total    int := 0;
  v_order    uuid;
  v_code     text;
  v_line     jsonb;
  v_service  services%rowtype;
  v_price    int;
  v_qty      int;
  v_decl     int;
begin
  perform require_role('customer', 'admin');

  select * into v_prof from profiles where id = auth.uid();
  if v_prof.full_name is null or v_prof.phone is null then
    raise exception 'Add your name and phone number first';
  end if;

  v_building := coalesce(nullif(p ->> 'building_id', '')::uuid, v_prof.building_id);
  if v_building is null or not exists (select 1 from buildings where id = v_building and active) then
    raise exception 'Choose a building we serve';
  end if;

  v_room := nullif(trim(coalesce(nullif(p ->> 'room', ''), v_prof.room, '')), '');
  if v_room is null then
    raise exception 'Add your room or flat number';
  end if;

  select * into v_slot from slots where id = nullif(p ->> 'slot_id', '')::uuid and active;
  if not found then
    raise exception 'Choose a pickup slot';
  end if;

  v_date := (p ->> 'pickup_date')::date;
  if v_date is null or v_date < ist_today() or v_date > ist_today() + v_days then
    raise exception 'Pick a date within the next % days', v_days;
  end if;

  v_start := (v_date + v_slot.start_time) at time zone 'Asia/Kolkata';
  if v_start - now() < make_interval(mins => v_cutoff) then
    raise exception 'That slot is closed. Please pick a later one.';
  end if;

  if jsonb_typeof(p -> 'lines') is distinct from 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'Add at least one item';
  end if;

  if v_opted then
    v_fee := setting('insurance_fee', 5)::int;
  end if;

  insert into orders (customer_id, building_id, pickup_date, slot_id, insurance_opted,
                      insurance_fee, customer_note)
  values (auth.uid(), v_building, v_date, v_slot.id, v_opted, v_fee,
          nullif(trim(coalesce(p ->> 'note', '')), ''))
  returning id, code into v_order, v_code;

  for v_line in select * from jsonb_array_elements(p -> 'lines') loop
    v_qty := (v_line ->> 'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 100 then
      raise exception 'Quantity must be between 1 and 100';
    end if;

    select * into v_service from services where id = (v_line ->> 'service_id')::uuid;
    if not found or not v_service.active then
      raise exception 'That service is not available yet';
    end if;

    select price into v_price from prices
    where service_id = v_service.id and item_id = (v_line ->> 'item_id')::uuid;
    if v_price is null then
      raise exception 'That item is not available for this service';
    end if;

    if v_opted then
      v_decl := (v_line ->> 'declared_value')::int;
      if v_decl is null or v_decl < 1 or v_decl > v_cap then
        raise exception 'Enter a garment value between 1 and % for protected items', v_cap;
      end if;
    else
      v_decl := 0;
    end if;

    insert into order_items (order_id, service_id, item_id, est_qty, unit_price, declared_value)
    values (v_order, v_service.id, (v_line ->> 'item_id')::uuid, v_qty, v_price, v_decl);

    v_total := v_total + v_qty * v_price;
  end loop;

  update orders set est_total = v_total where id = v_order;

  insert into order_contacts (order_id, customer_name, phone, room, landmark_note)
  values (v_order, v_prof.full_name, v_prof.phone, v_room,
          nullif(trim(coalesce(p ->> 'landmark_note', '')), ''));

  perform log_event(v_order, null, 'PLACED', 'Order placed');

  return jsonb_build_object('id', v_order, 'code', v_code, 'est_total', v_total, 'insurance_fee', v_fee);
end;
$$;

create or replace function cancel_order(p_id uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
begin
  perform require_role('customer', 'admin');
  select * into o from orders where id = p_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.customer_id <> auth.uid() and not is_admin() then
    raise exception 'You are not allowed to do this';
  end if;
  if o.status = 'CANCELLED' then
    return jsonb_build_object('status', o.status);
  end if;
  if o.status not in ('PLACED', 'SCHEDULED') then
    raise exception 'This order has already been picked up and cannot be cancelled';
  end if;
  update orders set status = 'CANCELLED', cancel_reason = nullif(trim(coalesce(p_reason, '')), '')
  where id = p_id;
  perform log_event(p_id, o.status, 'CANCELLED', coalesce(nullif(trim(p_reason), ''), 'Cancelled'));
  return jsonb_build_object('status', 'CANCELLED');
end;
$$;

create or replace function confirm_bill(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
begin
  perform require_role('customer');
  select * into o from orders where id = p_id for update;
  if not found or o.customer_id <> auth.uid() then
    raise exception 'Order not found';
  end if;
  if o.final_total is null then
    raise exception 'The final bill is not ready yet';
  end if;
  if o.bill_confirmed_at is null then
    update orders set bill_confirmed_at = now(), bill_confirmed_by = auth.uid() where id = p_id;
    perform log_event(p_id, o.status, o.status, 'Customer confirmed the bill');
  end if;
  return jsonb_build_object('confirmed', true);
end;
$$;

create or replace function complete_order(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
begin
  perform require_role('customer', 'admin');
  select * into o from orders where id = p_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.customer_id <> auth.uid() and not is_admin() then
    raise exception 'You are not allowed to do this';
  end if;
  if o.status = 'COMPLETED' then
    return jsonb_build_object('status', o.status);
  end if;
  if o.status <> 'DELIVERED' then
    raise exception 'The order has not been delivered yet';
  end if;
  update orders set status = 'COMPLETED' where id = p_id;
  perform log_event(p_id, 'DELIVERED', 'COMPLETED', 'Order completed');
  return jsonb_build_object('status', 'COMPLETED');
end;
$$;

create or replace function rate_order(p_id uuid, p_dhobi int, p_rider int, p_comment text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
begin
  perform require_role('customer');
  select * into o from orders where id = p_id for update;
  if not found or o.customer_id <> auth.uid() then
    raise exception 'Order not found';
  end if;
  if o.status not in ('DELIVERED', 'COMPLETED') then
    raise exception 'You can rate an order once it is delivered';
  end if;
  if p_dhobi not between 1 and 5 or p_rider not between 1 and 5 then
    raise exception 'Ratings must be between 1 and 5 stars';
  end if;
  insert into ratings (order_id, dhobi_stars, rider_stars, comment)
  values (p_id, p_dhobi, p_rider, nullif(trim(coalesce(p_comment, '')), ''))
  on conflict (order_id) do nothing;
  if o.status = 'DELIVERED' then
    update orders set status = 'COMPLETED' where id = p_id;
    perform log_event(p_id, 'DELIVERED', 'COMPLETED', 'Rated and completed');
  end if;
  return jsonb_build_object('rated', true);
end;
$$;

-- ---------------------------------------------------------------- photos (shared)

create or replace function add_photo(p_id uuid, p_stage text, p_path text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_role text := require_role('customer', 'rider', 'dhobi', 'admin');
begin
  if not can_access_order(p_id) then
    raise exception 'Order not found';
  end if;
  if p_path is null or p_path not like ('orders/' || p_id::text || '/%') then
    raise exception 'Invalid photo path';
  end if;
  if not (
    v_role = 'admin'
    or (v_role = 'rider'    and p_stage in ('pickup_bag', 'pickup_items', 'qc', 'delivery'))
    or (v_role = 'dhobi'    and p_stage in ('dhobi_receipt', 'ready'))
    or (v_role = 'customer' and p_stage = 'issue')
  ) then
    raise exception 'You cannot add this kind of photo';
  end if;
  insert into order_photos (order_id, stage, path, uploaded_by)
  values (p_id, p_stage, p_path, auth.uid())
  on conflict (order_id, path) do nothing;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------- admin: assignment

create or replace function assign_order(p_id uuid, p_rider uuid default null, p_dhobi uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o       orders%rowtype;
  v_rname text;
  v_dname text;
  v_new   text;
begin
  perform require_role('admin');
  select * into o from orders where id = p_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.status in ('DELIVERED', 'COMPLETED', 'CANCELLED') then
    raise exception 'This order is already closed';
  end if;

  if p_rider is not null then
    select full_name into v_rname from profiles where id = p_rider and role = 'rider' and active;
    if not found then raise exception 'Choose an active rider'; end if;
    o.rider_id := p_rider;
    o.rider_name := coalesce(v_rname, 'Rider');
  end if;

  if p_dhobi is not null then
    select name into v_dname from dhobis where id = p_dhobi and active;
    if not found then raise exception 'Choose an active dhobi'; end if;
    o.dhobi_id := p_dhobi;
    o.dhobi_name := v_dname;
  end if;

  v_new := o.status;
  if o.status = 'PLACED' then
    if o.rider_id is null or o.dhobi_id is null then
      raise exception 'Assign both a rider and a dhobi';
    end if;
    v_new := 'SCHEDULED';
  end if;

  update orders
  set rider_id = o.rider_id, rider_name = o.rider_name,
      dhobi_id = o.dhobi_id, dhobi_name = o.dhobi_name,
      status = v_new
  where id = p_id;

  perform log_event(p_id, o.status, v_new,
    'Assigned: rider ' || coalesce(o.rider_name, '-') || ', dhobi ' || coalesce(o.dhobi_name, '-'));
  return jsonb_build_object('status', v_new);
end;
$$;

-- ---------------------------------------------------------------- rider

-- p_counts: [{ service_id, item_id, qty }]  (every line; qty 0 allowed)
create or replace function rider_pickup(p_id uuid, p_counts jsonb, p_bill_agreed boolean default false)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o         orders%rowtype;
  v_line    jsonb;
  v_service services%rowtype;
  v_price   int;
  v_qty     int;
  v_total   int;
  v_tat     int;
  v_due     timestamptz;
  v_buffer  int := setting('dhobi_buffer_hours', 12)::int;
begin
  perform require_role('rider');
  select * into o from orders where id = p_id for update;
  if not found or o.rider_id is distinct from auth.uid() then
    raise exception 'Order not found';
  end if;
  if o.status in ('PICKED_UP', 'AT_DHOBI', 'IN_PROCESS', 'READY', 'OUT_FOR_DELIVERY',
                  'DELIVERED', 'COMPLETED') then
    return jsonb_build_object('status', o.status); -- already picked up (retry-safe)
  end if;
  if o.status <> 'SCHEDULED' then
    raise exception 'This order is not ready for pickup';
  end if;
  if not has_photo(p_id, array['pickup_bag', 'pickup_items']) then
    raise exception 'Add at least one pickup photo';
  end if;
  if jsonb_typeof(p_counts) is distinct from 'array' then
    raise exception 'Send the item counts';
  end if;

  update order_items set verified_qty = 0 where order_id = p_id;

  for v_line in select * from jsonb_array_elements(p_counts) loop
    v_qty := (v_line ->> 'qty')::int;
    if v_qty is null or v_qty < 0 or v_qty > 200 then
      raise exception 'Enter a valid count';
    end if;

    update order_items set verified_qty = v_qty
    where order_id = p_id
      and service_id = (v_line ->> 'service_id')::uuid
      and item_id = (v_line ->> 'item_id')::uuid;

    if not found then
      select * into v_service from services where id = (v_line ->> 'service_id')::uuid;
      if not found or not v_service.active then
        raise exception 'That service is not available';
      end if;
      select price into v_price from prices
      where service_id = v_service.id and item_id = (v_line ->> 'item_id')::uuid;
      if v_price is null then
        raise exception 'That item is not available for this service';
      end if;
      insert into order_items (order_id, service_id, item_id, est_qty, verified_qty, unit_price, declared_value)
      values (p_id, v_service.id, (v_line ->> 'item_id')::uuid, 0, v_qty, v_price, 0);
    end if;
  end loop;

  select coalesce(sum(verified_qty * unit_price), 0) into v_total from order_items where order_id = p_id;
  if v_total = 0 then
    raise exception 'Count at least one item';
  end if;

  select max(s.tat_hours) into v_tat
  from order_items oi join services s on s.id = oi.service_id
  where oi.order_id = p_id and oi.verified_qty > 0;

  v_due := now() + make_interval(hours => v_tat);

  update orders
  set status = 'PICKED_UP',
      picked_up_at = now(),
      final_total = v_total,
      due_at = v_due,
      dhobi_due_at = greatest(now() + interval '1 hour', v_due - make_interval(hours => v_buffer)),
      bill_confirmed_at = case when p_bill_agreed then now() end,
      bill_confirmed_by = case when p_bill_agreed then auth.uid() end
  where id = p_id;

  perform log_event(p_id, 'SCHEDULED', 'PICKED_UP',
    'Picked up. Final bill Rs ' || v_total || case when p_bill_agreed then ' (customer agreed)' else '' end);
  return jsonb_build_object('status', 'PICKED_UP', 'final_total', v_total);
end;
$$;

create or replace function rider_collect_qc(p_id uuid, p_ok boolean, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
begin
  perform require_role('rider');
  select * into o from orders where id = p_id for update;
  if not found or o.rider_id is distinct from auth.uid() then
    raise exception 'Order not found';
  end if;
  if o.status = 'OUT_FOR_DELIVERY' then
    return jsonb_build_object('status', o.status);
  end if;
  if o.status <> 'READY' then
    raise exception 'The order is not ready to collect';
  end if;

  if p_ok then
    if not has_photo(p_id, array['qc']) then
      raise exception 'Add a photo of the packed order';
    end if;
    update orders set status = 'OUT_FOR_DELIVERY', qc_ok = true, qc_note = null where id = p_id;
    perform log_event(p_id, 'READY', 'OUT_FOR_DELIVERY', 'Quality check passed. Out for delivery');
    return jsonb_build_object('status', 'OUT_FOR_DELIVERY');
  end if;

  if nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'Say what is wrong';
  end if;
  update orders set qc_ok = false, qc_note = trim(p_note) where id = p_id;
  insert into issues (order_id, raised_by, type, description)
  values (p_id, auth.uid(), 'other', 'Quality check failed: ' || trim(p_note));
  perform refresh_open_issue(p_id);
  perform log_event(p_id, 'READY', 'READY', 'Quality check failed: ' || trim(p_note));
  return jsonb_build_object('status', 'READY', 'qc_ok', false);
end;
$$;

create or replace function rider_deliver(p_id uuid, p_method text, p_amount int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o       orders%rowtype;
  v_owed  int;
begin
  perform require_role('rider');
  select * into o from orders where id = p_id for update;
  if not found or o.rider_id is distinct from auth.uid() then
    raise exception 'Order not found';
  end if;
  if o.status in ('DELIVERED', 'COMPLETED') then
    return jsonb_build_object('status', o.status);
  end if;
  if o.status <> 'OUT_FOR_DELIVERY' then
    raise exception 'The order is not out for delivery';
  end if;
  if p_method not in ('cash', 'upi') then
    raise exception 'Choose cash or UPI';
  end if;
  v_owed := coalesce(o.final_total, 0) + o.insurance_fee;
  if p_amount is distinct from v_owed then
    raise exception 'Collect exactly Rs %', v_owed;
  end if;

  update orders
  set status = 'DELIVERED', delivered_at = now(),
      payment_status = 'paid', payment_method = p_method, payment_amount = p_amount,
      paid_at = now(), collected_by = auth.uid(),
      bill_confirmed_at = coalesce(bill_confirmed_at, now()),
      bill_confirmed_by = coalesce(bill_confirmed_by, auth.uid())
  where id = p_id;

  perform log_event(p_id, 'OUT_FOR_DELIVERY', 'DELIVERED', 'Delivered. Rs ' || p_amount || ' paid by ' || p_method);
  return jsonb_build_object('status', 'DELIVERED');
end;
$$;

-- ---------------------------------------------------------------- dhobi

-- p_counts: [{ order_item_id, qty }]
create or replace function dhobi_receive(p_id uuid, p_counts jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o          orders%rowtype;
  v_line     jsonb;
  v_mismatch boolean;
begin
  perform require_role('dhobi');
  select * into o from orders where id = p_id for update;
  if not found or o.dhobi_id is distinct from my_dhobi_id() then
    raise exception 'Order not found';
  end if;
  if o.status in ('AT_DHOBI', 'IN_PROCESS', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED') then
    return jsonb_build_object('status', o.status); -- already received (retry-safe)
  end if;
  if o.status <> 'PICKED_UP' then
    raise exception 'The rider has not picked this order up yet';
  end if;
  if jsonb_typeof(p_counts) is distinct from 'array' then
    raise exception 'Send the received counts';
  end if;

  update order_items set dhobi_qty = null where order_id = p_id;
  for v_line in select * from jsonb_array_elements(p_counts) loop
    if (v_line ->> 'qty')::int is null or (v_line ->> 'qty')::int < 0 then
      raise exception 'Enter a valid count';
    end if;
    update order_items set dhobi_qty = (v_line ->> 'qty')::int
    where id = (v_line ->> 'order_item_id')::uuid and order_id = p_id;
  end loop;

  if exists (select 1 from order_items where order_id = p_id and verified_qty > 0 and dhobi_qty is null) then
    raise exception 'Enter the received count for every item';
  end if;
  update order_items set dhobi_qty = 0 where order_id = p_id and dhobi_qty is null;

  v_mismatch := exists (
    select 1 from order_items
    where order_id = p_id and coalesce(verified_qty, 0) <> dhobi_qty
  );
  if v_mismatch and not has_photo(p_id, array['dhobi_receipt']) then
    raise exception 'Counts do not match. Add a photo of what you received.';
  end if;

  update orders
  set status = 'AT_DHOBI', received_at = now(), count_mismatch = v_mismatch
  where id = p_id;

  perform log_event(p_id, 'PICKED_UP', 'AT_DHOBI',
    case when v_mismatch then 'Received at dhobi. Count does not match the rider''s count'
         else 'Received at dhobi. Count matches' end);
  return jsonb_build_object('status', 'AT_DHOBI', 'count_mismatch', v_mismatch);
end;
$$;

create or replace function dhobi_set_status(p_id uuid, p_to text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
begin
  perform require_role('dhobi');
  select * into o from orders where id = p_id for update;
  if not found or o.dhobi_id is distinct from my_dhobi_id() then
    raise exception 'Order not found';
  end if;
  if o.status = p_to then
    return jsonb_build_object('status', o.status);
  end if;

  if o.status = 'AT_DHOBI' and p_to = 'IN_PROCESS' then
    update orders set status = 'IN_PROCESS' where id = p_id;
  elsif o.status = 'IN_PROCESS' and p_to = 'READY' then
    if not has_photo(p_id, array['ready']) then
      raise exception 'Add a photo of the finished clothes';
    end if;
    update orders set status = 'READY', ready_at = now() where id = p_id;
  else
    raise exception 'That status change is not allowed';
  end if;

  perform log_event(p_id, o.status, p_to,
    case p_to when 'IN_PROCESS' then 'Work started' else 'Ready for collection' end);
  return jsonb_build_object('status', p_to);
end;
$$;

-- ---------------------------------------------------------------- issues and claims

create or replace function raise_issue(p_id uuid, p_type text, p_desc text,
                                       p_order_item uuid default null, p_qty int default 1)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o       orders%rowtype;
  v_item  order_items%rowtype;
  v_issue uuid;
begin
  perform require_role('customer', 'admin');
  select * into o from orders where id = p_id for update;
  if not found then raise exception 'Order not found'; end if;
  if o.customer_id <> auth.uid() and not is_admin() then
    raise exception 'Order not found';
  end if;
  if o.status in ('PLACED', 'SCHEDULED', 'CANCELLED') then
    raise exception 'You can report an issue once your clothes are picked up';
  end if;
  if p_type not in ('damage', 'loss', 'rewash', 'wrong_count', 'late', 'other') then
    raise exception 'Choose an issue type';
  end if;
  if p_type in ('damage', 'loss') then
    select * into v_item from order_items where id = p_order_item and order_id = p_id;
    if not found then
      raise exception 'Choose the affected item';
    end if;
    if p_qty < 1 or p_qty > coalesce(v_item.verified_qty, v_item.est_qty) then
      raise exception 'Quantity is more than you gave us';
    end if;
  end if;

  insert into issues (order_id, raised_by, type, description, order_item_id, qty_affected)
  values (p_id, auth.uid(), p_type, nullif(trim(coalesce(p_desc, '')), ''),
          case when p_type in ('damage', 'loss') then p_order_item end,
          greatest(coalesce(p_qty, 1), 1))
  returning id into v_issue;

  perform refresh_open_issue(p_id);
  perform log_event(p_id, o.status, o.status, 'Issue reported: ' || p_type);
  return jsonb_build_object('id', v_issue);
end;
$$;

create or replace function resolve_issue(p_id uuid, p_status text, p_payout int default 0, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  i      issues%rowtype;
  o      orders%rowtype;
  v_item order_items%rowtype;
  v_cap  int;
  v_hard int := setting('insurance_piece_cap', 500)::int;
begin
  perform require_role('admin');
  select * into i from issues where id = p_id for update;
  if not found then raise exception 'Issue not found'; end if;
  if p_status not in ('approved', 'rejected', 'resolved') then
    raise exception 'Choose approved, rejected or resolved';
  end if;
  select * into o from orders where id = i.order_id;

  p_payout := coalesce(p_payout, 0);
  if p_status <> 'approved' and p_payout > 0 then
    raise exception 'Only an approved claim can have a payout';
  end if;

  if p_status = 'approved' and p_payout > 0 then
    if not o.insurance_opted then
      raise exception 'This order was not protected, so no money payout is possible';
    end if;
    if i.type not in ('damage', 'loss') or i.order_item_id is null then
      raise exception 'Only damage or loss claims on a specific item can be paid';
    end if;
    select * into v_item from order_items where id = i.order_item_id;
    v_cap := least(v_item.declared_value, v_hard) * i.qty_affected;
    if p_payout > v_cap then
      raise exception 'Payout cannot be more than Rs % (declared value x quantity, max Rs % per piece)', v_cap, v_hard;
    end if;
  end if;

  update issues
  set status = p_status, payout_amount = p_payout,
      resolution_note = nullif(trim(coalesce(p_note, '')), ''),
      resolved_by = auth.uid(), resolved_at = now()
  where id = p_id;

  perform refresh_open_issue(i.order_id);
  perform log_event(i.order_id, o.status, o.status,
    'Issue ' || p_status || case when p_payout > 0 then ': Rs ' || p_payout else '' end);
  return jsonb_build_object('status', p_status, 'payout', p_payout);
end;
$$;

-- ---------------------------------------------------------------- admin tools

create or replace function admin_force_status(p_id uuid, p_to text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
begin
  perform require_role('admin');
  if nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'A reason is required';
  end if;
  if p_to not in ('PLACED', 'SCHEDULED', 'PICKED_UP', 'AT_DHOBI', 'IN_PROCESS', 'READY',
                  'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED') then
    raise exception 'Unknown status';
  end if;
  select * into o from orders where id = p_id for update;
  if not found then raise exception 'Order not found'; end if;
  update orders
  set status = p_to,
      cancel_reason = case when p_to = 'CANCELLED' then trim(p_reason) else cancel_reason end,
      ready_at = case when p_to = 'READY' then coalesce(ready_at, now()) else ready_at end,
      delivered_at = case when p_to = 'DELIVERED' then coalesce(delivered_at, now()) else delivered_at end
  where id = p_id;
  perform log_event(p_id, o.status, p_to, 'Admin override: ' || trim(p_reason));
  return jsonb_build_object('status', p_to);
end;
$$;

create or replace function admin_resolve_mismatch(p_id uuid, p_accept text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o       orders%rowtype;
  v_total int;
begin
  perform require_role('admin');
  if p_accept not in ('rider', 'dhobi') then
    raise exception 'Choose whose count to accept';
  end if;
  select * into o from orders where id = p_id for update;
  if not found then raise exception 'Order not found'; end if;

  if p_accept = 'dhobi' then
    update order_items set verified_qty = dhobi_qty where order_id = p_id and dhobi_qty is not null;
    select coalesce(sum(verified_qty * unit_price), 0) into v_total from order_items where order_id = p_id;
    update orders
    set final_total = v_total, count_mismatch = false,
        bill_confirmed_at = null, bill_confirmed_by = null
    where id = p_id;
  else
    update orders set count_mismatch = false where id = p_id;
  end if;

  perform log_event(p_id, o.status, o.status,
    'Count mismatch resolved. Accepted the ' || p_accept || '''s count'
    || coalesce('. ' || nullif(trim(p_note), ''), ''));
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function admin_set_role(p_user uuid, p_role text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform require_role('admin');
  if p_role not in ('customer', 'rider', 'dhobi', 'admin') then
    raise exception 'Unknown role';
  end if;
  if p_user = auth.uid() and p_role <> 'admin' then
    raise exception 'You cannot remove your own admin access';
  end if;
  update profiles set role = p_role where id = p_user;
  if not found then raise exception 'User not found'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function admin_set_active(p_user uuid, p_active boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform require_role('admin');
  if p_user = auth.uid() and not p_active then
    raise exception 'You cannot deactivate yourself';
  end if;
  update profiles set active = p_active where id = p_user;
  if not found then raise exception 'User not found'; end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- mark all of a rider's unsettled collections as handed over to Spinly
create or replace function admin_settle_rider(p_rider uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_count int;
  v_sum   int;
begin
  perform require_role('admin');
  select count(*), coalesce(sum(payment_amount), 0) into v_count, v_sum
  from orders where collected_by = p_rider and settled_at is null and payment_status = 'paid';
  update orders set settled_at = now()
  where collected_by = p_rider and settled_at is null and payment_status = 'paid';
  return jsonb_build_object('orders', v_count, 'amount', v_sum);
end;
$$;

-- safe to call from anywhere (also used by the keep-alive job)
create or replace function auto_complete_old_orders() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[];
begin
  select coalesce(array_agg(id), '{}') into v_ids
  from orders where status = 'DELIVERED' and delivered_at < now() - interval '48 hours';
  update orders set status = 'COMPLETED' where id = any (v_ids);
  insert into order_events (order_id, from_status, to_status, note)
  select unnest(v_ids), 'DELIVERED', 'COMPLETED', 'Auto-completed after 48 hours';
  return coalesce(array_length(v_ids, 1), 0);
end;
$$;

-- ---------------------------------------------------------------- grants

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
  loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('revoke all on function %s from anon', f.sig);
    if f.proname in ('place_order', 'cancel_order', 'confirm_bill', 'complete_order', 'rate_order',
                     'add_photo', 'assign_order', 'rider_pickup', 'rider_collect_qc', 'rider_deliver',
                     'dhobi_receive', 'dhobi_set_status', 'raise_issue', 'resolve_issue',
                     'admin_force_status', 'admin_resolve_mismatch', 'admin_set_role',
                     'admin_set_active', 'admin_settle_rider', 'auto_complete_old_orders',
                     'auth_role', 'is_admin', 'my_dhobi_id', 'can_access_order', 'photo_order_id')
    then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end;
$$;

grant execute on function auto_complete_old_orders() to anon;
