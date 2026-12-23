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

Customers can search by city, service, price and next free time, book, move, cancel, save places, add a visit to their calendar and review it afterwards. The account page shows a level for each app: the bubble drifts as the time since the last visit runs out.

Businesses get a day diary for the whole team, phone and walk-in bookings, requests to accept or decline, services with prices and clean-up time, split shifts, time off, review replies and booking rules.

The platform admin approves new listings, suspends them and sets plans.

## Currencies

Prices show in Pakistani rupees unless the visitor picks another currency from the menu at the top. There are 20 to choose from, listed in launch order in `lib/currency.ts`.

Each business sets its prices in the currency it charges, and that amount never changes with the exchange rate. When a visitor looks at it in another currency the page says "about", and the booking shows both.

Rates come from [currency-api](https://github.com/fawazahmed0/exchange-api), which is free and needs no key. The app asks for new ones twice a day and keeps the old ones if the feed is down. Set `RATES_URL` to use another feed with the same layout.

Plan prices are set by hand for rupees and dollars in `lib/apps.ts`. The rest are converted from dollars.

## Put it online

1. Create a Postgres database. The `btree_gist` extension has to be allowed, because it's what stops double bookings.
2. Copy `.env.example` to `.env` and fill it in. `APP_URL` must be the real https address.
3. `npm run db:migrate`, with `DATABASE_URL` set.
4. `npm run build && npm start`
5. Join on the site, then `npm run make-admin -- you@example.com`.
6. Call `/api/cron/reminders` every hour with the header `Authorization: Bearer <CRON_SECRET>`.

Don't run `npm run db:seed` on a live site. It creates an admin whose password is in this file.

Point `enamel.yourdomain.com`, `mane.yourdomain.com` and the rest at the same server and each one opens its own app. Set `COOKIE_DOMAIN=.yourdomain.com` so one login works on all of them. If a proxy sits in front of the server, make sure it sets `X-Forwarded-For` itself, since sign-in limits rely on it.

## Not built yet

- Taking money. Customers pay at the visit, in the business's own currency. The plan prices in `lib/apps.ts` are examples, and only the admin can change a business's plan.
- Photos. Each business gets artwork drawn from its name.
- Email needs a Resend key. Without one, messages wait in the `outbox` table.
- Checking licence numbers. The admin sees the number and checks it by hand.
- Terms, a privacy policy and any health-data rules for the countries you sell in. Bookings can hold medical notes, so get advice before launch.
- A trademark check on the nine names.

## Where things are

- `lib/apps.ts`: every app's name, words, colours, font and categories. Add a trade here.
- `lib/slots.ts`, `lib/booking.ts`: which times are free, and who gets them.
- `components/finders`: the first screens.
- `db`: SQL migrations, run in order.
- `app/desk`, `app/(hub)/admin`: the business and admin sides.

`npm test` runs the booking tests, `npm run typecheck` checks types.
