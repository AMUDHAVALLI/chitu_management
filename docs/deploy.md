# Putting Chitu online

Do this once. Type keys and passwords only into the Supabase and Vercel screens or into
`.env.hosted` on your own computer. Never send them in a chat or commit them.

## 1. Database (Supabase)

1. Create a project at supabase.com. Region: **South Asia (Mumbai)**. Keep the database password safe.
   A paid plan is advised: the free one pauses when idle and keeps no automatic backups.
2. Under Authentication settings: turn **off** "Allow new users to sign up", and set the minimum
   password length to **8**.
3. In this folder, create the tables:

```bash
npx supabase login
npx supabase link --project-ref <the id in the project's address>
npx supabase db push
```

## 2. Settings file

Create `.env.hosted` (Git ignores it):

```text
NEXT_PUBLIC_SUPABASE_URL=      # project settings, API
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=
DATABASE_URL=                  # "Connect" button, session pooler, with your database password
APP_URL=                       # filled in after step 3
OWNER_NAME=
OWNER_EMAIL=
OWNER_PASSWORD=
RESTORE_PASSWORD=
```

Create your sign-in:

```bash
node --env-file=.env.hosted scripts/create-owner.mjs
```

Then remove the `OWNER_PASSWORD` value from the file.

## 3. App (Vercel)

1. At vercel.com, choose "Add New Project" and import the GitHub repository.
   Business use needs a paid plan.
2. Add these environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `SUPABASE_SECRET_KEY`.
3. Deploy. Copy the address, add it as `APP_URL` in Vercel and in `.env.hosted`, and redeploy.

The app runs in Mumbai (set in `vercel.json`). After this, every push to `main` deploys by itself.
Database changes do not: run `npx supabase db push` first.

## 4. Check it

```bash
node --env-file=.env.hosted scripts/check-deployment.mjs
```

Every line must say `OK`. Then, on your phone: sign in, install the app, and run one month of a
made-up group. Send yourself its WhatsApp message and pay ₹1 through the UPI button.

## Automatic SMS (optional)

1. Apply the new database change: `npx supabase db push`.
2. Add `SMS_GATEWAY_USERNAME`, `SMS_GATEWAY_PASSWORD`, `SMS_GATEWAY_PASSPHRASE` (from the phone,
   see the user guide), `CRON_SECRET`, `SUPABASE_SECRET_KEY` and `APP_URL` to the Vercel project,
   then redeploy.
3. Put `CRON_SECRET`, `APP_URL` and `DATABASE_URL` in `.env.hosted` and run
   `node --env-file=.env.hosted scripts/schedule-reminders.mjs` once.
4. In the app, send a test SMS before turning sending on.

## 5. Restoring a backup

Restore only into a **new, empty** project.

1. Do steps 1 and 2 for the new project, but **skip** creating the owner.
2. Run:

```bash
node --env-file=.env.hosted scripts/restore.mjs chitu-backup-YYYY-MM-DD.json.gz
```

3. It saves nothing unless row counts and money totals match the file.
4. Every restored account gets `RESTORE_PASSWORD`. Sign in and change them.
5. Point Vercel's three variables at the new project and redeploy.

Restore has been tested on a local database, not on a hosted one. **Rehearse it once** into a spare
project before you depend on it.
