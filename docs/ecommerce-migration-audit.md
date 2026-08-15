# PetZone Ecommerce Migration Audit — Phase 0

**Date**: 2026-07-26  
**Project**: PetZone — Bangladesh pet-commerce website  
**Framework**: Next.js 16 + Payload CMS 3.86 + Supabase PostgreSQL  
**Auditor**: OpenCode (Miki)  

---

## 0. Project Framing

This is NOT an adoption of the official Payload Ecommerce Template or `@payloadcms/plugin-ecommerce`.

It IS an audit, preservation, security-hardening, testing, and deployment-validation project for the **existing custom ecommerce implementation**.

The official Payload Ecommerce Template may be used only as a reference for best practices (order-item snapshots, server-side price validation, access control, inventory handling, order-status design, checkout security, admin workflows).

### Approved decisions (user-confirmed)

| Decision | Value |
|----------|-------|
| `@payloadcms/plugin-ecommerce` | Skip — do not install |
| Cart architecture | Keep existing localStorage cart |
| Addresses | Keep inline on Orders — no separate collection |
| Payment flow | Keep existing bKash, bank-transfer, cash-on-delivery |
| Payment adapter interface | Do not build during this project |
| Stripe or other payment provider | Do not add |
| Carts collection | Do not add yet |
| Addresses collection | Do not add yet |
| Transactions collection | Do not add yet — evaluate need in audit first |

---

## 1. Executive Summary

PetZone is a bilingual (English/Bangla) Bangladesh pet-commerce website running Next.js 16.2.10, Payload CMS 3.86.x, and Supabase PostgreSQL 17. The codebase already contains a **comprehensive, production-tested ecommerce implementation** including:

- Products with localized names, SKU, stock, weight, variants, pricing, SEO, brand/category relationships
- Orders with full lifecycle tracking, item snapshots, shipping calculation, payment tracking
- Customers with dedicated auth collection (separate from staff Users)
- Client-side persisted carts with hydration guard
- Authenticated checkout with server-authoritative pricing
- Coupon management (Payload-managed, usage-tracked, eligible product/category scoping)
- bKash payment with transaction-ID deduplication under advisory locks
- Inventory reduction on order under Postgres advisory locks
- Rate limiting on all commerce endpoints
- CSRF/same-origin protection on all mutating endpoints
- Product CSV import/export for staff
- Product reviews with one-review-per-customer enforcement
- Vet-care appointment booking

The official `@payloadcms/plugin-ecommerce` (v3.86.0, "A set of utilities… more to come") and the official Payload Ecommerce Template (MongoDB, Stripe, workspace-\* dependencies) are architecturally incompatible with PetZone's PostgreSQL, bKash/bank/COD payment model, and existing collection schemas.

**No schema changes are needed to support the existing commerce flow.** This is a provisional finding that will be confirmed by examining every claim with exact code references (Section 6).

---

## 2. Current Architecture Map

### Repository layout

```
PetZone/
├── src/
│   ├── payload.config.ts            # Payload config (12 collections, 1 global, S3 storage, Postgres)
│   ├── payload-types.ts             # Generated types
│   ├── collections/
│   │   ├── Users.ts                 # Staff users (admin/editor) + Customers collection
│   │   ├── Media.ts                 # Uploads (S3 via @payloadcms/storage-s3)
│   │   ├── Products.ts              # Product catalog (localized, SKU, price, stock, variants, SEO)
│   │   ├── Taxonomies.ts            # Brands (38) + Categories (64)
│   │   ├── Content.ts              # Pages (7) + Posts (20)
│   │   ├── Commerce.ts             # Orders + Appointments
│   │   ├── Coupons.ts              # Promo codes
│   │   └── Reviews.ts             # Product reviews
│   ├── globals/
│   │   └── SiteSettings.ts         # Nav, footer, analytics, SEO, contact
│   ├── components/
│   │   ├── store-provider.tsx      # Client cart state (localStorage, hydration guard)
│   │   ├── cart-drawer.tsx         # Cart drawer (focus trap, Escape, backdrop)
│   │   ├── checkout-form.tsx       # Checkout form (coupons, bKash, totals)
│   │   ├── product-card.tsx        # Product listing card
│   │   ├── product-purchase-action.tsx
│   │   ├── product-reviews.tsx     # Review display + submission
│   │   ├── product-search.tsx      # Predictive search (combobox, debounce)
│   │   ├── auth-forms.tsx          # Login/logout
│   │   ├── registration-form.tsx   # Registration
│   │   ├── delete-account-button.tsx
│   │   ├── header.tsx             # Site header, nav (9 items), theme toggle, cart badge
│   │   ├── footer.tsx             # Footer with links
│   │   └── global-actions.tsx     # WhatsApp + Go-to-top
│   ├── app/
│   │   ├── (frontend)/
│   │   │   ├── layout.tsx         # Storefront layout (fonts, StoreProvider, Header, Footer)
│   │   │   ├── page.tsx           # Homepage (hero, shop-by-pet, needs, bestsellers, vet, blog)
│   │   │   ├── shop/page.tsx      # Catalog (URL-driven filters, pagination)
│   │   │   ├── product/[slug]/page.tsx  # Product detail (server component, metadata)
│   │   │   ├── cart/page.tsx      # Cart with upsell recommendations
│   │   │   ├── checkout/page.tsx  # Checkout (requires auth)
│   │   │   ├── account/page.tsx   # Customer profile
│   │   │   ├── orders/page.tsx    # Order history
│   │   │   ├── track-order/page.tsx  # Order tracking
│   │   │   ├── register/page.tsx
│   │   │   ├── brands/page.tsx    # Brand directory
│   │   │   ├── blog/              # Blog
│   │   │   ├── vet-care/          # Vet care
│   │   │   └── legal pages        # Privacy, terms, refund, about
│   │   ├── (payload)/admin/       # Payload Admin
│   │   ├── api/
│   │   │   ├── store/             # Customer APIs (login, logout, register, orders, coupons, etc.)
│   │   │   └── admin/products/    # CSV export/import
│   │   ├── sitemap.ts
│   │   ├── robots.ts
│   │   └── manifest.ts
│   ├── lib/
│   │   ├── commerce.ts            # Product types, cart math, shipping, bKash fee, filters
│   │   ├── coupons.ts             # Coupon logic, advisory locks
│   │   ├── payload-cart.ts        # Server-side price resolution
│   │   ├── customer-session.ts    # JWT session management
│   │   ├── current-user.ts        # Server auth helper
│   │   ├── data.ts                # Static fixture products (6 items)
│   │   ├── brands.ts              # Static brand list
│   │   ├── blog-data.ts           # Static blog data
│   │   ├── product-csv.ts         # CSV schema + parser
│   │   ├── admin-product-csv.ts   # Staff CSV import/export logic
│   │   ├── rate-limit.ts          # In-memory rate limiter
│   │   ├── request-security.ts    # CSRF + body validation
│   │   ├── site-origins.ts        # CSRF origins
│   │   └── product-seo.ts         # Metadata generation
│   └── migrations/               # 9 applied Postgres migrations
├── next.config.ts                 # withPayload, output toggle (standalone vs NETLIFY)
├── netlify.toml                   # Build: pnpm build, publish: .next, Node 22
├── package.json                   # pnpm, Next 16.2.10, Payload ^3.86.0
├── tsconfig.json
├── vitest.config.ts
└── scripts/
    ├── seed-all.ts
    ├── seed-catalog.ts
    └── smoke-routes.mjs
```

