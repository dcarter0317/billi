# 0004. Keep database SQL in the repo as Supabase CLI migrations

**Date**: 2026-11-23
**Status**: In Progress

## Summary

Every database change (tables, columns, row level security policies, functions) will live in the repo as a Supabase CLI migration file under `supabase/migrations/`. The live production schema has drifted from its own history, because several changes were run by hand in the SQL editor, so the first step pulls one baseline file that matches production exactly. After that, you try each change on a local copy of the database in Docker, then push it to production with one command. Nobody edits the schema in the dashboard anymore, except for an emergency fix that gets written up as a migration the same day.

## Context

Billi has one hosted Supabase project, and it is production: real users' bills and payment records live there. All schema changes so far were made through the Supabase dashboard or SQL editor. The repo holds no SQL at all, because `.gitignore` drops every `*.sql` file (a rule added when a stray `update_schema.sql` was deleted).

Supabase's migration history table (`supabase_migrations.schema_migrations`, the record of which migrations ran) lists only three entries from 2026-02-20: `initial_schema`, `fix_rls_for_clerk`, and `fix_rls_clerk_final`. Production holds much more than that: the `early_access` table, the installment and recurrence columns on `bills` (`due_days`, `total_installments`, `paid_installments`, `is_recurring`, `notes`, `occurrence`), `profiles.pay_period_semi_monthly_days`, and the `delete_bill` function from spec 0002. None of it is in the history or the repo. If the project were lost, or a second environment were needed, nobody could rebuild the schema with confidence.

Forces that shape the choice:
- **Solo developer, no CI.** Any guardrail must be a command you run, not a pipeline.
- **Production is the only database.** A bad change lands on real data, so changes need somewhere safe to be tried first. Docker is installed on the development Mac.
- **Security lives in the database.** The anon key is public; row level security (RLS, rules in Postgres that limit each user to their own rows) is the only thing protecting user data. Losing a policy during a rebuild would be a data leak, not a bug.
- **Clerk owns identity.** RLS reads the Clerk user id (text, like `user_2abc…`) from the JWT through `requesting_user_id()`. Some Clerk setup lives in the Supabase dashboard, not in SQL.
- Spec 0002's follow up asks for this decision, and future specs (0003 onward) will add database changes.
- **Everything that is yours lives in `public`.** Checked 2026-11-23: production runs Postgres 17.11; the only triggers in `auth`/`storage` are Supabase's own; there are no storage buckets or storage policies, no realtime publications, no cron jobs, and no custom schemas. Extensions are `uuid-ossp` and `pgcrypto` (in `extensions`) plus the defaults. `requesting_user_id()` reads `current_setting('request.jwt.claims', true)::jsonb ->> 'sub'`.

## Requirements

**User stories**:
- As the developer, I want every database change kept in the repo so that I can rebuild the database on a fresh Supabase project.
- As the developer, I want to try a change on a local database before it touches production so that a broken migration never reaches real users' data.
- As the developer, I want my commands to stop when production and the repo disagree (history at push time, schema at the start of each change and after each push) so that drift cannot creep back silently.

