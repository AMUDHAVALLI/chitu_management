# MDRT Chits

Chit fund management.

- [User guide](docs/user-guide.md)
- [Putting it online, backup and restore](docs/deploy.md)
- [Design and rules](docs/plan.md)

## Run it on this computer

Needs Node 24 and Docker Desktop running.

```bash
npm install
npm run db:start            # first run downloads the database
cp .env.example .env.local  # fill from: npx supabase status
npm run db:reset && npm run seed   # optional invented sample data
npm run dev                 # http://localhost:3000
```

Sample sign-ins: `owner@example.test` and `collector@example.test`, password `SEED_PASSWORD`.
For an empty database, use `npm run create-owner` instead of `npm run seed`.

## A month, start to finish

1. Group page: "Month N auction". Choose the winner, enter the amount, confirm. Every seat is billed.
2. Collect: one tap for a full payment, "Part payment" for less, or open a member to split one payment over several bills.
3. Month page: record the payout (it can be in parts), then close the month.

Payments are never deleted. The owner cancels them with a reason, and every change is in Settings, "Change log".
A closed month must be reopened, with a reason, before its winner, amount or payouts change.

## Importing old Excel sheets

Settings, "Import from Excel". The file is read on your device. For each sheet you choose, enter what the
sheet does not hold (chit value, due day), settle every flagged entry, check the preview and save.
[docs/import-example.xlsx](docs/import-example.xlsx) shows the expected layout: names and row labels in
column A, one column per month, and rows 1 to 7 for the month details.

Imported payments are dated on the month's due date and marked "Imported".

## Reminders and reports

- Settings: enter your UPI ID, the name that goes with it, and the WhatsApp message.
- Home, "WhatsApp reminders": prepare the bill links, then "Open in WhatsApp" for each person and press send yourself.
- Each person's bill page is private to whoever holds the link. "Make a new link" cancels the old one.
- A UPI click is not proof of payment. Record it under Collect once the money has arrived.
- Home, "Reports": pending list, month statement, commission earned and member statement, as PDF or Excel.

Set `APP_URL` to the deployed address, or links will point at whatever address you opened the app on.

## Checks

```bash
npm run typecheck
npm run lint
npm test              # calculation and Row Level Security tests (local database)
npm run test:e2e      # phone browser tests
npm run test:restore  # backup and restore; WIPES the local database, then reseeds it
```

If the browser download fails, run the browser tests with an installed browser:
set `E2E_BROWSER_CHANNEL=msedge` (or `chrome`).

The tests add their own rows to the local database. `npm run db:reset && npm run seed` clears them.