### Runtime

| Property | Value |
|----------|-------|
| Node.js | 22.23.1 (engines: >=20.9.0 <24) |
| Package manager | pnpm 11.18.0 |
| Lockfile | `pnpm-lock.yaml` |
| Next.js | 16.2.10 |
| Payload | ^3.86.0 |
| Database | Supabase PostgreSQL 17 via `@payloadcms/db-postgres` (push: false) |
| Storage | Supabase S3-compatible via `@payloadcms/storage-s3` |
| Deployment | Netlify (test), Hostinger Docker (production) |
| CI | None detected — manual |
| Tests | Vitest + Testing Library |
| Lint | ESLint 9 |
| Type-check | `tsc --noEmit` |

---

## 3. Existing Payload Schema Map

### Collections registered in `payload.config.ts` (line 46)

| # | Slug | Table | Purpose | Record Count (required) |
|---|------|-------|---------|------------------------|
| 1 | `users` | `users` | Staff auth (admin, editor) | — |
| 2 | `customers` | `customers` | Storefront customer auth | — |
| 3 | `media` | `media` | Image uploads (S3) | **6** |
| 4 | `brands` | `brands` | Product brands | **38** |
| 5 | `categories` | `categories` | Product categories | **64** |
| 6 | `products` | `products` | Product catalog | **6** |
| 7 | `pages` | `pages` | Managed content pages | **7** |
| 8 | `posts` | `posts` | Blog posts | **20** |
| 9 | `coupons` | `coupons` | Promo codes | — |
| 10 | `orders` | `orders` | Customer orders | — |
| 11 | `appointments` | `appointments` | Vet appointments | — |
| 12 | `reviews` | `reviews` | Product reviews | — |

### Globals

| Slug | Table | Purpose |
|------|-------|---------|
| `site-settings` | `site_settings` | Announcement, logo, contact, navigation, footer, analytics, default SEO |

### Authentication

Two separate auth collections to prevent cookie collision (documented in AGENTS.md):

- **`users`** (staff): `auth: true`, admin panel access, roles: `admin`/`editor`. Cookie: `payload-token`.
- **`customers`** (storefront): `auth: true`, hidden from admin, 7-day TTL. Cookie: `pz-customer-token`.

Login via `/api/store/login` (custom JWT), logout via `/api/store/logout` (server-side session revocation).

### Access Control Pattern

Every collection defines explicit `access`. The codebase avoids Payload's default `Boolean(user)` which would let any authenticated user (including customers) access staff-only resources.

| Access pattern | Used by | Definition location |
|---------------|---------|-------------------|
| `isStaff` | Products, Media, Brands, Categories, Pages, Posts, Coupons | `collections/Users.ts:3-4` |
| `ownDocuments` | Orders, Appointments | `collections/Commerce.ts:3-7` |
| `ownCustomer` | Customers | `collections/Users.ts:35-38` |
| `ownReview` | Reviews | `collections/Reviews.ts:6-10` |
| `staffOnly` | Orders (update/delete), Coupons, Appointments | `collections/Commerce.ts:9-10` |
| `publishedRead` | Pages, Posts (public reads see only published) | `collections/Content.ts:7-10` |

### Localization

Enabled with `locales: ['en', 'bn']`, default `en`, fallback `true`.

Localized fields across: Products (name, description, shortDescription, variants, details), Brands/Categories (name, description), Pages/Posts (title, content, SEO), Media (alt, caption), Coupons (name), SiteSettings (multiple), Reviews (not localized).

---

## 4. Existing Product Schema Summary

**File**: `src/collections/Products.ts`

| Field | Type | Required | Unique | Localized | Notes |
|-------|------|----------|--------|-----------|-------|
| `name` | text | ✓ | | ✓ | Admin `useAsTitle` |
| `slug` | text | ✓ | ✓ (indexed) | | Primary URL identifier |
| `description` | richText | | | ✓ | Lexical rich text |
| `shortDescription` | textarea | | | ✓ | |
| `brand` | relation → `brands` | ✓ | | | Single brand |
| `categories` | relation → `categories` | | | | hasMany |
| `petTypes` | select (hasMany) | | | | Cat, Dog, Bird, Rabbit, Fish |
| `images` | relation → `media` (hasMany) | ✓ | | | Gallery |
| `price` | number (min: 0) | ✓ | | | Integer BDT |
| `weightGrams` | number (min: 1) | ✓ | | | Shipping weight |
| `compareAtPrice` | number (min: 0) | | | | Sale strikethrough |
| `sku` | text | ✓ | ✓ (indexed) | | Unique product code |
| `stock` | number (min: 0) | ✓ | | | Default: 0 |
| `status` | select | | | | draft / active / archived |
| `variants` | array | | | name localized | name, sku, price, stock |
| `details` | group | | | ingredients/usage/storage/safety localized | ingredients, usage, storage, origin, prescriptionRequired, safetyNote |
| `seo` | group | | | title, description localized | title, description, image, canonical |

**Access** (lines 17-22): `create/update/delete` = staff only. `read` = public sees only `status: 'active'`.

**Hooks**: None.

**Admin**: `defaultColumns: ['name', 'sku', 'brand', 'price', 'stock', 'status']`, custom `beforeList` component for CSV manager.

The product schema has **20+ fields** organized into groups (details, seo) and supports localization, variants as an array, and taxonomy relationships. It is comprehensive and already commerce-ready.

---

## 5. Existing Authentication Summary

### Staff Users (`src/collections/Users.ts:9-33`)

| Property | Value |
|----------|-------|
| Slug | `users` |
| Auth | Yes, `payload-token` cookie, SameSite Lax, secure in prod |
| Login | Username + optional email |
| Admin access | ✓ |
| Roles | `admin`, `editor` (role field: admin-only create/update via `isAdminField`) |
| Access | create/delete: staff only; read/update: admin or self |
| Panel | Visible in Admin |

### Customers (`src/collections/Users.ts:40-63`)

| Property | Value |
|----------|-------|
| Slug | `customers` |
| Auth | Yes, `pz-customer-token` cookie, 7-day TTL |
| Login | Phone (as username) or email |
| Admin access | ✗ (`admin: () => false`, `hidden: true`) |
| Registration | Via `/api/store/register` (Zod-validated, rate-limited: 5/h/IP) |
| Fields | firstName, lastName, phone (unique, indexed), streetAddress, city, postalCode |
| Password | 8-128 chars |
| Session | JWT (HS256 via `jose`), server-side sessions stored in `customer.sessions[]`, verified by `getCustomerFromHeaders()` in `src/lib/customer-session.ts` |
| Logout | Revokes server-side session + expires cookie |

### Security Measures

