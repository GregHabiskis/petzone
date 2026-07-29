# AGENTS.md — PetZone

## Product purpose

PetZone is an English Bangladesh pet-commerce and care website with a Bangla Blog Page and Bangla blog posts. It combines product discovery, authenticated ordering, pharmacy/vet information, protected order history, and Payload CMS administration.

## Locked business and UX rules

- Guest checkout and guest order tracking are forbidden. Do not add bypasses.
- Checkout and order creation require a valid Payload-authenticated user from secure HTTP-only cookies.
- Bank transfer is temporarily disabled. Checkout and storefront APIs accept only bKash and cash on delivery; retain the historical Payload enum value so old orders remain readable.
- Do not claim prescription upload, verification, or approval exists. The product schema may retain informational prescription metadata, but no customer upload/approval workflow is implemented.
- Brevo is the planned final email phase. Do not add another transactional, marketing, newsletter, or password-reset delivery provider first.
- GA4, Meta Pixel, and GTM load only after affirmative analytics consent. When GTM is configured it is the single loader; configure GA4/Meta inside GTM rather than double-loading direct scripts.
- Every button and button-style CTA uses `#EE5F27` with white text. This brand choice has a documented 3.33:1 normal-text contrast tradeoff; retain bold labels and visible focus rings.
- Cart count badge uses `--light-red` (`#FF6B6B`, `oklch(74% .14 22)` in dark mode) with white text, not the orange button color — it must contrast against the Coral `#EE5F27` cart button.
- Keep the exact primary menu labels and order in `src/components/header.tsx`.
- Keep storefront, catalog, settings, and utility content in English. Only the Blog Page and blog posts use Bangla. Preserve the PetZone palette, white footer-logo squircle, responsive Vet Center image, WhatsApp widget, and Go to Top behavior.
- Coupon rules are managed in Payload. Clients never provide authoritative discount, shipping, fee, or order totals.
- Product CSV import/export is staff-only, SKU-based, validated before commit, and atomic. Product names are never destructive identifiers.

## Stack and runtime

- Next.js 16 App Router, React 19, strict TypeScript.
- Payload CMS 3 with `@payloadcms/db-postgres`.
- Supabase PostgreSQL and S3-compatible Supabase Storage.
- Tailwind/PostCSS plus the project CSS system in `src/app/globals.css`.
- Vitest + Testing Library.
- Required project runtime: Node `22.23.1`; package manager: pnpm.

Run all commands from `/home/jimmy/Projects/PetZone`:

```bash
node --version
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm lint
pnpm typecheck
pnpm payload:generate
pnpm exec payload migrate:status
pnpm exec payload migrate
pnpm build
pnpm start
pnpm smoke:routes
```

Cold development compilation can exceed 60 seconds. `scripts/smoke-routes.mjs` defaults to a 120-second request budget; override with `SMOKE_TIMEOUT_MS` and `SMOKE_BASE_URL` when needed.

## App Router map and boundaries

### Storefront

- `src/app/(frontend)/layout.tsx`: global storefront shell.
- `/`: landing page and merchandising.
- `/shop`: URL-driven catalog (`q`, `brand`, `pet`, `minPrice`, `maxPrice`).
- `/brands`: brand directory; links into `/shop?brand=...`.
- `/product/[slug]`: product detail and shared cart action.
- `/cart`: persisted client cart, quantity controls, totals, and relevant upsells.
- `/checkout`: authenticated checkout or account-required state.
- `/account`, `/orders`, `/track-order`: authenticated customer surfaces.
- `/register`: customer registration.
- `/offer-zone`, `/vet-care`, `/blog`, `/about`, and legal pages: content/service routes.

### Payload and APIs

- `/admin`: Payload Admin login/application.
- `/api/[...slug]`, `/api/graphql`: Payload API surfaces.
- `/api/health`: health probe.
- `/api/store/register`: customer registration.
- `/api/store/login`, `/api/store/logout`: customer session endpoints (dedicated customer cookie).
- `/api/store/coupons/validate`: authenticated, server-authoritative coupon preview.
- `/api/store/orders`: authenticated, server-authoritative order creation.
- `/api/store/appointments`: appointment creation.
- `/api/store/reviews?productSlug=xxx`: public, returns product reviews with customer names.
- `/api/store/reviews`: POST — authenticated, creates one review per customer per product.
- `/api/admin/products/export`: staff-only UTF-8 CSV export.
- `/api/admin/products/import`: staff-only same-origin dry-run/commit CSV import.

### Component/data boundaries

