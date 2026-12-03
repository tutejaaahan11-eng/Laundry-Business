// Database test suite: runs the real migrations in an in-memory Postgres (PGlite)
// with a small shim for Supabase's auth/storage schemas, then exercises every role.
//
//   npm run test:db

import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const migrationsDir = join(here, '..', '..', 'supabase', 'migrations')

const db = new PGlite()

let passed = 0
let failed = 0
const failures: string[] = []

function ok(name: string) {
  passed++
  console.log(`  PASS  ${name}`)
}
function bad(name: string, detail: string) {
  failed++
  failures.push(`${name}: ${detail}`)
  console.log(`  FAIL  ${name}\n        ${detail}`)
}

type Row = Record<string, any>

async function asUser(userId: string | null, sql: string, params: unknown[] = []): Promise<Row[]> {
  await db.exec('reset role')
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ''])
  await db.exec(userId ? 'set role authenticated' : 'set role anon')
  try {
    const res = await db.query<Row>(sql, params)
    return res.rows
  } finally {
    await db.exec('reset role')
  }
}

async function rpc(userId: string | null, fn: string, args: unknown[] = []): Promise<any> {
  const placeholders = args.map((_, i) => `$${i + 1}`).join(', ')
  const rows = await asUser(userId, `select ${fn}(${placeholders}) as r`, args)
  return rows[0].r
}

async function check(name: string, fn: () => Promise<boolean | void>) {
  try {
    const res = await fn()
    if (res === false) bad(name, 'assertion was false')
    else ok(name)
  } catch (e: any) {
    bad(name, `threw: ${e.message}`)
  }
}

async function denied(name: string, fn: () => Promise<unknown>, pattern?: RegExp) {
  try {
    await fn()
    bad(name, 'expected an error but it succeeded')
  } catch (e: any) {
    if (pattern && !pattern.test(e.message)) bad(name, `wrong error: ${e.message}`)
    else ok(name)
  }
}

function eq<T>(a: T, b: T, msg = ''): boolean {
  if (a !== b) throw new Error(`${msg} expected ${String(b)}, got ${String(a)}`)
  return true
}

// ------------------------------------------------------------------ boot

async function boot() {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key default gen_random_uuid(),
      email text,
      raw_user_meta_data jsonb default '{}'::jsonb
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean default false);
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text, name text, owner uuid
    );
    alter table storage.objects enable row level security;
    grant usage on schema public, auth, storage to anon, authenticated;
    grant select on auth.users to authenticated;
    grant all on storage.objects to authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on sequences to anon, authenticated;
  `)

  const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()
  for (const f of files) {
    await db.exec(readFileSync(join(migrationsDir, f), 'utf8'))
  }
  console.log(`Applied ${files.length} migrations\n`)
}

// ------------------------------------------------------------------ fixtures

const ids = {
  admin: '', c1: '', c2: '', rider: '', rider2: '', dhobiUser: '', dhobi2User: '',
  dhobi: '', dhobi2: '', building: '', slot: '', svcWI: '', svcIron: '', svcDry: '',
  tshirt: '', pant: '', suit: '',
}

async function mkUser(email: string, name: string): Promise<string> {
  const r = await db.query<Row>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id`,
    [email, JSON.stringify({ full_name: name })],
  )
  return r.rows[0].id
}

function tomorrow(): string {
  const d = new Date(Date.now() + 24 * 3600 * 1000)
  return d.toISOString().slice(0, 10)
}

