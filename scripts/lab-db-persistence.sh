#!/usr/bin/env bash
set -euo pipefail

# Lab B (Cloud-Database.pdf §10.3): Verify named volume survives container replacement.
# Requires .env in current directory (with POSTGRES_DB, POSTGRES_USER, POSTGRES_PASSWORD).

CONTAINER_NAME="${CONTAINER_NAME:-cdb-study}"
VOLUME_NAME="${VOLUME_NAME:-cdb-study-data}"
DB_NAME="${POSTGRES_DB:-studydb}"
DB_ADMIN="${POSTGRES_USER:-postgres}"
HOST_PORT="${HOST_PORT:-55432}"

if [[ ! -f .env ]]; then
  echo "Missing .env file. Copy .env.example to .env first." >&2
  exit 1
fi

echo "==> 1. Snapshot tasks BEFORE replacing container"
docker exec "$CONTAINER_NAME" psql -U "$DB_ADMIN" -d "$DB_NAME" \
  -c "SELECT id, title, due_date, done FROM tasks ORDER BY id;"

echo "==> 2. Stop and remove container (keep named volume: $VOLUME_NAME)"
docker stop "$CONTAINER_NAME"
docker rm "$CONTAINER_NAME"

echo "==> 3. Recreate container attached to the SAME named volume"
docker run -d \
  --name "$CONTAINER_NAME" \
  --env-file .env \
  -p "127.0.0.1:${HOST_PORT}:5432" \
  -v "${VOLUME_NAME}:/var/lib/postgresql/data" \
  postgres:17

echo "==> 4. Wait until PostgreSQL is ready"
for i in $(seq 1 30); do
  if docker exec "$CONTAINER_NAME" pg_isready -U "$DB_ADMIN" -d "$DB_NAME" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

echo "==> 5. Verify tasks AFTER replacing container"
docker exec "$CONTAINER_NAME" psql -U "$DB_ADMIN" -d "$DB_NAME" \
  -c "SELECT id, title, due_date, done FROM tasks ORDER BY id;"

echo "==> 6. Verify app_user role still exists and is NOT superuser"
docker exec "$CONTAINER_NAME" psql -U "$DB_ADMIN" -d "$DB_NAME" \
  -c "SELECT rolname, rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = 'app_user';"
