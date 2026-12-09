# Reptale

Gym management for owners and trainers, plus a workout app for members.

- `web/` Next.js gym web app (owners, trainers, Super Admin). Deployed on Vercel.
- `mobile/` Expo member app (Android first; also builds for web).
- `supabase/` database migrations and edge functions (project ref `ggjzrlikbguofmwetsde`).

The Supabase URL and anon key in the code are public by design; data is protected by row-level security.
