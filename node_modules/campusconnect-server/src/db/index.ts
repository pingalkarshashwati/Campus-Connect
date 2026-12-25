import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import type { PGlite } from '@electric-sql/pglite';
import { config } from '../config.js';

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
}

let pgPool: pg.Pool | null = null;
let pgliteInstance: PGlite | null = null;
let pgliteInitPromise: Promise<PGlite> | null = null;
let activeDriver: 'postgres' | 'pglite' = config.dbDriver;

// Simple mutex so concurrent requests using embedded PGlite serialize transactions cleanly
let txQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = txQueue.then(fn, fn);
  txQueue = next.catch(() => {});
  return next;
}

export function getActiveDriver(): 'postgres' | 'pglite' {
  return activeDriver;
}

export async function initDatabase(options?: {
  driver?: 'postgres' | 'pglite';
  pglitePath?: string;
}): Promise<void> {
  const driver = options?.driver || config.dbDriver;
  activeDriver = driver;

  if (driver === 'postgres') {
    if (!pgPool) {
      pgPool = new pg.Pool({
        connectionString: config.databaseUrl,
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000,
      });
    }
    // Verify connection
    const client = await pgPool.connect();
    try {
      await client.query('SELECT 1');
    } finally {
      client.release();
    }
    return;
  }

  // Embedded PostgreSQL (PGlite WASM)
  if (!pgliteInstance) {
    if (!pgliteInitPromise) {
      pgliteInitPromise = (async () => {
        const { PGlite: PGliteCtor } = await import('@electric-sql/pglite');
        const dataDir = options?.pglitePath ?? config.pgliteDataDir;
        if (dataDir !== 'memory://') {
          fs.mkdirSync(path.dirname(dataDir), { recursive: true });
          fs.mkdirSync(dataDir, { recursive: true });
        }
        const instance = new PGliteCtor(dataDir);
        await instance.waitReady;
        pgliteInstance = instance;
        return instance;
      })();
    }
    await pgliteInitPromise;
  }
}

export async function query<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  if (activeDriver === 'postgres') {
    if (!pgPool) {
      await initDatabase({ driver: 'postgres' });
    }
    const result = await pgPool!.query(text, params);
    return {
      rows: result.rows as T[],
      rowCount: result.rowCount ?? result.rows.length,
    };
  }

  return enqueue(async () => {
    if (!pgliteInstance) {
      await initDatabase({ driver: 'pglite' });
    }
    const result = await pgliteInstance!.query(text, params);
    return {
      rows: result.rows as T[],
      rowCount: result.affectedRows ?? result.rows.length,
    };
  });
}

export async function exec(sql: string): Promise<void> {
  if (activeDriver === 'postgres') {
    if (!pgPool) {
      await initDatabase({ driver: 'postgres' });
    }
    await pgPool!.query(sql);
    return;
  }

  return enqueue(async () => {
    if (!pgliteInstance) {
      await initDatabase({ driver: 'pglite' });
    }
    await pgliteInstance!.exec(sql);
  });
}

export async function withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  if (activeDriver === 'postgres') {
    if (!pgPool) {
      await initDatabase({ driver: 'postgres' });
    }
    const pgClient = await pgPool!.connect();
    const wrapped: DbClient = {
      async query<R = Record<string, unknown>>(text: string, params: unknown[] = []) {
        const res = await pgClient.query(text, params);
        return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
      },
      async exec(sql: string) {
        await pgClient.query(sql);
      },
    };
    try {
      await pgClient.query('BEGIN');
      const result = await fn(wrapped);
      await pgClient.query('COMMIT');
      return result;
    } catch (err) {
      await pgClient.query('ROLLBACK');
      throw err;
    } finally {
      pgClient.release();
    }
  }

  return enqueue(async () => {
    if (!pgliteInstance) {
      await initDatabase({ driver: 'pglite' });
    }
    const instance = pgliteInstance!;
    const wrapped: DbClient = {
      async query<R = Record<string, unknown>>(text: string, params: unknown[] = []) {
        const res = await instance.query(text, params);
        return { rows: res.rows as R[], rowCount: res.affectedRows ?? res.rows.length };
      },
      async exec(sql: string) {
        await instance.exec(sql);
      },
    };
    await instance.exec('BEGIN');
    try {
      const result = await fn(wrapped);
      await instance.exec('COMMIT');
      return result;
    } catch (err) {
      await instance.exec('ROLLBACK');
      throw err;
    }
  });
}

export async function closeDatabase(): Promise<void> {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (pgliteInstance) {
    await pgliteInstance.close();
    pgliteInstance = null;
    pgliteInitPromise = null;
  }
}

export async function healthCheck(): Promise<{ ok: boolean; driver: string; latencyMs: number }> {
  const start = Date.now();
  try {
    await query('SELECT 1 AS ok');
    return { ok: true, driver: activeDriver, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, driver: activeDriver, latencyMs: Date.now() - start };
  }
}
