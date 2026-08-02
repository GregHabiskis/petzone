# Shared Pooler Egress Audit

Status: in progress

## Scope and safety

This audit targets database result traffic from Payload PostgreSQL through Supavisor. It does not optimize Supabase Storage, DNS, hosting migration, or Payload replacement.

No database schema changes, schema push, production data writes, `pg_stat_statements` reset, storage mutations, authentication changes, DNS changes, or credential changes are part of this audit.

## Branch base

The optimization branch is based on `hardening/ecommerce-audit-phase1` at commit `b15bb93`.

`hardening/ecommerce-audit-phase1` is the correct base because it contains the current application architecture and production-compatibility work required by this audit, including the nonlocalized Payload model, the field-slim catalog reader, the constrained PostgreSQL pool, customer/session separation, and current commerce invariants. `main` is behind it and does not contain those changes. The comparison showed no commits on `main` that are absent from the hardening branch, while the hardening branch contains the current unmerged application work. The audit branch inherits that existing history; it does not cherry-pick or revert unrelated work.

## Supabase T0 historical snapshot

Project: `sqwmabfgiofwtzbylmlg` (`PetZone`), region `ap-northeast-1`, PostgreSQL 17.

The configured Supabase MCP cannot retrieve organization-level Shared Pooler Egress billing usage or the dashboard connection report. The user-reported observation of approximately 5 GB consumed within five days is retained as an unverified indicator only. It is not used as a precise baseline.

The read-only `pg_stat_statements` snapshot below was measured at `2026-08-01 04:33:45.876746+00`. `pg_stat_statements_info.stats_reset` was `2026-07-21 13:05:39.701132+00`; therefore this historical window does not exactly match the reported five-day egress window. The snapshot is preserved and will not be reset.

`pg_stat_database.stats_reset` separately reported `2026-07-15 13:16:47.376507+00`; this is recorded as database-statistics metadata, not substituted for the `pg_stat_statements` window.

Rows and average rows per call below are PostgreSQL statement statistics. They are not PostgreSQL protocol byte counts and are not exact Shared Pooler Egress.

| Query ID | Normalized SQL text | Calls | Rows | Average rows/call | Total execution ms | Mean execution ms | Mapped application caller | Representative routes | Public/cache classification |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| `3308662484011661811` | `select media upload/card fields from media where media.id in ([params]) order by media.created_at desc` | 6,912 | 3,628,800 | 525.00 | 14,378.33 | 2.08 | Payload depth-1 media population initiated by `getStorefrontProducts` | `/`, `/shop`, `/brands`, `/offer-zone`, `/product/[slug]`, `/cart`, `/checkout` | Anonymous public catalog dependency; result is currently uncached across requests |
| `6446065007375439227` | `select products card columns, petTypes, variants, and relationship data from products with lateral array joins where active status is applied; order by name; limit [param]` | 6,626 | 2,975,074 | 449.00 | 62,424.08 | 9.42 | `getStorefrontProducts` in `src/lib/storefront-products.ts` | All storefront routes through the root layout and catalog pages | Anonymous public catalog; request memoization only |
| `5749240316096668668` | `select id, name, slug, description, image_id, seo fields, timestamps from brands where brands.id in ([params]) order by created_at desc` | 6,920 | 491,320 | 71.00 | 850.71 | 0.12 | Brand relationship population from the catalog reader | All storefront routes that load the catalog | Public relationship overfetch; cacheable after projection |
| `7979577666841860429` | `select id, name, slug, description, image_id, seo fields, timestamps from categories where categories.id in ([params]) order by created_at desc` | 6,914 | 414,840 | 60.00 | 705.95 | 0.10 | Category relationship population from the catalog reader | All storefront routes that load the catalog | Public relationship overfetch; cacheable after projection |
| `-2253090439875245240` | `select id, title, slug, category, excerpt, content, featured_image_id, published_at, seo fields, timestamps, status from posts where status = [param] order by published_at desc, created_at desc limit [param]` | 594 | 11,880 | 20.00 | 2,090.86 | 3.52 | `getStorefrontPosts`; `getStorefrontPost` currently filters this archive in memory | `/blog`, `/blog/[slug]`, homepage post archives | Public; listing unnecessarily includes Lexical `content` |
| `1813667053057152011` | `select site_settings public fields, navigation array, and footerSettings array from site_settings` | 8,039 | 8,038 | 1.00 | 2,611.60 | 0.32 | `getStorefrontSettings` | Root layout and metadata functions | Public global; repeated and currently uncached across requests |
| `6793326551529480084` | `select pages title, slug, hero, content, SEO, and all configured layout block arrays from pages where published slug matches [param]` | 1,714 | 1,714 | 1.00 | 1,561.48 | 0.91 | `getStorefrontPage` through `CMSPage` and `pageMetadata` | Public CMS pages | One published page is intentional; result should be projected and cached |
| `2197802783733890532` | `select count(*) from products where products.status = [param]` | 6,977 | 6,977 | 1.00 | 2,847.75 | 0.41 | Payload pagination count for `getStorefrontProducts` | Storefront routes that load the catalog | Small result, high call count; expected to fall with public caching |
| `6054692713012468016` | `select count(*) from products where products.slug = [param] and products.status = [param]` | 2,987 | 2,987 | 1.00 | 608.36 | 0.20 | Payload pagination count for product slug reads | Product detail metadata/rendering | Small result; direct one-row cached reader will remove repeated calls |
| `-1246006424262091154` | `select count(*) from pages where pages.slug = [param] and pages.status = [param]` | 1,770 | 1,770 | 1.00 | 150.17 | 0.08 | Payload pagination count for `getStorefrontPage` | Public CMS page metadata/rendering | Small result; public page cache will reduce repeats |
| `852492643470820552` | `select count(*) from posts where posts.status = [param]` | 647 | 647 | 1.00 | 141.97 | Payload pagination count for `getStorefrontPosts` | `/blog` and homepage post archives | Small result; listing projection/cache will reduce repeats |