- `src/components/store-provider.tsx` owns locale, cart persistence, quantities, and cart-drawer state.
- `src/components/cart-drawer.tsx` owns modal presentation/focus; it must not duplicate cart state.
- `src/lib/commerce.ts` owns catalog filtering, shipping, cart totals, and deterministic recommendations.
- `src/lib/coupons.ts` owns pure coupon/discount calculations; route handlers perform Payload lookup/auth/locking.
- `src/lib/product-csv.ts` owns the stable CSV schema, parser, serializer, row validation, and error CSV.
- `src/lib/admin-product-csv.ts` owns staff checks, relation resolution, dry-run planning, and transactional SKU upsert.
- `src/lib/storefront-products.ts` is the live nonlocalized Payload-backed product/brand reader and storefront mapper. Catalog queries use a slim `select` (no Lexical `description`/details) so layout/shop/search stay small enough for Netlify.
- `src/lib/media-url.ts` owns `normalizeMediaURL`: Payload may emit absolute media URLs from `serverURL` (e.g. `https://petzonekhulna.netlify.app/api/media/file/…?prefix=media`); strip those to same-origin `/api/media/…` or `/media/…` before `next/image`. Never pass un-normalized absolute app media hosts to `next/image`.
- `src/lib/storefront-content.ts` is the published Payload Page/Post reader. About, legal pages, blog listing/articles, and homepage care-guide previews use it.
- `src/lib/storefront-settings.ts` exposes safe public Site Settings values to the storefront; `src/lib/tracking.ts` extracts validated analytics IDs from IDs or pasted URLs/snippets. Logo and default SEO image URLs go through `normalizeMediaURL`.
- `src/components/cms-rich-text.tsx` renders trusted Payload Lexical data. Never render `posts.contentHtml` without a strict sanitizer.
- `src/lib/data.ts`, `src/lib/blog-data.ts`, and `src/lib/brands.ts` remain fixture/seed/test inputs, not the production catalog or blog source.
- Homepage `productArchive` with `source: 'featured'` filters `product.featured` client-side; fall back to the first catalog page when no featured flags exist so the grid is never empty. Featured flags live on products in Payload/DB.

## Payload and Supabase

Collections are configured in `src/payload.config.ts`:

- `users`: staff auth with `editor` and `admin` roles; only staff can access Payload Admin.
- `customers`: storefront auth using the dedicated customer session cookie; hidden from Payload Admin.
- `media`: uploads stored through Supabase's S3-compatible endpoint.
- `brands`, `categories`: English taxonomy.
- `products`: English product/SEO/details, simple/variable product type, attributes, featured ordering, variant option JSON, variant image, required SKU/price/weight/stock, relationships, and status.
- `pages`: English managed content except the Bangla Blog Page. Seeded via `scripts/seed-all.ts`.
- `posts`: nonlocalized Bangla blog content. 20 Bangla blog posts seeded from `src/lib/blog-data.ts` via `scripts/seed-all.ts`.
- `orders`, `appointments`: authenticated commerce/service records.
- `coupons`: staff-managed rules; no public collection read.
- `reviews`: authenticated customer reviews keyed by product slug.
- `site-settings`: public-read/staff-update global announcement, logo, contact, footer, analytics consent/tracking IDs, navigation data, and default SEO. The exact primary menu remains code-owned and must not be overridden by this global.

`postgresAdapter` uses `push: false`. Schema changes are migration-only. Never turn development schema push back on against the shared Supabase database. Pool is capped at `max: 3` with short idle/connection timeouts — Supabase session pooler returns `EMAXCONNSESSION` when too many clients open (seen during Netlify static prerender and concurrent SSR).

**Localization is removed.** There is no Payload `localization` config and no `localized: true` fields. Storefront/catalog/settings/Pages/products are English-only nonlocalized columns; Blog Page + Posts are Bangla as ordinary nonlocalized fields. Migration `20260727_000000_remove_localization_complete_phase_2` flattened locale rows and dropped `*_locales` tables (one-way). Do **not** recreate `products_locales` / `site_settings_navigation_locales` when production 500s mention them — that means **old localized code** is still deployed against a post-migration DB. Ship nonlocalized code instead.

Migrations live under `src/migrations/` and are registered by `src/migrations/index.ts`. After a schema change:

1. Change the Payload collection/global config.
2. Run `pnpm payload:generate`.
3. Create a named migration with `pnpm exec payload migrate:create <snake_case_name>`.
4. Inspect generated SQL and `down` behavior.
5. Check the target for incompatible/null data.
6. Apply with `pnpm exec payload migrate`.
7. Run `pnpm exec payload migrate:status` and Supabase security/performance advisors.

The coupon/order-snapshot, required-product-SKU, move-customers-out-of-admin, reviews, order-idempotency, cancellation-stock/version, bKash transaction uniqueness, variable-product catalog, variant-image, global variant-SKU, footer/post-category/metadata, harden-payload-database-access, and remove-localization migrations are applied to the current Supabase project (`sqwmabfgiofwtzbylmlg`). `20260725_110600_add_variable_product_catalog` and `20260725_120000_add_variant_image_id` were reconstructed in Git after their already-applied live schema was discovered. `20260726_153000_enforce_global_variant_skus` is Payload batch 12. `20260727_000000_remove_localization_complete_phase_2` is batch 16.

