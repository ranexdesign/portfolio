# Design Roadmaps: login + sync (Supabase)

Files: `index.html` (the whole website), `supabase.sql` (database table).
Cost: Supabase and the hosts below have free plans.

## 1. Supabase setup (10 min)
1. Go to supabase.com, sign up, click "New project".
2. Open SQL Editor, paste everything from `supabase.sql`, click Run.
3. Open Project Settings > API. Copy the **Project URL** and the **anon public** key.
4. Open `index.html`, find these two lines near the bottom and paste your values:
   `var SUPABASE_URL="..."` and `var SUPABASE_ANON_KEY="..."`
   (The anon key is safe to be public. The SQL policies protect each user's data. Never paste the service_role key.)
5. Authentication > URL Configuration: set **Site URL** to your domain (https://yourdomain.com) and add it under Redirect URLs.
6. Authentication > Providers: Email is on by default. For Google, create an OAuth client in Google Cloud Console (type Web), add the callback URL shown by Supabase, then paste the Client ID and Secret into Supabase.

## 2. Put it on your domain
Pick one host, upload the folder with `index.html`:
- Netlify, Cloudflare Pages or Vercel: drag and drop the folder, then add your domain in Domains and follow the DNS steps they show.
- GitHub Pages: push to a repo, enable Pages, set Custom domain.
Always use https.

## How it works
- Sign up, log in, Google login and password reset are handled by Supabase Auth (passwords are never stored by this page).
- Ticks are saved in the `progress` table, one row per user, and merged with what is already on the device when someone logs in.
- Not logged in? It still works and saves in the browser only.
