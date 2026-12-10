#!/usr/bin/env bash
set -euo pipefail
DB="${PGDATABASE:-gq_test}"
psql -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists $DB" -c "create database $DB"
psql -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/stub_supabase.sql
for f in $(ls supabase/migrations/[0-9]*.sql | grep -v rollback | sort); do
  psql -v ON_ERROR_STOP=1 -d "$DB" -q -f "$f"
done
for t in supabase/tests/*.test.sql; do
  echo "== $t"; psql -v ON_ERROR_STOP=1 -d "$DB" -f "$t"
done
echo "DB TESTS PASSED"