Payload uses a direct `postgres` connection and does not use the Supabase Data API for application data. Migration `20260727_081322_harden_payload_database_access` revokes current and future Data API privileges, enables non-forced RLS with explicit deny-all API policies on every public table, and pins `pz_fix_lexical_node.search_path` to `pg_catalog`. Keep this deny-by-default boundary; add explicit grants and reviewed policies only if a future feature intentionally uses the Data API.

## Product CSV architecture

### Permissions and request security

- Payload authenticates the request. Never trust a role from JSON, form fields, headers, or CSV.
- Only `admin` and `editor` users may import/export.
- Import is POST-only and must pass same-origin validation against the request host and configured site origin.
- Do not log uploaded content, cookies, or secrets.

### Stable schema

The fixed column order is exported by `PRODUCT_CSV_HEADERS` in `src/lib/product-csv.ts`. It includes:

- identity/status: `sku`, `slug`, `status`;
- English name and description; legacy Bangla CSV columns remain blank for stable header compatibility;
- price, compare-at price, stock, and weight;
- brand/category IDs and pet types;
- existing media IDs only;
- validated `variants_json` with English names, SKU, price, compare-at price, stock, and effective weight; the stable top-level CSV header order must not change;
- English ingredient, usage, storage, safety, SEO title/description;
- origin, prescription flag, and canonical URL.

Relationship lists use `|`. Export is RFC 4180, CRLF, deterministic by SKU, UTF-8/Bangla-safe, and spreadsheet-formula-safe.

### Import/recovery workflow

1. Download a fresh export.
2. Edit without changing headers or SKU identity.
3. Select a `.csv` no larger than 2 MiB / 2,000 rows.
4. Validate. Review create/update/reject counts and row-level errors.
5. Download the error CSV if present; correct every error and validate again.
6. Import is enabled only for the exact validated file.
7. Commit performs a nonlocalized SKU-based create/update in one Payload transaction. Any failure rolls back the transaction.
8. Export again and compare supported fields for round-trip recovery.

Blank status defaults to `draft`. Unknown/ambiguous brand, category, or media references are rejected. The importer never auto-creates relationships and never downloads remote images.

## Authentication and forbidden flows

- Two auth collections share one browser, so sessions are split by cookie: staff (`users`) use the Payload-managed `payload-token`; storefront customers (`customers`) use the dedicated `pz-customer-token` (7-day TTL) issued by `/api/store/login` and verified by `src/lib/customer-session.ts`. Payload hardcodes one cookie name for all auth collections — never point the storefront at `/api/customers/login`, or the two sessions will clobber each other again.
- `/api/store/logout` also revokes the server-side session (`revokeCustomerSession` removes the `sid` from the customer doc). Clearing the cookie alone is not logout — the JWT would otherwise stay valid for its full TTL.
- Never rely on Payload's default collection access (`Boolean(user)`): any authenticated user — including self-registered customers via the public `/api/customers/login` REST endpoint — passes it. Every collection must define explicit `access`. Public product reads are scoped to `status: active`; public Pages/Posts reads are scoped to `_status: published`; Media writes are staff-only with an image-only `mimeTypes` allowlist.
- The `users.role` field is admin-granted only (`isAdminField`). Editors must never be able to change roles, including their own.
- Mutating storefront routes share one CSRF posture: `isSameSiteRequest` from `src/lib/request-security.ts` (Origin host match, else `Sec-Fetch-Site`) plus `SameSite=Lax` cookies. Keep both.
- Storefront route handlers cap JSON bodies via `readBoundedJson` (128 KiB default) and apply `src/lib/rate-limit.ts` buckets (in-memory; single-process deployment). Login: 10/5min/IP. Register: 5/h/IP. Orders: 30/h/user. Reviews: 30/h/user. Appointments: 10/h/user. Coupon validate: 60/5min/user. Account delete: 5/h/user. If the deployment ever scales beyond one Node process, replace the limiter with a shared store or edge rules.
- Account deletion (`/api/store/account/delete`) requires the account password, then deletes reviews, appointments, orders, and the customer in ONE Payload transaction. No page-limited partial deletes.
- Payload CSRF allowlists `serverURL` only by default. `localhost` and `127.0.0.1` are different hosts — browsing admin on one while `NEXT_PUBLIC_SITE_URL` is the other rejects cookie auth on PATCH/POST ("You are not allowed to perform this action"). `src/lib/site-origins.ts` pairs them; keep `csrf: siteOrigins(...)` in `payload.config.ts`.
- All cookies are HTTP-only, `SameSite=Lax`, and secure in production.
- Use `getCurrentUser()` for server-rendered storefront authentication, and `getCustomerFromHeaders()` in storefront route handlers. Never use `payload.auth()` for customer context: it returns the first matching strategy across all auth collections and can resolve a staff user instead of the customer.
- Staff-only surfaces (admin, CSV import/export) keep using `payload.auth()` + staff role checks.
- Order/history queries must be scoped to the authenticated user's ID even when server code uses `overrideAccess`.
- `/api/store/orders` must reject unauthenticated requests before reading cart/order data.
- Never add guest order IDs, email-only tracking, public coupon reads, or client-authoritative pricing.