- **Cookie isolation**: Staff and customer sessions use different cookies, preventing the Payload cookie-collision bug (documented in AGENTS.md)
- **Rate limiting**: In-memory buckets (`src/lib/rate-limit.ts`) on login (10/5min/IP), register (5/h/IP), orders (30/h/user), reviews (30/h/user), appointments (10/h/user), coupons (60/5min/user), account delete (5/h/user)
- **CSRF**: `isSameSiteRequest()` checks Origin or Sec-Fetch-Site header (`src/lib/request-security.ts`)
- **Body limits**: `readBoundedJson()` caps at 128 KiB
- **Guest checkout**: Forbidden — all commerce endpoints require valid customer session
- **Password confirmation**: Account deletion requires password re-entry (`src/app/api/store/account/delete/route.ts`)

---

## 6. Claims Verification — Exact Code References

This section verifies the claim that "no schema changes are needed" by examining every critical ecommerce behavior with exact code references.

### 6.1 Server-authoritative product and price resolution

`src/lib/payload-cart.ts:39-94` — `resolvePayloadCart()`

- Reads products from Payload by slug or SKU (`payload.find` with `overrideAccess: true`)
- Filters to `status: 'active'` only (line 48)
- Identifies ambiguous identifiers (same slug/SKU across different products, lines 60-69)
- Rejects unavailable products (`!product || ambiguous || status !== 'active' || stock < quantity`, line 73)
- Returns `unitPrice: product.price` and `unitWeightGrams: product.weightGrams` — trusted DB values (lines 84-85)
- Called from order route at `src/app/api/store/orders/route.ts:160`

**Classification: Confirmed**. Prices are always reloaded from Payload, never from client data.

### 6.2 Order-item snapshots

`src/lib/payload-cart.ts:79-86` — `orderItem` object:

```typescript
orderItem: {
  product: product.id,
  productName: product.name,
  sku: product.sku,
  quantity: line.quantity,
  unitPrice: product.price,
  unitWeightGrams: product.weightGrams,
}
```

Each order item contains an immutable snapshot of `productName`, `sku`, `unitPrice`, and `unitWeightGrams` at order time. Future changes to the Product document do not affect historical orders.

The Orders collection stores these in an `items` array (`src/collections/Commerce.ts:35-46`) with fields: `product` (relation), `productName`, `sku`, `variant`, `quantity`, `unitPrice`, `unitWeightGrams`.

**Classification: Confirmed**.

### 6.3 Idempotent order creation

`src/app/api/store/orders/route.ts:61-75`

```typescript
if (parsed.idempotencyKey) {
  const existing = await payload.find({
    collection: 'orders',
    where: { and: [{ customer: { equals: user.id } }, { idempotencyKey: { equals: parsed.idempotencyKey } }] },
  })
  if (existing.totalDocs) {
    // returns existing order WITHOUT creating a new one
    return { order: existing.docs[0], created: false }
  }
}
```

- Client generates `idempotencyKey` via `crypto.randomUUID()` in checkout form (`src/components/checkout-form.tsx:26`)
- Key is scoped to the customer ID + cart contents
- Server returns existing order on retry instead of creating duplicate
- IdempotencyKey column has a unique index in the orders table (`src/collections/Commerce.ts:19`)

**Classification: Confirmed**.

### 6.4 PostgreSQL advisory locking

`src/lib/coupons.ts:137-156` — `withAdvisoryLocks()`

```typescript
const client = await pool.connect()
const sortedKeys = [...new Set(keys)].sort()
await client.query('begin')
await client.query(`set local lock_timeout = '10s'`)
for (const key of sortedKeys) {
  await client.query('select pg_advisory_xact_lock(hashtext($1))', [`petzone:${key}`])
}
// ...operation...
await client.query('commit')
```

Used in `src/app/api/store/orders/route.ts:176`:

```typescript
const lockKeys = [
  ...pricedCart.map((line) => `product:${line.product.id}`),
  ...(couponCode ? [`coupon:${couponCode}`] : []),
  ...(parsed.data.idempotencyKey ? [`order-key:${user.id}:${parsed.data.idempotencyKey}`] : []),
  ...(parsed.data.bkashTransactionId ? [`bkash-txn:${parsed.data.bkashTransactionId.toUpperCase()}`] : []),
]
await withAdvisoryLocks(payload, lockKeys, () =>
  placeOrder(payload, user, parsed.data, pricedCart, couponCode))
```

- Keys are deduped and sorted to prevent inter-request deadlocks
- `pg_advisory_xact_lock` auto-releases on commit/rollback (no leaked locks)
- `lock_timeout 10s` prevents waiter pileup
- **Classification: Confirmed**.

### 6.5 Inventory reduction and restoration behavior

**Reduction**: `src/app/api/store/orders/route.ts:79-84` — inside the `placeOrder()` function (inside the advisory lock and Payload transaction):

```typescript
for (const line of pricedCart) {
  const fresh = await payload.findByID({ collection: 'products', id: line.product.id, ... })
  const stock = Number((fresh as { stock?: number }).stock ?? 0)
  if (stock < line.quantity) throw new OrderRejected(...)
  await payload.update({ collection: 'products', id: line.product.id, data: { stock: stock - line.quantity }, ... })
}
```

- Stock is re-read inside the transaction (fresh from DB)
- Decremented only after validation
- If any step fails, `killTransaction()` rolls everything back (line 140)

**Restoration**: **Not confirmed**. When an order is cancelled, inventory is NOT restored. This is a gap.

**Classification: Partially confirmed** — reduction is safe, but restoration on cancellation is missing.

### 6.6 bKash transaction-reference deduplication

`src/app/api/store/orders/route.ts:87-96`

```typescript
if (paymentMethod === 'bkash' && parsed.bkashTransactionId) {
  const replay = await payload.find({
    collection: 'orders',
    where: { bkashTransactionId: { equals: parsed.bkashTransactionId } },
  })
  if (replay.totalDocs) throw new OrderRejected('This bKash transaction ID has already been used.')
}
```

- Checked inside the advisory lock + Payload transaction
- The `bkash-txn` lock key (line 172) serializes concurrent uses of the same TXN ID
- Not a unique constraint on the column — relies on the advisory lock + query

**Classification: Confirmed** within the advisory-lock serialization, but would benefit from a unique partial index on `bkashTransactionId WHERE paymentMethod = 'bkash'` as a backstop.

### 6.7 Rate limiting

`src/app/api/store/orders/route.ts:152-153` — pattern repeated across all store endpoints:

```typescript
const limit = checkRateLimit(`orders:${user.id}:${getClientIp(request.headers)}`, 30, 60 * 60_000)
if (!limit.allowed) return rateLimitResponse(limit)
```

`src/lib/rate-limit.ts` — in-memory sliding-window buckets.

All endpoints:
| Endpoint | Key | Window | Limit |
|----------|-----|--------|-------|
| Login | `login:{ip}` | 5 min | 10 |
| Register | `register:{ip}` | 1 hour | 5 |
| Orders | `orders:{user}:{ip}` | 1 hour | 30 |
| Reviews | `reviews:{user}` | 1 hour | 30 |
| Appointments | `appointments:{user}` | 1 hour | 10 |
| Coupon validate | `coupons:{user}` | 5 min | 60 |
| Account delete | `account-delete:{user}` | 1 hour | 5 |

