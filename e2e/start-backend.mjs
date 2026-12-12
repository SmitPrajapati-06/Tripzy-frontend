/**
 * Starts an isolated backend for end-to-end tests:
 *  - a brand-new throwaway SQLite database in e2e/.tmp, or (E2E_PG_URL +
 *    E2E_PG_SCHEMA) a throwaway PostgreSQL schema that global-teardown drops
 *    (see e2e/db.mjs; never the public schema),
 *  - schema created by the real Alembic migrations,
 *  - MAIL_BACKEND=file so tests can read the emailed links from the outbox.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { backendDir, dbSchema, e2eDatabase, python, tmpDir } from './db.mjs';

const database = e2eDatabase();
const port = process.env.E2E_API_PORT || '8001';
const frontendPort = process.env.E2E_WEB_PORT || '5174';

rmSync(tmpDir, { recursive: true, force: true });
mkdirSync(join(tmpDir, 'mail'), { recursive: true });

if (!python) throw new Error('Backend virtualenv not found. See README: create backend/.venv first.');

const env = {
  ...process.env,
  ENVIRONMENT: 'development',
  DATABASE_URL: database.url,
  JWT_SECRET_KEY: 'e2e-only-secret-key-not-used-anywhere-else-0123456789',
  MAIL_BACKEND: 'file',
  MAIL_OUTBOX_DIR: join(tmpDir, 'mail'),
  FRONTEND_URL: `http://localhost:${frontendPort}`,
  CORS_ORIGINS: `http://localhost:${frontendPort}`,
  RATE_LIMIT_ENABLED: 'false',
  LOG_LEVEL: 'WARNING',
};

dbSchema('create-schema');
console.log(`[e2e] database: ${database.kind}${database.schema ? ` (schema ${database.schema})` : ''}`);
const migrate = spawnSync(python, ['-m', 'alembic', 'upgrade', 'head'], { cwd: backendDir, env, stdio: 'inherit' });
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

const server = spawn(python, ['-m', 'uvicorn', 'app.main:app', '--port', port, '--host', '127.0.0.1'], {
  cwd: backendDir,
  env,
  stdio: 'inherit',
});
const stop = () => server.kill();
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
process.on('exit', stop);
server.on('exit', (code) => process.exit(code ?? 0));
