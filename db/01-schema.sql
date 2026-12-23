-- Cloud Task Manager schema (PostgreSQL 17)
-- Covers both Cloud-Database.pdf (users/tasks, constraints, indexes)
-- and Project-Cloud-Computing.pdf (auth, description, due_date, status).

CREATE TABLE IF NOT EXISTS users (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         text UNIQUE NOT NULL CHECK (length(btrim(email)) > 0),
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tasks (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       text NOT NULL CHECK (length(btrim(title)) > 0 AND length(title) <= 200),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
  due_date    date,
  done        boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT NOW(),
  updated_at  timestamptz NOT NULL DEFAULT NOW()
);

-- Supports filtering tasks by owner and completion status
CREATE INDEX IF NOT EXISTS idx_tasks_user_done
  ON tasks(user_id, done);

-- Bonus challenge: supports overdue task queries (done = false AND due_date < CURRENT_DATE)
CREATE INDEX IF NOT EXISTS idx_tasks_user_overdue
  ON tasks(user_id, due_date)
  WHERE done = false AND due_date IS NOT NULL;