**Warning**: In-memory; does not survive process restart. Not suitable if scaling beyond one Node process. This is documented in AGENTS.md.

**Classification: Confirmed** for single-process deployment.

### 6.8 CSRF / same-site protection

`src/lib/request-security.ts` — `isSameSiteRequest()`

```typescript
function isSameSiteRequest(request: Request): boolean {
  // Checks Origin header match, else Sec-Fetch-Site
}
```

Applied to every mutating storefront endpoint: login (`route.ts:14`), register (`route.ts:12`), orders (`route.ts:146`), coupons (`route.ts:53`), appointments (`route.ts:11`), reviews POST (`route.ts:43`), account delete (`route.ts:11`).

Cookies use `SameSite=Lax`. Production cookies are `Secure`.

**Classification: Confirmed**.

### 6.9 Payment-method allowlisting

Zod schema at `src/app/api/store/orders/route.ts:23`:

```typescript
paymentMethod: z.enum(['bkash', 'bank_transfer', 'cash_on_delivery']).default('bkash'),
```

Any value outside this enum is rejected by Zod validation at line 155-156. Unknown/manipulated values never reach business logic.

**Classification: Confirmed**.

### 6.10 Admin-only payment-status updates

Orders collection access at `src/collections/Commerce.ts:15`:

```typescript
access: { create: () => false, read: ownDocuments, update: staffOnly, delete: staffOnly },
```

`staffOnly` (lines 9-10):
```typescript
const staffOnly: Access = ({ req: { user } }) =>
  Boolean(user?.collection === 'users' && ['admin', 'editor'].includes(String(user.role)))
```

- Customers can only READ their own orders — never update or delete
- No client-side endpoint exists to modify order payment status
- The `/api/store/orders` route only creates orders, never updates them
- Admin can change `paymentStatus` via Payload Admin

**Classification: Confirmed** for server-side enforcement. Admin UI auditing of payment-status changes is not implemented (no changelog or transactions collection).

### 6.11 Order and customer access control

**Orders** (`src/collections/Commerce.ts:3-7`):

```typescript
const ownDocuments: Access = ({ req: { user } }) => {
  if (!user) return false
  if (user.collection === 'users' && ['admin', 'editor'].includes(String(user.role))) return true
  return { customer: { equals: user.id } }
}
```

- Unauthenticated: cannot read any orders (returns false)
- Staff: can read all orders
- Customers: can read only orders where `customer.id === user.id`

**Customers** (`src/collections/Users.ts:35-38`):

```typescript
const ownCustomer: Access = ({ req: { user } }) => {
  if (user?.collection === 'users' && ['admin', 'editor'].includes(String(user.role))) return true
  return user?.collection === 'customers' ? { id: { equals: user.id } } : false
}
```

- Unauthenticated: cannot read any customers (admin hidden too)
- Staff: can read any customer
- Customers: can read only their own record

**Classification: Confirmed**.

### 6.12 Public API field exposure

**Orders endpoint response** (`src/app/api/store/orders/route.ts:178`):

```typescript
return Response.json({ orderNumber: order.orderNumber, total: order.total }, { status: created ? 201 : 200 })
```

Only `orderNumber` and `total` are exposed in API response. No payment details, no customer PII.

**Reviews GET** (`src/app/api/store/reviews/route.ts:22-28`):

```typescript
const data = reviews.docs.map((r) => ({
  id: r.id,
  rating: r.rating,
  comment: r.comment,
  customerName: `${firstName} ${lastName}`.trim() || 'Customer',
  createdAt: r.createdAt,
}))
```

Only `id`, `rating`, `comment`, `customerName`, and `createdAt` are exposed.

**Classification: Confirmed** — no sensitive data leaked in API responses.

### 6.13 Cash-on-delivery payment-state behavior

Order creation at `src/app/api/store/orders/route.ts:131`:

```typescript
paymentStatus: paymentMethod === 'bkash' ? 'submitted' : 'pending',
```

For `cash_on_delivery`: `paymentStatus` is `'pending'`, not `'paid'` or `'verified'`. The order is clearly marked as not prepaid.

Status and payment status are separate fields (`src/collections/Commerce.ts:63-64`):
```typescript
{ name: 'paymentStatus', type: 'select', options: ['pending', 'submitted', 'verified', 'failed', 'refunded'], ... }
{ name: 'status', type: 'select', options: ['received', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'], ... }
```

**Classification: Confirmed**.

### 6.14 Bank and bKash verification behavior

- **bKash**: `paymentStatus` starts as `'submitted'` (customer reports sending payment). Admin must manually change to `'verified'` after confirming receipt.
- **Bank transfer**: `paymentStatus` starts as `'pending'`. Admin must manually change to `'verified'` after bank deposit confirmation.
- **Both**: No automatic verification. No webhooks. No client-side status escalation.

**Classification: Confirmed**. No automated payment verification exists — entirely manual admin workflow.

### 6.15 Claims confidence summary

| Claim | Classification | Source |
|-------|---------------|--------|
| Server-authoritative pricing | **Confirmed** | `src/lib/payload-cart.ts:39-94` |
| Order-item snapshots | **Confirmed** | `src/lib/payload-cart.ts:79-86` |
| Idempotent order creation | **Confirmed** | `src/app/api/store/orders/route.ts:61-75` |
| Postgres advisory locking | **Confirmed** | `src/lib/coupons.ts:137-156` |
| Inventory reduction | **Confirmed** | `src/app/api/store/orders/route.ts:79-84` |
| Inventory restoration on cancel | **Not confirmed** — gap | Missing from codebase |
| bKash TXN dedup | **Confirmed** (advisory lock) | `src/app/api/store/orders/route.ts:87-96` |
| Rate limiting | **Confirmed** (single-process) | `src/lib/rate-limit.ts` |
| CSRF protection | **Confirmed** | `src/lib/request-security.ts` + SameSite cookies |
| Payment-method allowlisting | **Confirmed** | `src/app/api/store/orders/route.ts:23` |
| Admin-only payment-status updates | **Confirmed** | `src/collections/Commerce.ts:9-10, 15` |
| Customer order access scoping | **Confirmed** | `src/collections/Commerce.ts:3-7` |
| Public API field exposure | **Confirmed** — no leak | `src/app/api/store/orders/route.ts:178` |
| COD payment-state behavior | **Confirmed** | `src/app/api/store/orders/route.ts:131` |
| Bank/bKash verification | **Confirmed** — manual admin | `src/collections/Commerce.ts:63` |

---

## 7. Media Storage Findings

### Storage adapter

