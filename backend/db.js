import dotenv from 'dotenv';
dotenv.config();
import pkg from 'pg';
const { Pool } = pkg;

const poolOptions = {
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 3,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000
};

const SLOW_QUERY_THRESHOLD_MS = 1_000;

function describeQuery(queryConfig) {
  const text = typeof queryConfig === 'string' ? queryConfig : queryConfig?.text;
  return String(text || 'unknown query').replace(/\s+/g, ' ').trim().slice(0, 300);
}

let poolState = 'disconnected';
let lastPoolError = null;
let lastConnectedAt = null;
let lastDisconnectedAt = null;

function createDatabasePool() {
  const nextPool = new Pool(poolOptions);
  const originalQuery = nextPool.query.bind(nextPool);
  nextPool.query = async (...args) => {
    const startedAt = Date.now();
    const queryDescription = describeQuery(args[0]);
    try {
      return await originalQuery(...args);
    } catch (error) {
      console.error('[DB] Neon query failed', JSON.stringify({
        duration_ms: Date.now() - startedAt,
        query: queryDescription,
        error: error instanceof Error ? error.message : String(error)
      }));
      throw error;
    } finally {
      const durationMs = Date.now() - startedAt;
      if (durationMs >= SLOW_QUERY_THRESHOLD_MS) {
        console.warn('[DB] Neon slow query', JSON.stringify({
          duration_ms: durationMs,
          query: queryDescription,
          pool: {
            total: nextPool.totalCount,
            idle: nextPool.idleCount,
            waiting: nextPool.waitingCount
          }
        }));
      }
    }
  };
  nextPool.on('connect', () => {
    poolState = 'connected';
    lastConnectedAt = new Date().toISOString();
    console.info('[DB] Neon connection established');
  });
  nextPool.on('remove', () => {
    if (poolState === 'connected' && nextPool.idleCount === 0 && nextPool.totalCount === 0) {
      poolState = 'disconnected';
    }
  });
  nextPool.on('error', (error) => {
    lastPoolError = error instanceof Error ? error.message : String(error);
    console.error('[DB] Neon pool error:', lastPoolError);
  });
  return nextPool;
}

export let pool = createDatabasePool();

export async function checkDatabaseConnection(source = 'healthcheck') {
  const checkedAt = new Date().toISOString();
  try {
    await pool.query('SELECT 1');
    poolState = 'connected';
    lastConnectedAt = new Date().toISOString();
    lastPoolError = null;
    console.info(`[DB] Neon connection check passed (${source})`);
    return { connected: true, checked_at: checkedAt };
  } catch (error) {
    poolState = 'error';
    lastPoolError = error instanceof Error ? error.message : String(error);
    console.error(`[DB] Neon connection check failed (${source}):`, lastPoolError);
    return { connected: false, checked_at: checkedAt, error: lastPoolError };
  }
}

export async function connectDatabase() {
  if (poolState === 'connected') return checkDatabaseConnection('management-connect');
  pool = createDatabasePool();
  const result = await checkDatabaseConnection('management-connect');
  if (!result.connected) await pool.end().catch(() => {});
  return result;
}

export async function disconnectDatabase() {
  const currentPool = pool;
  poolState = 'disconnecting';
  console.warn('[DB] Neon pool disconnect requested from management');
  try {
    await currentPool.end();
    poolState = 'disconnected';
    lastDisconnectedAt = new Date().toISOString();
    console.warn('[DB] Neon pool disconnected from management');
    return { connected: false, disconnected_at: lastDisconnectedAt };
  } catch (error) {
    poolState = 'error';
    lastPoolError = error instanceof Error ? error.message : String(error);
    console.error('[DB] Neon pool disconnect failed:', lastPoolError);
    throw error;
  }
}

export function getDatabaseStatus() {
  return {
    provider: 'Neon PostgreSQL',
    state: poolState,
    connected: poolState === 'connected',
    total_connections: pool?.totalCount ?? 0,
    idle_connections: pool?.idleCount ?? 0,
    waiting_requests: pool?.waitingCount ?? 0,
    last_connected_at: lastConnectedAt,
    last_disconnected_at: lastDisconnectedAt,
    last_error: lastPoolError
  };
}
