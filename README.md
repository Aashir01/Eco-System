# Kilter

Eight booking apps that share one account and one booking engine. Each app has its own name, look and first screen, so it can be sold to its own trade.

| App | For | What the first screen does |
| --- | --- | --- |
| Enamel | Dentists | Tap a tooth on the chart |
| Rounds | Doctors and specialists | Pick a part of the body, get the right specialty |
| Mane | Hair and beauty salons | Set length, shade and texture |
| Fade | Barbers | Set the fade height and the guard |
| Steep | Spas and massage | Mark where it's tight and how firm you like it |
| Limber | Physiotherapists | Mark the joint |
| Unpack | Therapists and counsellors | Pick up what you want to talk about |
| Heel | Vets and groomers | Say who's coming in |

What someone marks on that screen goes to the business with the booking.

## Run it

You need Node 22 or newer.

```
npm install
npm run dev
```

Open http://localhost:3000. With no database set up, the app runs Postgres inside its own process and loads 48 made-up businesses, most of them in Lahore, Karachi and Islamabad, plus Dubai and London so you can see converted prices. Delete `.data` to start over.

The sign-in page has buttons that fill in three demo logins (customer, business owner, platform admin). The password is `kilter-demo`.

## What's in it

Customers can search by city, area, service, price, distance and next free time, ask for female staff or women-only places, book, move, cancel, save places, add a visit to their calendar and review it afterwards. The account page shows a level for each app: the bubble drifts as the time since the last visit runs out.

Businesses get a day diary for the whole team, phone and walk-in bookings, requests to accept or decline, moving a booking to another time or person, services with prices and clean-up time, split shifts, time off, photos, review replies and booking rules. Reports show income, missed visits and who is due back, with a spreadsheet to download.

An owner can invite receptionists. They get the diary, reviews and the assistant, but not income, prices, the team or settings.

The platform admin approves new listings, suspends them, sets plans and takes down reviews that a business has reported.

## The assistant

Every business desk has an AI assistant. It answers from the live diary, the reports, reviews, and the documents the owner adds as text or PDF, and it names the document it used. It can prepare a booking, a move, a cancellation, time off, a review reply, a price change or a new document. Nothing is saved until a person reads the change and presses Confirm.

Owners can also put a question box on their public page. That one only sees public details, free times and the documents opened to customers.

To switch it on for a server, set `ANTHROPIC_API_KEY`. On your own computer:

```
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
ANTHROPIC_PROFILE=default npm run dev
```

It uses Claude Opus 5.6, which needs an Anthropic account that allows 30-day data retention. Customers' names, times and services go to Anthropic when the assistant looks at the diary. Phone numbers, emails and notes in the diary don't, but anything typed into the chat or saved in a document does.

You pay for every question, so each plan has a monthly number of them, called `asks` in `lib/apps.ts`. The numbers there are guesses. The admin page shows this month's questions and roughly what they cost. Check that against your plan prices before you sell.

To try the screens without a key, run the stand-in, which gives canned answers:

```
npx tsx tests/fake-server.ts
ANTHROPIC_BASE_URL=http://127.0.0.1:4011 ANTHROPIC_API_KEY=x npm run dev
```

The server has to allow requests that run for a few minutes, and a proxy in front must not hold back streamed responses.

## Currencies

Prices show in Pakistani rupees unless the visitor picks another currency from the menu at the top. There are 20 to choose from, listed in launch order in `lib/currency.ts`.

Each business sets its prices in the currency it charges, and that amount never changes with the exchange rate. When a visitor looks at it in another currency the page says "about", and the booking shows both.

Rates come from [currency-api](https://github.com/fawazahmed0/exchange-api), which is free and needs no key. The app asks for new ones twice a day and keeps the old ones if the feed is down. Set `RATES_URL` to use another feed with the same layout.

Plan prices are set by hand for rupees and dollars in `lib/apps.ts`. The rest are converted from dollars.

## Put it online

1. Create a Postgres database. The `btree_gist` and `pg_trgm` extensions have to be allowed. The first stops double bookings and the second helps the assistant find misspelled words.
2. Copy `.env.example` to `.env` and fill it in. `APP_URL` must be the real https address.
3. `npm run db:migrate`, with `DATABASE_URL` set.
4. `npm run build && npm start`
5. Join on the site, then `npm run make-admin -- you@example.com`.
6. Call `/api/cron/reminders` every hour with the header `Authorization: Bearer <CRON_SECRET>`.

Don't run `npm run db:seed` on a live site. It creates an admin whose password is in this file.

Point `enamel.yourdomain.com`, `mane.yourdomain.com` and the rest at the same server and each one opens its own app. Set `COOKIE_DOMAIN=.yourdomain.com` so one login works on all of them. If a proxy sits in front of the server, make sure it sets `X-Forwarded-For` itself, since sign-in limits rely on it.

## Not built yet

- Taking money. Customers pay at the visit, in the business's own currency. The plan prices in `lib/apps.ts` are examples, and only the admin can change a business's plan.
- WhatsApp and SMS reminders. They need a Meta business account or an SMS provider.
- Urdu screens. The assistant is told to answer in the language it's asked in, but the rest of the app is in English.
- Tokens and a walk-in queue.
- Home visits.
- Email needs a Resend key. Without one, messages wait in the `outbox` table.
- Checking licence numbers. The admin sees the number and checks it by hand.
- Terms, a privacy policy and any health-data rules for the countries you sell in. Bookings can hold medical notes, so get advice before launch.
- A trademark check on the nine names.

## Where things are

- `lib/apps.ts`: every app's name, words, colours, font and categories. Add a trade here.
- `lib/slots.ts`, `lib/booking.ts`: which times are free, and who gets them.
- `lib/assistant`: what the assistant is told, what it can do and how it searches documents. `lib/desk.ts` holds the actions it shares with the desk's own buttons.
- `components/finders`: the first screens.
- `db`: SQL migrations, run in order.
- `app/desk`, `app/(hub)/admin`: the business and admin sides.

`npm test` runs the booking, desk and assistant tests, `npm run typecheck` checks types.
