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

## Setup jobs you can re-run (Actions tab → pick the workflow → Run workflow)

- **bootstrap** — creates the push-notification keys in Supabase if they're missing. Safe to run again: existing keys are kept.
- **check-gemini** — checks that the receipt-reading AI key works. Run it after adding or changing `GEMINI_API_KEY`.
- **tick** — runs by itself every 30 minutes (reminders, vote nudges, the monthly report push; it also keeps the free database awake). Run it by hand to test.

## Inside jokes

- **Your group's own jokes** live in the database, never in this repo: in the app, المزيد → نكتنا → add a line. They mix in with the built-in ones.
- **Built-in jokes** are in `src/content/jokes.json`, grouped by situation. Rules: roast what people do in the app (debts, slow paybacks, restocking, attendance, votes) — never religion, family, tribe or origin, looks, or salary and job.

## للشباب: كيف تركّب التطبيق على الآيفون

1. افتح الرابط في **Safari** (مو كروم).
2. اضغط زر المشاركة ⬆️ تحت، ثم **إضافة إلى الشاشة الرئيسية**.
3. افتح التطبيق من الأيقونة الجديدة (مو من سفاري).
4. اكتب **كود الدعوة** اللي بالقروب، واختر اسمك، وحط **رقم سري من ٤ أرقام** تحفظه.
5. لما يسألك عن التنبيهات اضغط **سماح** — عشان توصلك المصاريف والتصويت والتذكيرات.

نسيت رقمك السري؟ كلّم صاحب التطبيق يصفّره لك، وبعدها تختار اسمك وتحط رقم جديد.

**Owner — resetting a forgotten PIN:** Supabase dashboard → SQL Editor, run
`update public.member_secrets set pin_hash = null, failed_pins = 0, locked_until = null where member_id = (select id from public.members where name = '<their name>');`
Their next sign-in sets a new PIN.
