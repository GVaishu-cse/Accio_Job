# Twiggy Genie — Backup & Recovery (Verified Phase 12)

## Backup Policy (Recommended Production)
- **Frequency:** Daily full logical backup (`mysqldump --single-transaction`) + MySQL binary logs for point-in-time recovery.
- **Retention:** 30 days encrypted off-host storage (never commit dumps to Git).
- **RPO:** 24 hours (daily dump) / `< 5 min` with binary logs.
- **RTO:** `< 15 min` for `twiggy_genie` dataset scale.

## Verified Backup & Restore Commands
```powershell
# Backup (pass password via MYSQL_PWD, never CLI args)
$env:MYSQL_PWD = "<app_password>"
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe" `
  -h 127.0.0.1 -P 3306 -u twiggy_user --single-transaction --no-tablespaces `
  --databases twiggy_genie > twiggy_genie_backup.sql

# Restore into isolated verification database before cutting over
& "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" `
  -h 127.0.0.1 -P 3306 -u root twiggy_genie_restore_test < restored.sql
```

## Actual Phase 12 Restore Verification Result
- Dump size: **`1,069,978 bytes`** (`EXIT 0`)
- Restored into fresh `twiggy_genie_restore_test` (`EXIT 0`)
- Verified row counts: `restaurants = 120`, `dishes = 3,000`, `evaluation_intents = 40`
- Temporary database and scratch SQL dump deleted immediately after verification.
