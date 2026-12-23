-- Cloud-Database.pdf Lab A, B & Bonus Challenge SQL Exercises
-- Run inside psql: docker exec -it cdb-study psql -U postgres -d studydb -f /path/to/04-lab-exercises.sql

-- 1. CRUD verification
SELECT u.email, t.id, t.title, t.due_date, t.done
FROM users AS u
JOIN tasks AS t ON t.user_id = u.id
ORDER BY t.id;

UPDATE tasks
SET done = true, updated_at = NOW()
WHERE user_id = (SELECT id FROM users WHERE email = 'an@example.test')
  AND title = 'Hoc cloud database'
RETURNING id, title, done;

INSERT INTO tasks (user_id, title)
SELECT id, 'Task tam de xoa'
FROM users WHERE email = 'an@example.test';

DELETE FROM tasks
WHERE user_id = (SELECT id FROM users WHERE email = 'an@example.test')
  AND title = 'Task tam de xoa'
RETURNING id, title;

-- 2. Constraint checks (run one by one interactively to observe expected errors)
-- Expected error 23505 (UNIQUE violation):
-- INSERT INTO users (email, password_hash) VALUES ('an@example.test', 'x');
-- Expected error 23514 (CHECK violation - whitespace-only title):
-- INSERT INTO tasks (user_id, title) SELECT id, '   ' FROM users WHERE email = 'an@example.test';

-- 3. Transaction & ROLLBACK observation
BEGIN;
UPDATE tasks SET done = false WHERE title = 'Hoc cloud database';
SELECT id, title, done FROM tasks WHERE title = 'Hoc cloud database';
ROLLBACK;
SELECT id, title, done FROM tasks WHERE title = 'Hoc cloud database';

-- 4. Execution plan with small data (Seq Scan is normal on small tables)
EXPLAIN ANALYZE
SELECT id, title, due_date
FROM tasks
WHERE user_id = (SELECT id FROM users WHERE email = 'an@example.test')
  AND done = false;

-- 5. Bonus challenge: overdue tasks query + larger synthetic dataset benchmark
-- Overdue query:
SELECT id, title, due_date
FROM tasks
WHERE user_id = (SELECT id FROM users WHERE email = 'an@example.test')
  AND done = false
  AND due_date < CURRENT_DATE
ORDER BY due_date ASC;

-- Optional: generate 50,000 synthetic rows in a temporary transaction to compare Seq Scan vs Index Scan, then ROLLBACK.
BEGIN;
INSERT INTO tasks (user_id, title, description, due_date, done)
SELECT
  (SELECT id FROM users WHERE email = 'an@example.test'),
  'Synthetic task #' || g,
  'Benchmark row',
  CURRENT_DATE + ((g % 90) - 30) * INTERVAL '1 day',
  (g % 4 <> 0)
FROM generate_series(1, 50000) AS g;

ANALYZE tasks;

EXPLAIN ANALYZE
SELECT id, title, due_date
FROM tasks
WHERE user_id = (SELECT id FROM users WHERE email = 'an@example.test')
  AND done = false
  AND due_date < CURRENT_DATE
ORDER BY due_date ASC;
ROLLBACK;

-- 6. Monitoring active connections (Cloud-Database.pdf §13.1)
SELECT datname, state, count(*) AS connections
FROM pg_stat_activity
GROUP BY datname, state
ORDER BY datname, state;
