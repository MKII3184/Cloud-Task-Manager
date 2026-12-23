-- Sample data without real personal information (PII).
-- Note: For interactive web login, prefer running `npm run seed` in backend/
-- with DEMO_USER_PASSWORD set in your environment so password_hash is properly salted with scrypt.

INSERT INTO users (email, password_hash)
VALUES
  ('an@example.test', 'PLACEHOLDER_SET_VIA_APP_REGISTER'),
  ('binh@example.test', 'PLACEHOLDER_SET_VIA_APP_REGISTER')
ON CONFLICT (email) DO NOTHING;

INSERT INTO tasks (user_id, title, description, due_date, done)
SELECT id, 'Hoc cloud database', 'Thực hành PostgreSQL 17 Lab A, B, C', CURRENT_DATE + INTERVAL '3 days', false
FROM users WHERE email = 'an@example.test'
AND NOT EXISTS (
  SELECT 1 FROM tasks t
  JOIN users u ON u.id = t.user_id
  WHERE u.email = 'an@example.test' AND t.title = 'Hoc cloud database'
);

INSERT INTO tasks (user_id, title, description, due_date, done)
SELECT id, 'Kiem tra backup va restore', 'Xuất pg_dump -Fc và khôi phục sang database mới', CURRENT_DATE - INTERVAL '2 days', false
FROM users WHERE email = 'an@example.test'
AND NOT EXISTS (
  SELECT 1 FROM tasks t
  JOIN users u ON u.id = t.user_id
  WHERE u.email = 'an@example.test' AND t.title = 'Kiem tra backup va restore'
);

INSERT INTO tasks (user_id, title, description, due_date, done)
SELECT id, 'Dong goi ung dung voi Docker', 'Viết Dockerfile multi-stage và kiểm tra /health', CURRENT_DATE - INTERVAL '1 day', true
FROM users WHERE email = 'binh@example.test'
AND NOT EXISTS (
  SELECT 1 FROM tasks t
  JOIN users u ON u.id = t.user_id
  WHERE u.email = 'binh@example.test' AND t.title = 'Dong goi ung dung voi Docker'
);
