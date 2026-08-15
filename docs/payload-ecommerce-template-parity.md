# Payload Ecommerce Template Parity

Compared against Payload `main` commit `f47e78924371a03a41cbbcbbf2b05b4a92803689` (2026-07-26).

PetZone will implement useful template capabilities inside its existing custom Payload collections. The beta `@payloadcms/plugin-ecommerce` package is not installed because it would register conflicting `products` and `orders` collections, assumes a different schema, and its bundled checkout adapter is Stripe-specific. Feature parity does not require package parity.

## Status Legend

- **Implemented**: available in PetZone now.
- **Adapted**: equivalent behavior exists using PetZone's Bangladesh-specific architecture.
- **In progress**: implementation has started but is not complete.
- **Pending**: useful template capability still to implement.
- **Excluded**: intentionally not implemented because it conflicts with a locked business rule or is Stripe-only.
- **Not in template**: useful commerce work, but not a feature supplied by the official template.

## Commerce Parity

| Capability | Status | PetZone decision |
| --- | --- | --- |
| CMS-backed product catalog | **Implemented** | Active Payload products now drive home merchandising, shop, predictive search, offers, product pages, cart recommendations, and sitemap. |
| CMS-backed brand directory | **Implemented** | Brand filters and `/brands` now read Payload brands. |
| Product search and filtering | **Implemented** | URL-driven query, brand, pet, and price filters; client results use the live Payload catalog. |
| Product sorting | **Pending** | Add URL-driven title and price sorting. |
| Product detail and stock state | **Implemented** | CMS price, media, localized copy, compare-at price, stock, SEO, and related products. |
| Product image gallery | **Pending** | Current storefront displays the first CMS image only. |
| Product variants | **In progress** | Admin schema has variant rows, but selection, cart identity, pricing, stock locking, and order snapshots are not wired end-to-end. |
| Related products | **Adapted** | Deterministic same-pet/category or same-brand recommendations rather than a manually curated relationship. |
| Persistent cart | **Adapted** | Hydration-safe localStorage cart. The server re-prices every line before order creation. |
| Server-side carts and abandoned-cart status | **Pending** | Requires a carts collection and customer merge policy; not required for secure checkout. |
| Guest cart | **Excluded** | Guest checkout and guest order tracking are forbidden. |
| Authenticated checkout | **Implemented** | Dedicated customer cookie, same-site checks, bounded bodies, rate limits, server pricing, idempotency, and transactions. |
| Guest checkout | **Excluded** | Conflicts with the authenticated-customer requirement. |
| Stripe checkout | **Excluded** | Stripe is not supported for the Bangladesh business. |
| bKash | **Adapted** | Manual Send Money flow, 1.85% fee, normalized transaction ID, advisory lock, and unique DB backstop. |
| Bank transfer | **In progress** | Order method exists, but public bank instructions and proof/reference capture are not complete. |
| Cash on delivery | **Implemented** | Orders begin with pending payment status. |
| Server-authoritative totals | **Implemented** | Prices, stock, weight, coupon, shipping, bKash fee, and totals are rebuilt server-side. |
| Inventory decrement | **Implemented** | Re-read and decrement inside the order transaction under sorted PostgreSQL advisory locks. |
| Inventory restoration | **Implemented** | One-time cancellation restoration is present in the current worktree. |
| Order idempotency | **Implemented** | Customer/cart idempotency keys are locked and replay the original order. The official template does not provide this. |
| Coupons | **Implemented** | Payload-managed and server-authoritative with eligibility, date, subtotal, usage, and cancellation rules. The official template does not provide coupons. |
| Transactions/audit collection | **Pending** | Add a payment event trail suitable for manual bKash, bank, and COD reconciliation rather than Stripe PaymentIntent fields. |
| Order history | **Implemented** | Customer-scoped protected history and tracking. |
| Order details | **Pending** | Add a protected per-order detail page with complete item and status information. |
| Guest order lookup/access token | **Excluded** | Conflicts with the no-guest-tracking rule. |
| Saved addresses | **Pending** | Current customer profile has one saved delivery address; reusable multiple addresses are not implemented. |
| Account profile update | **Pending** | Account display and deletion exist; profile editing is incomplete. |
| Password change/forgot password UI | **In progress** | Customer forgot/reset-password and verification routes are implemented; authenticated password change remains pending. |
| Reviews | **Implemented** | Authenticated review creation and public display; this is beyond the official template. |
| Prescription verification | **Pending** | CMS flag exists, but upload and approval workflow do not. |

