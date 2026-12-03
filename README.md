# استراحة

A small, private web app for a group of five friends who share a hangout apartment: who paid for what, who owes whom, who is coming tonight, what is running out, and what the plan is for next time. Arabic (Saudi dialect), right-to-left, dark theme, built for iPhone home screens.

## How it runs

- **App:** React + TypeScript + Vite, installed as a PWA. Hosted on GitHub Pages.
- **Data:** Supabase (Postgres with row-level security). Every write goes through a database function; members can only read.
- **Sign-in:** an invite code plus each member's own 4-digit PIN. Nothing personal lives in this repo: names, the invite code and keys are only in the database or in GitHub/Supabase secrets.
- **Cost:** free tiers only (Supabase Free, GitHub Pages and Actions, Gemini API free tier).

## Run it locally with demo data

```bash
npm install
VITE_DATA=memory npm run dev     # demo group, signed in, nothing is saved
npm test                         # unit + database tests
npm run e2e                      # browser tests
```

## Deploy

Pushing to `main` runs `.github/workflows/ci.yml` (tests, build, GitHub Pages) and, when `supabase/` changes, `.github/workflows/supabase.yml` (migrations, auth config, functions).

Repository secrets needed (Settings → Secrets and variables → Actions): `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF`, `GEMINI_API_KEY`.
