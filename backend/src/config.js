'use strict';

const fs = require('node:fs');
const path = require('node:path');

function loadEnvFile(envPath = path.resolve(__dirname, '..', '..', '.env')) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function buildSslConfig(env) {
  const mode = (env.DB_SSL_MODE || (env.DB_SSL === 'true' ? 'require' : 'disable')).toLowerCase();
  if (mode === 'disable' || mode === 'false' || mode === '0') {
    return false;
  }
  const ssl = { rejectUnauthorized: mode !== 'no-verify' };
  if (env.DB_SSL_CA_PATH) {
    ssl.ca = fs.readFileSync(env.DB_SSL_CA_PATH, 'utf8');
  }
  return ssl;
}

function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const port = Number(env.PORT || 8080);
  const jwtSecret = env.JWT_SECRET || (nodeEnv === 'production' ? '' : 'dev-only-change-me-in-production-32chars');

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT value: ${env.PORT}`);
  }
  if (!jwtSecret || jwtSecret.length < 24) {
    throw new Error('JWT_SECRET must be set and at least 24 characters long');
  }

  const dbPoolMax = Number(env.DB_POOL_MAX || 10);
  const dbTimeoutMs = Number(env.DB_TIMEOUT_MS || 5000);
  const ssl = buildSslConfig(env);

  const dbConfig = env.DATABASE_URL
    ? {
        connectionString: env.DATABASE_URL,
        ssl,
        max: dbPoolMax,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: dbTimeoutMs,
        statement_timeout: dbTimeoutMs,
      }
    : {
        host: env.DB_HOST || '127.0.0.1',
        port: Number(env.DB_PORT || 5432),
        database: env.DB_NAME || 'studydb',
        user: env.DB_USER || 'app_user',
        password: env.DB_PASSWORD || '',
        ssl,
        max: dbPoolMax,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: dbTimeoutMs,
        statement_timeout: dbTimeoutMs,
      };

  return {
    nodeEnv,
    port,
    appVersion: env.APP_VERSION || 'v1.0',
    jwtSecret,
    tokenTtlSeconds: Number(env.TOKEN_TTL_SECONDS || 86400),
    frontendDir: path.resolve(__dirname, '..', '..', 'frontend'),
    dbConfig,
  };
}

module.exports = { loadEnvFile, loadConfig, buildSslConfig };
