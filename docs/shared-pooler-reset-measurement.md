# Shared Pooler Reset Measurement

Status: pending production validation

## Purpose

Measure two comparable 24-hour periods after the Shared Pooler billing/statistics reset. The local route audit is an application-result proxy only; it cannot prove Shared Pooler Egress reduction.

## Required production fields

- Reset timestamp and timezone from the Supabase dashboard.
- Shared Pooler Egress start and end timestamps for each period.
- Shared Pooler Egress used bytes, quota bytes, and usage percentage for each period.
- Netlify or Hostinger request count and page-view count for each period.
- Shared Pooler Egress per 1,000 requests.
- Deployment commit or release identifier for each period.
- Bot, crawler, prefetch, retry, and uptime-monitor traffic where available.
- Read-only `pg_stat_statements` snapshots and collection timestamps.
- Whether the public cache was cold, warm, or invalidated during collection.

## Controlled local check

Run the bounded audit without printing secrets or committing environment values:

```bash
EGRESS_AUDIT_TOKEN=<local-token> \
EGRESS_AUDIT_PRODUCT_SLUG=<published-product-slug> \
EGRESS_AUDIT_POST_SLUG=<published-post-slug> \
pnpm audit:egress
```

Record the JSON output in the audit notes, including the commit, route statuses, cold/warm operation counts, and serialized application-result bytes. Do not describe those bytes as Shared Pooler Egress.

## Safety rules

- Do not reset `pg_stat_statements` as part of the comparison.
- Do not change DNS, schema, storage, credentials, authentication, checkout, payments, or production data.
- Do not deploy to the temporary Hostinger domain until its Node runtime, environment isolation, promotion path, and rollback path are independently proven.
- Do not claim the `150 MB/day` target is met without dashboard egress data from a complete comparable period.

## Acceptance

The optimization is ready for production consideration only after the code quality gates pass, the public route smoke checks pass, staging isolation is proven or a reviewed production rollout is explicitly authorized, and two comparable 24-hour dashboard periods show the desired egress trend without a traffic-volume confounder.
