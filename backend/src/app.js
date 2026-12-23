'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const express = require('express');
const {
  normalizeEmail,
  isValidEmail,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
} = require('./auth');

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value) {
  if (!ISO_DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function parseTaskId(raw) {
  if (!/^\d+$/.test(String(raw))) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function serializeTask(row) {
  const dueDate = row.due_date instanceof Date
    ? row.due_date.toISOString().slice(0, 10)
    : row.due_date || null;
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: Number(row.id),
    title: row.title,
    description: row.description || '',
    due_date: dueDate,
    done: Boolean(row.done),
    overdue: !row.done && Boolean(dueDate) && dueDate < today,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function logJson(level, payload) {
  if (process.env.NODE_ENV === 'test') return;
  const line = JSON.stringify({ level, timestamp: new Date().toISOString(), ...payload });
  if (level === 'error') console.error(line);
  else console.log(line);
}

function createApp({ config, db }) {
  const app = express();
  const startedAt = Date.now();
  const metrics = {
    totalRequests: 0,
    errorResponses: 0,
    totalDurationMs: 0,
  };

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use((req, res, next) => {
    const requestId = req.get('x-request-id') || crypto.randomUUID();
    const start = Date.now();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    res.on('finish', () => {
      const durationMs = Date.now() - start;
      metrics.totalRequests += 1;
      metrics.totalDurationMs += durationMs;
      if (res.statusCode >= 400) metrics.errorResponses += 1;
      logJson('info', {
        event: 'http_request',
        requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs,
      });
    });
    next();
  });

  function requireAuth(req, res, next) {
    const header = req.get('authorization') || '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) {
      return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
    }
    const payload = verifyToken(match[1], config.jwtSecret);
    if (!payload) {
      return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    }
    req.user = { id: Number(payload.sub), email: payload.email };
    return next();
  }

  app.get('/health', async (_req, res) => {
    const uptimeSeconds = Math.floor((Date.now() - startedAt) / 1000);
    try {
      const dbStatus = await db.healthCheck();
      return res.status(200).json({
        status: 'ok',
        db: 'connected',
        dbLatencyMs: dbStatus.latencyMs,
        version: config.appVersion,
        uptimeSeconds,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      logJson('error', { event: 'health_check_failed', code: err.code || 'UNKNOWN', message: err.message });
      return res.status(503).json({
        status: 'degraded',
        db: 'disconnected',
        version: config.appVersion,
        uptimeSeconds,
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.get('/api/metrics', (_req, res) => {
    const mem = process.memoryUsage();
    const avgLatencyMs = metrics.totalRequests > 0
      ? Number((metrics.totalDurationMs / metrics.totalRequests).toFixed(2))
      : 0;
    return res.status(200).json({
      version: config.appVersion,
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      totalRequests: metrics.totalRequests,
      errorResponses: metrics.errorResponses,
      avgLatencyMs,
      memoryRssMB: Number((mem.rss / (1024 * 1024)).toFixed(2)),
      heapUsedMB: Number((mem.heapUsed / (1024 * 1024)).toFixed(2)),
      dbPool: typeof db.poolStats === 'function' ? db.poolStats() : null,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/auth/register', async (req, res, next) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password || '');

      if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Địa chỉ email không hợp lệ.' });
      }
      if (password.length < 8 || password.length > 128) {
        return res.status(400).json({ error: 'Mật khẩu phải từ 8 đến 128 ký tự.' });
      }

      const passwordHash = hashPassword(password);
      const result = await db.query(
        'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at',
        [email, passwordHash]
      );
      const user = result.rows[0];
      const token = signToken(
        { sub: Number(user.id), email: user.email },
        config.jwtSecret,
        config.tokenTtlSeconds
      );
      return res.status(201).json({
        token,
        user: { id: Number(user.id), email: user.email, created_at: user.created_at },
      });
    } catch (err) {
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Email này đã được đăng ký.' });
      }
      return next(err);
    }
  });

  app.post('/api/auth/login', async (req, res, next) => {
    try {
      const email = normalizeEmail(req.body?.email);
      const password = String(req.body?.password || '');

      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Vui lòng nhập email và mật khẩu.' });
      }

      const result = await db.query(
        'SELECT id, email, password_hash, created_at FROM users WHERE email = $1',
        [email]
      );
      const user = result.rows[0];
      if (!user || !verifyPassword(password, user.password_hash)) {
        return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng.' });
      }

      const token = signToken(
        { sub: Number(user.id), email: user.email },
        config.jwtSecret,
        config.tokenTtlSeconds
      );
      return res.status(200).json({
        token,
        user: { id: Number(user.id), email: user.email, created_at: user.created_at },
      });
    } catch (err) {
      return next(err);
    }
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.status(200).json({ user: req.user });
  });

  app.get('/api/tasks', requireAuth, async (req, res, next) => {
    try {
      const status = String(req.query.status || 'all').toLowerCase();
      const search = String(req.query.q || '').trim().toLowerCase();
      if (!['all', 'pending', 'done', 'overdue'].includes(status)) {
        return res.status(400).json({ error: 'Bộ lọc trạng thái không hợp lệ.' });
      }

      const result = await db.query(
        `SELECT id, user_id, title, description, due_date, done, created_at, updated_at
         FROM tasks
         WHERE user_id = $1
         ORDER BY done ASC, due_date ASC NULLS LAST, id DESC`,
        [req.user.id]
      );

      const allTasks = result.rows.map(serializeTask);
      const stats = {
        total: allTasks.length,
        pending: allTasks.filter((t) => !t.done).length,
        done: allTasks.filter((t) => t.done).length,
        overdue: allTasks.filter((t) => t.overdue).length,
      };

      const tasks = allTasks.filter((t) => {
        if (status === 'pending' && t.done) return false;
        if (status === 'done' && !t.done) return false;
        if (status === 'overdue' && !t.overdue) return false;
        if (search) {
          const hay = `${t.title} ${t.description}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

      return res.status(200).json({ tasks, stats });
    } catch (err) {
      return next(err);
    }
  });

  app.post('/api/tasks', requireAuth, async (req, res, next) => {
    try {
      const title = String(req.body?.title || '').trim();
      const description = String(req.body?.description || '').trim();
      const rawDueDate = req.body?.due_date;
      const dueDate = rawDueDate === undefined || rawDueDate === null || rawDueDate === ''
        ? null
        : String(rawDueDate).trim();

      if (!title) {
        return res.status(400).json({ error: 'Tên công việc không được để trống.' });
      }
      if (title.length > 200) {
        return res.status(400).json({ error: 'Tên công việc tối đa 200 ký tự.' });
      }
      if (description.length > 2000) {
        return res.status(400).json({ error: 'Mô tả tối đa 2000 ký tự.' });
      }
      if (dueDate !== null && !isValidIsoDate(dueDate)) {
        return res.status(400).json({ error: 'Hạn chót phải có định dạng YYYY-MM-DD hợp lệ.' });
      }

      const result = await db.query(
        `INSERT INTO tasks (user_id, title, description, due_date, done)
         VALUES ($1, $2, $3, $4, false)
         RETURNING id, user_id, title, description, due_date, done, created_at, updated_at`,
        [req.user.id, title, description, dueDate]
      );
      return res.status(201).json({ task: serializeTask(result.rows[0]) });
    } catch (err) {
      if (err.code === '23514' || err.code === '22P02') {
        return res.status(400).json({ error: 'Dữ liệu công việc không hợp lệ.' });
      }
      return next(err);
    }
  });

  app.patch('/api/tasks/:id', requireAuth, async (req, res, next) => {
    try {
      const taskId = parseTaskId(req.params.id);
      if (!taskId) {
        return res.status(400).json({ error: 'ID công việc không hợp lệ.' });
      }

      const updates = [];
      const params = [taskId, req.user.id];

      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'title')) {
        const title = String(req.body.title || '').trim();
        if (!title || title.length > 200) {
          return res.status(400).json({ error: 'Tên công việc phải từ 1 đến 200 ký tự.' });
        }
        params.push(title);
        updates.push(`title = $${params.length}`);
      }

      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'description')) {
        const description = String(req.body.description ?? '').trim();
        if (description.length > 2000) {
          return res.status(400).json({ error: 'Mô tả tối đa 2000 ký tự.' });
        }
        params.push(description);
        updates.push(`description = $${params.length}`);
      }

      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'due_date')) {
        const raw = req.body.due_date;
        const dueDate = raw === null || raw === '' ? null : String(raw).trim();
        if (dueDate !== null && !isValidIsoDate(dueDate)) {
          return res.status(400).json({ error: 'Hạn chót phải có định dạng YYYY-MM-DD hợp lệ.' });
        }
        params.push(dueDate);
        updates.push(`due_date = $${params.length}`);
      }

      if (Object.prototype.hasOwnProperty.call(req.body || {}, 'done')) {
        if (typeof req.body.done !== 'boolean') {
          return res.status(400).json({ error: 'Trạng thái done phải là true hoặc false.' });
        }
        params.push(req.body.done);
        updates.push(`done = $${params.length}`);
      }

      if (updates.length === 0) {
        return res.status(400).json({ error: 'Không có trường nào để cập nhật.' });
      }

      updates.push('updated_at = NOW()');
      const result = await db.query(
        `UPDATE tasks
         SET ${updates.join(', ')}
         WHERE id = $1 AND user_id = $2
         RETURNING id, user_id, title, description, due_date, done, created_at, updated_at`,
        params
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Không tìm thấy công việc.' });
      }
      return res.status(200).json({ task: serializeTask(result.rows[0]) });
    } catch (err) {
      if (err.code === '23514' || err.code === '22P02') {
        return res.status(400).json({ error: 'Dữ liệu cập nhật không hợp lệ.' });
      }
      return next(err);
    }
  });

  app.delete('/api/tasks/:id', requireAuth, async (req, res, next) => {
    try {
      const taskId = parseTaskId(req.params.id);
      if (!taskId) {
        return res.status(400).json({ error: 'ID công việc không hợp lệ.' });
      }
      const result = await db.query(
        'DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING id',
        [taskId, req.user.id]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Không tìm thấy công việc.' });
      }
      return res.status(200).json({ deletedId: Number(result.rows[0].id) });
    } catch (err) {
      return next(err);
    }
  });

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint không tồn tại.' });
  });

  // Static frontend assets
  app.use(express.static(config.frontendDir, { index: 'index.html' }));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(config.frontendDir, 'index.html'));
  });

  // Central error handler: never leak stack traces or DB secrets to clients.
  app.use((err, req, res, _next) => {
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Dữ liệu JSON không hợp lệ.' });
    }
    logJson('error', {
      event: 'unhandled_error',
      requestId: req.requestId,
      code: err?.code || 'UNKNOWN',
      message: err?.message || 'Unexpected error',
    });
    return res.status(500).json({ error: 'Lỗi hệ thống. Vui lòng thử lại sau.' });
  });

  return app;
}

module.exports = { createApp };
