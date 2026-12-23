'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
const { hashPassword, verifyPassword, signToken, verifyToken } = require('../src/auth');

function createFakeDb() {
  const users = [];
  const tasks = [];
  let nextUserId = 1;
  let nextTaskId = 1;
  let healthy = true;

  return {
    setHealthy(v) { healthy = v; },
    healthCheck: async () => {
      if (!healthy) throw new Error('Connection refused');
      return { latencyMs: 1 };
    },
    poolStats: () => ({ totalCount: 1, idleCount: 1, waitingCount: 0 }),
    query: async (sql, params = []) => {
      const s = sql.replace(/\s+/g, ' ').trim();

      if (s.startsWith('INSERT INTO users')) {
        const [email, password_hash] = params;
        if (users.some((u) => u.email === email)) {
          const err = new Error('duplicate key');
          err.code = '23505';
          throw err;
        }
        const user = { id: nextUserId++, email, password_hash, created_at: new Date().toISOString() };
        users.push(user);
        return { rows: [user] };
      }

      if (s.startsWith('SELECT id, email, password_hash')) {
        const user = users.find((u) => u.email === params[0]);
        return { rows: user ? [user] : [] };
      }

      if (s.startsWith('SELECT id, user_id, title')) {
        const rows = tasks
          .filter((t) => t.user_id === params[0])
          .sort((a, b) => Number(a.done) - Number(b.done) || b.id - a.id);
        return { rows };
      }

      if (s.startsWith('INSERT INTO tasks')) {
        const [user_id, title, description, due_date] = params;
        if (!title.trim()) {
          const err = new Error('check violation');
          err.code = '23514';
          throw err;
        }
        const now = new Date().toISOString();
        const task = {
          id: nextTaskId++,
          user_id,
          title,
          description,
          due_date,
          done: false,
          created_at: now,
          updated_at: now,
        };
        tasks.push(task);
        return { rows: [task] };
      }

      if (s.startsWith('UPDATE tasks SET')) {
        const taskId = params[0];
        const userId = params[1];
        const task = tasks.find((t) => t.id === taskId && t.user_id === userId);
        if (!task) return { rows: [] };
        const setPart = s.slice('UPDATE tasks SET '.length, s.indexOf(' WHERE '));
        for (const clause of setPart.split(',').map((c) => c.trim())) {
          const m = /^(\w+)\s*=\s*\$(\d+)$/.exec(clause);
          if (m) task[m[1]] = params[Number(m[2]) - 1];
        }
        task.updated_at = new Date().toISOString();
        return { rows: [task] };
      }

      if (s.startsWith('DELETE FROM tasks')) {
        const idx = tasks.findIndex((t) => t.id === params[0] && t.user_id === params[1]);
        if (idx === -1) return { rows: [] };
        const [removed] = tasks.splice(idx, 1);
        return { rows: [{ id: removed.id }] };
      }

      throw new Error(`Unhandled fake query: ${s}`);
    },
    end: async () => {},
  };
}

async function startTestServer() {
  process.env.NODE_ENV = 'test';
  const db = createFakeDb();
  const app = createApp({
    config: {
      nodeEnv: 'test',
      port: 0,
      appVersion: 'v1.0-test',
      jwtSecret: 'test-secret-value-at-least-32-characters-long',
      tokenTtlSeconds: 3600,
      frontendDir: require('node:path').resolve(__dirname, '..', '..', 'frontend'),
    },
    db,
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return { server, db, baseUrl: `http://127.0.0.1:${port}` };
}

test('auth helpers hash, verify, sign, and reject tampered tokens', () => {
  const hash = hashPassword('SecretPass123');
  assert.equal(verifyPassword('SecretPass123', hash), true);
  assert.equal(verifyPassword('WrongPass123', hash), false);

  const secret = 'test-secret-value-at-least-32-characters-long';
  const token = signToken({ sub: 7, email: 'an@example.test' }, secret, 60);
  const payload = verifyToken(token, secret);
  assert.equal(payload.sub, 7);
  assert.equal(verifyToken(`${token}x`, secret), null);
  assert.equal(verifyToken(token, 'other-secret-value-at-least-32-characters'), null);
});

test('full HTTP flow: health, auth, CRUD, filters, isolation, validation (T1-T7)', async () => {
  const { server, db, baseUrl } = await startTestServer();
  try {
    // T1: public web UI loads
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(await htmlRes.text(), /Cloud Task Manager/);

    // T5: /health OK & degraded
    const healthOk = await fetch(`${baseUrl}/health`);
    assert.equal(healthOk.status, 200);
    assert.equal((await healthOk.json()).db, 'connected');

    db.setHealthy(false);
    const healthDown = await fetch(`${baseUrl}/health`);
    assert.equal(healthDown.status, 503);
    db.setHealthy(true);

    // Unauthorized access blocked
    assert.equal((await fetch(`${baseUrl}/api/tasks`)).status, 401);

    // T2: register + duplicate + login
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'An@Example.test', password: 'Password123' }),
    });
    assert.equal(regA.status, 201);
    const { token: tokenA } = await regA.json();

    const dupReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'an@example.test', password: 'Password123' }),
    });
    assert.equal(dupReg.status, 409);

    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'an@example.test', password: 'wrong' }),
    });
    assert.equal(badLogin.status, 401);

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'binh@example.test', password: 'Password123' }),
    });
    const { token: tokenB } = await regB.json();

    // T6: invalid input rejected gracefully
    const blankTask = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: '   ' }),
    });
    assert.equal(blankTask.status, 400);

    const badDate = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Task loi ngay', due_date: '2026-02-31' }),
    });
    assert.equal(badDate.status, 400);

    // T3: create, list, filter, update, isolate across users, delete
    const c1 = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Task qua han', description: 'Mo ta 1', due_date: '2020-01-01' }),
    });
    assert.equal(c1.status, 201);
    const task1 = (await c1.json()).task;
    assert.equal(task1.overdue, true);

    const c2 = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Task da xong', due_date: '2099-12-31' }),
    });
    const task2 = (await c2.json()).task;

    // Update task2 -> done
    const patchRes = await fetch(`${baseUrl}/api/tasks/${task2.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ done: true, title: 'Task da hoan thanh' }),
    });
    assert.equal(patchRes.status, 200);
    assert.equal((await patchRes.json()).task.done, true);

    // Filter checks
    const overdueRes = await fetch(`${baseUrl}/api/tasks?status=overdue`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const overdueJson = await overdueRes.json();
    assert.equal(overdueJson.tasks.length, 1);
    assert.equal(overdueJson.stats.total, 2);
    assert.equal(overdueJson.stats.done, 1);
    assert.equal(overdueJson.stats.pending, 1);
    assert.equal(overdueJson.stats.overdue, 1);

    // Cross-user isolation: user B cannot see, update, or delete user A's task
    const bList = await (await fetch(`${baseUrl}/api/tasks`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })).json();
    assert.equal(bList.tasks.length, 0);

    const bPatch = await fetch(`${baseUrl}/api/tasks/${task1.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ done: true }),
    });
    assert.equal(bPatch.status, 404);

    const bDel = await fetch(`${baseUrl}/api/tasks/${task1.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert.equal(bDel.status, 404);

    // User A deletes task1
    const delA = await fetch(`${baseUrl}/api/tasks/${task1.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(delA.status, 200);

    // Observability metrics endpoint works
    const metricsRes = await fetch(`${baseUrl}/api/metrics`);
    assert.equal(metricsRes.status, 200);
    const metricsJson = await metricsRes.json();
    assert.ok(metricsJson.totalRequests >= 10);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
