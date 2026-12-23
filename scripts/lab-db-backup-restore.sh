#!/usr/bin/env bash
set -euo pipefail

# Lab C (Cloud-Database.pdf §11): Backup with pg_dump -Fc and restore into a fresh DB.
# Run in bash/zsh/WSL (not PowerShell) to preserve binary dump bytes cleanly.

CONTAINER_NAME="${CONTAINER_NAME:-cdb-study}"
DB_NAME="${POSTGRES_DB:-studydb}"
RESTORE_DB="${RESTORE_DB:-studydb_restore_$(date +%Y%m%d_%H%M%S)}"
DB_ADMIN="${POSTGRES_USER:-postgres}"
DUMP_FILE="${DUMP_FILE:-studydb-lab-$(date +%Y%m%d_%H%M%S).dump}"

echo "==> 1. Create custom-format backup: $DUMP_FILE"
START_BACKUP=$(date +%s)
docker exec "$CONTAINER_NAME" pg_dump -U "$DB_ADMIN" -d "$DB_NAME" -Fc > "$DUMP_FILE"
END_BACKUP=$(date +%s)
ls -lh "$DUMP_FILE"
echo "Backup duration: $((END_BACKUP - START_BACKUP))s"

echo "==> 2. Create fresh target database: $RESTORE_DB"
docker exec "$CONTAINER_NAME" createdb -U "$DB_ADMIN" "$RESTORE_DB"

echo "==> 3. Restore dump into $RESTORE_DB"
START_RESTORE=$(date +%s)
docker exec -i "$CONTAINER_NAME" pg_restore \
  -U "$DB_ADMIN" \
  -d "$RESTORE_DB" \
  --exit-on-error < "$DUMP_FILE"
END_RESTORE=$(date +%s)
echo "Restore duration (RTO sample): $((END_RESTORE - START_RESTORE))s"

echo "==> 4. Compare row counts and rows between source and restored DB"
echo "--- Source ($DB_NAME) ---"
docker exec "$CONTAINER_NAME" psql -U "$DB_ADMIN" -d "$DB_NAME" \
  -c "SELECT 'users' AS tbl, count(*) FROM users UNION ALL SELECT 'tasks', count(*) FROM tasks;"
docker exec "$CONTAINER_NAME" psql -U "$DB_ADMIN" -d "$DB_NAME" \
  -c "SELECT id, title, due_date, done FROM tasks ORDER BY id;"

echo "--- Restored ($RESTORE_DB) ---"
docker exec "$CONTAINER_NAME" psql -U "$DB_ADMIN" -d "$RESTORE_DB" \
  -c "SELECT 'users' AS tbl, count(*) FROM users UNION ALL SELECT 'tasks', count(*) FROM tasks;"
docker exec "$CONTAINER_NAME" psql -U "$DB_ADMIN" -d "$RESTORE_DB" \
  -c "SELECT id, title, due_date, done FROM tasks ORDER BY id;"

echo "==> Done. Remember: dump files may contain sensitive data and are gitignored (*.dump)."
