-- Spinly pilot: helper functions + row level security
-- Clients never write order data directly. Orders change only through RPC functions (0003).

-- ---------------------------------------------------------------- helpers

create or replace function auth_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from profiles where id = auth.uid() and active), false)
$$;

create or replace function my_dhobi_id() returns uuid
language sql stable security definer set search_path = public as $$
  select d.id from dhobis d
  join profiles p on p.id = d.user_id
  where d.user_id = auth.uid() and d.active and p.active
  limit 1
$$;

-- true when the signed-in user is a party to the order (or admin)
create or replace function can_access_order(p_order uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_order is not null and exists (
    select 1 from orders o
    where o.id = p_order
      and auth_role() is not null
      and (
        is_admin()
        or o.customer_id = auth.uid()
        or o.rider_id = auth.uid()
        or (o.dhobi_id is not null and o.dhobi_id = my_dhobi_id())
      )
  )
$$;

create or replace function photo_order_id(p_name text) returns uuid
language plpgsql immutable as $$
begin
  return split_part(p_name, '/', 2)::uuid;
exception when others then
  return null;
end;
$$;

-- ---------------------------------------------------------------- enable RLS

alter table profiles       enable row level security;
alter table buildings      enable row level security;
alter table dhobis         enable row level security;
alter table services       enable row level security;
alter table items          enable row level security;
alter table prices         enable row level security;
alter table slots          enable row level security;
alter table app_settings   enable row level security;
alter table orders         enable row level security;
alter table order_contacts enable row level security;
alter table order_items    enable row level security;
alter table order_events   enable row level security;
alter table order_photos   enable row level security;
alter table ratings        enable row level security;
alter table issues         enable row level security;

-- ---------------------------------------------------------------- profiles

create policy profiles_read on profiles for select to authenticated
  using (id = auth.uid() or is_admin());

create policy profiles_update_own on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy profiles_admin_all on profiles for all to authenticated
  using (is_admin()) with check (is_admin());

-- a customer may edit their details but never their role or active flag
create or replace function protect_profile_columns() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.active is distinct from old.active)
     and not coalesce(is_admin(), false)
     and current_user not in ('postgres', 'supabase_admin', 'service_role') then
    raise exception 'role and active can only be changed by an admin';
  end if;
  return new;
end;
$$;

create trigger profiles_protect
  before update on profiles
  for each row execute function protect_profile_columns();

-- ---------------------------------------------------------------- catalog (read all signed-in, write admin)

create policy buildings_read on buildings for select to authenticated using (true);
create policy services_read  on services  for select to authenticated using (true);
create policy items_read     on items     for select to authenticated using (true);
create policy prices_read    on prices    for select to authenticated using (true);
create policy slots_read     on slots     for select to authenticated using (true);
create policy settings_read  on app_settings for select to authenticated using (true);

create policy buildings_admin on buildings for all to authenticated using (is_admin()) with check (is_admin());
create policy services_admin  on services  for all to authenticated using (is_admin()) with check (is_admin());
create policy items_admin     on items     for all to authenticated using (is_admin()) with check (is_admin());
create policy prices_admin    on prices    for all to authenticated using (is_admin()) with check (is_admin());
create policy slots_admin     on slots     for all to authenticated using (is_admin()) with check (is_admin());
create policy settings_admin  on app_settings for all to authenticated using (is_admin()) with check (is_admin());

create policy dhobis_read on dhobis for select to authenticated
  using (is_admin() or auth_role() = 'rider' or user_id = auth.uid());
create policy dhobis_admin on dhobis for all to authenticated
  using (is_admin()) with check (is_admin());

-- ---------------------------------------------------------------- orders (read only; writes via RPC)

create policy orders_read on orders for select to authenticated
  using (
    auth_role() is not null  -- deactivated users see nothing
    and (
      is_admin()
      or customer_id = auth.uid()
      or rider_id = auth.uid()
      or (dhobi_id is not null and dhobi_id = my_dhobi_id())
    )
  );

-- contact details: customer, assigned rider, admin. Never the dhobi.
create policy contacts_read on order_contacts for select to authenticated
  using (
    is_admin()
    or exists (
      select 1 from orders o
      where o.id = order_contacts.order_id
        and (o.customer_id = auth.uid() or o.rider_id = auth.uid())
    )
  );

-- child tables inherit visibility from the order (the subquery is itself row-secured)
create policy order_items_read on order_items for select to authenticated
  using (exists (select 1 from orders o where o.id = order_items.order_id));

create policy order_events_read on order_events for select to authenticated
  using (exists (select 1 from orders o where o.id = order_events.order_id));

create policy order_photos_read on order_photos for select to authenticated
  using (exists (select 1 from orders o where o.id = order_photos.order_id));

create policy ratings_read on ratings for select to authenticated
  using (exists (select 1 from orders o where o.id = ratings.order_id));

create policy issues_read on issues for select to authenticated
  using (exists (select 1 from orders o where o.id = issues.order_id));

-- ---------------------------------------------------------------- storage (private photo bucket)

insert into storage.buckets (id, name, public)
values ('order-photos', 'order-photos', false)
on conflict (id) do nothing;

create policy "order photos read" on storage.objects for select to authenticated
  using (bucket_id = 'order-photos' and can_access_order(photo_order_id(name)));

create policy "order photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'order-photos' and can_access_order(photo_order_id(name)));

-- ---------------------------------------------------------------- realtime

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table orders, order_events, order_photos, issues;
  end if;
end;
$$;
