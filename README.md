# Greenline — Personal Budget App

Connect your bank, set a monthly budget, and see every category colored **🟢 green** (on track), **🟠 orange** (close to the limit) or **🔴 red** (over the limit). Expenses are sorted into categories automatically, and you get budget updates daily, every other day or weekly, depending on what you pick in Settings.

**Stack:** React + Vite · Netlify Functions · Supabase (auth + Postgres) · Plaid (bank connection) · Resend (email) · Web Push · Recharts

## Features
- **Bank connection** through Plaid Link. Transactions sync incrementally with `/transactions/sync`, and balances refresh each time.
- **Demo bank** button, so you can try the whole app before Plaid is set up.
- **Auto-categorization** from Plaid's categories into 16 expense categories. Income and transfers (including credit-card payments) are left out, so spending isn't counted twice.
- **Recategorize** any transaction. You can choose "Always put X in Y", which saves a merchant rule that also applies to future imports.
- **Budgets:** an overall monthly cap plus per-category limits. "Suggest from my spending" fills them in from your 3-month average.
- **Color rules:** red at 100% or more, orange from your threshold up to 100% (80% by default, adjustable in Settings), green below that.
- **Charts:** budget vs. spent bars, spending donut, daily pace vs. budget line, and the last 6 months. All of them use the status colors.
- **Notifications:** daily, every other day, weekly or off. They go out by email and/or push, and also show in the in-app 🔔 feed. Settings has a "Send test" button.
- Manual cash expenses, a month picker, and a mobile layout with bottom navigation (installable as a PWA).

## Setup

### 1. Supabase
1. Create a **new Supabase project** just for this app.
2. Open the SQL editor and run `supabase/schema.sql`.
3. Copy the Project URL, the anon key and the service role key.

### 2. Plaid
1. Sign up at dashboard.plaid.com and copy your `client_id` and the **Sandbox** secret.
2. In sandbox, connect any bank with username `user_good` and password `pass_good`.
3. To use real banks, request Production access, then set `PLAID_ENV=production` and use your production secret.

### 3. Email (optional): Resend
Create an API key and verify your sending domain. Then set `RESEND_API_KEY` and `FROM_EMAIL`.

### 4. Push (optional)
```
npx web-push generate-vapid-keys
```
Put the public key in **both** `VITE_VAPID_PUBLIC_KEY` and `VAPID_PUBLIC_KEY`, and the private key in `VAPID_PRIVATE_KEY`.
On iPhone, web push only works after the user adds the site to the Home Screen (iOS 16.4+).

### 5. Netlify
1. Push to GitHub and import the repo in Netlify, or run `netlify deploy --build --prod`.
   *Note: plain drag-and-drop deploys don't include functions, so use Git or the CLI.*
2. Add every variable from `.env.example` under **Site settings → Environment variables**.
3. The `scheduled-notify` function runs every day at 14:00 UTC (9 AM Eastern). Each user only gets a message when their frequency says one is due.

### Local dev
```
npm install
cp .env.example .env   # fill in
npx netlify dev        # runs Vite + functions together
npm test               # budget color / categorization / schedule tests
```
`dev/preview.html` renders the UI with fake data and no backend. Open `http://localhost:5173/dev/preview.html` while `npm run dev` is running.

## Security notes
- Plaid access tokens stay in `plaid_items`, which has RLS enabled and **no** client policies, so only the functions (service role) can read them.
- Every other table is locked to `auth.uid() = user_id`.
- The functions check the Supabase JWT on every request.

## Project layout
```
src/
  lib/budget.js        status colors + summary math (shared with functions)
  lib/categories.js    categories + Plaid mapping (shared)
  pages/               Dashboard, Transactions, Budgets, Accounts, Settings, Auth
netlify/
  functions/           plaid-link-token, plaid-exchange, plaid-sync, plaid-remove,
                       send-test-notification, scheduled-notify (cron)
  lib/                 core.js (Supabase/Plaid/sync), notify.js (email + push)
supabase/schema.sql
```