The normalized SQL text uses `[params]` and `[param]` placeholders and omits no application data. Query text was normalized for whitespace and bind parameters before recording.

The database currently estimates approximately 455 products, 534 media documents, 74 brands, 64 categories, 16 pages, and 20 posts. A point-in-time `pg_stat_activity` aggregate showed one active and four idle client backends for the database. This is not a Shared Pooler quota measurement.

Supabase performance advisors returned unused-index notices for Payload-generated order-event relationship indexes and `order_events_order_idx`. They are unrelated to egress and will not be removed in this task.

Supabase database logs exposed migration statements and a client connection reset, but no per-query result-byte or pooler-egress data. Supabase API logs exposed Storage S3 traffic only and are outside this database-egress scope.

Historical `pg_stat_statements` entries still reference removed localization tables. They are stale cumulative evidence from earlier deployments and must not be treated as current callers or as a reason to recreate localization tables.

## T0 controlled route matrix

The T0 route matrix was measured at `2026-08-01 06:05:50.952Z` against one standalone production-like server on separate HTTP requests. No cross-request public cache existed at T0, so cold and warm passes are intentionally identical. The audit endpoint was reset between passes without changing Next.js or database state.

| Route | Pass | Database operations | Duplicate logical reads | Serialized application result bytes | Largest result | Cache hits | Notes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| `/` | cold | 4 | 0 | 1,755,618 | 1,568,264 | 0 | |
| `/` | warm | 4 | 0 | 1,755,618 | 1,568,264 | 0 | |
| `/shop` | cold | 4 | 0 | 1,585,768 | 1,568,264 | 0 | |
| `/shop` | warm | 4 | 0 | 1,585,768 | 1,568,264 | 0 | |
| `/brands` | cold | 4 | 0 | 1,585,763 | 1,568,264 | 0 | |
| `/brands` | warm | 4 | 0 | 1,585,763 | 1,568,264 | 0 | |
| `/product/[slug]` | cold | 3 | 0 | 1,573,918 | 1,568,264 | 0 | Controlled public slug only |
| `/product/[slug]` | warm | 3 | 0 | 1,573,918 | 1,568,264 | 0 | Controlled public slug only |
| `/offer-zone` | cold | 3 | 0 | 1,571,461 | 1,568,264 | 0 | |
| `/offer-zone` | warm | 3 | 0 | 1,571,461 | 1,568,264 | 0 | |
| `/blog` | cold | 4 | 0 | 1,747,931 | 1,568,264 | 0 | |
| `/blog` | warm | 4 | 0 | 1,747,931 | 1,568,264 | 0 | |
| `/blog/[slug]` | cold | 3 | 0 | 1,746,550 | 1,568,264 | 0 | Controlled public slug only |
| `/blog/[slug]` | warm | 3 | 0 | 1,746,550 | 1,568,264 | 0 | Controlled public slug only |
| `/cart` | cold | 3 | 0 | 1,571,224 | 1,568,264 | 0 | Public shell only; no private cart data |
| `/cart` | warm | 3 | 0 | 1,571,224 | 1,568,264 | 0 | |
| `/checkout` | cold | 3 | 0 | 1,571,248 | 1,568,264 | 0 | No authenticated checkout workflow exercised |
| `/checkout` | warm | 3 | 0 | 1,571,248 | 1,568,264 | 0 | |
| `/api/health` | cold | 0 | 0 | 0 | 0 | 0 | Expected zero database operations |
| `/api/health` | warm | 0 | 0 | 0 | 0 | 0 | |