## Commerce invariants

- Rebuild cart line prices and weights from the server catalog; ignore submitted prices/discounts/totals.
- Variable products require an explicit variant selection. Cart/order requests send only parent identifier, stable variant row ID, and quantity; variant price, SKU, weight, option label, and stock are rebuilt from Payload.
- Product and variant SKUs are unique case-insensitively across both tables. PostgreSQL checks and advisory-locking triggers are the final authority.
- Variant inventory decrements under the parent product advisory lock because Payload updates the product's complete variants array. Do not use per-variant locks unless writes become atomic direct-row SQL updates.
- Home-delivery shipping is calculated by total weight; local pickup is zero.
- Coupon discount applies to eligible merchandise before shipping.
- bKash fee is exactly `(discounted subtotal + shipping) × 1.85%`, rounded by the shared helper.
- Order creation runs inside `withAdvisoryLocks` (`pg_advisory_xact_lock`, sorted keys, `lock_timeout 10s`): per-product stock locks, the coupon lock (when a coupon is used), the idempotency-key lock, and the bKash-transaction lock. Inside one Payload transaction it: replays the idempotency key (returns the original order on retry), re-reads and decrements stock, rejects reused bKash transaction IDs, revalidates the coupon, and stores `coupon`, `couponCode`, and `couponDiscount` snapshots. Any failure rolls everything back — orders never decrement stock partially.
- `orders.idempotencyKey` (unique, nullable) is client-generated per cart signature in `checkout-form.tsx`; bKash transaction IDs are single-use and enforced under the advisory lock.
- Coupon usage counts exclude cancelled orders; usage-limit checks stay serialized by the coupon advisory lock.
- Terms and privacy acceptance are required.
- Cart recommendations exclude cart IDs and out-of-stock products, rank same pet/category before same brand, are deterministic, unique, and capped.
- Product identifiers resolve by slug OR SKU; a SKU colliding with another product's slug makes the identifier ambiguous and the line is rejected (never silently swap products/prices).

## Cart and URL conventions

- Cart data is persisted under `petzone-cart-v2`; the restore read must complete before any write (hydration-gated in `store-provider.tsx`), and persisted product/variant entries are shape-validated before rendering. Order-time IDs are revalidated server-side against the Payload catalog.
- Cart line identity is parent product ID plus optional stable variant row ID. Different variants of one product must never merge.
- `addToCart` opens the global cart drawer for immediate feedback.
- Drawer dismissal supports close button, backdrop, Escape, and focus restoration; keep its focus trap and reduced-motion behavior.
- URL search parameters are the sole durable shop-filter state. Use `router.replace(..., { scroll: false })`, preserve unrelated parameters, and let refresh/back/forward reproduce the same results.
- The exact empty catalog message is `No Products Found`.

## Quality workflow

Use RED → GREEN → REFACTOR for behavior changes:

1. Add a focused failing test that expresses the requirement.
2. Confirm the failure for the expected reason.
3. Apply the smallest fix.
4. Run the focused test, then the full suite.
5. Refactor only while tests remain green.

Before deployment, run:

```bash
pnpm payload:generate
pnpm test
pnpm lint
pnpm typecheck
pnpm build
fallow audit --format json --quiet --base HEAD~1 2>/dev/null || true
```

Then run exactly one production server and verify `/api/health`, `/admin`, `/checkout`, `/cart`, `/shop`, and `/brands`. Do not leave multiple `next-server` processes competing for the same port.

## Environment variables

Names only; never commit or print values:

- `DATABASE_URI`
- `PAYLOAD_SECRET`
- `NEXT_PUBLIC_SITE_URL`
- `SUPABASE_STORAGE_BUCKET`
- `SUPABASE_S3_ACCESS_KEY_ID`
- `SUPABASE_S3_SECRET_ACCESS_KEY`
- `SUPABASE_S3_ENDPOINT`
- `SUPABASE_S3_REGION`
- `SEED_ADMIN_PASSWORD` (seed script only, never stored)
- `SMOKE_BASE_URL` (verification override)
- `SMOKE_TIMEOUT_MS` (verification override)