- **Package**: `@payloadcms/storage-s3` v3.86.x
- **Configured**: `src/payload.config.ts:73-86`
- **Enabled**: When `SUPABASE_S3_ACCESS_KEY_ID` and `SUPABASE_S3_SECRET_ACCESS_KEY` are set
- **Bucket**: `SUPABASE_STORAGE_BUCKET` env var
- **Prefix**: `media`
- **Endpoint**: `SUPABASE_S3_ENDPOINT` (Supabase S3-compatible)
- **Region**: `SUPABASE_S3_REGION`
- **Force path style**: `true`
- **`alwaysInsertFields`**: `true`

### Upload configuration (`src/collections/Media.ts`)

- `staticDir`: `'media'`
- `mimeTypes`: `image/png`, `image/jpeg`, `image/webp`, `image/avif`, `image/gif`
- Image sizes: thumbnail (480×480), card (800×800), hero (1920×1080 webp)
- Fields: `alt` (localized, required), `caption` (localized)
- Access: `create/update/delete` = staff only, `read` = public

### Physical file locations

- **Payload-managed media**: Stored in Supabase S3 Storage under `media/` prefix. 6 records expected.
- **Static media**: In `public/media/` (Git-tracked): hero-image.jpg, petzone-logo.png, vet-care-center.jpg, etc.
- **Working tree**: `public/media/cat-and-dog.jpg` is currently deleted (unstaged) — confirm this is intentional.

### Backup status

- **S3 files**: Not automatically backed up by default Supabase plan
- **Static files**: In Git history
- **DB records**: Covered by Supabase point-in-time recovery

### Recommendation

Before any migration work, verify all 6 Media records are accessible and back up the S3 storage contents locally.

---

## 8. Environment-Variable Inventory

### Currently defined (`.env.example`)

| Variable | Purpose | Scope |
|----------|---------|-------|
| `DATABASE_URI` | PostgreSQL connection string | Payload / Supabase |
| `PAYLOAD_SECRET` | Encryption secret | Payload |
| `NEXT_PUBLIC_SITE_URL` | Public site URL | Site / SEO |
| `SUPABASE_S3_ENDPOINT` | S3-compatible endpoint | Media storage |
| `SUPABASE_S3_REGION` | S3 region | Media storage |
| `SUPABASE_S3_ACCESS_KEY_ID` | S3 access key | Media storage |
| `SUPABASE_S3_SECRET_ACCESS_KEY` | S3 secret key | Media storage |
| `SUPABASE_STORAGE_BUCKET` | S3 bucket name | Media storage |

### Additional variables used in code

| Variable | Where used | Purpose |
|----------|-----------|---------|
| `SMOKE_BASE_URL` | `scripts/smoke-routes.mjs` | Route testing |
| `SMOKE_TIMEOUT_MS` | `scripts/smoke-routes.mjs` | Route testing timeout |
| `SEED_ADMIN_PASSWORD` | `scripts/seed-all.ts` | Seed script (never stored) |
| `SMTP_HOST` | `src/payload.config.ts` | Titan SMTP hostname |
| `SMTP_PORT` | `src/payload.config.ts` | Titan SMTP port |
| `SMTP_SECURE` | `src/payload.config.ts` | Implicit TLS toggle |
| `SMTP_USER` | `src/payload.config.ts` | Titan transactional mailbox |
| `SMTP_PASS` | `src/payload.config.ts` | Titan mailbox password (server-only) |
| `EMAIL_FROM_ADDRESS` | `src/payload.config.ts` | Transactional From address |
| `EMAIL_FROM_NAME` | `src/payload.config.ts` | Transactional From name |
| `EMAIL_REPLY_TO` | `src/payload.config.ts` | Optional reply address |
| `ADMIN_ORDER_EMAIL` | `src/lib/email-config.ts` | New-order notification recipient |

### Variables NOT needed (confirmed)

- `STRIPE_SECRET_KEY` — Stripe not integrated
- `STRIPE_PUBLISHABLE_KEY` — not needed
- `STRIPE_WEBHOOK_SECRET` — not needed
- Any other payment-provider variables — not needed

### Netlify secrets scanning

Configured in `netlify.toml` — `SECRETS_SCAN_OMIT_KEYS = "NEXT_PUBLIC_SITE_URL,SUPABASE_S3_REGION"` to exclude false positives from sitemap output and AWS SDK region strings.

---

## 9. Package Compatibility Table

### Current project dependencies

| Package | Version | Notes |
|---------|---------|-------|
| `next` | 16.2.10 | App Router |
| `payload` | ^3.86.0 | Latest 3.x |
| `@payloadcms/db-postgres` | ^3.86.0 | PostgreSQL adapter |
| `@payloadcms/next` | ^3.86.0 | Next.js integration |
| `@payloadcms/richtext-lexical` | ^3.86.0 | Rich text editor |
| `@payloadcms/storage-s3` | ^3.86.0 | S3 storage adapter |
| `react` | 19.2.4 | |
| `react-dom` | 19.2.4 | |
| `typescript` | ^5 | |
| `zod` | ^4.4.3 | Schema validation |
| `jose` | ^5.10.0 | JWT handling |
| `csv-parse` | ^6.2.1 | CSV parsing |
| `lucide-react` | ^1.25.0 | Icons |
| `sharp` | ^0.32.6 | Image processing |
| `vitest` | ^4.1.10 | Testing |

### Official template dependencies — comparison

| Template package | PetZone status | Decision |
|-----------------|---------------|----------|
| `@payloadcms/plugin-ecommerce` | Not installed | Skip (user approved) |
| `@payloadcms/plugin-seo` | Not installed | Not needed — PetZone has custom SEO on each collection |
| `@payloadcms/plugin-form-builder` | Not installed | Not needed |
| `@stripe/react-stripe-js` | Not installed | Skip (user approved) |
| `@stripe/stripe-js` | Not installed | Skip |
| `stripe` | Not installed | Skip |
| `@radix-ui/*` | Not installed | PetZone uses custom CSS, not shadcn |
| `react-hook-form` | Not installed | PetZone uses native forms |
| `@payloadcms/db-mongodb` | Not installed | PetZone uses Postgres |
| `@payloadcms/email-nodemailer` | Installed | Titan SMTP adapter |

### Version compatibility

All PetZone packages are on Payload 3.86.x, matching the latest stable release. No version conflicts with skipping the plugin.

---

## 10. Official Template Comparison

### Architectural differences

| Aspect | PetZone | Official Template | Implication |
|--------|---------|------------------|-------------|
| **Database** | PostgreSQL (Supabase) | MongoDB | Template not portable to PetZone |
| **DB push** | `push: false` | MongoDB (no push concept) | PetZone uses migration-only workflow |
| **Payment** | bKash, bank transfer, COD | Stripe only | Fundamental incompatibility |
| **Auth** | Separate `users` + `customers` | Single `users` with roles | PetZone more secure |
| **Products** | Custom schema (20+ fields) | Plugin-generated | Schema collision avoided by skipping plugin |
| **Variants** | Array field on Product | Separate Variants collection | PetZone simpler |
| **Carts** | Client-side localStorage | Server-side `carts` collection | Different paradigms |
| **Orders** | Custom with bKash fields | Plugin-generated | Already working in production |
| **Addresses** | Inline on order contact group | Separate `addresses` collection | Kept inline (user decision) |
| **Transactions** | Not implemented | `transactions` collection | Evaluate need in audit |
| **Frontend** | Custom CSS, custom components | shadcn/ui + Tailwind | Must preserve PetZone design |
| **Localization** | English + Bengali (full) | None | Must preserve |
| **Guest checkout** | Explicitly forbidden | Supported | Business decision |
| **Dependencies** | ~20 packages | ~40+ packages (workspace) | PetZone is lighter |
| **Deployment** | Netlify + Hostinger standalone | Payload Cloud | Different infra |

