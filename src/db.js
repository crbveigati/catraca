import pg from 'pg';
import { readFile } from 'node:fs/promises';

export function createPool(connectionString) {
  return new pg.Pool({ connectionString, max: 20 });
}

export async function tx(pool, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* conexão já perdida */ }
    throw err;
  } finally {
    client.release();
  }
}

export async function waitForDb(pool, attempts = 60) {
  for (let i = 1; ; i++) {
    try { await pool.query('SELECT 1'); return; } catch (err) {
      if (i >= attempts) throw err;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

// Migração idempotente (CREATE ... IF NOT EXISTS) sob advisory lock, para subidas repetidas.
export async function migrate(pool) {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(7007)');
    await client.query(sql);
  } finally {
    await client.query('SELECT pg_advisory_unlock(7007)').catch(() => {});
    client.release();
  }
}