## Deployment

### Production target — Hostinger (Docker/standalone)

Set `output: 'standalone'` in `next.config.ts` when `NETLIFY` is unset. Long-term production host is Hostinger Unlimited Node.

### Current public site — Netlify (testing + live custom domain)

`petzone.com.bd` currently serves from Netlify (`petzonekhulna.netlify.app` is the site subdomain; Payload `serverURL` / `NEXT_PUBLIC_SITE_URL` may still point at either host). Treat Netlify as the live edge until Hostinger cutover.

`netlify.toml`:
- Build command: `pnpm build`
- Publish directory: `.next`
- Node version: 22

**Config toggles in `next.config.ts`:**
- When `NETLIFY=true`, `output` is `undefined` (Netlify OpenNext adapter).
- Otherwise, `output` is `'standalone'` (Hostinger).
- `images.remotePatterns` allowlists `petzone.com.bd`, `petzonekhulna.netlify.app`, `*.netlify.app`, `*.supabase.co`, localhost — belt-and-suspenders; prefer `normalizeMediaURL` relative paths.

**Netlify + Supabase constraints (do not regress):**
- Storefront layout, cart, register, and sitemap are `force-dynamic`. Do not statically prerender CMS/DB routes during `pnpm build` — prerender opened too many session-pooler clients (`EMAXCONNSESSION`, pool_size 15) and failed `/cart`.
- Payload pg pool `max: 3`. Prefer transaction-mode pooler URL if session mode keeps exhausting under SSR.
- Catalog `getStorefrontProducts` must stay field-slim (no Lexical description bodies in the mapped catalog). Full description/details load only on PDP via `getStorefrontProductDocuments`.
- After pushing to `main`, confirm Netlify build **succeeded** before assuming production is fixed. Failed builds leave the previous deploy live.

**Secrets scanning:**
- `SECRETS_SCAN_OMIT_KEYS = "NEXT_PUBLIC_SITE_URL,SUPABASE_S3_REGION"` excludes two public-config keys from scanning. Real secrets (`DATABASE_URI`, `PAYLOAD_SECRET`, `SUPABASE_S3_ACCESS_KEY_ID`, `SUPABASE_S3_SECRET_ACCESS_KEY`) are scanned across all source and build output.

**Environment variables in Netlify:**
- No `.env*` files are tracked in git (`.gitignore` has `.env*` with zero exceptions).
- Import all env vars manually in the Netlify dashboard before first deploy.
- Prefer `NEXT_PUBLIC_SITE_URL=https://petzone.com.bd` so absolute media/canonical hosts match the custom domain.
- Trigger deploy: Netlify dashboard → Deploys → Trigger deploy (Clear cache and deploy site when schema/media URL fixes do not appear).

## Current implementation status and deferred work

Implemented: stable route smoke loop; migration-only Payload startup; live Payload product/brand catalog and predictive search; cart drawer and upsells; checkout coupon UI and authoritative totals; bKash/COD checkout with bank transfer disabled; consent-gated GA4/Meta/GTM; published CMS About/legal/blog rendering; CMS announcement/logo/contact/footer consumption; Lexical product descriptions/details; product gallery and Product JSON-LD; simple/variable product schema reconciliation; variant-aware cart, checkout, authoritative pricing/weight/stock and order snapshots; staff-only transactional CSV UI/routes; generated Payload types/import map; design-system addendum.

- `.product-packs` was removed from CSS and homepage — it was overlapping the hero image.
- `.field-error` (red, 13px, block below input) for per-field validation messages; `.status-error` for error-variant `.status-message`.

CSS system (`globals.css`):
- `--light-red` CSS variable (`#FF6B6B` light, `oklch(74% .14 22)` dark) for cart count badge — distinct from orange button background.
- `p { margin-bottom: 1em }` for consistent vertical rhythm between text and subsequent elements.
- `product-brand { margin: 0 0 8px }` combined with `product-body h3 { margin-top: 6px }` = ~14px brand-to-title gap (was 6px).
- `.footer-bottom { text-align: center }` — copyright centered on all viewports.
- `.product-reviews` block: `.review-card`, `.review-stars .star.filled` (orange), `.star-btn.filled`, `.review-auth-notice`, `.compare-price`.

### Lexical editor (Posts & Pages)
Configured in `src/payload.config.ts` with all rich-text features: bold, italic, underline, strikethrough, inline code, subscript, superscript, headings, ordered/unordered/checklist lists, links, blockquotes, horizontal rules, alignment, indent, tables, fixed + inline toolbars, any upload relationship. Editor min-height `500px` in admin. The unused `contentHtml` field was removed; never re-add raw HTML rendering without a strict sanitizer.

