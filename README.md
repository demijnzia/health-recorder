# Nightly Ledger

A standalone version of your health-tracking dashboard, backed by Supabase instead of Claude's built-in artifact storage.

## 1. Create the database table

In your Supabase project, go to **SQL Editor** and run:

```sql
create table entries (
  date text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);

alter table entries enable row level security;

-- This app has no login system — it's a single-user personal tracker.
-- This policy lets anyone with your anon key read/write this table.
create policy "allow all with anon key"
  on entries
  for all
  using (true)
  with check (true);
```

> ⚠️ **Security note:** the anon key is meant to be public (it ships in your
> browser bundle either way), but this policy means *anyone* who has your
> anon key and knows your table name could read or write your entries.
> That's fine for a private personal project with an unlisted URL, but don't
> put anything sensitive in here, and don't publish the anon key + Supabase
> URL somewhere public. If you want real protection later, add Supabase Auth
> and scope the policy to `auth.uid()`.

## 2. Run it locally

```bash
npm install
npm run dev
```

Your Supabase URL and anon key are already filled in in `.env` (this file is
git-ignored, so it won't be pushed to GitHub — see step 4).

## 3. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
gh repo create nightly-ledger --private --source=. --push
```

(Or create a repo on github.com and follow its "push an existing repo"
instructions.) Since `.env` is git-ignored, your Supabase keys won't be
committed — you'll add them separately in Vercel.

## 4. Deploy to Vercel

1. Go to [vercel.com](https://vercel.com), sign in, click **Add New → Project**.
2. Import your `nightly-ledger` GitHub repo.
3. Vercel auto-detects Vite — leave the build settings as default.
4. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL` = `https://jhusmsxcskknvuxwshpj.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `sb_publishable_J9loYgIHjNZ3QYkAGyQzQQ_dIeqvLm8`
5. Click **Deploy**. You'll get a permanent URL like `nightly-ledger.vercel.app`.

## 5. Add it to your phone's home screen

Open the deployed URL in your phone's browser, then:
- **iOS Safari**: Share → Add to Home Screen
- **Android Chrome**: ⋮ menu → Add to Home screen

This gives you a real app icon that opens straight to the dashboard — no
more digging through Claude chat history.

## Notes on what changed from the Claude artifact version

- All `window.storage` calls were replaced with Supabase (`entries` table,
  one row per date, the row's `data` column holding the same JSON shape
  Claude's version used).
- The weight-unit (kg/lbs) preference now lives in the browser's
  `localStorage` instead of a second storage key, since this is a real
  standalone web app and `localStorage` works normally here (it's only
  disallowed inside Claude artifacts).
- Everything else — the form, targets, heatmap, sparklines, streaks, journal
  — is unchanged.