**Acceptance criteria**:
- **AC-1**: `supabase/migrations/` holds a baseline migration that, replayed on an empty local database (`npm run db:reset`), creates every `public` table, column, default, constraint, index, RLS policy, grant, and function (including `requesting_user_id` and `delete_bill`) with no errors. After the replay, the counts from the inventory queries (see *Workflow definition*) match production exactly.
- **AC-2**: Right after the baseline is in place, `npm run db:drift` exits 0: the schema diff of production against the repo's migrations prints nothing except lines listed in `supabase/drift-allowlist.txt`, and each listed line has a one line reason there.
- **AC-3**: `npx supabase migration list` shows every production history entry matched by a local file; the three 2026-02-20 entries no longer appear as production only.
- **AC-4**: Git tracks `supabase/migrations/*.sql`, `supabase/seed.sql`, `supabase/config.toml`, and `supabase/drift-allowlist.txt`. A `.sql` file anywhere else in the repo is still ignored (checked with `git check-ignore -v`), and the CLI's local folders are ignored by the `supabase/.gitignore` that `supabase init` writes.
- **AC-5**: The Supabase CLI is an exact pinned dev dependency (no `^` range), `config.toml` sets `[db] major_version = 17`, and the npm scripts `db:start`, `db:stop`, `db:reset`, `db:new`, `db:check`, `db:push`, and `db:drift` exist and run.
- **AC-6**: `npm run db:reset` loads `supabase/seed.sql`: two fake users (`user_seed_a`, `user_seed_b`), each with one profile, three bills, and two payment records. No real user data. Acting as `user_seed_a`, `select distinct user_id` on `bills` and `transactions` returns only `user_seed_a`, with 3 and 2 rows; the same holds for `user_seed_b`; with no JWT claims set, both tables return 0 rows.
- **AC-7**: `npm run db:check` (and therefore `db:push`) exits non zero without applying anything when production has a migration version the repo lacks. When history matches, `db:push` applies only the local migrations production has not run, then runs `db:drift`.
- **AC-8**: `supabase/README.md` lists the daily workflow commands, the emergency fix rule, the guardrails, the backup and recovery steps, and every setting outside SQL that a fresh project needs (Clerk connection to Supabase auth, app environment variables, the extensions noted in Context).

## Options considered

### Option 1: Supabase CLI migrations

Timestamped SQL files in `supabase/migrations/`, applied by the Supabase CLI, which records each one in the history table Supabase already keeps.

**Pros**:
- Uses the history table that already exists; `db push` applies only what is missing and refuses when history disagrees.
- `db reset` replays everything on a local Postgres, which is itself the proof that a fresh project can be rebuilt.
- `db pull` can capture the drifted production schema exactly, policies and grants included.

**Cons**:
- New tool to learn, and local work needs Docker running.
- The database password is needed to link and push.

### Option 2: Plain numbered SQL folder

Files like `db/0001_name.sql` pasted into the SQL editor by hand.

**Pros**:
- No new tooling; works today.

**Cons**:
- Nothing records which files ran on which database, which is exactly how the current drift happened.
- No safe place to try a change before production.

### Option 3: Supabase MCP `apply_migration` plus files

An agent applies each change through the MCP server and saves the same SQL to the repo.

**Pros**:
- Records history; convenient inside an agent session.

**Cons**:
- Two copies to keep in step; the name and timestamp recorded in production can differ from the repo file, which reintroduces drift.
- Works only from an agent session.

### Option 4: ORM migrations (Drizzle)

Schema written in TypeScript; the tool generates SQL migrations.

**Pros**:
- Typed schema definitions.

**Cons**:
- A whole new layer the app does not use (it talks to Supabase through supabase-js).
- RLS policies and Postgres functions still need raw SQL, so the ORM covers only part of the schema.

## Decision

**Chosen option**: Option 1: Supabase CLI migrations

All schema changes live in `supabase/migrations/` as Supabase CLI migrations, start from one baseline pulled from production, are tried on a local Docker database, and reach production only through `npm run db:push`.

**Implementation skills**: `supabase` (`supabase/agent-skills`, `.claude/skills/supabase/`) · `supabase-postgres-best-practices` (`supabase/agent-skills`, `.claude/skills/supabase-postgres-best-practices/`)

## Rationale

The real problem is not where files sit but that nothing records what ran where. Only the CLI ties repo files to the history table Supabase already maintains, so `db push` can refuse when production has something the repo lacks. A plain folder (Option 2) repeats the failure that caused today's drift, and MCP apply (Option 3) keeps two copies that can disagree. Drizzle (Option 4) would still leave RLS and functions, the parts that protect user data, in raw SQL.

Because production is the only database and RLS is the only security layer, a local stack is the right rehearsal space: `db reset` replays every migration on an empty Postgres, which proves both "it works" and "a fresh project can be rebuilt" in one step, at no hosting cost. Pulling one baseline (instead of reconstructing the three February files plus a hand written catch up) is the only way to be certain every policy, default, and grant matches production, because the CLI dumps what actually exists.

The app stays on the hosted database for now. Pointing it at local would mean configuring Clerk as a third party auth provider locally and making a phone reach the Mac, which is cost without payoff at Alpha; RLS can be tested in SQL by setting the JWT claims directly.

## Proposed stack

This is a workflow decision on the existing stack, so the table lists workflow layers.