## CMS And Presentation Parity

| Capability | Status | PetZone decision |
| --- | --- | --- |
| Localized products/content | **Implemented** | English and Bangla Payload fields are preserved. This exceeds the official template. |
| CMS pages | **In progress** | Seven seeded pages exist; storefront routes still need a Payload page reader. |
| CMS posts/blog | **In progress** | Twenty seeded posts exist; storefront blog still uses static data. |
| Header/footer globals | **In progress** | Site Settings exists and now has public-read/staff-update access; storefront consumption remains pending. Exact primary menu labels/order stay locked. |
| Layout blocks | **Pending** | Add only blocks that match PetZone's existing design: content, media, CTA, archive/carousel/grid, banner, and form. |
| CMS forms/submissions | **Pending** | Evaluate the form-builder plugin for non-payment forms; payment fields remain disabled. |
| Draft preview/live preview | **Pending** | Pages/posts already support drafts, but preview routes and admin live preview are absent. |
| On-demand revalidation | **Pending** | Add collection/global hooks after live CMS readers are complete. |
| SEO fields and metadata | **Implemented** | Custom localized SEO fields and product metadata avoid adding a duplicate SEO plugin schema. |
| Product JSON-LD | **Pending** | Metadata exists; structured product offers are not emitted. |
| Admin product CSV | **Implemented** | Staff-only validated SKU import/export with transactional commit; beyond the template. |
| Admin product price controls | **Implemented** | Native numeric BDT fields; no multi-currency price widget needed. |
| Multi-currency | **Excluded** | The business currency is BDT. USD/EUR/GBP plugin fields would add unnecessary schema and UI. |
| Theme and responsive shell | **Implemented** | Existing PetZone light/dark responsive design is retained. |
| Admin bar | **Pending** | Useful for staff preview; must not expose customer auth state. |
| Seed endpoint | **Excluded** | The template seed is destructive and Stripe/demo-specific. Existing explicit scripts preserve real CMS data. |

## Security And Infrastructure

| Capability | Status | PetZone decision |
| --- | --- | --- |
| Staff/customer admin separation | **Implemented** | Separate auth collections and cookie isolation are retained. |
| Explicit global access | **Implemented** | Site Settings is publicly readable and staff-only writable. |
| Supabase PostgreSQL | **Adapted** | Migration-only schema with `push: false`; no MongoDB assumptions. |
| Supabase Storage | **Adapted** | Existing S3-compatible media adapter is retained. |
| Netlify deployment | **Implemented** | Existing OpenNext-compatible output toggle remains. |
| Stripe webhooks | **Excluded** | No Stripe dependency or secrets. |
| Payment reconciliation events | **Pending** | Will use provider-neutral/manual-payment events. |
| Email adapter and transactional email | **Implemented** | Titan SMTP through Payload's Nodemailer adapter, durable notification outbox, jobs runner, order lifecycle events, and customer reset/verification UI. |
| Jobs/scheduled publishing | **Adapted** | Payload Jobs runs transactional email delivery on the persistent Hostinger standalone process; scheduled publishing is not part of the current application. |

## Rollout Order

1. Live Payload catalog and brand readers. **Implemented in this slice.**
2. Live Pages, Posts, and Site Settings readers with revalidation.
3. End-to-end variants, including unique SKU policy and locked stock updates.
4. Multiple saved addresses and account/profile/password flows.
5. Protected order detail and payment event audit trail.
6. Product gallery, structured data, preview/live preview, and selected page blocks.
7. Titan-backed notifications, bank instructions/proof, and prescription workflow.
8. Optional server carts/abandoned-cart recovery after privacy and retention rules are defined.

Every schema-changing step must include generated Payload types, a reviewed PostgreSQL migration, migration status, and Supabase security/performance advisor checks before deployment.