### Appointments collection
- Field `preferredAt` (date, required) replaced with `petWeight` (text, optional).
- Zod schema in `src/app/api/store/appointments/route.ts` updated to match.
- DB column migrated from `preferred_at` → `pet_weight`.
- Validation errors now return the first field-specific message (e.g. "Owner name must be at least 2 characters") instead of the generic "Please check the appointment details." The frontend displays `.field-error` messages below each invalid input and applies `aria-invalid`.

### Product presentation and variants
- Product detail pages use live Payload data, all populated product images, CMS alt text, English Lexical descriptions, ingredients, usage, storage, origin, safety information, SKU, reviews, related products, and Product/Offer JSON-LD.
- Catalog/list/search cards use slim mapped fields + first image URL only; Lexical description is PDP-only (`getStorefrontProductDocuments` / `CMSRichText`).
- All storefront `next/image` media sources must be root-relative after `normalizeMediaURL` (DB may store `/api/media/file/…`; Payload runtime may absolutize with `serverURL`).
- Variable product cards show `From` pricing and route customers to explicit option selection. Cart line identity and checkout payloads include stable variant row IDs.
- The live schema also stores product attributes, variant option combinations, and variant-specific images. Complete option/image presentation and variant-aware cancellation restoration still require final integration coverage.

### Reviews collection (`reviews`)
- Slug: `reviews`. Fields: `customer` (required relationship to `customers`, update-locked), `productSlug` (text, indexed), `rating` (number, 1–5), `comment` (textarea).
- **Access**: create = disabled (REST forging a review under another customer was possible); read = public; update = own customer or staff; delete = staff only. The only write path is `/api/store/reviews`, which pins `customer` to the session user server-side.
- DB table: `reviews` with FK `customer_id → customers.id ON DELETE CASCADE` and a unique `(customer_id, product_slug)` index backstopping the one-review-per-customer rule against races.
- **API routes**:
  - `GET /api/store/reviews?productSlug=xxx` — public, returns reviews with customer name, sorted newest-first.
  - `POST /api/store/reviews` — authenticated, one review per customer per product (409 on duplicate).
- **UI**: `src/components/product-reviews.tsx` client component with star-rating selector, comment textarea, existing review list. Renders in a dedicated section on every product page. Unauthenticated users see a "Sign in to leave a review" notice.

### Checkout page layout
- Unauthenticated checkout: sign-in notice (`checkout-signin-notice`) rendered **above** the `auth-grid` (full width) instead of inside it.
- Login form and "New customer?" card remain side-by-side in the 2-column `auth-grid` on Desktop/Tablet. Mobile collapses to 1 column.

### Seeded CMS content
- **Admin user**: `aversion-coke-punk@duck.com` — password reset via `scripts/seed-all.ts`; stored hash was corrupted.
- **Posts**: 20 Bangla blog articles seeded from `src/lib/blog-data.ts` into the Payload `posts` collection.
- **Pages**: 7 managed pages created (Homepage, About Us, Vet Care Center, Return & Refund Policy, Terms & Conditions, Privacy Policy, Offer Zone) with English + Bengali content in Lexical format.
- Seed script: `scripts/seed-all.ts` — run with `SEED_ADMIN_PASSWORD='…' pnpm dlx tsx --env-file=.env.local scripts/seed-all.ts`. The admin password is never stored in the repo.

## Implementation roadmap and TODO

Work in this order. Do not start Brevo until every preceding phase is stable. A phase is complete only after focused tests, the full suite, typecheck, lint, build, migration status where applicable, and relevant route verification pass.

### 1. Immediate payment, claims, and analytics corrections — COMPLETE

- [x] Remove bank transfer from checkout UI.
- [x] Reject `bank_transfer` in order creation and coupon-preview schemas while retaining the historical Payload enum.
- [x] Remove homepage prescription upload, verification, and approval claims.
- [x] Accept GA4, Meta Pixel, and GTM IDs or pasted tracking URLs/snippets through Site Settings.
- [x] Require affirmative analytics consent before loading any tracker.
- [x] Use GTM as the only loader whenever a GTM ID is configured.
- [x] Add typed ecommerce analytics events for product views, searches, add/remove cart, checkout, and confirmed purchases without sending customer PII.

### 2. CMS content authority — COMPLETE