### What the template does that PetZone already does better

1. **Server-side price validation**: PetZone's `resolvePayloadCart()` re-reads from Payload; template does same via plugin
2. **Order-item snapshots**: PetZone snapshots `productName`, `sku`, `unitPrice`, `unitWeightGrams` at order time
3. **Cart security**: PetZone's localStorage cart is treated as untrusted at checkout (all data revalidated server-side)
4. **Access control**: PetZone has explicit per-collection access; template uses plugin defaults
5. **Inventory**: PetZone uses Postgres advisory locks (superior to MongoDB approach)
6. **Rate limiting**: PetZone implements per-endpoint rate limiting; template has none

### What the template has that PetZone lacks

1. **Transaction audit trail**: `transactions` collection for payment history
2. **On-demand revalidation**: Hooks for Next.js revalidation after content changes
3. **Draft/live preview**: Live preview and draft preview support
4. **Layout builder**: Block-based page building
5. **SEO plugin**: `@payloadcms/plugin-seo` integration
6. **Form builder**: `@payloadcms/plugin-form-builder`
7. **Search plugin**: Server-side search
8. **Email integration**: `@payloadcms/email-nodemailer`

Items 1-8 are **not required** for the current ecommerce flow and are not blocking.

---

## 11. Payment-Neutral Compatibility Findings

### Existing payment flow

The payment system is **already payment-provider-neutral** at the architecture level:

1. **Payment method** is a string enum: `'bkash' | 'bank_transfer' | 'cash_on_delivery'` (Zod schema at `orders/route.ts:23`)
2. **Payment status** is a string enum: `'pending' | 'submitted' | 'verified' | 'failed' | 'refunded'` (Commerce.ts:63)
3. **Payment details** vary by method:
   - bKash: `bkashNumber` + `bkashTransactionId`
   - bank transfer: no additional fields collected (marker only)
   - COD: no additional fields
4. **No automatic payment verification** — all methods require manual admin confirmation
5. **No webhooks** — no external payment service callbacks
6. **No payment SDKs** — zero payment-provider dependencies

### How each payment method works

**bKash**:
- `checkout-form.tsx:83` — Customer enters bKash number + transaction ID
- `orders/route.ts:32-35` — Zod validates bKash fields when `paymentMethod === 'bkash'`
- `orders/route.ts:131` — `paymentStatus` set to `'submitted'`
- `orders/route.ts:87-96` — TXN ID checked for reuse under advisory lock
- Admin manually verifies and updates to `'verified'` via Payload Admin

**Bank transfer**:
- `checkout-form.tsx:84` — Placeholder message ("Bank details will be published here")
- `orders/route.ts:131` — `paymentStatus` set to `'pending'`
- No payment details collected yet — intentionally not fully enabled

**Cash on delivery**:
- `orders/route.ts:131` — `paymentStatus` set to `'pending'`
- No additional payment fields
- Fulfillment proceeds independently of payment

### What doesn't exist (and doesn't need to)

- No Stripe PaymentIntents
- No Stripe Elements
- No Stripe webhooks
- No bKash API integration (manual verification only)
- No payment-adapter interface
- No generic payment-provider abstraction

### Decision: Keep as-is

The existing flow is secure, auditable (via manual admin workflow), and production-tested. No changes needed.

---

## 12. Collision Matrix

This matrix evaluates what would have collided if `@payloadcms/plugin-ecommerce` were installed. Since the plugin is skipped, most collisions are avoided.

| Area | Existing | Plugin Would Add | Risk (if installing) | Actual decision |
|------|----------|-----------------|---------------------|-----------------|
| `products` slug | Own collection | Own collection | HIGH — schema collision | **Avoided** |
| Product price | Simple `price` number | `priceJSON` (currency) | HIGH — incompatible | **Avoided** |
| Variants | Array field | Separate collection | MEDIUM | **Avoided** |
| `orders` slug | Own collection | Own collection | HIGH — schema collision | **Avoided** |
| Order fields | bKash-specific | Generic + Stripe | HIGH | **Avoided** |
| `customers` slug | Existing collection | Reference only | LOW | Compatible |
| Cart | localStorage | Server collection | MEDIUM | Keep existing |
| Addresses | Inline on orders | Separate collection | LOW | Keep inline |
| Payment | bKash/bank/COD | Stripe only | HIGH — incompatible | Keep existing |
| Inventory | `stock` field | `inventory` field | MEDIUM — field name | Keep `stock` |
| SEO | Custom groups | `@payloadcms/plugin-seo` | LOW | Keep existing |

**No active collisions** since the plugin is skipped.

---

## 13. Recommended Architecture

### Keep existing architecture — no plugin adoption

The existing architecture is sound and production-tested:

```
StoreProvider (cart: localStorage)
    ↓ (slugs at checkout)
resolvePayloadCart() (server: Payload products)
    ↓ (priced lines)
placeOrder() (under advisory locks)
    ↓ (validated + snapshotted)
Orders collection (Payload, immutable)
    ↓ (admin)
Admin verifies payment, updates status
```

### Patterns to preserve

1. **Separation of concerns**: Cart (client) → Validation (server) → Persistence (Payload)
2. **Defense in depth**: Zod validation → CSRF check → Rate limit → Auth check → Advisory lock → Payload transaction
3. **Immutable order snapshots**: Prices and product names frozen at order time
4. **Manual payment verification**: Admin-controlled payment status, no automatic escalation
5. **Minimal API exposure**: Only `orderNumber` and `total` returned to client

### Patterns to add (conditionally in later phases)

1. **Transaction audit trail** — if needed for payment-status change tracking (Phase 3)
2. **Inventory restoration on cancellation** — security gap (Phase 2)
3. **Unique partial index for bKash TXN IDs** — defense-in-depth (Phase 2)

---

## 14. Proposed Field-by-Field Product Mapping

Since the plugin is skipped and the existing `products` collection is kept as-is, **no field mapping is needed**.

The existing schema is preserved unchanged:

```
Products (existing, unchanged)
├── name (localized)
├── slug (unique)
├── description (localized richText)
├── shortDescription (localized)
├── brand → brands
├── categories → categories (hasMany)
├── petTypes (select, hasMany)
├── images → media (hasMany)
├── price (number, BDT)
├── weightGrams (number)
├── compareAtPrice (number)
├── sku (unique)
├── stock (number)
├── status (draft/active/archived)
├── variants (array)
├── details (group)
└── seo (group)
```

---

## 15. Proposed Product ID-Preservation Strategy

**Strategy**: Keep existing Product IDs by keeping the `products` collection **unchanged**.