`Buffer.byteLength(JSON.stringify(result))` is reported as **serialized application result bytes**. It is an application-level comparison metric, not PostgreSQL protocol bytes and not exact Shared Pooler Egress.

## Supabase T1 snapshot and query-shape comparison

The final optimized T1 `pg_stat_statements` snapshot was measured at `2026-08-01 08:11:59.628049+00` without resetting statistics. `pg_stat_statements_info.stats_reset` remained `2026-07-21 13:05:39.701132+00`.

The following new query IDs were observed after the public-reader changes. Their cumulative counters include all activity since the last statistics reset; they are not treated as an isolated request count. They are listed separately from comparable T0 query IDs because changing the select, populate, or predicate shape produces a new PostgreSQL query ID.

| Query ID | Normalized SQL text | Calls | Rows | Average rows/call | Total execution ms | Mapped application caller |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `-86531689961136435` | `select catalog product fields, petTypes, variants, and relationship IDs from active products; limit [param]` | 9 | 4,041 | 449.00 | 75.58 | `getStorefrontProducts` |
| `3364892665464634913` | `select lightweight search product fields, petTypes, and relationship IDs from active products; limit [param]` | 28 | 12,572 | 449.00 | 210.71 | `getStorefrontSearchProducts` |
| `-1950280641912051730` | `select projected catalog media fields from media where media.id in ([params])` | 53 | 27,825 | 525.00 | 63.63 | Catalog relationship population from `getStorefrontProducts` and recommendations |
| `-3309816520858629305` | `select lightweight search media URL/card fields from media where media.id in ([params])` | 28 | 14,700 | 525.00 | 32.77 | Search relationship population from `getStorefrontSearchProducts` |
| `6045497083370395710` | `select id, name from brands where brands.id in ([params])` | 81 | 5,751 | 71.00 | 6.71 | Public catalog/search relationship population |
| `-6480629246314897998` | `select id, name from categories where categories.id in ([params])` | 81 | 4,860 | 60.00 | 5.37 | Public catalog/search relationship population |
| `3068109551475739543` | `select published post summary fields without content; limit [param]` | 15 | 300 | 20.00 | 3.78 | `getStorefrontPosts` |
| `3978499316147002652` | `select projected public Site Settings fields without address/navigation; populate footer columns` | 64 | 64 | 1.00 | 21.79 | `getStorefrontSettings` |
| `1828295770431032064` | `select one published page with explicit `PAGE_SELECT` and public media population` | 17 | 17 | 1.00 | 3.10 | `getStorefrontPage` |

Comparable historical query IDs did not advance during the optimized route run except for the T0 route-matrix activity that occurred after the initial snapshot. The useful comparison is therefore shape replacement, not a claim that cumulative counters are a clean A/B experiment:

| Historical query ID | T0 calls | T1 calls | Call delta | T0 rows | T1 rows | Row delta |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `3308662484011661811` media overfetch | 6,912 | 6,932 | +20 | 3,628,800 | 3,639,300 | +10,500 |
| `6446065007375439227` catalog overfetch | 6,626 | 6,626 | 0 | 2,975,074 | 2,975,074 | 0 |
| `5749240316096668668` brand overfetch | 6,920 | 6,940 | +20 | 491,320 | 492,740 | +1,420 |
| `7979577666841860429` category overfetch | 6,914 | 6,934 | +20 | 414,840 | 416,040 | +1,200 |
| `-2253090439875245240` post listing with content | 594 | 602 | +8 | 11,880 | 12,040 | +160 |
| `1813667053057152011` Site Settings with navigation/address | 8,039 | 8,059 | +20 | 8,038 | 8,058 | +20 |

The final route run did not advance the comparable Payload count statements after public `find` calls were changed to `pagination: false`: product active count `2197802783733890532` remained at 6,997 calls, page slug count `-1246006424262091154` remained at 1,786 calls, and post active count `852492643470820552` remained at 655 calls.

## T1 and delta comparison

The final T1 route matrix was measured at `2026-08-01T08:11:33.151Z` against one standalone production-like server. Each route used a separate HTTP cold request followed by a warm request in the same process. The audit endpoint was reset between passes without changing Next.js or database state. All routes returned HTTP `200`; warm passes returned zero database operations and zero serialized application-result bytes because the public reader cache was populated.