- [x] Read live Payload products and brands for storefront catalog, search, offers, recommendations, and sitemap products.
- [x] Render Payload About, legal pages, blog listing/articles, homepage post previews, announcement, logo, contact data, footer rich text, and analytics settings.
- [x] Render product Lexical descriptions, ingredients, usage, storage, origin, safety information, gallery media, SKU, SEO metadata, and Product/Offer JSON-LD.
- [x] Add constrained Page hero and layout blocks: rich text, media/text, CTA, feature cards, product archive, post archive, notice, and fixed application slots.
- [x] Add/seed Page documents for Shop, Brands, Blog, Cart, Checkout, Account, Orders, Tracking, and Registration.
- [x] Convert Home, Vet Care, Shop, Brands, Offer Zone, Cart, Checkout, Account, Orders, Tracking, and Registration editorial copy to CMS-controlled slots while keeping business logic in code.
- [x] Add structured Site Settings footer columns, footer tagline/copyright, and allowlisted English UI-copy keys; never let CMS override the locked primary menu.
- [x] Add Post category and migrate complete safety-first Bangla article bodies before removing fixture fallback data.
- [x] Remove the unused `contentHtml` field and database columns rather than rendering raw HTML.
- [x] Add shared Page/Post/Site Settings metadata mapping, canonical validation, real sitemap timestamps, and `noindex` for authenticated/utility routes.

### 3. Variable products and inventory — IN PROGRESS

- [x] Reconstruct the already-applied variable-product and variant-image migrations in Git.
- [x] Preserve `productType`, attributes, featured ordering, variant option JSON, variant image, price, compare-at price, weight, stock, and stable row IDs.
- [x] Require explicit variant selection and use parent-plus-variant cart line identity.
- [x] Send only parent identifier, variant row ID, and quantity to order/coupon routes.
- [x] Rebuild variant SKU, label, price, weight, and stock server-side.
- [x] Decrement variant inventory under the parent product advisory lock and snapshot variant identity on orders.
- [x] Enforce normalized parent SKU uniqueness, cross-table product/variant collision checks, variant constraints, and order-item variant FK in Payload batch 12.
- [ ] Present structured option groups and selected combinations instead of a single flattened variant label.
- [ ] Switch the main gallery image when a selected variant has a variant-specific image.
- [ ] Include variant options and image references in stable `variants_json` CSV validation/round trips without changing top-level headers.
- [ ] Revalidate and reprice the complete cart again inside acquired advisory locks before decrementing stock.
- [ ] Restore selected variant stock atomically on cancellation; keep `cancelled` terminal and prevent double restoration.
- [ ] Add PostgreSQL integration coverage for concurrent variant checkout, rollback, cancellation, and SKU collisions.

### 4. Customer profile and authentication — PENDING

- [ ] Disable generic customer update/delete paths that could bypass custom validation; keep storefront mutations under `/api/store/account/*`.
- [ ] Add profile editing for first name, last name, phone, email, and preferred locale.
- [ ] Keep normalized phone and Payload username synchronized atomically.
- [ ] Require current password for phone or email changes and clear verification state when email changes.
- [ ] Add authenticated password change with current-password verification, session revocation, and one rotated replacement session.
- [ ] Add route-specific CSRF, bounded-body, rate-limit, validation, ownership, and secret-leakage tests.
- [ ] Defer forgot/reset-password delivery until the final Brevo phase; never return or log reset tokens.

### 5. Multiple saved addresses — PENDING

- [ ] Add a `customer-addresses` collection with customer ownership, label, recipient, phone, address, instructions, and default flag.
- [ ] Add a partial unique index allowing at most one default address per customer.
- [ ] Backfill each customer's current embedded address as their initial default before removing legacy fields.
- [ ] Add authenticated address list/create/update/delete/default routes with same-site checks, body limits, rate limits, and customer scoping.
- [ ] Limit customers to 10 addresses and promote another address when the default is deleted.
- [ ] Add account address-book UI and checkout saved-address selection.
- [ ] Resolve selected address server-side and copy it into the immutable order contact snapshot.
- [ ] Remove legacy customer address columns only after backfill and checkout migration are verified.

### 6. Orders, audit events, and courier tracking — PENDING

- [ ] Add protected, customer-scoped `/orders/[orderNumber]` details with item, variant, discount, shipping, fee, payment, address, and timeline information.
- [ ] Return the same 404 behavior for nonexistent and non-owned orders.
- [ ] Add URL-driven order-history pagination and explicit cancelled-order presentation.
- [ ] Make order identity, customer, contact, items, prices, coupon, shipping, payment method, totals, acceptance timestamps, and stock-restoration fields immutable after creation.
- [ ] Disable destructive order deletion; retain operational/financial history according to the final retention policy.
- [ ] Add append-only `order-events` for status, payment, fulfillment, actor, source, note, visibility, and occurrence time.
- [ ] Add a controlled staff workflow route with legal transition validation, required cancellation/failure/refund reasons, advisory locking, events, and atomic stock behavior.
- [ ] Add courier name/service, tracking number, HTTPS tracking URL, estimated delivery, shipped timestamp, and delivered timestamp.
- [ ] Add customer-visible timeline and validated courier-link components.

### 7. Preview, revalidation, and CMS authoring — PENDING

