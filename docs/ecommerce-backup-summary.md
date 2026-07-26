# Phase 1 Backup — Redacted Aggregate Summary

Generated: 2026-07-26  
Environment: Production (supabase project `sqwmabfgiofwtzbylmlg`)

## Aggregate Counts

| Collection   | Docs |
|--------------|------|
| Media        | 6    |
| Brands       | 38   |
| Categories   | 64   |
| Products     | 6    |
| Pages        | 7    |
| Posts        | 20   |
| Coupons      | 0    |
| Orders       | 0    |
| Appointments | 1    |
| Reviews      | 0    |

## Product Status

- All 6 products are **active** (status: `active`).

## Page Status

- All 7 pages are **published** (`_status: published`).

## Post Status

- All 20 posts are **published** (`_status: published`).

## Backup Files (local only — not committed)

| File | Purpose |
|------|---------|
| `backups/db/backup-<timestamp>.json` | Full Payload data export via Local API |
| `backups/baselines/baseline-production-<date>.json` | Read-only record snapshot |
| `backups/media/*.jpg` | 6 original Media files from Supabase Storage |
| `backups/media/manifest.json` | Filenames, sizes, SHA-256 checksums |
| `backups/checksums.sha256` | Consolidated SHA-256 checksums |

## Redacted Baseline Format

A sample entry illustrating the preserved fields (values replaced):

```json
{
  "media": {
    "totalDocs": 6,
    "docs": [
      { "id": "<uuid>", "filename": "<string>", "mimeType": "image/jpeg" }
    ]
  },
  "brands": {
    "totalDocs": 38,
    "docs": [
      { "id": "<uuid>", "slug": "<string>" }
    ]
  },
  "categories": {
    "totalDocs": 64,
    "docs": [
      { "id": "<uuid>", "slug": "<string>" }
    ]
  },
  "products": {
    "totalDocs": 6,
    "docs": [
      {
        "id": "<uuid>",
        "slug": "<string>",
        "status": "active",
        "sku": "<string>",
        "price": 0,
        "stock": 0,
        "brandId": "<uuid>",
        "categoryIds": ["<uuid>"],
        "imageIds": ["<uuid>"]
      }
    ]
  },
  "pages": {
    "totalDocs": 7,
    "docs": [
      {
        "id": "<uuid>",
        "slug": "<string>",
        "_status": "published"
      }
    ]
  },
  "posts": {
    "totalDocs": 20,
    "docs": [
      {
        "id": "<uuid>",
        "slug": "<string>",
        "_status": "published"
      }
    ]
  }
}
```