| Layer | Choice | Reason |
|---|---|---|
| Migration tool | Supabase CLI, `npm i -D --save-exact supabase`, run via `npx supabase` | Exact version in `package.json`, so every machine and agent runs the same CLI. |
| Local Postgres | `[db] major_version = 17` in `supabase/config.toml` | Matches production (17.11), so replays and diffs behave the same. |
| Migration files | `supabase/migrations/<timestamp>_<snake_name>.sql`, created with `npm run db:new <name>` | The folder and naming the CLI tracks; timestamps keep order without manual numbering. |
| Baseline | One `<timestamp>_remote_schema.sql` from `supabase db pull`; the three February history entries marked `reverted` | Captures the real production schema, including everything run by hand. |
| Rehearsal | Local Supabase stack in Docker (`db:start`, `db:reset`) | Safe place to break things; `db reset` doubles as the replay proof. |
| App during development | Stays on the hosted project | Avoids local Clerk auth setup; local is for SQL only. |
| Seed data | `supabase/seed.sql`, two fake users, committed | Real looking rows for testing functions like `delete_bill` and RLS isolation, with no real data. |
| Deploy | `npm run db:push` from the Mac | Applies only pending migrations and records them; refuses on history mismatch. |
| Drift check | `db:drift` (fails on any unexplained diff) at the start of each change and after each push; history check before each push | No CI; the checks live in the commands you already run. |
| Schema change rule | Never in the dashboard; emergency hotfix must become a migration the same day | Stops new drift at the source. |
| Non SQL setup | `supabase/README.md` checklist | The Clerk connection and env vars cannot be expressed as migrations. |
| Generated DB types | Not now (follow up) | Keeps this change away from working app code. |

### Workflow definition

**npm scripts** (in `package.json`):

| Script | Command | Purpose |
|---|---|---|
| `db:start` | `supabase start` | Start the local stack in Docker. |
| `db:stop` | `supabase stop` | Stop it. |
| `db:reset` | `supabase db reset` | Drop the local database and replay every migration plus `seed.sql`. |
| `db:new` | `npm run db:drift && supabase migration new` | Check production has no hand edits, then create an empty timestamped migration (`npm run db:new add_bill_category`). |
| `db:check` | `supabase migration list --remote && supabase db push --dry-run --remote` | Show local vs production history and preview what a push would apply. Must exit non zero when production has versions the repo lacks (verify in build task 6; if the dry run does not, add that comparison to the script). |
| `db:push` | `npm run db:check && supabase db push --remote && npm run db:drift` | Apply pending migrations, then confirm no difference remains. |
| `db:drift` | `node scripts/db-drift.mjs` | Runs `supabase db diff --remote --output-format text` (text output, because the CLI switches to JSON when it detects a coding agent), drops blank lines, SQL comments, and lines listed in `supabase/drift-allowlist.txt`, prints anything left, and exits 1 if anything is left. |

The drift check runs at the start of a change and after a push, not just before a push, because `db diff --remote` may also report local migrations that production has not run yet, which would fail every legitimate push. If you have several pending migrations at once, run `db:push` before starting another `db:new`.

**Docker and password**: `db pull`, `db diff`, and therefore `db:new`, `db:push`, and `db:drift` need Docker running (the CLI uses a temporary shadow database). The database password is in the Supabase dashboard (Project Settings, Database; reset it there if lost). Run `export SUPABASE_DB_PASSWORD=…` once per terminal session so the scripts do not prompt several times. Never write it to a file in the repo.

**Daily flow for a schema change**: `npm run db:new <name>` (drift check passes) → write SQL → `npm run db:reset` (replays cleanly, seed loads) → test in SQL, including RLS as a seed user → commit the file → `npm run db:push` (drift check passes after the push).

**Inventory queries** (run on production and on local after a reset; counts must match for AC-1):
```sql
select 'policies', count(*) from pg_policies where schemaname = 'public'
union all select 'functions', count(*) from information_schema.routines where routine_schema = 'public'
union all select 'indexes', count(*) from pg_indexes where schemaname = 'public'
union all select 'grants', count(*) from information_schema.role_table_grants where table_schema = 'public'
union all select 'columns', count(*) from information_schema.columns where table_schema = 'public';
```

