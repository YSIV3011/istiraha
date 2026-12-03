# استراحة — App Design

Date: 2026-12-03
Status: approved by the user 2026-12-03

## 1. Intent and why

Five friends share an apartment that nobody lives in. It is their استراحة, a place to get together, eat, and watch movies, YouTube and shows, and sometimes a place to meet before going out.

Money today works like this:

- Rent is paid once a year and is handled outside this app.
- There are no other fixed costs.
- Whoever is around pays for things, and the friends even up later with STC Bank transfers to each other.
- When someone pays, he posts the amount in the WhatsApp group and splits it by hand. Splitwise worked well when they used it.

House rule: an expense for the apartment as a whole needs no approval under 500 SAR. At 500 SAR or more it needs a majority vote, which means 3 of 5.

The three problems the app must solve:

1. **Who owes whom.** Today nobody knows for sure.
2. **What is running low or has run out** at the apartment.
3. **Plans:** what they'll do on the next night in, and the next outing.

The app is called **استراحة**. It must be sarcastic, with Saudi-style jokes and well-known internet memes, and it roasts people by name.

**What success looks like:**

- Logging an expense is faster than typing it into WhatsApp, about 10 seconds.
- Any of the five can see at any moment exactly what he owes or is owed, and the fewest transfers that would settle everyone.
- "وش ناقص؟" stops being asked in WhatsApp.
- The next night-in and the next outing live in one place.
- The guys open the app because it's fun, not only because they have to.

## 2. Users and constraints

- **Members:** exactly 5, a fixed group. They all use iPhones.
- **Install:** the app installs from a link to the iPhone home screen as a web app. There is no App Store version. Push notifications need iOS 16.4 or later and the app added to the home screen.
- **Language:** Arabic only, in Saudi dialect, with right-to-left layout. *(My call)* Numbers use Western digits (123) so they match what STC Bank shows.
- **Currency:** SAR with halalas (2 decimals).
- **Cost:** must be free to run, with no credit card anywhere. It uses Supabase Free, GitHub (Pages and Actions), and the free tier of Google AI Studio (Gemini).
- **Accounts:** the user creates the accounts himself: GitHub, Supabase and Google AI Studio. Claude does not create accounts or handle passwords.
- **Phone-first:** designed and tested at a 375px width, with touch targets of at least 44px, safe-area insets respected, and no information that only shows on hover.

## 3. Goals, non-goals, anti-goals

**Goals:** shared expenses with flexible splits, balances and settle-up, the stock list, votes for 500+ purchases, tonight's attendance, group food orders, receipt scanning, plans (night-ins, outing ideas, RSVPs, places wishlist), a watch list, the monthly roast report, push notifications, and humor throughout.

**Non-goals:**

- Rent or any fixed or recurring cost.
- Guests. Only the five appear in the app; guests are sorted out by hand.
- Old debts. **The user decided** balances start at zero on day one: the friends settle anything outstanding in WhatsApp before launch. There is no Splitwise import and no starting-balance screen.
- Moving money. The app records transfers and never makes them.
- Chat. WhatsApp stays.
- An App Store app, Android, multiple groups, or any paid service.

**Anti-goals** (these would make it a failure even if it technically works):

- Logging takes longer than a WhatsApp message, so they stop using it.
- Balances don't add up: they don't sum to zero, or halala rounding drifts. That kills trust.
- A roast starts a real fight. Roasts target only what people do in the app: debts, slow paybacks, never restocking, skipping nights, and voting habits. Roasts never touch religion, family or mothers, tribe, region or origin, looks, or salary and job.
- A surprise bill, or a dead app because the Supabase project went to sleep.
- Losing data.

## 4. Approaches considered (platform)

| Approach | Trade-off | Verdict |
|---|---|---|
| **Supabase + GitHub Pages + GitHub Actions** | Free with no card. Provides live sync, sign-in, photo storage, and server functions for push notifications and for hiding the AI key. The catch is that free projects pause after about a week without activity; a daily GitHub Actions job keeps it awake. | **Picked by the user.** |
| Firebase | Very reliable and never sleeps. But Cloud Functions, which push notifications and a hidden AI key need, require the Blaze plan with a credit card on file. | Rejected: card required. |
| Cloudflare (Pages + Workers + D1) | Free and never sleeps. But live updates and sign-in are do-it-yourself, which means a longer build and more moving parts. | Rejected: more to build and maintain. |

Also dropped:

- A native App Store app, because Apple charges $99 a year and adds a review process.
- A claude.ai artifact, because each friend would need a claude.ai account.

## 5. Look and feel (decided)

