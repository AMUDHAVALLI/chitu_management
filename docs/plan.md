# Chitu app: schema and folder structure

Phase 1 was built on the suggested answers to questions 1-7: whole-rupee round up/down; keep
paise goes to the nearest paisa; the company month also follows the rounding rule; zero or one
company month (default 2); the company seat is an ordinary seat held by a member; month 1 is a
normal auction; email and password login. Seat transfer mid-group (question 6) is Phase 2.

## Money and number rules

- All money is `bigint` paise. Column names end in `_paise`.
- Commission percent is stored as integer basis points (3% = 300).
- The database computes and saves every money figure. The TypeScript engine shows the
  preview. Both are tested against the same calculation table, and confirming fails if
  they disagree.

## Tables

Every table has `id uuid`, `created_at`, and Row Level Security turned on.

```text
profiles            (the "users" table; id = Supabase auth user)
  name, phone, role: owner | collector, active

members
  name, phone, introduced_by -> members, notes

groups
  name, chit_value_paise, seat_count, start_month (1st of month), due_day 1..31,
  rounding: keep_paise | round_up | round_down, rounding_unit_paise,
  company_month_number (nullable), company_seat_id (nullable),
  status: draft | active | completed

commission_rates
  group_id, rate_bps, from_month_number
  UNIQUE (group_id, from_month_number)

seats
  group_id, seat_number, member_id,
  collected_through -> members (who pays for this seat, if not the holder),
  collector_id -> profiles (which collector may see and collect it)
  UNIQUE (group_id, seat_number)

months
  group_id, month_number, month_date, type: auction | company,
  winner_seat_id, auction_paise,
  chit_value_paise, commission_bps   (copied at confirmation, so history never shifts)
  commission_paise, payout_paise, due_paise, kasir_paise, rounding_diff_paise,
  status: open | closed, closed_at, closed_by,
  source: app | import, calculated_due_paise (import: what the formula says)
  UNIQUE (group_id, month_number)
  UNIQUE (group_id, winner_seat_id)

bills
  group_id, month_id, seat_id, member_id (holder when billed), amount_paise
  UNIQUE (month_id, seat_id)

receipts            (one handover of money)
  amount_paise, paid_on, mode: gpay | bank | cash, reference, entered_by,
  request_id UNIQUE (stops a double tap recording twice),
  cancelled_at, cancelled_by, cancel_reason

payments            (how a receipt is split across bills)
  receipt_id, bill_id, amount_paise

payouts
  month_id, amount_paise, paid_on, mode, reference, entered_by, request_id UNIQUE,
  cancelled_at, cancelled_by, cancel_reason

change_log          (append-only, written by database triggers)
  user_id, at, table_name, record_id, old_value jsonb, new_value jsonb, reason

settings            upi_id, upi_payee_name, whatsapp_template
member_bill_links   member_id, token UNIQUE, revoked_at
```

One change from your list: a `receipts` table sits above `payments`, so one payment split
across several bills stays one record and is cancelled as one.

## Database rules

- Composite foreign keys stop a month or bill from pointing at another group's seat.
- Auction month: auction >= commission and < chit value. Company month: auction 0,
  commission 0, payout = chit value. Imported history may break these, and is flagged.
- Payments on a bill can never add up to more than the bill (row lock in the function).
- No deletes on receipts, payments, payouts or change_log.
- Balances come from views (`bill_status`, `group_totals`, `member_balance`) that respect
  Row Level Security. Nothing stores a typed balance.
- Money tables are written only through database functions, each one transaction:
  `confirm_month`, `record_receipt`, `cancel_receipt`, `record_payout`,
  `cancel_payout`, `close_month`, `correct_month`.

## Access

| Data | Owner | Collector | Not logged in |
|---|---|---|---|
| Members, seats, bills, payments | all | assigned seats only, read | none |
| Record a payment | yes | assigned seats only | none |
| Cancel payment, auction, payouts, close, settings, change log | yes | none | none |
| Groups and months | all | groups with an assigned seat, read | none |
| Bill page | - | - | one member's bills, by token |

## Folder structure

```text
chitu/
  src/
    app/
      login/
      (app)/            dashboard, groups, auction, collect, members, reports, settings
      bill/[token]/     private member bill page
    components/         ui/ (shadcn) and shared pieces
    features/           groups, auction, collection, members, import, reports
    lib/
      calc/             money and chit formulas (no database, no UI)
      validation/       Zod schemas
      supabase/         server and browser clients
      i18n/en.ts        all text
  supabase/
    migrations/         tables, functions, RLS policies
    seed.sql            invented sample data
  tests/
    unit/  db/  e2e/
  docs/
  .env.example
```

## Phase 1 delivers

Login, members, groups, commission rates, seat assignment, the calculation engine, and
tests: your calculation table, rounding cases, and both roles against Row Level Security.
It runs on a local Supabase in Docker, so no cloud account is needed yet.