**Testing RLS locally as a seed user** (in the local SQL editor or `psql`; `requesting_user_id()` reads `request.jwt.claims` → `sub`):
```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"user_seed_a","role":"authenticated"}', true);
select distinct user_id, count(*) over () from public.bills;         -- only user_seed_a, 3 rows
select distinct user_id, count(*) over () from public.transactions;  -- only user_seed_a, 2 rows
rollback;
-- repeat with user_seed_b, then once without set_config: both tables return 0 rows
```

**Emergency fix rule**: if production must be fixed by hand, write the identical SQL as a migration the same day with `npx supabase migration new <name>` (not `npm run db:new`: its drift check would fail on your hotfix and never create the file), then immediately mark it applied without running it again: `npx supabase migration repair --remote --status applied <timestamp>`. Do this before any other push, or the next push runs the hotfix SQL on production a second time. If you already have a local migration that production has not run, do not push it first: after the hotfix is recorded, rename the pending file so its timestamp is later than the hotfix migration's (a plain rename, since production has not run it), run `npm run db:reset`, and then resume the daily flow. Without the rename the push refuses, because production's history already holds a newer version. Finish with `npm run db:drift` passing.

**Guardrails**:
- Never run `supabase db reset --remote`; it wipes production. `db:reset` is local only.
- Never use `supabase db push --include-all` unless you understand why history is out of order; it bypasses that protection.
- Never pass `--include-seed` to `db push`.

**Rollback rule**: migrations only go forward. Never edit a migration that production has run; fix mistakes with a new migration.

**Backup and recovery for the baseline step** (one time):
- Before the repair, save `select * from supabase_migrations.schema_migrations` output, and run `npx supabase db dump --remote -f ~/billi-backups/2026-11-23-schema.sql` and `npx supabase db dump --remote --data-only -f ~/billi-backups/2026-11-23-data.sql`. Keep them **outside the repo**; the data dump holds real users' financial data.
- If the pull fails after the repair, restore history with `npx supabase migration repair --remote --status applied 20260220215636 20260220225803 20260220230642`. The repair never changes the schema itself.
- When `db pull` asks whether to update the remote migration history, answer **yes**. Answering no means the first push tries to replay the whole baseline on production.

### Value sourcing

