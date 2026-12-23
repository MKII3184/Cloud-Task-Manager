'use strict';

const { Pool } = require('pg');

function createDb(dbConfig) {
  const pool = new Pool(dbConfig);

  // Prevent unhandled errors from crashing the process on idle client disconnects.
  pool.on('error', (err) => {
    console.error(JSON.stringify({
      level: 'error',
      event: 'pg_idle_client_error',
      code: err.code || 'UNKNOWN',
      message: err.message,
      timestamp: new Date().toISOString(),
    }));
  });

  return {
    query: (text, params) => pool.query(text, params),
    healthCheck: async () => {
      const start = Date.now();
      await pool.query('SELECT 1 AS ok');
      return { latencyMs: Date.now() - start };
    },
    poolStats: () => ({
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
    }),
    end: () => pool.end(),
  };
}

module.exports = { createDb };