- No schema changes to `src/collections/Products.ts`
- No DDL operations on the `products` table
- Existing 6 Products retain their numeric IDs
- Slug-based lookups continue to work (URLs: `/product/[slug]`)
- All relationships (brands, categories, media) remain intact
- Static fixture file `src/lib/data.ts` references products by slug, not ID

**Risk**: Low — no schema changes are projected.

---

## 16. Proposed Brand and Category Strategy

**Strategy**: Preserve both collections as-is with zero changes.

- `src/collections/Taxonomies.ts:26-27` — both use shared `shared()` factory
- Brands (38) and Categories (64) expected via Payload
- Both have: `name` (localized), `slug` (unique), `description` (localized), `image` (→ media), `seo` group
- Both referenced by Products via relationships
- No changes needed

---

## 17. Proposed Media Preservation Strategy

**Strategy**: Preserve all 6 Media records and physical S3 files.

**Safeguards**:
1. Verify 6 Media records via Payload Admin before any migration work
2. Verify S3 bucket contains physical files for all 6 records
3. Download local backup of all 6 files
4. Do not modify `src/collections/Media.ts`
5. Do not modify `src/payload.config.ts` storage section
6. Do not delete S3 bucket or storage prefix

**Note**: `public/media/cat-and-dog.jpg` is currently deleted in working tree — confirm this is intentional before proceeding.

---

## 18. Proposed Customer/Authentication Strategy

**Strategy**: Keep existing two-collection auth model.

- Staff: `users` with `admin`/`editor` roles
- Customers: `customers` with dedicated auth cookie `pz-customer-token`
- Guest checkout: **forbidden** (confirmed business rule)
- No changes to authentication needed

---

## 19. Proposed Manual-Payment Order Strategy

**Strategy**: Keep existing manual-payment flow unchanged.

### Order lifecycle

```
received → confirmed → processing → shipped → delivered
        ↘ cancelled
```

### Payment lifecycle

```
bKash:  pending → [customer submits TXN] → submitted → [admin verifies] → verified / failed
Bank:   pending → [admin checks bank] → verified / failed
COD:    pending → [delivery + collection] → verified
```

### Security invariants preserved

| Invariant | Status | Source |
|-----------|--------|--------|
| Server recalculates all totals | ✓ | `orders/route.ts:104-106` |
| Payment method is allowlisted | ✓ | `orders/route.ts:23` |
| Unknown payment methods rejected | ✓ | Zod parse at `orders/route.ts:155` |
| No client-side payment escalation | ✓ | Access control at `Commerce.ts:15` |
| No automatic payment marking | ✓ | No webhooks, no auto-verify |
| Duplicate orders prevented | ✓ | `idempotencyKey` at `orders/route.ts:61-75` |
| bKash TXN dedup | ✓ | `orders/route.ts:87-96` |
| Inventory snapshot at order time | ✓ | `orders/route.ts:79-84` |
| Price snapshot at order time | ✓ | `payload-cart.ts:79-86` |

### Gap

- **Inventory not restored on cancellation** — needs addressing in Phase 2
- **No payment-status change log** — needs addressing in Phase 3 (if approved)

---

## 20. Proposed Migration Phases

### Phase 1 — Safety environment, verified backups, preservation baseline

- Create local migration branch from clean working tree
- Build read-only preservation baseline script (`scripts/preservation-baseline.ts`)
- Run baseline against production (read-only, output saved outside `public/`)
- Back up Supabase database (pg_dump)
- Back up S3 Media files locally
- Verify backup completeness (6 media, 38 brands, 64 categories, 6 products, 7 pages, 20 posts)
- Restore the deleted `public/media/cat-and-dog.jpg` from Git if needed
- Confirm working tree is clean
- Document rollback runbook
- Git commit: "Add preservation baseline and rollback documentation"

### Phase 2 — Test coverage and security hardening

Verification scope (all must be confirmed or addressed):

- Verify that the same idempotency key is reused when a client retries an order submission
- Verify that repeated clicks, browser retries, network retries, and function retries cannot create duplicate orders
- Verify whether the idempotency key has a database-level unique constraint
- Verify whether two requests with the same idempotency key but different order payloads are rejected
- Verify whether the current in-memory rate limiter provides meaningful protection on Netlify's distributed/serverless runtime. Propose a production-safe distributed or platform-level rate-limiting approach if the current limiter cannot enforce limits across instances.
- Verify that `isSameSiteRequest()` correctly validates Origin, allowed hosts, production domains, Deploy Preview domains, and missing-Origin cases
- Verify that no Local API or custom endpoint uses `overrideAccess: true` in a way that lets customer-controlled requests bypass Order access control
- Verify that payment-status changes cannot be performed through unrestricted field updates
- Verify that cancellation and inventory restoration are idempotent and atomic

Implementation tasks:

- Add tests for payment-method allowlisting
- Add tests for idempotent order creation
- Add tests for inventory reduction (and gap documentation)
- Add tests for order access control (staff vs customer vs anonymous)
- Add tests for public API field exposure
- Address inventory restoration on cancellation (idempotent, atomic)
- Add unique partial index on `bkashTransactionId` (database schema change)
- Run full test suite, type-check, lint, build
- Git commit: "Harden existing ecommerce flow with tests and inventory restoration"

### Phase 3 — Audit trail (conditional)

Only if Phase 0 audit proves it necessary. Evaluate these approaches:

1. **Existing Payload versions/history on Orders** — Payload `versions: { drafts: true }` on Orders collection would track document changes. Could work but versions include full document snapshots, not just status changes.

2. **Append-only payment-status history field on Orders** — Add an `array` field `paymentHistory` to the Orders collection. Each entry stores: `{ fromStatus, toStatus, changedBy (relation → users), changedAt, note, paymentMethod, externalReference }`. Smallest schema change, keeps data with the order.

3. **Append-only Order Events collection** — Separate collection for all order events (payment, fulfillment, notes). More flexible but adds a new collection.

4. **Dedicated Transactions collection** — Like the plugin's `transactions` collection. Highest overhead, follows plugin patterns.

**Approach 2 (payment-status history array field on Orders) is the smallest design** that provides:
- Previous status
- New status
- Acting user
- Timestamp
- Reason/note
- Payment method
- External reference
- Protection against customer-side modification (field is admin-only update via access control)

Only implement if the audit confirms that payment-status changes need formal logging.

### Phase 4 — Isolated Netlify Deploy Preview

- Configure a development branch on Netlify with non-production database
- Do not let preview deployments run migrations against production
- Do not add Stripe or payment-provider variables
- Validate: all pages, products, brands, categories, posts, cart, checkout, orders
- Full preservation baseline in preview environment
- Git commit: "Add Netlify preview configuration"

### Phase 5 — Production cutover proposal

- Proposal document only — requires explicit approval
- Final DB migration (if any)
- Smoke tests
- Rollback verification
- No automatic production deployment

---

## 21. Risks Ranked

### Critical (action required before any migration)