- **Style: dark night-hangout.**
  - Background near-black (#0E0E12), with dark grey rounded cards.
  - Neon green means "you're owed". Neon pink means "you owe". Purple is the accent.
  - A bold, modern Arabic font. *(My call)* IBM Plex Sans Arabic or similar, under the free OFL licence.
- **Home screen: a dashboard**, from top to bottom:
  1. Your balance card (لك / عليك, net). Tapping it opens Balances.
  2. Tonight's attendance strip.
  3. Items running low or out.
  4. The next plan (night-in or outing).
  5. Open votes that need you.
  6. A rotating sarcastic line.
  7. A large floating **+** button to add an expense.
- *(My call)* **Bottom tabs:** الرئيسية · المصاريف · الأغراض · الطلعات · المزيد. The watch list, roast reports, activity log and settings sit under المزيد. The builder may rearrange these if usage suggests otherwise.

## 6. Features

### 6.1 Members and sign-in *(the user picked name + PIN over an email code)*

**Setup:** the five members are created once, each with:

- a display name;
- an emoji or photo avatar;
- an optional STC Bank phone number, shown on settle-up with a copy button.

**Sign-in, with no email and no password:**

1. Open the invite link. It carries a group secret.
2. Pick your name from the five.
3. Set a 4-digit PIN.

The device stays signed in. On a new device, open the link again, pick your name and enter the PIN.

**Under the hood:**

- Supabase anonymous auth, plus a server function that checks the invite secret and the PIN, then binds the auth user to that member.
- PINs are stored hashed, and PIN attempts are rate-limited.
- Row-level security lets only bound members read or write anything.
- Member names and the invite secret live in the database, never in the code repository.

### 6.2 Expenses (المصاريف)

**Fields:**

| Field | Default |
|---|---|
| Amount | — |
| Title | — |
| Category | — |
| Payer | me |
| Date and time | now |
| Participants | whoever is "here" or "coming" tonight; all 5 if nobody has checked in |
| Split method | equal |
| Receipt photo | optional |
| Note | optional |

**Split methods:**

- **Equal among participants.** This is the default.
- **Custom amount per person.** The amounts must add up to the total.
- **Per item.** Items come from a group order or an AI receipt scan and are assigned to people. An item can be shared by several people, who split it equally.

**Rounding:** every split must add up exactly to the total. Any leftover halala goes deterministically to one person; the builder picks the rule.

*(My call)* **Categories:** أكل · مشروبات وسناكس · أغراض الاستراحة · تنظيف · صيانة · طلعات · ترفيه · أخرى

**"For the apartment" toggle:**

- Turning it on sets the participants to all 5.
- A for-the-apartment purchase of **500 SAR or more** should normally go through a vote first (6.8), and then be logged and linked to that approved vote.
- **If it was never voted on** (bought without asking, a bill that came in over 500, or the "اشتريتها" flow), **the user decided:** it is saved and split on all 5 **immediately**. It carries a visible "بدون تصويت" warning badge and triggers a roast of the buyer. Nothing is blocked and nothing is left pending.
- **(My call)** The vote rule applies only to for-the-apartment purchases. Food, outings and anything split among whoever took part need no vote, because taking part counts as agreeing.

**Full trust:**

- Anyone can edit or delete any expense.
- Every change is logged: who changed it, when, and the before and after values. The log is visible on each expense and in a global activity log.
- *(My call)* Deletes are soft deletes and can be restored for 30 days.

**Notification:** everyone in the split gets a push, except the person who added the expense.

### 6.3 Balances and settle-up (الحساب)

- **Net balance per member** = what he paid for others minus his own share of what others paid, adjusted by recorded transfers. All five balances always sum to exactly zero.
- **Views:**
  - my net balance;
  - who owes whom, pair by pair;
  - **"تسوية"**, the simplified list: the fewest transfers that settle everyone. This view is the default.
- **Recording a transfer:**
  1. The sender taps **"حولت"** on a settle-up row. The amount is prefilled and editable.
  2. Full trust: the transfer counts the moment he taps.
  3. The receiver gets a push.
- **Copy buttons:** the row shows the receiver's STC Bank number and the amount, each with a copy button. Opening the STC Bank app directly is a bonus if a working link exists; the builder checks this.

### 6.4 Tonight's attendance (الليلة)

- Each member sets today's status: **موجود الحين** / **جاي** (with a time) / **ما راح أجي**. If he sets nothing, his status is unknown.
- *(My call)* Statuses reset at 06:00 Riyadh time, because nights run past midnight.
- These statuses set the default participants for new expenses (6.2).
- There is no push for attendance changes.

### 6.5 Group food order (طلب جماعي)

1. Someone starts an order with the restaurant or delivery app name.
2. Each member adds his own items (name, price, quantity) from his own phone, and everyone sees them live. Shared items can be assigned to several people.
3. The starter closes the order, enters the delivery and service fees and any discount, and picks who paid.
4. The order becomes **one expense split per item**.

*(My call)* Fees are split equally among everyone who has items. A discount is split in proportion to each person's item total.

### 6.6 Receipt scan (مسح الفاتورة)

**Layer 1: the QR code.** It is free, offline and exact.

- Saudi simplified tax invoices must carry a ZATCA QR code. The code is Base64-encoded TLV with these fields:

  | Tag | Field | Fills in |
  |---|---|---|
  | 1 | Seller name | the expense title |
  | 2 | VAT number | — |
  | 3 | Timestamp | the date |
  | 4 | Total including VAT | the amount |
  | 5 | VAT | — |

- Tags 6 to 9, the Phase 2 crypto fields, are ignored.
- A QR code that isn't a ZATCA invoice gets a friendly message.
- Library: jsQR or zxing, reading a live camera stream or a photo.

**Layer 2: AI line items**, used when a per-item split is wanted or the receipt has no QR code.

1. The app compresses the photo on the phone to about 1200px JPEG, around 200KB.
2. A Supabase Edge Function `scan-receipt` sends it to a **free-tier Gemini vision model**.
3. The function returns JSON: store, date, total, and items (name, quantity, price).
4. The user reviews and edits the result, then assigns items to people.

Rules for Layer 2:

- The API key lives only as a Supabase secret. It never reaches the phone.
- The model name is a config value. At setup, pick the vision model with the best free daily quota, checking AI Studio, not blogs. The free Flash and Flash-Lite limits reportedly run from about 20 to 500 requests a day.
- If the quota is used up or an error occurs, show a sarcastic message and fall back to manual entry.
- Google may use free-tier inputs to improve its products. The user was told this and accepted it.

**Storage:** receipt photos are kept in Supabase Storage. The 1GB free tier holds about 5,000 compressed photos.

### 6.7 Stock (الأغراض)

- **Item levels:** each regular item has one of three levels: **متوفر / قليل / خلص**. One tap cycles the level, and the app records who changed it and when.
- *(My call)* **Starting list,** which members can edit, add to and remove from: ماي، شاهي، قهوة، سكر، حليب، مشروبات غازية، سناكس، مناديل، أكياس زبالة، صابون مواعين، كاسات وصحون ورق، ثلج.
- **Shopping list:** every item marked قليل or خلص.
- **"اشتريتها" flow:**
  1. Tick the items you bought.
  2. Enter the amount.
  3. The app creates an expense: category أغراض الاستراحة, for the apartment, all 5.
  4. The ticked items go back to متوفر.
  5. If the amount is 500 SAR or more, it is still saved and counted, with the "بدون تصويت" badge (see 6.2).
- **Notification:** marking an item **خلص** sends a push to everyone.

### 6.8 Votes for 500+ purchases (التصويت)

- **The request:** what it is, the estimated amount, the reason, and an optional link or photo. Everyone gets a push.
- **Voting:** each member votes yes or no.
  - *(My call)* The requester's own vote is an automatic yes, which he can change.
  - The request is **approved at 3 yes** and **rejected at 3 no**.
  - *(My call)* An open request expires after 7 days and counts as rejected.
- **After approval:**
  - Anyone can log the purchase as an expense linked to the vote, split on all 5.
  - If the actual amount differs from the estimate, the app shows the difference. Under full trust it doesn't block the purchase.
- **After rejection:** if someone buys it anyway and logs it, it is treated like any un-voted 500+ purchase: counted on all 5 with the warning badge and a roast (6.2).

### 6.9 Plans (الطلعات والجلسات)

- **Next night-in (الجلسة الجاية):** the day and time, what to eat (an idea, or a link to a group order), what to watch (from the watch list), and notes. Each member answers in, out or maybe.
- **Outing ideas (أفكار طلعات):**
  - Anyone adds an idea: title, a place link, and a rough cost.
  - Members upvote ideas.
  - The top idea can be promoted to a scheduled outing.
- **Scheduled outing:** date and time, place, and each member's in, out or maybe.
  - *(My call)* Reminder pushes go out the evening before at 20:00 and 2 hours before the start.
  - Outing expenses use the category طلعات. Their default participants are the members who answered "in".
- **Places wishlist (أماكن نبي نجربها):**
  - Each place has a name, a type (مطعم / كافيه / نشاط), a Google Maps link, and a note.
  - After a visit, each member gives a 1–5 rating and a one-line review.
  - Visited places move to a "جربناها" list.

### 6.10 Watch list (وش نشوف)

- Anyone adds a movie, show or YouTube video, with a title, a type and a link.
- YouTube links get thumbnails automatically through oEmbed, which needs no key.
- *(My call)* Poster search through TMDB is a later nice-to-have. It is not in version 1.
- Members upvote what to watch next.
- After watching, the item is marked watched and each member rates it 1–5.
- The night-in plan can pick from this list.

### 6.11 Monthly roast report (تقرير الفضايح)

**When:** on the 1st of each month, Riyadh time, covering the previous month.

**Contents:**

- Total spend, and spend by category.
- Awards by name, each with a sarcastic line from the joke library:

  | Award | Goes to |
  |---|---|
  | الكريم | the top payer |
  | المديون / بخيل الشهر | the biggest debtor |
  | الحاضر الدائم | the most attendance |
  | الغايب | the least attendance |
  | يخلّص ولا يشتري | marks the most items خلص and buys the fewest |
  | أبطأ واحد يسدد | the slowest to pay back |
  | أكثر واحد يطلب تصويت | requests the most votes |

**Delivery:** a push to everyone, plus an in-app archive of past reports.

### 6.12 Humor (النكت)

- **The library:** pre-written, in Saudi dialect. It comes in two parts:
  - *(My call)* **Built-in lines** live in one JSON file in the code repository. They are generic, and they mention people only through the `{name}` placeholder. Because the repo is public, this file holds no real names and no inside jokes.
  - *(My call)* **Inside jokes** are added from a screen in the app under المزيد. Any member can add or remove them. They are stored in the private database and mixed in with the built-in lines when the app runs, so adding one needs no redeploy.
- **Size and organisation:** at least 200 lines, keyed by situation. Situations include:
  - empty states, and loading and error states;
  - after adding an expense, on settle-up, and on a big debt;
  - an item running out, a vote rejected, nobody here tonight;
  - roast awards.
- **Templates:** lines use `{name}` and `{amount}` placeholders.
- **Rules:**
  - Roasts by name are allowed, within the anti-goal limits in section 3.
  - Lines are original. They may echo short, widely known Saudi internet phrases and memes, but use no copyrighted images.

### 6.13 Notifications (important only)

**Triggers:**

1. You were added to an expense by someone else.
2. A 500+ vote opened, or is still waiting for your vote.
3. Someone recorded a transfer to you.
4. An item was marked خلص.
5. A reminder for a night-in or an outing.
6. The monthly roast report.

**How it works:**

- Web Push with VAPID, sent from an Edge Function `send-push` that database triggers or webhooks call.
- Subscriptions are stored per device.
- *(My call)* Each member can mute individual triggers in settings.
- On iOS, the permission prompt must come from a tap inside the installed home-screen app.

## 7. Architecture *(my calls)*

**Front end:**

- React, TypeScript and Vite, built as a PWA (vite-plugin-pwa), right-to-left.
- Hosted on **GitHub Pages**, deployed by GitHub Actions on every push to `main`.
- **The user decided** the repository is **public**, because free GitHub Pages needs a public repo. It holds no secrets and no personal data: names and the invite secret live in the database, and the Supabase anon key is public by design and protected by row-level security.

**Supabase (Free):**

- Postgres with row-level security.
- Realtime for live updates.
- Storage for receipt photos.
- Edge Functions: `scan-receipt`, `send-push`, and `monthly-report`.

**GitHub Actions:**

- CI: run the tests and build.
- Deploy to Pages.
- A **daily keep-alive** query, so the free project never pauses.
- The **monthly report** trigger, at 00:05 Riyadh time on the 1st.

**Secrets:** the Gemini key, the VAPID private key and the Supabase service key are stored only as Supabase or GitHub secrets.

**Time zone:** every "today" and "this month" boundary uses Asia/Riyadh.

**Offline:** the app shell and the last-seen data are cached, so it opens without internet. Writes need a connection. Offline queueing is not in version 1.

**Tests:**

- Unit tests, written first, for: split math and rounding, debt simplification, ZATCA QR parsing, the vote state machine, and the attendance reset.
- Playwright tests at iPhone size for the core flows: add an expense, settle up, mark an item out, then buy it, and open a vote, then approve it.

## 8. Setup the user does himself

1. Create a GitHub account if he doesn't have one, a Supabase account with one project, and a Google AI Studio API key.
2. Sign the PC tools in to those accounts. Installing the GitHub and Supabase command-line tools means downloading them, so Claude asks before each download.
3. Post the invite link in the WhatsApp group. Each friend then:
   1. opens it in Safari;
   2. taps Share, then Add to Home Screen;
   3. opens the app from the home screen;
   4. picks his name and sets a PIN;
   5. allows notifications.

## 9. Left to the builder

- Exact screen layouts and motion within the decided style and dashboard order.
- Database schema and row-level security policies.
- The halala remainder rule, as long as every split adds up exactly.
- The joke library's content, within the limits in section 3.
- Which Gemini model to use, based on the live free quota.
- Whether the roast report is computed by the scheduled job or when it is read.
- The wording of the seed stock items.