| Route | T0 cold queries | T1 cold queries | T0 warm queries | T1 warm queries | T0 cold serialized bytes | T1 cold serialized bytes | T0 warm serialized bytes | T1 warm serialized bytes | Reduction |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `/` | 4 | 5 | 4 | 0 | 1,755,618 | 461,024 | 1,755,618 | 0 | 73.74% |
| `/shop` | 4 | 5 | 4 | 0 | 1,585,768 | 431,183 | 1,585,768 | 0 | 72.81% |
| `/brands` | 4 | 4 | 4 | 0 | 1,585,763 | 170,073 | 1,585,763 | 0 | 89.28% |
| `/product/[slug]` | 3 | 4 | 3 | 0 | 1,573,918 | 177,120 | 1,573,918 | 0 | 88.75% |
| `/offer-zone` | 3 | 4 | 3 | 0 | 1,571,461 | 429,237 | 1,571,461 | 0 | 72.69% |
| `/blog` | 4 | 4 | 4 | 0 | 1,747,931 | 193,738 | 1,747,931 | 0 | 88.92% |
| `/blog/[slug]` | 3 | 3 | 3 | 0 | 1,746,550 | 176,076 | 1,746,550 | 0 | 89.92% |
| `/cart` | 3 | 4 | 3 | 0 | 1,571,224 | 429,000 | 1,571,224 | 0 | 72.70% |
| `/checkout` | 3 | 3 | 3 | 0 | 1,571,248 | 167,919 | 1,571,248 | 0 | 89.31% |
| `/api/health` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0% |

`Reduction` is the T0-to-T1 reduction in cold serialized application result bytes only. It is not an exact Shared Pooler Egress reduction. The cold query count increased by one on several catalog routes because the root shell now uses a separate lightweight search reader while the affected page still needs its own catalog reader; the result payload is substantially smaller.

## Latest local T2 route matrix

The latest working-tree route matrix was measured at `2026-08-02T08:13:48.749Z` (`2026-08-02 14:13:48` Bangladesh Standard Time). The audit script started one standalone production server at a time on `127.0.0.1:3101`, reset the in-process audit store between passes, and made separate cold and warm requests for each route. The controlled product slug was `royal-canin-regular-fit-32-cat-food`; the controlled post slug was `biral-bishakto-kichu-kheye-felle-ki-korbo`. Every request returned HTTP `200`.

| Route | Cold database operations | Cold serialized bytes | Warm database operations | Warm serialized bytes | Largest cold operation |
| --- | ---: | ---: | ---: | ---: | --- |
| `/` | 5 | 203,048 | 0 | 0 | Catalog facets, 159,746 bytes |
| `/shop` | 5 | 174,377 | 0 | 0 | Catalog facets, 159,746 bytes |
| `/brands` | 3 | 4,900 | 0 | 0 | Brand directory, 2,149 bytes |
| `/product/[slug]` | 3 | 16,792 | 0 | 0 | Related products, 7,803 bytes |
| `/offer-zone` | 4 | 170,905 | 0 | 0 | Catalog facets, 159,746 bytes |
| `/blog` | 3 | 28,565 | 0 | 0 | Post summaries, 25,455 bytes |
| `/blog/[slug]` | 2 | 10,978 | 0 | 0 | Post detail, 9,149 bytes |
| `/about` | 2 | 3,570 | 0 | 0 | Site settings, 1,829 bytes |
| `/cart` | 2 | 2,722 | 0 | 0 | Site settings, 1,829 bytes |
| `/checkout` | 2 | 2,746 | 0 | 0 | Site settings, 1,829 bytes |
| `/api/health` | 0 | 0 | 0 | 0 | None |

This T2 matrix reflects the later bounded catalog-facet, archive-card, search, and cart-recommendation changes in the working tree. It is not an exact PostgreSQL protocol-byte or Shared Pooler Egress measurement, does not reset Supabase statistics, and is not a production traffic sample. The previous T0/T1 matrices remain historical comparison points.

## Production validation fields

Before claiming Shared Pooler quota reduction, provide two complete comparable 24-hour periods with:

- Supabase Dashboard Shared Pooler Egress start and end timestamps, timezone, used bytes, quota bytes, and usage percentage.
- Netlify or Hostinger request count and page-view count for each period.
- Shared Pooler Egress per 1,000 requests.
- Deployment commit or release identifier for each period.
- Measurable bot, crawler, prefetch, retry, and uptime-monitor traffic where available.
- T0/T1 `pg_stat_statements` snapshots and their collection timestamps.