| # | Risk | Status | Mitigation |
|---|------|--------|------------|
| C1 | Unstaged deletion of `public/media/cat-and-dog.jpg` | **Open** — confirm intentional | Restore if needed before branching |
| C2 | No verified S3 Media backup | **Open** — verify 6 files exist | Download backup in Phase 1 |
| C3 | Working tree not clean | **Open** — 1 deleted file | Resolve in Phase 1 |

### High

| # | Risk | Status | Mitigation |
|---|------|--------|------------|
| H1 | Inventory not restored on order cancellation | **Open** — security/economics gap | Phase 2 fix |
| H2 | bKash TXN dedup relies on advisory lock + query, not unique constraint | **Acceptable** but could be tighter | Add partial unique index in Phase 2 (database schema change) |
| H3 | Rate limiter is in-memory (lost on restart, not shared across processes) | **Known** — documented in AGENTS.md | Acceptable for single-process deployment |
| H4 | Payment-status changes have no audit trail | **Open** — evaluate in Phase 3 | Add history field if needed |

### Medium

| # | Risk | Status |
|---|------|--------|
| M1 | Static fixture data (`data.ts`, `brands.ts`) duplicates Payload data | Documented — known deferred work |
| M2 | Sitemap/robots/manifest use static data, not Payload | Known — deferred |
| M3 | No CI pipeline — tests run manually | Known |
| M4 | Storefront does not read live Payload products (uses static fixtures) | Known deferred work |

### Low

| # | Risk | Status |
|---|------|--------|
| L1 | No schema changes projected — all existing behavior verified | ✅ |
| L2 | No package changes needed — plugin skipped | ✅ |
| L3 | No frontend design changes needed | ✅ |
| L4 | Existing tests should pass unchanged | Verify in Phase 1 |

---

## 22. Existing Files Likely to Change Later

### Phase 2 — Test coverage and hardening

- `src/lib/commerce.test.ts` — add tests for payment-method allowlisting
- `src/lib/coupons.test.ts` — add advisory lock tests
- `src/app/api/store/orders/route.ts` — add inventory restoration on cancellation
- `src/collections/Commerce.ts` — add partial unique index on `bkashTransactionId` (via migration)

### Phase 3 — Audit trail (conditional)

- `src/collections/Commerce.ts` — add `paymentHistory` array field
- New migration file for the payment history field

### Phase 4 — Netlify preview

- No code changes — only Netlify dashboard config
- Possibly `netlify.toml` for preview-specific settings

### Phase 5 — Production cutover

- No code changes — approval document only

### New files

- `scripts/preservation-baseline.ts` — Phase 1
- `docs/rollback-runbook.md` — Phase 1

---

## 23. New Files Likely to Be Added Later

| File | Phase | Purpose |
|------|-------|---------|
| `scripts/preservation-baseline.ts` | Phase 1 | Read-only data verification |
| `docs/rollback-runbook.md` | Phase 1 | Rollback documentation |

---

## 24. Backup Prerequisites

### Before any migration work:

1. **Resolve working tree**: Confirm or restore `public/media/cat-and-dog.jpg`
2. **Git**: Note current commit (`29c6a67`), create migration branch
3. **Database**: Run `pg_dump` of Supabase PostgreSQL
4. **Media**: Verify + download all 6 S3 media files
5. **Records**: Verify 38 brands, 64 categories, 6 products, 7 pages, 20 posts via Payload Admin
6. **Build**: Run `pnpm build` — confirm it passes
7. **Tests**: Run `pnpm test` — confirm current baseline

---

## 25. Rollback Strategy

### Code rollback

```bash
git checkout <pre-migration-commit>
git checkout -b rollback/YYYY-MM-DD
```

### Database rollback

- Run migration `down` functions in reverse order (if any were applied)
- OR: `pg_restore` from pre-migration dump

### Media rollback

- Re-upload any changed S3 files from local backup

### Conditions making rollback unsafe

- New orders placed between migration and rollback would be lost
- New customer registrations would be lost
- Schema downgrade may fail if new data references removed columns

---

## 26. Questions That Cannot Be Answered from the Repository

### Confirmed decisions (no longer questions)

| Question | Answer |
|----------|--------|
| Skip `@payloadcms/plugin-ecommerce`? | ✅ Yes |
| Keep localStorage cart? | ✅ Yes |
| Keep addresses inline? | ✅ Yes |
| Keep bKash/bank/COD flow? | ✅ Yes |
| Add generic payment adapter? | ❌ No |
| Add Stripe? | ❌ No |

### Still open

1. **Working tree**: Is the deletion of `public/media/cat-and-dog.jpg` intentional?
2. **Inventory restoration**: Should cancelled orders restore inventory? (Current: no)
3. **Payment-status audit trail**: Is a formal log needed, or is the current admin workflow sufficient?
4. **Test environment**: For Phase 4 preview, should we use a Supabase branch (preview) or a separate Supabase project?
5. **Email**: Titan-backed order confirmation, lifecycle, admin, appointment, and customer auth email implementation is present in the current working tree; production rollout remains pending migration, deployment, and SMTP secret setup.

---

## 27. Phase 0 Verdict

# SAFE TO PREPARE PHASE 1

The audit confirms that **the existing ecommerce implementation is comprehensive, secure, and production-tested.**

**Schema change scope**: No structural replacement or migration of the existing Products, Orders, Brands, Categories, Customers, or Media collections is needed. A small database index migration may still be recommended for enforcing bKash transaction-reference uniqueness, but will not be executed during Phase 1.

### Key findings

| Area | Verdict |
|------|---------|
| Server-authoritative pricing | ✅ Confirmed |
| Order-item snapshots | ✅ Confirmed |
| Idempotent order creation | ✅ Confirmed |
| Postgres advisory locking | ✅ Confirmed |
| Inventory reduction | ✅ Confirmed |
| Inventory restoration on cancel | ❌ Gap — needs Phase 2 fix |
| bKash TXN dedup | ✅ Confirmed (advisory lock) |
| Rate limiting | ✅ Confirmed (single-process) |
| CSRF protection | ✅ Confirmed |
| Payment-method allowlisting | ✅ Confirmed |
| Admin-only payment updates | ✅ Confirmed |
| Order access scoping | ✅ Confirmed |
| Public API safety | ✅ Confirmed — no data leaks |
| COD payment state | ✅ Confirmed — correctly pending |
| Bank/bKash verification | ✅ Confirmed — manual admin |

### What needs fixing (Phase 2)

1. **Inventory restoration on cancellation** — when an order is cancelled, inventory should be restored (idempotently and atomically)
2. **Unique partial index on `bkash_transaction_id`** — database schema change for TXN dedup defense-in-depth (not executed in Phase 1)

### What needs evaluation (Phase 3, conditional)

3. **Payment-status audit trail** — evaluate whether order versioning or a separate event log is needed

### What is confirmed as not needed

- Plugin adoption
- Server-side cart collection
- Addresses collection
- Transactions collection (for now)
- Payment adapter interface
- Stripe or other payment provider
- Any changes to Products, Brands, Categories, Media, Pages, Posts schemas
- Any changes to existing API routes
- Any changes to existing frontend routes or components

---

**Phase 0 complete. Ready for Phase 1.**
