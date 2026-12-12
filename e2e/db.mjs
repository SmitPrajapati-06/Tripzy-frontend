/**
 * Which database the E2E backend uses.
 *
 * Default: a brand-new throwaway SQLite file in e2e/.tmp.
 * PostgreSQL: set E2E_PG_URL (a *direct*, non-pooled connection string) and
 * E2E_PG_SCHEMA=tripzy_e2e_<suffix>. Every table is then created by the real
 * Alembic migrations inside that throwaway schema (via the connection's
 * search_path), and global-teardown drops the schema. `public` is never touched.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const backendDir = resolve(here, '..', '..', 'backend');
export const tmpDir = join(here, '.tmp');

export const python = [join(backendDir, '.venv', 'Scripts', 'python.exe'), join(backendDir, '.venv', 'bin', 'python')].find(existsSync);

export function e2eDatabase() {
  const pgUrl = process.env.E2E_PG_URL;
  const schema = process.env.E2E_PG_SCHEMA;
  if (pgUrl && schema) {
    if (!/^tripzy_e2e_[a-z0-9_]{1,40}$/.test(schema)) throw new Error('E2E_PG_SCHEMA must look like tripzy_e2e_<suffix>');
    if (pgUrl.includes('-pooler.')) throw new Error('E2E_PG_URL must be a direct (non-pooler) connection');
    const joiner = pgUrl.includes('?') ? '&' : '?';
    return { kind: 'postgresql', schema, url: `${pgUrl}${joiner}options=-csearch_path%3D${schema}` };
  }
  return { kind: 'sqlite', url: `sqlite:///${join(tmpDir, 'e2e.db').split(sep).join('/')}` };
}

/** Run a read-only SQL query against the E2E database; returns rows as objects. */
export function dbQuery(sql) {
  const db = e2eDatabase();
  const out = execFileSync(python, [join(here, 'db_tool.py'), 'query', sql], {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: db.url, E2E_PG_SCHEMA: db.schema ?? '' },
    encoding: 'utf8',
  });
  return JSON.parse(out);
}

export function dbSchema(command) {
  const db = e2eDatabase();
  if (db.kind !== 'postgresql') return;
  execFileSync(python, [join(here, 'db_tool.py'), command], {
    cwd: backendDir,
    env: { ...process.env, DATABASE_URL: process.env.E2E_PG_URL, E2E_PG_SCHEMA: db.schema },
    stdio: 'inherit',
  });
}
