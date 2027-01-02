# MDRT Chits user guide

## Signing in and installing

Open the app's address and sign in. To put it on your phone's home screen:

- **Android (Chrome):** menu (three dots), then "Add to Home screen" or "Install app".
- **iPhone (Safari):** share button, then "Add to Home Screen".

The app needs an internet connection. Tap your name at the top to change your password.

---

## For the owner

The bottom bar has **Home, Collect, Groups, Members and Settings**.

### Set up once

In **Settings**:

1. Enter your **UPI ID**, the name that goes with it, and the WhatsApp message.
2. **Add collectors.** Give each their email and a first password, and ask them to change it.

### Start a new group

1. **Members**: add anyone new. Use the 10-digit mobile number, so WhatsApp works.
2. **Groups**, "New group": chit value, seats, start month, due day, rounding, commission and company month.
3. On the group page, **give seats to members**. One member can hold several.
4. Open a seat to set who **pays through** another member, and which **collector** looks after it.
5. Under **Group settings**, choose the **company seat**. You need this before the company month.

### Every month

1. **Auction.** Open the group, press "Month N auction", choose the winner and enter the auction amount.
   Check the payout, due and kasir, tick the box and confirm. Every seat is billed.
2. **Remind.** Home, "WhatsApp reminders". Prepare the links, then "Open in WhatsApp" for each person
   and press send. One message covers everything that person pays.
3. **Collect.** See below.
4. **Pay out.** Open the month and record the payout. It can be paid in parts.
5. **Close.** "Close month" appears once the payout is fully paid. Members can still pay late.

### Putting mistakes right

Nothing is deleted. Every change is listed under Settings, "Change log".

| Mistake | What to do |
|---|---|
| Wrong payment | Collect, "All bills and payments", "Cancel this payment", give a reason. Then record it again. |
| Wrong winner or auction amount | Open the month, "Correct winner or amount". If someone has paid more than the new due, cancel that payment first. |
| Wrong payout | Open the month, "Cancel this payout", give a reason. |
| The month is already closed | "Reopen month" with a reason, correct it, close it again. |
| A seat moves to another member | Group page, open the seat, choose the new member and give a reason. Old unpaid bills stay with the old member. |
| Commission changes | Group page, "Change rate from a month". Months already confirmed do not change. |

### Looking things up

- **Home:** this month's collected and pending, overdue, payouts due, commission and group progress.
- **Home, "Pending list":** who owes what, grouped by the person who pays.
- **Members:** open anyone to see seats, wins, dues, payments and balance.
- **Home, "Reports":** pending list, month statement, commission earned and member statement, as PDF or Excel.

### The bill link

Anyone holding a person's link can see that person's unpaid bills. If it reaches the wrong person, use
"Make a new link" under WhatsApp reminders; the old one stops at once.

**A UPI payment does not mark anything as paid.** Check your bank or UPI app, then record it under Collect.

### Importing old Excel sheets

Settings, "Import from Excel". Choose the sheets, enter what the sheet does not hold, deal with every
highlighted entry, check the preview and totals, and save. Compare the group's totals with your sheet
straight afterwards. [import-example.xlsx](import-example.xlsx) shows the expected layout.

### Backup

Settings, "Download backup". Do this **every week and before any big change**. The file holds names,
phone numbers and money records, so keep it private, and keep a copy somewhere other than your phone.
To restore it, see [deploy.md](deploy.md).

---

## Automatic SMS reminders

Your own Android phone sends the SMS. On the 30th (the last day of February) at 9 AM and 8 PM,
one message goes to each person who owes money that is already due. It gives the total and the
link to their bill page. Anyone you have marked as paid before 8 PM does not get the second one.

**Set up the phone once**

1. Install "SMS Gateway for Android" from
   https://github.com/capcom6/android-sms-gateway/releases (it is not on the Play Store).
   Android may warn about it because it can send SMS. Allow the SMS permission.
2. In the app turn on "Cloud Server" and press Start. It shows a username and a password.
3. In the app's Settings, under Encryption, type a long passphrase of your own.
4. In the app's Settings, under Messages, set the working hours to end at 10 PM or turn them
   off. Otherwise the 8 PM message is held back.
5. In the phone's battery settings, let the app run without restriction.
6. Give the username, password and passphrase to the person who runs the app (see
   docs/deploy.md). Do not send them in a chat group.

**Send one now.** Under "WhatsApp reminders", "Send SMS now" sends that person their amount and
bill link at once, whether automatic sending is on or off.

**Use it.** Home, "WhatsApp reminders", "Automatic SMS reminders". Send a test SMS to yourself,
then turn sending on. The list there shows who was sent a message and which ones failed.

- The phone must be on, with internet and signal, at those times. A morning message that the
  phone could not send by 7 PM is dropped, and an evening one after 10 PM.
- Mark payments as received as they come in, or those people are reminded again.
- A message with the link is usually 2 SMS. Personal SIMs allow about 100 SMS a day.

## Member ID

Every member gets an ID such as M001 automatically. It stays the same in every group, never
changes and is never used again. Seats are shown by this ID instead of a seat number. A person
with two seats in a group shows as M001 (1) and M001 (2).
You can search by it under Members and Collect.

## For collectors

You see only the seats given to you.

1. Open **Collect**. Search by name, or choose a group and a **month**, then press "Show".
   The buttons below show how many are unpaid, paid and part-paid; press one to list them.
2. Choose how you are being paid under "One-tap Paid uses", then press "Show".
3. Full amount: press **Paid**. It is recorded with today's date.
4. Less than the full amount: **Part payment**.
5. One payment for several bills: "All bills and payments", enter the amount received,
   "Split oldest first", check, and save.

Check the name and amount before pressing. You cannot cancel a payment; ask the owner.
