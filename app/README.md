# Spinly pilot app

One installable web app (PWA) for four roles: customer, rider, dhobi, admin.
React + Vite + TypeScript + Tailwind, Supabase (database, auth, photo storage), hosted free on Cloudflare Pages.

## What is verified

- `npm run test:db` runs the real SQL migrations in an in-memory Postgres and checks 93 rules: pricing, slot cutoff,
  who can see what, every status step, count mismatch, QC, payment, ratings, insurance caps, deactivated users.
- `npm run build` compiles and builds the PWA.
- **Not yet verified:** the screens against a live Supabase project, and anything on a real phone. Do the
  checklist at the bottom after setup.

## 1. Create the database (Supabase, free)

1. Sign up at supabase.com and create a project. Pick a region near India (Singapore or Mumbai).
2. Open **SQL Editor**. Paste and run each file from `supabase/migrations`, in order:
   `0001_schema.sql`, `0002_rls.sql`, `0003_rpc.sql`, `0004_seed.sql`, `0005_grants.sql`.
   (Or paste `supabase/setup-all.sql`, which is all five in one file.)
3. **Authentication > Providers > Email**: turn **off** "Confirm email" (so testers can sign in straight away).
4. **Project settings > API**: copy the Project URL and the `anon public` key.
5. Sign up in the app once with your own email, then in SQL Editor run:
   `update profiles set role = 'admin' where id = (select id from auth.users where email = 'YOUR@EMAIL');`
   Sign out and in again. You now see the admin screens.

Optional Google sign-in: Authentication > Providers > Google (needs a Google Cloud OAuth client).

## 2. Run it on your computer

```
cd app
copy .env.example .env.local      (then fill in the two values)
npm install
npm run dev
```

Open the address it prints. Use your browser's phone view to see the mobile screens.

## 3. Put it online (Cloudflare Pages, free)

1. Push this folder to a GitHub repository.
2. Cloudflare dashboard > Workers & Pages > Create > Pages > connect the repo.
3. Build command `npm run build`, output folder `dist`, root folder `app`.
4. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
   (and optionally `VITE_SUPPORT_PHONE`, your WhatsApp number, digits only with country code).
5. In Supabase > Authentication > URL Configuration, set Site URL to your Cloudflare address.

Keep the free database awake: in GitHub add repository secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY`;
`.github/workflows/keepalive.yml` then pings it twice a week.

## 4. Set up your pilot

1. **Users & dhobis**: add each dhobi shop. Ask each dhobi and rider to sign up in the app, then promote them
   (People > Role) and link each dhobi's login.
2. **Buildings**: rename the sample building, add yours, set a default dhobi.
3. **Catalog & prices** and **Slots & settings**: check prices (they match the deck) and the 5 rules.
4. Share the link. On iPhone: Safari > Share > Add to Home Screen. On Android: Chrome offers Install.

## Daily flow

Customer books > you assign rider and dhobi in **Dispatch** > rider picks up and counts > dhobi receives and counts >
dhobi marks ready > rider collects, checks quality and delivers, takes payment > customer rates.
Use **WhatsApp update** on any order to message the customer. Use **Cash** to settle with riders.
Download **Export** files weekly: the free database has no backups.

## Real-device checklist (please run this)

- Install on one Android phone and one iPhone and open from the home screen icon.
- Camera opens and photos upload from both phones (rider pickup, dhobi ready).
- Place an order as a customer, assign it as admin, and watch the customer screen update without refreshing.
- Rider: switch on airplane mode, do a pickup, switch off. The banner says it is waiting, then it syncs once.
- Maps, call and WhatsApp buttons open the right apps.
- Count mismatch: have the dhobi enter a different count and resolve it as admin.
- Insured order: add protection, deliver, report damage, approve a claim, and try a payout above the declared value.
- Large system text size still fits.

## Known limits

- No push notifications. Customers see updates when they open the app. Use the WhatsApp button.
- iPhone cannot track location in the background, so tracking is by status.
- Cash and UPI are collected by the rider and reconciled by you. No payment gateway.
- Check GST and consumer terms for protection before charging real customers.
