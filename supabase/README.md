# Billi database

Every change to the database (tables, columns, row level security policies, functions, grants) lives here as a Supabase CLI migration in `supabase/migrations/`. Production must always equal the result of replaying those files in order. The decision and reasoning are in [spec 0004](../docs/specs/0004-database-sql-version-control.md).

Production project ref: `rxvnoufalanogswhzmva`.

## Before you start (once per terminal session)

- **Start Docker.** `db:start`, `db:reset`, `db:new`, `db:push`, and `db:drift` all need it. The diff commands build a temporary shadow database in Docker.
- **Export the database password** so the scripts do not prompt several times:
  ```bash
  export SUPABASE_DB_PASSWORD='...'
  ```
  You'll find it in the Supabase dashboard under Project Settings, Database (reset it there if lost). Never write it to a file in the repo, `.env` included.
- **One time per machine:** `npx supabase login` (the token lives in the macOS keychain), then `npx supabase link --project-ref rxvnoufalanogswhzmva`.

The CLI is pinned in `package.json`. Always run it through `npx supabase` or the npm scripts so every machine uses the same version.

> **CLI 3.x targets the local database by default.** Any command meant for production needs `--remote`. The npm scripts already add it where it belongs. When you type CLI commands by hand, check for `--remote` before you press enter, and check that a command meant to stay local doesn't have it.

## Commands

| Script | What it does |
|---|---|
| `npm run db:start` | Starts the local Supabase stack in Docker. |
| `npm run db:stop` | Stops it. |
| `npm run db:reset` | Drops the **local** database and replays every migration plus `seed.sql`. This proves the migrations work and a fresh project can be rebuilt. |
| `npm run db:new <name>` | Runs the drift check first (production must have no hand edits), then creates an empty timestamped migration, e.g. `npm run db:new add_bill_category`. |
| `npm run db:check` | Lists local vs production history and previews what a push would apply. Stops (non zero exit) when production has a version the repo lacks. |
| `npm run db:push` | Runs `db:check`, applies pending migrations to production, then runs `db:drift`. |
| `npm run db:drift` | Diffs production against the migrations. Fails if anything is left after removing blank lines, SQL comments, and lines in `drift-allowlist.txt`. |

## Daily flow for a schema change

1. `npm run db:new <name>`. The drift check must pass. (It cannot pass until the baseline migration from `db pull` is in `supabase/migrations/`, so finish the baseline first; see spec 0004.)
2. Write the SQL in the new file under `supabase/migrations/`.
3. `npm run db:reset`. It must replay cleanly and the seed must load.
4. Test in SQL, including row level security as a seed user (below).
5. Commit the migration file.
6. `npm run db:push`. The drift check after the push must pass.

If you have several migrations pending, run `db:push` before you start another `db:new`. The drift check runs at the start of a change and after a push, not before a push, because the diff also reports local migrations that production hasn't run yet.

Keep migrations additive (new columns nullable or defaulted). The app only ever talks to production, so old app builds need to keep working.

### Testing row level security as a seed user

In the local SQL editor (Studio at http://127.0.0.1:54323) or `psql`:

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"user_seed_a","role":"authenticated"}', true);
select distinct user_id, count(*) over () from public.bills;         -- only user_seed_a, 3 rows
select distinct user_id, count(*) over () from public.transactions;  -- only user_seed_a, 2 rows
rollback;
-- repeat with user_seed_b, then once without set_config: both tables return 0 rows
```

`requesting_user_id()` reads `request.jwt.claims` → `sub`, so setting the claims is all it takes to act as a user.

## Seed data

`seed.sql` is empty for now: it can only be written once the production baseline migration defines the tables. The plan is two fake users, `user_seed_a` and `user_seed_b`, each with one profile, three bills (one an installment bill), and two payment records, which the row level security check above relies on. Seed data runs on `db:reset` only. It must never contain real user data, and it never runs against production: `db push` skips seed by default, and you should never pass `--include-seed`.

## Emergency fix rule

Never change the schema in the Supabase dashboard or SQL editor. If production truly must be fixed by hand:

1. Apply the fix in production.
2. The same day, create the file with `npx supabase migration new <name>` (not `npm run db:new`: its drift check would fail on your hotfix and never create the file) and write the identical SQL into it.
3. Mark it applied **without running it again**: `npx supabase migration repair --remote --status applied <timestamp>`.
4. Do this before any other push. Otherwise the next push runs the hotfix SQL on production a second time. If you already have a local migration production has not run, rename that file afterwards so its timestamp is later than the hotfix migration's (a plain rename, since production has not run it), then run `npm run db:reset`. Without the rename the push refuses, because production's history already holds a newer version.
5. Finish with `npm run db:drift` passing, then commit.

## Guardrails

- **Never run `supabase db reset --remote`** (`--linked` in older CLI versions). It wipes production. `npm run db:reset` is local only.
- Never use `supabase db push --include-all` unless you understand why history is out of order. It bypasses the history protection.
- Never pass `--include-seed` to `db push`.
- Never edit or delete a migration that production has run. Migrations only go forward: fix a mistake with a new migration.
- Add a line to `drift-allowlist.txt` only with a one line reason above it. A careless entry can hide real drift.

## Backup and recovery

Take a fresh backup before any risky history operation (like the one time baseline repair). Keep it **outside the repo**, because the data dump holds real users' financial data:

```bash
mkdir -p ~/billi-backups
npx supabase db dump --remote -f ~/billi-backups/$(date +%F)-schema.sql
npx supabase db dump --remote --data-only -f ~/billi-backups/$(date +%F)-data.sql
```

To rebuild the schema on a fresh project: link the CLI to it, run `npm run db:push`, then work through the checklist below. To restore data, load the data dump with `psql` against the new project's connection string. **When you are done, link the CLI back to production** (`npx supabase link --project-ref rxvnoufalanogswhzmva`). Until you do, every `--remote` command, including `npm run db:push`, targets the replacement project.

The one time baseline (2026-11-23) marked the three original February history entries as `reverted`. If you ever need to undo that repair (it changes history only, never the schema):

```bash
npx supabase migration repair --remote --status applied 20260220215636 20260220225803 20260220230642
```

## Fresh project checklist (settings that are not SQL)

The migrations rebuild the schema. These settings live outside it and need setting by hand on a new project:

- **Extensions:** `uuid-ossp` and `pgcrypto` in the `extensions` schema, plus Supabase's defaults. After the push, confirm they're enabled in **Database → Extensions**, and enable any that are missing.
- **Clerk ↔ Supabase auth:** the app asks Clerk for a token with the JWT template named **`supabase`** (`session.getToken({ template: 'supabase' })` in `context/UserContext.tsx`). In the Clerk dashboard, that template must be signed with the new project's JWT secret (Supabase: Project Settings, API, JWT secret) and keep `sub` as the Clerk user id. Row level security reads `sub` through `requesting_user_id()`, so if the signing secret is wrong every query returns zero rows.
- **App environment variables** (in `.env` and in EAS for builds; names only here, values come from the dashboards):
  - `EXPO_PUBLIC_SUPABASE_URL`: Supabase, Project Settings, API, Project URL.
  - `EXPO_PUBLIC_SUPABASE_ANON_KEY`: Supabase, Project Settings, API, anon public key.
  - `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`: Clerk dashboard, API keys.
- **Not used today** (checked 2026-11-23): storage buckets, realtime publications, cron jobs, custom schemas. If you add any of these, add them here or as a migration.
