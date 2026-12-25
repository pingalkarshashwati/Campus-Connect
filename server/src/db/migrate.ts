import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec, query, initDatabase, closeDatabase, getActiveDriver } from './index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, 'migrations');

export async function runMigrations(): Promise<string[]> {
  await exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      filename TEXT NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const existingRes = await query<{ filename: string }>('SELECT filename FROM schema_migrations');
  const applied = new Set(existingRes.rows.map((r) => r.filename));
  const newlyApplied: string[] = [];

  for (const filename of files) {
    if (applied.has(filename)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, filename), 'utf8');
    await exec(sql);
    await query('INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO NOTHING', [
      filename,
    ]);
    newlyApplied.push(filename);
  }

  return newlyApplied;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  (async () => {
    try {
      await initDatabase();
      const applied = await runMigrations();
      console.log(
        `[migrate] Driver=${getActiveDriver()} | Applied ${applied.length} migration(s):`,
        applied.length ? applied.join(', ') : 'already up to date'
      );
      await closeDatabase();
    } catch (err) {
      console.error('[migrate] Failed to run migrations:', err);
      process.exit(1);
    }
  })();
}
