# Supabase: Database Under Version Control

## Overview

Every database change (tables, columns, row level security policies, functions, grants) is a Supabase CLI migration in `supabase/migrations/`. Production must equal the result of replaying those files in order. The decision is in [spec 0004](../docs/specs/0004-database-sql-version-control.md); commands and the daily flow are in [README.md](./README.md).

## Key files

| File | Owns |
|---|---|
| `README.md` | Setup, the seven `db:*` scripts, daily flow, how to test row level security as a seed user |
| `config.toml` | Local stack settings (Postgres 17) |
| `migrations/` | The migration files, replayed in order (empty until the baseline from production is pulled) |
| `seed.sql` | Local seed data; empty until the baseline migration lands (plan: users `user_seed_a` and `user_seed_b` with bills and transactions) |
| `drift-allowlist.txt` | Diff lines the drift check ignores |
| `../scripts/db-drift.mjs` | Diffs production against the migrations; fails if anything is left |

## Conventions

- **Pinned CLI**: run it as `npx supabase` or an npm script so every machine uses the version in `package.json`
- **Start a change with `npm run db:new <name>`**: it runs the drift check first, so production has no hand edits
- **Replay before you push**: `npm run db:reset` must run clean and load the seed
- **Additive migrations**: new columns nullable or defaulted, because old app builds keep talking to production

## Gotchas

- **CLI 3.x targets the local database by default**: anything meant for production needs `--remote`; the npm scripts add it where it belongs
- **Docker must be running** for start, reset, new, push, and drift
- **Never write the database password to a file in the repo**: export `SUPABASE_DB_PASSWORD` in the terminal instead
- **The `delete_bill` function from spec 0002 is not in `migrations/` yet**; it lives only in production until the baseline lands

## Related specs

- [0004 Database SQL under version control](../docs/specs/0004-database-sql-version-control.md)
- [0002 Bill editing and deletion](../docs/specs/0002-bill-edit-delete/index.md)

_Drafted by /sync from the introducing change, worth a quick human pass._
