# Nightly Ledger

A private nightly health log with streaks, XP, badges and an evening reminder.
React + Vite, Supabase for storage and login, Vercel for hosting and the daily reminder.

## How the game works

- **Complete day:** all 14 items are answered. Notes are optional. "No", "Rest day" and 0 are answers; blanks aren't. You can save part-way and finish later.
- **Streak:** complete days in a row. Days you finish later count too. Entries from before this rule keep counting.
- **Moon:** happy when you're done, worried from 9 PM, sad after a lost streak, frozen after a freeze.
- **Freeze:** one missed day per week (Monday to Sunday) is covered automatically. It keeps the streak but doesn't add to it.
- **XP:** 10 for a complete day, 2 per field answered, 5 per target hit. Logging your weight earns XP, but the number never does.
- Everything is worked out from your saved entries (`src/game.js`), so past entries count from the first day.

## Setup

### 1. Create your login

In Supabase, go to **Authentication > Users > Add user**, and enter your email and a strong password.
Then turn off new sign-ups in the Authentication settings.

### 2. Lock the database

Open `supabase/setup.sql`, change the email near the middle to yours, and run it in the **SQL Editor**.
Only your account can then read or write entries. It deletes nothing. The last result should list
one "owner only" policy per table. If it lists any other policy, remove it.

### 3. Create the reminder keys

On a computer:

```bash
npx web-push generate-vapid-keys   # the public and private keys
openssl rand -hex 32               # the cron secret
```

### 4. Add the environment variables in Vercel

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | your project URL (already set) |
| `VITE_SUPABASE_ANON_KEY` | your publishable key (already set) |
| `VITE_VAPID_PUBLIC_KEY` | the public key from step 3 |
| `VAPID_PRIVATE_KEY` | the private key from step 3 (secret) |
| `VAPID_SUBJECT` | `mailto:` followed by your email |
| `SUPABASE_SECRET_KEY` | Supabase > API keys > secret key (secret) |
| `CRON_SECRET` | the random value from step 3 (secret) |

Never put the ones marked secret in the repo, or in a name starting with `VITE_`: those are sent to the browser.
Redeploy after adding them.

### 5. Turn on reminders on your phone

Add the site to your Home Screen (**iPhone:** Share > Add to Home Screen; **Android Chrome:** menu > Add to Home screen).
Open it from there, sign in, and tap **Journey > Turn on reminders**. iPhone needs iOS 16.4 or later.

The check runs at 13:00 UTC, which is 9 PM in Taipei. On Vercel's free plan it can arrive any time in that hour.
To change it, edit `schedule` in `vercel.json` (UTC), and the wording in `src/Journey.jsx`.

## Development

```bash
cp .env.example .env   # fill in your values
npm install
npm run dev
npm test
```
