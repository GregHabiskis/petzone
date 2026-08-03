# Rollback Runbook — PetZone Ecommerce Hardening

**Branch**: `hardening/ecommerce-audit-phase1`  
**Base commit**: `29c6a67`  
**Created**: 2026-07-26  

---

## 1. Code Rollback

### If changes are only in the current branch (no merge yet)

```bash
# Discard the branch entirely
git checkout main
git branch -D hardening/ecommerce-audit-phase1
```

### If the branch has been merged to main

```bash
# Find the merge commit
git log --oneline --merges -1

# Revert the merge
git revert -m 1 <merge-commit-sha>

# Push
git push origin main
```

### If specific commits need reverting

```bash
# List commits on this branch (relative to main)
git log main..HEAD --oneline

# Revert each in reverse chronological order
git revert <commit-sha>
```

---

## 2. Database Rollback

### Data backup (already created)

Backup file: `backups/db/backup-2026-07-26T*.json`  
Contains all Payload collection data exported via the Local API.

### Full PostgreSQL restore (requires pg_dump)

```bash
# The backup script only exports Payload-accessible data.
# For full point-in-time recovery, pg_dump is required:
pg_dump --dbname="$DATABASE_URI" --format=custom --file=backups/db/petzone-pre-migration.dump

# Restore with:
pg_restore --dbname="$DATABASE_URI" --clean --if-exists backups/db/petzone-pre-migration.dump
```

### Partial data restore using Payload

If a specific collection needs restoration, the backup JSON can be used with Payload's Local API. **This is a manual, reviewed process.**

### Conditions making database rollback unsafe

- New orders, customers, reviews, or appointments created after the backup point
- Schema changes applied that are incompatible with restored data
- Unique constraint violations on restored records

---

## 3. Media Rollback

### Media files (already backed up)

Backup directory: `backups/media/`  
Contains 6 JPEG files with SHA-256 checksums in `manifest.json`.

### Restore procedure

Media files are stored in Supabase S3 Storage (`$SUPABASE_STORAGE_BUCKET/media/` prefix).
To restore:

1. Use Supabase Storage dashboard to upload files from `backups/media/`
2. Or use the S3 API:
   ```bash
   # Requires AWS CLI configured with Supabase S3 credentials
   aws s3 cp backups/media/ "s3://$SUPABASE_STORAGE_BUCKET/media/" --recursive \
     --endpoint-url <SUPABASE_S3_ENDPOINT>
   ```
3. Verify via Payload Admin that all 6 Media records show correct images

---

## 4. Verification After Rollback

```bash
# Run preservation baseline to confirm counts
pnpm dlx tsx --env-file=.env.local scripts/preservation-baseline.ts

# Expected counts:
#   media:      6
#   brands:    38
#   categories: 64
#   products:   6 (all active)
#   pages:      7 (all published)
#   posts:     20 (all published)

# Run standard checks
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

---

## 5. Isolated Test Database Procedure

When an isolated database is needed for schema changes or destructive tests, use one of these options:

### Option A: Supabase Branch (paid — ~$0.01344/hour)

```bash
# Requires Supabase CLI: npm install -g supabase
# Or use the Supabase MCP tools

supabase login
supabase branches create --project-ref sqwmabfgiofwtzbylmlg hardening-test
```

The branch clones the production schema and applies all pending migrations.
Object storage (Media files) is NOT cloned — only the database.

After testing:
```bash
supabase branches delete --project-ref sqwmabfgiofwtzbylmlg <branch-id>
```

### Option B: Local PostgreSQL

```bash
# Start a local Postgres with the same version (17.x)
# Required extensions: pgcrypto (for Payload)
createdb petzone-test

# Run migrations (dry run first)
# Set DATABASE_URI to the local connection string
# For non-production use, push: true is temporarily acceptable
```

### Option C: Separate Supabase Free Project

If account limits allow, create a new free-project Supabase project and configure a
separate `.env.test` with its credentials.

### Compatibility requirements for any test database

- PostgreSQL 17.x (matching Supabase)
- `pgcrypto` extension (required by Payload)
- Advisory locks must work (`pg_advisory_xact_lock`)
- Payload migration framework must be compatible
- Storage URLs must point to non-production storage or be mocked
- No production customer credentials or personal data should be used

---

## 6. Pre-Migration State Reference

| Item | Value |
|------|-------|
| Git branch at start | `main` |
| Git commit at start | `29c6a67` |
| Working tree | Clean (restored `public/media/cat-and-dog.jpg`) |
| Preservation baseline | `backups/baselines/baseline-production-2026-07-26.json` |
| Database backup | `backups/db/backup-2026-07-26T*.json` |
| Media backup | `backups/media/` (6 files with manifest) |
| Package manager | pnpm 11.18.0 |
| Node version | 22.23.1 |
| Payload version | ^3.86.0 |
| Supabase project | `sqwmabfgiofwtzbylmlg` (ap-northeast-1) |
| Storage bucket | Configured via `SUPABASE_STORAGE_BUCKET` |
| Production URL | Configured via `NEXT_PUBLIC_SITE_URL` |
