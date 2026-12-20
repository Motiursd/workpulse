# WorkPulse Database Backup & Recovery

- Automated snapshots: Managed via PostgreSQL provider (Neon / Railway).
- Manual backup (when PostgreSQL client tools are installed):
  pg_dump "$DATABASE_URL" -Fc -f workpulse_backup.dump
- Staging restore:
  pg_restore --clean --if-exists -d "$DATABASE_URL" workpulse_backup.dump
