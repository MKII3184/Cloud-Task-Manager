'use strict';

const { Client } = require('pg');
const { loadEnvFile, buildSslConfig } = require('./config');
const { hashPassword } = require('./auth');

async function seed() {
  loadEnvFile();
  const demoPassword = process.env.DEMO_USER_PASSWORD;
  if (!demoPassword || demoPassword.length < 8) {
    throw new Error('Set DEMO_USER_PASSWORD (>= 8 chars) in environment before running seed.');
  }

  const ssl = buildSslConfig(process.env);
  const connection = process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL, ssl }
    : {
        host: process.env.DB_HOST || '127.0.0.1',
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME || 'studydb',
        user: process.env.DB_USER || 'app_user',
        password: process.env.DB_PASSWORD || '',
        ssl,
      };

  const client = new Client(connection);
  await client.connect();
  try {
    await client.query('BEGIN');
    const demoEmail = 'demo@example.test';
    const hash = hashPassword(demoPassword);
    await client.query(
      `INSERT INTO users (email, password_hash)
       VALUES ($1, $2)
       ON CONFLICT (email) DO NOTHING`,
      [demoEmail, hash]
    );

    const userRes = await client.query('SELECT id FROM users WHERE email = $1', [demoEmail]);
    const userId = userRes.rows[0].id;

    const existing = await client.query('SELECT count(*)::int AS cnt FROM tasks WHERE user_id = $1', [userId]);
    if (existing.rows[0].cnt === 0) {
      const sampleTasks = [
        ['Hoc cloud database PostgreSQL 17', 'Hoàn thành Lab A, Lab B, Lab C và giải thích volume/backup.', '2026-12-30', false],
        ['Dong goi ung dung bang Docker', 'Viết Dockerfile multi-stage, .dockerignore và kiểm tra /health.', '2026-12-28', true],
        ['Kiem thu ket noi TLS len cloud', 'Cấu hình sslmode=verify-full với CA chính thức của nhà cung cấp.', '2026-12-20', false],
        ['Chuan bi slide va video demo 5-7 phut', 'Quay lại luồng đăng nhập, CRUD, restart giữ dữ liệu và xem log.', '2027-01-05', false],
        ['Lap bang uoc tinh chi phi va cleanup', 'Ghi rõ giả định compute, storage, backup và lệnh xóa resource group.', '2026-12-18', true],
      ];
      for (const [title, description, dueDate, done] of sampleTasks) {
        await client.query(
          `INSERT INTO tasks (user_id, title, description, due_date, done)
           VALUES ($1, $2, $3, $4, $5)`,
          [userId, title, description, dueDate, done]
        );
      }
      console.log(`Seeded ${sampleTasks.length} sample tasks for ${demoEmail}.`);
    } else {
      console.log(`Demo user ${demoEmail} already has ${existing.rows[0].cnt} tasks; skipping.`);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