- [ ] Add staff-authenticated preview and exit-preview routes; never enable drafts from an unauthenticated query parameter.
- [ ] Configure Page/Post/Product preview URLs and responsive Payload preview breakpoints.
- [ ] Add a staff-only storefront admin bar with edit links and preview state; never infer staff status from customer auth.
- [ ] Add publish/update/delete revalidation hooks for Pages, Posts, Products, Brands, and Site Settings.
- [ ] Ensure draft saves never invalidate or leak into public cached output.
- [ ] Reuse production readers/renderers in preview rather than creating a second rendering path.

### 8. Notification outbox readiness — PENDING

- [ ] Add immutable notification intents with unique event keys, kind, customer, order/event relations, channel, template key, locale, policy, and suppression reason.
- [ ] Create intents in the same transaction as order/account events.
- [ ] Mark pre-provider intents `held` or `suppressed`; never silently send historical intents when Brevo is enabled.
- [ ] Define transactional templates and event payloads without adding delivery code or another provider.
- [ ] Keep marketing/newsletter consent separate from required transactional messages and analytics consent.

### 9. Brevo email — FINAL PHASE

- [ ] Add Brevo only after phases 1–8 pass production-like verification.
- [ ] Keep Brevo credentials server-only and add environment-variable names without committing values.
- [ ] Implement transactional order, payment, fulfillment, security, verification, and password-reset templates.
- [ ] Implement explicit-opt-in marketing and newsletter subscription management with unsubscribe handling.
- [ ] Add delivery worker, retries, idempotency, provider message IDs, bounce/complaint/delivery webhooks, and suppression handling.
- [ ] Add verified-email workflow and generic-response forgot-password/reset-password routes.
- [ ] Prevent customer PII, bKash data, passwords, tokens, or unrestricted order data from entering logs.

### 10. Security, testing, and deployment gates — CONTINUOUS

- [ ] Audit Supabase Data API grants before changing RLS; do not blanket-enable RLS on Payload tables.
- [x] Revoke Payload table/function Data API access, enable deny-all RLS policies, and pin `pz_fix_lexical_node` to `search_path = pg_catalog`.
- [x] Remove Payload localization; keep English storefront + Bangla posts as nonlocalized fields; never recreate dropped `*_locales` tables for “missing relation” 500s caused by stale deploys.
- [x] Normalize storefront media URLs for `next/image`; allowlist Netlify/Supabase hosts as backup.
- [x] Netlify-safe storefront: `force-dynamic` on DB-backed shell routes; Payload pool `max: 3`; slim catalog `select` without Lexical bodies.
- [ ] Confirm homepage/PDP no longer 500/502 under Netlify after slim-catalog deploy; keep shop/images/featured green on `petzone.com.bd`.
- [ ] Review performance advisors individually; do not remove Payload-generated indexes without query evidence.
- [ ] Replace the in-memory rate limiter before any multi-instance/serverless production scale-out.
- [ ] Add authenticated browser checkout, customer account, address, order-detail, admin workflow, CSV round-trip, and preview tests.
- [ ] Verify 360, 390, 430, 600, 768, 820, 1024, 1366, 1440, and 1920 px in light and dark mode.
- [ ] Run the complete quality workflow and exactly one production smoke server before every deployment.
- [ ] Cut over production from Netlify to Hostinger standalone when ready; keep Netlify as preview/testing if useful.

Still deployment-dependent or intentionally deferred:

- CMS editing is live for About/legal/blog/shared settings and product details. Home, Vet Care, Shop, Brands, Offer Zone, Cart, Checkout, Account, Orders, Tracking, and Registration still contain code-owned page-shell/editorial copy; add constrained CMS blocks/application slots without moving authentication, pricing, payment, or inventory behavior into CMS.
- Finish variant option/image presentation, variant-specific tests, and variant-aware cancellation stock restoration before declaring variable products production-complete.
- Profile editing, authenticated password change, multiple saved addresses, protected order details, immutable order/payment events, and courier tracking are pending.
- Preview/draft routes, revalidation hooks, staff storefront admin bar, constrained layout blocks, and notification outbox are pending.
- Brevo transactional, marketing, newsletter, verification, and password-reset email is intentionally the final phase.
- Full authenticated browser order placement and Payload Admin CSV round-trip require valid local staff/customer credentials and controlled test records.
- Production responsive/browser verification must cover 360, 390, 430, 600, 768, 820, 1024, 1366, 1440, and 1920 px in light/dark mode.
- Supabase RLS/search-path and legacy performance advisors require a dedicated grants/policy audit; do not delete Payload-generated indexes or bulk-enable RLS blindly.
- Netlify homepage/PDP stability under full catalog SSR still needs production verification after the slim-catalog + force-dynamic fixes; shop can return 200 while home/PDP 500 if a page-specific CMS/render path still throws.