async function main() {
  await boot()

  // ---- users and roles (as superuser)
  ids.admin = await mkUser('admin@t.test', 'Admin')
  ids.c1 = await mkUser('c1@t.test', 'Cust One')
  ids.c2 = await mkUser('c2@t.test', 'Cust Two')
  ids.rider = await mkUser('r1@t.test', 'Rider One')
  ids.rider2 = await mkUser('r2@t.test', 'Rider Two')
  ids.dhobiUser = await mkUser('d1@t.test', 'Dhobi One')
  ids.dhobi2User = await mkUser('d2@t.test', 'Dhobi Two')

  await db.query(`update profiles set role = 'admin' where id = $1`, [ids.admin])
  await db.query(`update profiles set role = 'rider' where id in ($1, $2)`, [ids.rider, ids.rider2])
  await db.query(`update profiles set role = 'dhobi' where id in ($1, $2)`, [ids.dhobiUser, ids.dhobi2User])

  ids.building = (await db.query<Row>(`select id from buildings limit 1`)).rows[0].id
  ids.slot = (await db.query<Row>(`select id from slots where label = 'Morning'`)).rows[0].id
  ids.svcWI = (await db.query<Row>(`select id from services where code = 'wash_iron'`)).rows[0].id
  ids.svcIron = (await db.query<Row>(`select id from services where code = 'iron'`)).rows[0].id
  ids.svcDry = (await db.query<Row>(`select id from services where code = 'dry_clean'`)).rows[0].id
  ids.tshirt = (await db.query<Row>(`select id from items where name = 'T-shirt'`)).rows[0].id
  ids.pant = (await db.query<Row>(`select id from items where name = 'Pant'`)).rows[0].id
  ids.suit = (await db.query<Row>(`select id from items where name = 'Suit'`)).rows[0].id

  ids.dhobi = (await db.query<Row>(
    `insert into dhobis (name, user_id) values ('Bubble Works', $1) returning id`, [ids.dhobiUser])).rows[0].id
  ids.dhobi2 = (await db.query<Row>(
    `insert into dhobis (name, user_id) values ('Other Dhobi', $1) returning id`, [ids.dhobi2User])).rows[0].id

  console.log('Seed data')
  await check('seed: 4 services, 12 items, 3 slots, price grid loaded', async () => {
    const r = (await db.query<Row>(
      `select (select count(*) from services)::int s, (select count(*) from items)::int i,
              (select count(*) from slots)::int sl, (select count(*) from prices)::int p`)).rows[0]
    eq(r.s, 4); eq(r.i, 12); eq(r.sl, 3); eq(r.p, 8 * 3 + 4)
  })
  await check('seed: wash & iron T-shirt costs 26, iron T-shirt 14, suit dry clean 320', async () => {
    const r = await asUser(ids.c1, `select p.price from prices p join services s on s.id=p.service_id
      join items i on i.id=p.item_id where (s.code,i.name) in (('wash_iron','T-shirt'),('iron','T-shirt'),('dry_clean','Suit'))
      order by p.price`)
    eq(r.map((x) => x.price).join(','), '14,26,320')
  })

  // ---- customer profile
  console.log('\nProfiles')
  await check('customer can update own name, phone, building, room', async () => {
    await asUser(ids.c1, `update profiles set full_name='Cust One', phone='9000000001', building_id=$1, room='A-101' where id=$2`,
      [ids.building, ids.c1])
    await asUser(ids.c2, `update profiles set full_name='Cust Two', phone='9000000002', building_id=$1, room='B-202' where id=$2`,
      [ids.building, ids.c2])
  })
  await denied('customer cannot promote themselves to admin', () =>
    asUser(ids.c1, `update profiles set role='admin' where id=$1`, [ids.c1]), /admin/)
  await check('customer cannot read another profile', async () => {
    const r = await asUser(ids.c1, `select id from profiles where id = $1`, [ids.c2])
    eq(r.length, 0)
  })
  await denied('non-admin cannot call admin_set_role', () =>
    rpc(ids.c1, 'admin_set_role', [ids.c2, 'rider']), /not allowed/)
  await check('admin can change a role via RPC', async () => {
    await rpc(ids.admin, 'admin_set_role', [ids.c2, 'customer'])
  })
  await denied('admin cannot demote themselves', () =>
    rpc(ids.admin, 'admin_set_role', [ids.admin, 'customer']), /own admin/)

  // ---- placing orders
  console.log('\nBooking')
  const line = (svc: string, item: string, qty: number, decl?: number) =>
    ({ service_id: svc, item_id: item, qty, ...(decl !== undefined ? { declared_value: decl } : {}) })

  let orderId = ''
  let orderCode = ''
  await check('place_order computes the estimate on the server (3 tee + 2 pant = 136)', async () => {
    const r = await rpc(ids.c1, 'place_order', [JSON.stringify({
      pickup_date: tomorrow(), slot_id: ids.slot, insurance_opted: false,
      lines: [line(ids.svcWI, ids.tshirt, 3), line(ids.svcWI, ids.pant, 2)],
    })])
    eq(r.est_total, 136); eq(r.insurance_fee, 0)
    orderId = r.id; orderCode = r.code
    if (!/^SP-\d+$/.test(orderCode)) throw new Error('bad code ' + orderCode)
  })
  await denied('inactive service (dry clean) cannot be booked', () =>
    rpc(ids.c1, 'place_order', [JSON.stringify({
      pickup_date: tomorrow(), slot_id: ids.slot, lines: [line(ids.svcDry, ids.tshirt, 1)],
    })]), /not available/)
  await denied('insured order needs a declared value per item', () =>
    rpc(ids.c1, 'place_order', [JSON.stringify({
      pickup_date: tomorrow(), slot_id: ids.slot, insurance_opted: true,
      lines: [line(ids.svcWI, ids.tshirt, 1)],
    })]), /garment value/)
  await denied('declared value above Rs 500 is rejected', () =>
    rpc(ids.c1, 'place_order', [JSON.stringify({
      pickup_date: tomorrow(), slot_id: ids.slot, insurance_opted: true,
      lines: [line(ids.svcWI, ids.tshirt, 1, 501)],
    })]), /garment value/)
  await denied('quantity 0 is rejected', () =>
    rpc(ids.c1, 'place_order', [JSON.stringify({
      pickup_date: tomorrow(), slot_id: ids.slot, lines: [line(ids.svcWI, ids.tshirt, 0)],
    })]), /Quantity/)
  await denied('empty order is rejected', () =>
    rpc(ids.c1, 'place_order', [JSON.stringify({ pickup_date: tomorrow(), slot_id: ids.slot, lines: [] })]), /at least one/)
  await denied('date beyond the booking window is rejected', () =>
    rpc(ids.c1, 'place_order', [JSON.stringify({
      pickup_date: new Date(Date.now() + 20 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      slot_id: ids.slot, lines: [line(ids.svcWI, ids.tshirt, 1)],
    })]), /within the next/)
  await check('slot past the cutoff is rejected', async () => {
    await db.exec(`update app_settings set value = 100000 where key = 'booking_cutoff_minutes'`)
    try {
      await rpc(ids.c1, 'place_order', [JSON.stringify({
        pickup_date: tomorrow(), slot_id: ids.slot, lines: [line(ids.svcWI, ids.tshirt, 1)],
      })])
      throw new Error('should have failed')
    } catch (e: any) {
      if (!/closed/.test(e.message)) throw e
    } finally {
      await db.exec(`update app_settings set value = 120 where key = 'booking_cutoff_minutes'`)
    }
  })
  await denied('anonymous user cannot place an order', () =>
    rpc(null, 'place_order', [JSON.stringify({ pickup_date: tomorrow(), slot_id: ids.slot, lines: [] })]), /permission denied|not allowed/)

  let insuredId = ''
  await check('insured order adds Rs 5 fee and stores declared values', async () => {
    const r = await rpc(ids.c1, 'place_order', [JSON.stringify({
      pickup_date: tomorrow(), slot_id: ids.slot, insurance_opted: true,
      lines: [line(ids.svcWI, ids.suit, 1, 300), line(ids.svcIron, ids.tshirt, 4, 200)],
    })])
    eq(r.insurance_fee, 5); eq(r.est_total, 99 + 56)
    insuredId = r.id
    const items = await asUser(ids.c1, `select declared_value from order_items where order_id=$1 order by declared_value`, [insuredId])
    eq(items.map((i) => i.declared_value).join(','), '200,300')
  })

  // ---- visibility
  console.log('\nVisibility (RLS)')
  await check('customer sees own orders', async () => {
    const r = await asUser(ids.c1, `select id from orders`)
    eq(r.length, 2)
  })
  await check('another customer sees none', async () => {
    eq((await asUser(ids.c2, `select id from orders`)).length, 0)
    eq((await asUser(ids.c2, `select id from order_items`)).length, 0)
    eq((await asUser(ids.c2, `select order_id from order_contacts`)).length, 0)
  })
  await check('rider sees nothing until assigned', async () => {
    eq((await asUser(ids.rider, `select id from orders`)).length, 0)
  })
  await check('dhobi sees nothing until assigned', async () => {
    eq((await asUser(ids.dhobiUser, `select id from orders`)).length, 0)
  })
  await check('admin sees all orders', async () => {
    eq((await asUser(ids.admin, `select id from orders`)).length, 2)
  })
  await denied('client cannot insert an order directly', () =>
    asUser(ids.c1, `insert into orders (customer_id, pickup_date, slot_id) values ($1, current_date, $2)`, [ids.c1, ids.slot]),
    /row-level security/)
  await check('client cannot update an order directly (no rows touched)', async () => {
    const r = await asUser(ids.c1, `update orders set est_total = 1 where id = $1 returning id`, [orderId])
    eq(r.length, 0)
  })
  await check('client cannot delete an order directly (no rows touched)', async () => {
    const r = await asUser(ids.c1, `delete from orders where id = $1 returning id`, [orderId])
    eq(r.length, 0)
  })
  await denied('client cannot forge an order event', () =>
    rpc(ids.c1, 'log_event', [orderId, 'PLACED', 'DELIVERED', 'x']), /permission denied|does not exist/)
  await denied('non-admin cannot edit prices', async () => {
    const r = await asUser(ids.c1, `update prices set price = 1 returning price`)
    if (r.length === 0) throw new Error('row-level security: no rows')
  }, /row-level security/)
  await check('admin can edit prices; existing orders keep their unit price', async () => {
    await asUser(ids.admin, `update prices set price = 30 where service_id=$1 and item_id=$2`, [ids.svcWI, ids.tshirt])
    const r = await asUser(ids.c1, `select unit_price from order_items where order_id=$1 and item_id=$2`, [orderId, ids.tshirt])
    eq(r[0].unit_price, 26)
    await asUser(ids.admin, `update prices set price = 26 where service_id=$1 and item_id=$2`, [ids.svcWI, ids.tshirt])
  })

  // ---- assignment
  console.log('\nAssignment')
  await denied('non-admin cannot assign', () => rpc(ids.c1, 'assign_order', [orderId, ids.rider, ids.dhobi]), /not allowed/)
  await denied('assigning needs both rider and dhobi for a new order', () =>
    rpc(ids.admin, 'assign_order', [orderId, ids.rider, null]), /both/)
  await denied('cannot assign a customer as rider', () =>
    rpc(ids.admin, 'assign_order', [orderId, ids.c2, ids.dhobi]), /active rider/)
  await check('admin assigns rider + dhobi -> SCHEDULED', async () => {
    const r = await rpc(ids.admin, 'assign_order', [orderId, ids.rider, ids.dhobi])
    eq(r.status, 'SCHEDULED')
  })
  await check('assigned rider can read order, items and contact details', async () => {
    eq((await asUser(ids.rider, `select id from orders`)).length, 1)
    eq((await asUser(ids.rider, `select id from order_items`)).length, 2)
    const c = await asUser(ids.rider, `select phone, room from order_contacts`)
    eq(c.length, 1); eq(c[0].phone, '9000000001')
  })
  await check('assigned dhobi can read the order and items but NOT customer contact details', async () => {
    eq((await asUser(ids.dhobiUser, `select id from orders`)).length, 1)
    eq((await asUser(ids.dhobiUser, `select id from order_items`)).length, 2)
    eq((await asUser(ids.dhobiUser, `select order_id from order_contacts`)).length, 0)
  })
  await check('other rider and other dhobi still see nothing', async () => {
    eq((await asUser(ids.rider2, `select id from orders`)).length, 0)
    eq((await asUser(ids.dhobi2User, `select id from orders`)).length, 0)
  })
  await check('customer sees rider and dhobi names on the order', async () => {
    const r = await asUser(ids.c1, `select rider_name, dhobi_name from orders where id=$1`, [orderId])
    eq(r[0].rider_name, 'Rider One'); eq(r[0].dhobi_name, 'Bubble Works')
  })

  // ---- pickup
  console.log('\nRider pickup')
  const path = (stage: string, f = 'a.jpg') => `orders/${orderId}/${stage}/${f}`
  const counts = [
    { service_id: ids.svcWI, item_id: ids.tshirt, qty: 3 },
    { service_id: ids.svcWI, item_id: ids.pant, qty: 3 }, // one more than estimated
  ]
  await denied('pickup without a photo is rejected', () =>
    rpc(ids.rider, 'rider_pickup', [orderId, JSON.stringify(counts), false]), /photo/)
  await denied('another rider cannot pick up this order', () =>
    rpc(ids.rider2, 'rider_pickup', [orderId, JSON.stringify(counts), false]), /not found/i)
  await denied('rider cannot upload a dhobi-stage photo', () =>
    rpc(ids.rider, 'add_photo', [orderId, 'ready', path('ready')]), /cannot add/)
  await denied('photo path for another order is rejected', () =>
    rpc(ids.rider, 'add_photo', [orderId, 'pickup_bag', `orders/${insuredId}/pickup_bag/a.jpg`]), /Invalid photo path/)
  await denied('customer cannot add a pickup photo', () =>
    rpc(ids.c1, 'add_photo', [orderId, 'pickup_bag', path('pickup_bag')]), /cannot add/)
  await check('rider adds pickup photo', async () => {
    await rpc(ids.rider, 'add_photo', [orderId, 'pickup_bag', path('pickup_bag')])
  })
  await check('photo storage: assigned rider may read, other customer may not', async () => {
    await db.query(`insert into storage.objects (bucket_id, name) values ('order-photos', $1)`, [path('pickup_bag')])
    eq((await asUser(ids.rider, `select id from storage.objects`)).length, 1)
    eq((await asUser(ids.c2, `select id from storage.objects`)).length, 0)
    eq((await asUser(ids.rider2, `select id from storage.objects`)).length, 0)
  })
  await denied('negative count is rejected', () =>
    rpc(ids.rider, 'rider_pickup', [orderId, JSON.stringify([{ service_id: ids.svcWI, item_id: ids.tshirt, qty: -1 }]), false]),
    /valid count/)
  await denied('all-zero count is rejected', () =>
    rpc(ids.rider, 'rider_pickup', [orderId, JSON.stringify([{ service_id: ids.svcWI, item_id: ids.tshirt, qty: 0 }]), false]),
    /at least one/)
  await check('rider pickup recomputes the bill (3x26 + 3x29 = 165) and sets due times', async () => {
    const r = await rpc(ids.rider, 'rider_pickup', [orderId, JSON.stringify(counts), false])
    eq(r.status, 'PICKED_UP'); eq(r.final_total, 165)
    const o = (await asUser(ids.c1, `select final_total, due_at, dhobi_due_at, picked_up_at, bill_confirmed_at from orders where id=$1`, [orderId]))[0]
    eq(o.final_total, 165)
    if (!(new Date(o.due_at) > new Date(o.dhobi_due_at))) throw new Error('dhobi due should be before customer due')
    const hrs = (new Date(o.due_at).getTime() - new Date(o.picked_up_at).getTime()) / 3600000
    eq(Math.round(hrs), 48)
    eq(o.bill_confirmed_at, null)
  })
  await check('pickup retry is safe (idempotent)', async () => {
    const r = await rpc(ids.rider, 'rider_pickup', [orderId, JSON.stringify(counts), false])
    eq(r.status, 'PICKED_UP')
  })
  await check('customer confirms the bill', async () => {
    await rpc(ids.c1, 'confirm_bill', [orderId])
    const o = (await asUser(ids.c1, `select bill_confirmed_at from orders where id=$1`, [orderId]))[0]
    if (!o.bill_confirmed_at) throw new Error('not confirmed')
  })
  await denied('another customer cannot confirm the bill', () => rpc(ids.c2, 'confirm_bill', [orderId]), /not found/i)
  await denied('cannot cancel after pickup', () => rpc(ids.c1, 'cancel_order', [orderId]), /already been picked up/)

  // ---- dhobi
  console.log('\nDhobi')
  const lines = await asUser(ids.dhobiUser, `select id, item_id from order_items where order_id = $1`, [orderId])
  const lineFor = (item: string) => lines.find((l) => l.item_id === item)!.id
  const dCounts = (tee: number, pant: number) => JSON.stringify([
    { order_item_id: lineFor(ids.tshirt), qty: tee },
    { order_item_id: lineFor(ids.pant), qty: pant },
  ])
  await denied('other dhobi cannot receive this order', () =>
    rpc(ids.dhobi2User, 'dhobi_receive', [orderId, dCounts(3, 3)]), /not found/i)
  await denied('mismatched count without a photo is rejected', () =>
    rpc(ids.dhobiUser, 'dhobi_receive', [orderId, dCounts(2, 3)]), /photo/)
  await denied('missing a line in the count is rejected', () =>
    rpc(ids.dhobiUser, 'dhobi_receive', [orderId, JSON.stringify([{ order_item_id: lineFor(ids.tshirt), qty: 3 }])]),
    /every item/)
  await check('dhobi adds receipt photo, then receives with a mismatch -> AT_DHOBI, flagged', async () => {
    await rpc(ids.dhobiUser, 'add_photo', [orderId, 'dhobi_receipt', path('dhobi_receipt')])
    const r = await rpc(ids.dhobiUser, 'dhobi_receive', [orderId, dCounts(2, 3)])
    eq(r.status, 'AT_DHOBI'); eq(r.count_mismatch, true)
  })
  await check('admin resolves the mismatch by accepting the rider count', async () => {
    await rpc(ids.admin, 'admin_resolve_mismatch', [orderId, 'rider', 'rider counted at the door'])
    const o = (await asUser(ids.admin, `select count_mismatch, final_total from orders where id=$1`, [orderId]))[0]
    eq(o.count_mismatch, false); eq(o.final_total, 165)
  })
  await denied('dhobi cannot jump straight to READY', () =>
    rpc(ids.dhobiUser, 'dhobi_set_status', [orderId, 'READY']), /not allowed/)
  await check('dhobi starts work -> IN_PROCESS', async () => {
    eq((await rpc(ids.dhobiUser, 'dhobi_set_status', [orderId, 'IN_PROCESS'])).status, 'IN_PROCESS')
  })
  await denied('READY without a photo is rejected', () =>
    rpc(ids.dhobiUser, 'dhobi_set_status', [orderId, 'READY']), /photo/)
  await check('dhobi adds finished photo -> READY', async () => {
    await rpc(ids.dhobiUser, 'add_photo', [orderId, 'ready', path('ready')])
    eq((await rpc(ids.dhobiUser, 'dhobi_set_status', [orderId, 'READY'])).status, 'READY')
    const o = (await asUser(ids.dhobiUser, `select ready_at, dhobi_due_at from orders where id=$1`, [orderId]))[0]
    if (!o.ready_at) throw new Error('ready_at not set')
  })

  // ---- collect, deliver
  console.log('\nCollect, QC and delivery')
  await denied('QC pass without a photo is rejected', () => rpc(ids.rider, 'rider_collect_qc', [orderId, true, null]), /photo/)
  await denied('QC fail needs a reason', () => rpc(ids.rider, 'rider_collect_qc', [orderId, false, '']), /what is wrong/)
  await check('rider adds QC photo -> OUT_FOR_DELIVERY', async () => {
    await rpc(ids.rider, 'add_photo', [orderId, 'qc', path('qc')])
    eq((await rpc(ids.rider, 'rider_collect_qc', [orderId, true, null])).status, 'OUT_FOR_DELIVERY')
  })
  await denied('delivery with the wrong amount is rejected', () =>
    rpc(ids.rider, 'rider_deliver', [orderId, 'cash', 100]), /Collect exactly Rs 165/)
  await denied('delivery with an unknown payment method is rejected', () =>
    rpc(ids.rider, 'rider_deliver', [orderId, 'card', 165]), /cash or UPI/)
  await check('rider delivers and collects Rs 165 cash -> DELIVERED, paid', async () => {
    eq((await rpc(ids.rider, 'rider_deliver', [orderId, 'cash', 165])).status, 'DELIVERED')
    const o = (await asUser(ids.admin, `select payment_status, payment_method, payment_amount, collected_by from orders where id=$1`, [orderId]))[0]
    eq(o.payment_status, 'paid'); eq(o.payment_method, 'cash'); eq(o.payment_amount, 165); eq(o.collected_by, ids.rider)
  })
  await check('delivery retry is safe', async () => {
    eq((await rpc(ids.rider, 'rider_deliver', [orderId, 'cash', 165])).status, 'DELIVERED')
  })

  // ---- rating, completion
  console.log('\nRating and completion')
  await denied('rating outside 1-5 is rejected', () => rpc(ids.c1, 'rate_order', [orderId, 6, 5, null]), /between 1 and 5/)
  await denied('another customer cannot rate', () => rpc(ids.c2, 'rate_order', [orderId, 5, 5, null]), /not found/i)
  await check('customer rates -> COMPLETED', async () => {
    await rpc(ids.c1, 'rate_order', [orderId, 5, 4, 'great'])
    const o = (await asUser(ids.c1, `select status from orders where id=$1`, [orderId]))[0]
    eq(o.status, 'COMPLETED')
    const r = await asUser(ids.c1, `select dhobi_stars, rider_stars from ratings where order_id=$1`, [orderId])
    eq(r[0].dhobi_stars, 5); eq(r[0].rider_stars, 4)
  })
  await check('rating twice does not duplicate', async () => {
    await rpc(ids.c1, 'rate_order', [orderId, 1, 1, 'again'])
    eq((await asUser(ids.c1, `select 1 from ratings where order_id=$1`, [orderId])).length, 1)
  })
  await check('event log has the full lifecycle in order', async () => {
    const ev = await asUser(ids.c1, `select to_status from order_events where order_id=$1 order by created_at, id`, [orderId])
    const seq = ev.map((e) => e.to_status)
    for (const s of ['PLACED', 'SCHEDULED', 'PICKED_UP', 'AT_DHOBI', 'IN_PROCESS', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED']) {
      if (!seq.includes(s)) throw new Error('missing event ' + s)
    }
  })

  // ---- cancel
  console.log('\nCancel')
  await check('customer cancels an unassigned order', async () => {
    const r = await rpc(ids.c1, 'place_order', [JSON.stringify({
      pickup_date: tomorrow(), slot_id: ids.slot, lines: [line(ids.svcIron, ids.pant, 2)],
    })])
    eq((await rpc(ids.c1, 'cancel_order', [r.id, 'changed my mind'])).status, 'CANCELLED')
    eq((await rpc(ids.c1, 'cancel_order', [r.id, null])).status, 'CANCELLED') // retry-safe
  })

  // ---- insured claim
  console.log('\nInsurance claims (option B)')
  const insPath = (stage: string) => `orders/${insuredId}/${stage}/a.jpg`
  await check('insured order goes through pickup to delivery', async () => {
    await rpc(ids.admin, 'assign_order', [insuredId, ids.rider, ids.dhobi])
    await rpc(ids.rider, 'add_photo', [insuredId, 'pickup_items', insPath('pickup_items')])
    const items = await asUser(ids.rider, `select service_id, item_id, est_qty from order_items where order_id=$1`, [insuredId])
    await rpc(ids.rider, 'rider_pickup', [insuredId,
      JSON.stringify(items.map((i) => ({ service_id: i.service_id, item_id: i.item_id, qty: i.est_qty }))), true])
    const dl = await asUser(ids.dhobiUser, `select id, verified_qty from order_items where order_id=$1`, [insuredId])
    await rpc(ids.dhobiUser, 'dhobi_receive', [insuredId, JSON.stringify(dl.map((l) => ({ order_item_id: l.id, qty: l.verified_qty })))])
    await rpc(ids.dhobiUser, 'dhobi_set_status', [insuredId, 'IN_PROCESS'])
    await rpc(ids.dhobiUser, 'add_photo', [insuredId, 'ready', insPath('ready')])
    await rpc(ids.dhobiUser, 'dhobi_set_status', [insuredId, 'READY'])
    await rpc(ids.rider, 'add_photo', [insuredId, 'qc', insPath('qc')])
    await rpc(ids.rider, 'rider_collect_qc', [insuredId, true, null])
    // 99 + 56 = 155 items + 5 insurance fee
    await rpc(ids.rider, 'rider_deliver', [insuredId, 'upi', 160])
    const o = (await asUser(ids.admin, `select status, bill_confirmed_by from orders where id=$1`, [insuredId]))[0]
    eq(o.status, 'DELIVERED'); eq(o.bill_confirmed_by, ids.rider)
  })
  const suitLine = (await asUser(ids.c1, `select id from order_items where order_id=$1 and item_id=$2`, [insuredId, ids.suit]))[0].id
  const teeLine = (await asUser(ids.c1, `select id from order_items where order_id=$1 and item_id=$2`, [insuredId, ids.tshirt]))[0].id
  let issueId = ''
  await denied('damage claim needs an affected item', () =>
    rpc(ids.c1, 'raise_issue', [insuredId, 'damage', 'torn', null, 1]), /affected item/)
  await denied('claim quantity cannot exceed what was given', () =>
    rpc(ids.c1, 'raise_issue', [insuredId, 'damage', 'torn', suitLine, 2]), /more than you gave/)
  await check('customer raises a damage claim on the suit (declared Rs 300)', async () => {
    const r = await rpc(ids.c1, 'raise_issue', [insuredId, 'damage', 'torn sleeve', suitLine, 1])
    issueId = r.id
    const o = (await asUser(ids.c1, `select has_open_issue from orders where id=$1`, [insuredId]))[0]
    eq(o.has_open_issue, true)
  })
  await denied('customer cannot resolve their own claim', () =>
    rpc(ids.c1, 'resolve_issue', [issueId, 'approved', 300, null]), /not allowed/)
  await denied('payout above declared value (301 > 300) is rejected', () =>
    rpc(ids.admin, 'resolve_issue', [issueId, 'approved', 301, null]), /cannot be more than Rs 300/)
  await denied('rejected claim cannot carry a payout', () =>
    rpc(ids.admin, 'resolve_issue', [issueId, 'rejected', 100, null]), /approved claim/)
  await check('admin approves Rs 300 payout -> issue closed', async () => {
    await rpc(ids.admin, 'resolve_issue', [issueId, 'approved', 300, 'photo confirms'])
    const o = (await asUser(ids.c1, `select has_open_issue from orders where id=$1`, [insuredId]))[0]
    eq(o.has_open_issue, false)
    const i = (await asUser(ids.c1, `select status, payout_amount from issues where id=$1`, [issueId]))[0]
    eq(i.status, 'approved'); eq(i.payout_amount, 300)
  })
  await check('Rs 500 per piece hard cap holds even if declared value is higher', async () => {
    await db.query(`alter table order_items disable trigger all`)
    await db.query(`update order_items set declared_value = 500 where id = $1`, [teeLine])
    await db.query(`alter table order_items enable trigger all`)
    const r = await rpc(ids.c1, 'raise_issue', [insuredId, 'loss', 'lost 4 tees', teeLine, 4])
    await denied('payout 2001 for 4 pieces x 500 is rejected', () =>
      rpc(ids.admin, 'resolve_issue', [r.id, 'approved', 2001, null]), /cannot be more than Rs 2000/)
    await rpc(ids.admin, 'resolve_issue', [r.id, 'approved', 2000, null])
  })
  await check('dhobi can read issues on own order', async () => {
    eq((await asUser(ids.dhobiUser, `select id from issues`)).length >= 2, true)
  })
  await check('uninsured order cannot get a money payout', async () => {
    const i = await rpc(ids.c1, 'raise_issue', [orderId, 'damage', 'x', lineFor(ids.pant), 1])
    await denied('payout rejected on unprotected order', () =>
      rpc(ids.admin, 'resolve_issue', [i.id, 'approved', 10, null]), /not protected/)
    await rpc(ids.admin, 'resolve_issue', [i.id, 'resolved', 0, 'redo'])
  })

  // ---- QC fail path
  console.log('\nQC failure path')
  await check('failed QC raises an issue and keeps the order at READY', async () => {
    const r = await rpc(ids.c1, 'place_order', [JSON.stringify({
      pickup_date: tomorrow(), slot_id: ids.slot, lines: [line(ids.svcIron, ids.tshirt, 5)],
    })])
    const id = r.id
    await rpc(ids.admin, 'assign_order', [id, ids.rider, ids.dhobi])
    await rpc(ids.rider, 'add_photo', [id, 'pickup_bag', `orders/${id}/pickup_bag/a.jpg`])
    await rpc(ids.rider, 'rider_pickup', [id, JSON.stringify([{ service_id: ids.svcIron, item_id: ids.tshirt, qty: 5 }]), false])
    const dl = await asUser(ids.dhobiUser, `select id from order_items where order_id=$1`, [id])
    await rpc(ids.dhobiUser, 'dhobi_receive', [id, JSON.stringify([{ order_item_id: dl[0].id, qty: 5 }])])
    await rpc(ids.dhobiUser, 'dhobi_set_status', [id, 'IN_PROCESS'])
    await rpc(ids.dhobiUser, 'add_photo', [id, 'ready', `orders/${id}/ready/a.jpg`])
    await rpc(ids.dhobiUser, 'dhobi_set_status', [id, 'READY'])
    const q = await rpc(ids.rider, 'rider_collect_qc', [id, false, 'stain on 2 shirts'])
    eq(q.status, 'READY')
    const o = (await asUser(ids.admin, `select status, has_open_issue, qc_ok from orders where id=$1`, [id]))[0]
    eq(o.status, 'READY'); eq(o.has_open_issue, true); eq(o.qc_ok, false)
  })

  // ---- admin tools
  console.log('\nAdmin tools')
  await denied('force status needs a reason', async () =>
    rpc(ids.admin, 'admin_force_status', [orderId, 'READY', '']), /reason/)
  await denied('non-admin cannot force status', () => rpc(ids.rider, 'admin_force_status', [orderId, 'READY', 'x']), /not allowed/)
  await check('cash settlement marks rider collections settled', async () => {
    const r = await rpc(ids.admin, 'admin_settle_rider', [ids.rider])
    eq(r.orders, 2); eq(r.amount, 165 + 160)
    const again = await rpc(ids.admin, 'admin_settle_rider', [ids.rider])
    eq(again.orders, 0)
  })
  await check('auto-complete closes old delivered orders only', async () => {
    await db.query(`update orders set status='DELIVERED', delivered_at = now() - interval '49 hours' where id = $1`, [insuredId])
    const n = await rpc(null, 'auto_complete_old_orders')
    eq(n, 1)
    const o = (await asUser(ids.admin, `select status from orders where id=$1`, [insuredId]))[0]
    eq(o.status, 'COMPLETED')
  })
  await check('deactivated user loses all access', async () => {
    await rpc(ids.admin, 'admin_set_active', [ids.c1, false])
    eq((await asUser(ids.c1, `select id from orders`)).length, 0)
    await denied('deactivated customer cannot book', () =>
      rpc(ids.c1, 'place_order', [JSON.stringify({ pickup_date: tomorrow(), slot_id: ids.slot, lines: [line(ids.svcWI, ids.tshirt, 1)] })]),
      /not allowed/)
    await rpc(ids.admin, 'admin_set_active', [ids.c1, true])
  })

  // ---- summary
  console.log(`\n${passed} passed, ${failed} failed`)
  if (failed) {
    console.log('\nFailures:')
    for (const f of failures) console.log(' - ' + f)
    process.exit(1)
  }
}

main().catch((e) => {
  console.error('Test run crashed:', e)
  process.exit(1)
})
