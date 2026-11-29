#!/usr/bin/env node
// Drift check (spec 0004): diff production against supabase/migrations and fail on
// anything that is not a blank line, an SQL comment, or a line in the allowlist.
//
// Allowlist format (supabase/drift-allowlist.txt): every entry is one exact diff line,
// immediately preceded by a `# reason` line. Entries without a reason fail the check.
//
// Needs Docker running (the CLI builds a shadow database) and the database password,
// ideally exported once per shell as SUPABASE_DB_PASSWORD.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const allowlistPath = join(root, 'supabase', 'drift-allowlist.txt');

function readAllowlist() {
  if (!existsSync(allowlistPath)) return { entries: new Set(), problems: [] };
  const entries = new Set();
  const problems = [];
  let reason = null;
  readFileSync(allowlistPath, 'utf8')
    .split(/\r?\n/)
    .forEach((raw, i) => {
      const line = raw.trim();
      if (line === '') {
        reason = null;
        return;
      }
      if (line.startsWith('#')) {
        reason = line.slice(1).trim() || null;
        return;
      }
      if (!reason) problems.push(`line ${i + 1} has no "# reason" line above it: ${line}`);
      entries.add(line);
      reason = null;
    });
  return { entries, problems };
}

const { entries, problems } = readAllowlist();
if (problems.length > 0) {
  console.error('db:drift: supabase/drift-allowlist.txt is invalid:');
  problems.forEach((p) => console.error(`  ${p}`));
  process.exit(1);
}

const isWindows = process.platform === 'win32';
const binPath = join(root, 'node_modules', '.bin', isWindows ? 'supabase.cmd' : 'supabase');
// With shell: true on Windows a path containing spaces (C:\Users\Jane Doe\...) must be quoted
const bin = isWindows ? `"${binPath}"` : binPath;
const result = spawnSync(bin, ['db', 'diff', '--remote', '--output-format', 'text'], {
  cwd: root,
  encoding: 'utf8',
  stdio: ['inherit', 'pipe', 'inherit'],
  shell: isWindows,
});

if (result.error || result.status !== 0) {
  // Fail closed: if the diff itself cannot run, drift is unknown, not absent.
  console.error(`db:drift: "supabase db diff --remote" failed (${result.error?.message ?? `exit ${result.status}`}).`);
  console.error('Is Docker running, and is SUPABASE_DB_PASSWORD set?');
  process.exit(1);
}

const leftover = (result.stdout ?? '')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l !== '' && !l.startsWith('--') && !entries.has(l));

if (leftover.length > 0) {
  console.error('db:drift: production differs from supabase/migrations:\n');
  leftover.forEach((l) => console.error(`  ${l}`));
  console.error(
    '\nIf this is a hand edit in production, write it as a migration (see supabase/README.md, "Emergency fix").' +
      '\nIf it is a harmless diff artifact, add it to supabase/drift-allowlist.txt with a "# reason" line.',
  );
  process.exit(1);
}

console.log('db:drift: no drift. Production matches supabase/migrations.');
