# Backup & Recovery Guide - WorkPulse (PostgreSQL)

WorkPulse stores all persistent application data in PostgreSQL (60 tables defined in server/db/schema.sql), configured via DATABASE_URL.

## 1. Manual Backup (pg_dump)
Create a compressed custom-format dump:
pg_dump "$DATABASE_URL" -Fc -f workpulse-backup-$(date +%Y%m%d-%H%M).dump

Create a plain SQL dump (schema + data):
pg_dump "$DATABASE_URL" --no-owner --no-privileges -f workpulse-backup-$(date +%Y%m%d).sql

Schema-only backup:
pg_dump "$DATABASE_URL" --schema-only -f workpulse-schema.sql

## 2. Restore (pg_restore / psql)
From a custom-format dump (recommended):
pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" workpulse-backup-YYYYMMDD-HHMM.dump

From a plain SQL dump:
psql "$DATABASE_URL" -f workpulse-backup-YYYYMMDD.sql

## 3. Recommended Backup Schedule & Retention
- **Daily automated backups:** Managed PostgreSQL provider snapshots (Neon / Railway / RDS) or scheduled pg_dump jobs stored in encrypted off-site object storage.
- **Retention:** Keep daily backups for 7–30 days and weekly/monthly archives per compliance needs.
- **Security:** Never commit .dump or .sql files containing production data to Git. Restrict access to backup buckets and encrypt backups at rest.

## 4. Recovery Verification Checklist
After restoring into a staging or recovery database:
1. Verify table count matches schema.sql (60 tables).
2. Confirm critical auth, project, and task rows are readable.
3. Run server/db/seedPermissions.js only if permissions seed data needs reconciliation.
4. Start the backend (npm start) and verify /api/search?q=test returns 200 and protected /api/live/online-users returns 401 when unauthenticated.
