# Design Roadmaps: web app (PWA) with easy login

Files: index.html, manifest.json, sw.js, supabase.sql, favicon.ico, favicon-32.png, favicon-48.png, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
Keep ALL files together in one folder when you upload.

1. Supabase > SQL Editor: paste supabase.sql, Run (once).
2. Supabase > Authentication > Sign In / Providers > Email: turn OFF "Confirm email" so signup logs people in instantly.
3. Upload the whole folder to Netlify (drag and drop), then add your domain.
4. Supabase > Authentication > URL Configuration: set Site URL to your domain.
5. Open the site. On a phone you get a bottom tab bar, on desktop a left sidebar (like a real app). Install it: Android/Chrome: tap the "Install app" card on the page (or menu > Install app). iPhone Safari: Share > Add to Home Screen.

If you had the old icon installed, remove the old app from your home screen and install again to get the cat icon.

Login is email + password only (no Google).
