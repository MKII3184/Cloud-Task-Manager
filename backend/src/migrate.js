'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const { loadEnvFile, buildSslConfig } = require('./config');

async function migrate() {
  loadEnvFile();
  const ssl = buildSslConfig(process.env);
  const connection = process.env.MIGRATION_DATABASE_URL
    ? { connectionString: process.env.MIGRATION_DATABASE_URL, ssl }
    : {
        host: process.env.DB_HOST || '127.0.0.1',
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME || 'studydb',
        user: process.env.MIGRATION_DB_USER || process.env.DB_USER || 'postgres',
        password: process.env.MIGRATION_DB_PASSWORD || process.env.DB_PASSWORD || '',
        ssl,
      };

  const schemaPath = path.resolve(__dirname, '..', '..', 'db', '01-schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const client = new Client(connection);
  await client.connect();
  try {
    await client.query(sql);
    console.log('Migration completed: db/01-schema.sql applied.');
  } finally {
    await client.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.code || err.message);
  process.exit(1);
});
