New-Item -ItemType Directory -Force -Path docs | Out-Null
@'
# Database Backup & Recovery

## Backup Strategy
- **Automated Backups:** Enable scheduled daily/weekly snapshots or point-in-time recovery in the database provider dashboard (Railway / Neon).
- **Manual Backup (PostgreSQL):**
  ```bash
  pg_dump "$DATABASE_URL" -F c -f "workpulse_backup_$(date +%F).dump"