| Action | Value | Source |
|---|---|---|
| Link CLI to production | Project ref `rxvnoufalanogswhzmva` | `.mcp.json` and the Supabase dashboard |
| Link, push, diff | Database password | Supabase dashboard, Project Settings, Database; typed at the CLI prompt or exported as `SUPABASE_DB_PASSWORD` in your shell session; never in a repo file, including `.env` |
| Local Postgres version | `17` | Production `server_version` 17.11 (read 2026-11-23) |
| Drift allowlist | Harmless diff lines | Whatever `db diff --remote` still prints after the baseline that is not a real difference, each with a reason, in `supabase/drift-allowlist.txt` |
| Backups | Schema and data dumps | `supabase db dump --remote`, saved to `~/billi-backups/`, outside the repo |
| CLI authentication | Supabase access token | `npx supabase login`, stored in the macOS keychain |
| Repair history | Versions `20260220215636`, `20260220225803`, `20260220230642` | Production history table (read 2026-11-23) |
| Baseline content | Every `public` object | `supabase db pull` against production |
| Seed rows | User ids `user_seed_a`, `user_seed_b`; columns | Fixed literals; column list from the baseline (`bills.user_id`, `transactions.user_id`, `profiles.id` are text) |
| README non SQL settings | Clerk connection details (third party auth domain or JWT template `supabase`, whichever production uses), `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Read from the Supabase and Clerk dashboards during the build; names only, no secret values in the README |

### Key invariants

- Production's schema always equals the result of replaying `supabase/migrations/` in order.
- Every production history entry has a matching local file with the same version.
- An applied migration file is never edited or deleted.
- `seed.sql` never contains real user data and never runs against production (`db push` does not run seed by default; never pass `--include-seed`).

## Build plan

Ordered as a tracer bullet: tasks 1 to 3 run the thinnest real thread end to end (repo files to production history to a local replay with a clean diff); later tasks thicken it.

1. [x] Install the CLI (`npm i -D --save-exact supabase`), run `npx supabase init` (answer no to the editor setting prompts), set `[db] major_version = 17` in `config.toml`, and confirm `[db.seed]` points at `./seed.sql`. In `.gitignore`, keep `*.sql` and add `!supabase/migrations/*.sql` and `!supabase/seed.sql` (the CLI's own `supabase/.gitignore` covers its local folders). Check with `git check-ignore -v`. Satisfies **AC-4**, **AC-5**
2. [x] Start Docker. `npx supabase login`, `npx supabase link --project-ref rxvnoufalanogswhzmva`, then take the backups (see *Backup and recovery*), and run the inventory queries on production and save the counts. Satisfies **AC-1**
3. [x] `npx supabase migration repair --remote --status reverted 20260220215636 20260220225803 20260220230642` (history only), then `npx supabase db pull --remote`, answering **yes** to updating the remote history. Satisfies **AC-1**, **AC-3**
4. [x] `npx supabase start`, `npx supabase db reset` (replays with no errors), run the inventory queries locally and compare with production. Then run `npx supabase db diff --remote`; fix any real difference in the baseline, and list each harmless leftover line with a reason in `supabase/drift-allowlist.txt`. Satisfies **AC-1**, **AC-2**
5. [x] Write `supabase/seed.sql` (two fake users, each with one profile, three bills including one installment bill, and two payment records), reset again, and run the RLS check for both users and with no claims. Satisfies **AC-6**
6. [x] Write `scripts/db-drift.mjs` and add the seven npm scripts. Prove the history guard: move the baseline file out of `supabase/migrations/` temporarily, run `npm run db:check`, expect a non zero exit with a "not found in local migrations" style error, then move it back. The "applies only pending" half is proven by the first real migration that goes through `db:push`. Satisfies **AC-2**, **AC-5**, **AC-7**
7. [x] Write `supabase/README.md`: daily flow, Docker and password notes, emergency fix rule, guardrails, rollback rule, backup and recovery, and the fresh project checklist of non SQL settings. Satisfies **AC-8**
8. [x] Commit `supabase/`, `scripts/db-drift.mjs`, `.gitignore`, `package.json`, and `package-lock.json` together. Satisfies **AC-4**

## Consequences

**Positive**:
- The schema, including every RLS policy, can be rebuilt on a fresh project from the repo.
- Database changes get reviewed in git diffs like code.
- Drift is caught by the push command instead of discovered during an outage.

**Negative / tradeoffs**:
- Local work needs Docker running; the local stack uses a few GB of disk and some memory.
- The baseline is one large file; the February history of why the RLS fixes happened is lost from the migrations (git and specs keep the reasoning).
- Changing the schema now takes more steps than pasting into the SQL editor.
- The app never runs against the local database, so a migration's effect on the app is only seen after it reaches production. Keep migrations additive (new columns nullable or defaulted) so old app builds keep working.
- A dashboard edit made between `db:new` and `db:push` is only caught by the drift check after the push, not before it.
- The drift allowlist can hide a real difference if a line is added carelessly; every entry needs a reason.
- Local work, the baseline step, and every push need Docker running.

**Neutral**:
- `delete_bill` is already live; the baseline captures it, so spec 0002's remaining work needs no extra SQL step.
- The CLI version is pinned; upgrading it is a deliberate dependency bump.

## Follow-up

- [x] Update spec 0002's Configuration and Migration plan notes to point at the baseline migration, and tick its "Decide where database SQL is kept" follow up.
- [x] `/sync` should add the migration workflow to [services/AGENTS.md](../../services/AGENTS.md) (pointer to `supabase/README.md`) and the `db:*` commands to the root `AGENTS.md` Commands block.
- [ ] `early_access.user_id` is `uuid`, but Clerk user ids are text, so its `*_own` policies likely never match a real user. Decide whether to fix the column type or drop the table, as its own migration.
- [ ] `bills.user_id` and `transactions.user_id` allow empty values. Consider `not null` once you confirm no rows are empty.
- [ ] Generated TypeScript types from the schema (`supabase gen types`) to replace hand written row types, as its own change.
- [ ] Revisit a CI drift check if a second developer joins.
