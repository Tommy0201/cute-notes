# Miu & PMinh notes

A private little note box for two. Pick who you are, add a craving (Miu) or write a note for the other person, and both of you see everything live.

Plain HTML, no build step. Storage is [Supabase](https://supabase.com) (free tier); hosting is [Vercel](https://vercel.com) (free tier).

## 1. Database (Supabase, about 3 minutes)

1. Already done: project **Cute Notes** (US West) has the table, rules and live updates, and `config.js` is filled in. To rebuild it elsewhere: create a free project at supabase.com.
2. Open **SQL Editor → New query**, paste everything from `setup.sql`, and press **Run**.
3. Open **Project Settings → API** and copy the **Project URL** and the **anon / publishable** key.
4. Paste both into `config.js` and commit. Never paste the `service_role` key.

## 2. Website (Vercel, about 2 minutes)

1. Sign in at vercel.com with GitHub.
2. **Add New → Project**, pick this repository, leave every setting as it is, press **Deploy**.
3. You get a link like `miu-pminh-notes.vercel.app`. Every push to `main` redeploys automatically.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The whole app: layout, styles and logic |
| `config.js` | Your Supabase URL and public key |
| `setup.sql` | Creates the `notes` table, open access rules and live updates |
| `supabase.js` | Supabase browser library v2.119.2, bundled so no CDN is needed |

## Good to know

- Anyone with the link can read, add, edit and delete notes. There is no login.
- Without `config.js` filled in, the page still works but saves only in that browser.
- Free Supabase projects pause after about a week with no visits; open the dashboard and press **Restore** if that happens.

## Email notifications

Every new note or craving emails the person it is for, from ng.phucminh04@gmail.com:
PMinh → Miu goes to Miu's inbox, Miu → PMinh goes to PMinh's.

- `supabase/functions/notify-note/index.ts`: the Edge Function that sends the email (Gmail SMTP, port 465).
- `supabase/notify.sql`: the trigger that calls it after each insert.
- It needs one secret in Supabase (Edge Functions → Secrets): `GMAIL_APP_PASSWORD`, a Gmail app password from https://myaccount.google.com/apppasswords. Optional: `SITE_URL` adds an "Open the note box" button.
