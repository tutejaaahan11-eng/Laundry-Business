-- Spinly pilot: starter data (prices from the pitch deck). Everything here is editable by admin.

insert into app_settings (key, value) values
  ('booking_cutoff_minutes', 120),
  ('booking_days_ahead', 3),
  ('dhobi_payout_pct', 73),
  ('dhobi_buffer_hours', 12),
  ('insurance_fee', 5),
  ('insurance_piece_cap', 500)
on conflict (key) do nothing;

insert into services (code, name, active, tat_hours, sort) values
  ('wash_iron',    'Wash & Iron',  true,  48, 1),
  ('iron',         'Iron',         true,  48, 2),
  ('dry_clean',    'Dry Clean',    false, 72, 3),
  ('sneaker_care', 'Sneaker Care', false, 96, 4)
on conflict (code) do nothing;

insert into items (name, sort) values
  ('T-shirt', 1), ('Pant', 2), ('Shirt', 3), ('Shorts', 4),
  ('Bed sheet', 5), ('Pyjama', 6), ('Kurta', 7), ('Suit', 8),
  ('Sneakers', 20), ('Sports shoes', 21), ('Loafers & heels', 22), ('Boots', 23)
on conflict (name) do nothing;

-- price grid: item, iron, wash_iron, dry_clean
with grid (item, iron, wash_iron, dry_clean) as (
  values
    ('T-shirt',   14, 26,  85),
    ('Pant',      14, 29,  85),
    ('Shirt',     14, 26,  85),
    ('Shorts',    11, 25,  80),
    ('Bed sheet', 40, 80, 130),
    ('Pyjama',    14, 32,  95),
    ('Kurta',     19, 39, 145),
    ('Suit',      45, 99, 320)
),
expanded as (
  select item, 'iron' as svc, iron as price from grid
  union all select item, 'wash_iron', wash_iron from grid
  union all select item, 'dry_clean', dry_clean from grid
  union all select * from (values
    ('Sneakers',        'sneaker_care', 350),
    ('Sports shoes',    'sneaker_care', 375),
    ('Loafers & heels', 'sneaker_care', 400),
    ('Boots',           'sneaker_care', 600)
  ) as shoes (item, svc, price)
)
insert into prices (service_id, item_id, price)
select s.id, i.id, e.price
from expanded e
join services s on s.code = e.svc
join items i on i.name = e.item
on conflict (service_id, item_id) do nothing;

insert into slots (label, start_time, end_time) values
  ('Morning',   '08:00', '10:00'),
  ('Afternoon', '12:00', '14:00'),
  ('Evening',   '18:00', '20:00');

insert into buildings (name, address) values
  ('Pilot building (rename me)', 'Juhu, Mumbai');
