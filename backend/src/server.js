'use strict';

const { loadEnvFile, loadConfig } = require('./config');
const { createDb } = require('./db');
const { createApp } = require('./app');

loadEnvFile();
const config = loadConfig();
const db = createDb(config.dbConfig);
const app = createApp({ config, db });

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(JSON.stringify({
    level: 'info',
    event: 'server_started',
    port: config.port,
    nodeEnv: config.nodeEnv,
    version: config.appVersion,
    dbHost: config.dbConfig.connectionString ? '[via DATABASE_URL]' : config.dbConfig.host,
    timestamp: new Date().toISOString(),
  }));
});

function shutdown(signal) {
  console.log(JSON.stringify({
    level: 'info',
    event: 'shutdown_initiated',
    signal,
    timestamp: new Date().toISOString(),
  }));
  server.close(async () => {
    try {
      await db.end();
    } finally {
      process.exit(0);
    }
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
