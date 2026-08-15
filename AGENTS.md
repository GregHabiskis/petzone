# AGENTS.md — PetZone

## Mandatory Context Recovery

**After every context compaction, context reset, continuation in a fresh context, or other loss of conversational state, the first action before modifying the repository must be reading this `AGENTS.md` completely.** Treat this file as the durable source of project instructions and recover the current implementation plan from it before continuing. Do not rely on conversational memory for phase status or for whether an external action has already happened.

The authoritative detailed email implementation prompt is `/home/jimmy/Projects/0/petzone-email-setup-prompt.md`. If that file remains available, consult it whenever an email requirement needs clarification. Repository state and actual Hostinger state take precedence over assumptions from an old conversation.

## Durable Titan Email Implementation Plan

This section preserves the complete production-email procedure. Follow the email phases in order unless a dependency requires temporarily inspecting a later phase. Do not silently skip phases after context compaction. Before continuing, determine which phases are complete from repository state, migration status, tests, deployment state, and Hostinger state; continue from the first incomplete phase. Never repeat a destructive or externally mutating Hostinger/DNS action merely because conversational history was lost. Verify current state before repeating any external action.

### Primary Objective

- Use the included, existing Titan Email service for transactional mail if the actual account and deployment environment are viable.
- Support only workflows that exist in the application: customer verification, forgot/reset password, order confirmation, payment confirmation, payment failure, order status, shipping/fulfillment, cancellation/refund, authenticated admin new-order notification, and real contact/support notifications or acknowledgements when a corresponding form and UX actually exist.
- Inspect the real order, payment, webhook, fulfillment, cancellation, refund, auth, and contact architecture before adding triggers. Never invent ecommerce events or claim a workflow that the repository does not implement.
- Keep Titan replaceable behind Payload's email abstraction.

### Authoritative Titan Correction

- `order@petzone.com.bd` already exists and is an operational Titan mailbox.
- `petzone.com.bd`, its DNS, hosting, and Titan Email are managed through Hostinger.
- Hostinger MCP/API inability to enumerate the active mailbox is an API/MCP visibility limitation, not evidence that the mailbox does not exist.
- Use `order@petzone.com.bd` for `SMTP_USER` and, unless actual project/business configuration gives a compelling reason otherwise, `EMAIL_FROM_ADDRESS`.
- Use `smtp.titan.email` and test port `465` with implicit TLS first. Use port `587` with STARTTLS only if the deployment environment requires it. Never use port `25` or plaintext SMTP.
- Do not create another mailbox, purchase or activate another email product, rename/delete a mailbox, or reset/change the password of `order@petzone.com.bd`.
- The existing mailbox password may be the only SMTP secret requiring manual input. Do not attempt to discover or print it.
- Do not modify the currently working Titan MX, SPF, or DKIM records unless a concrete configuration error is discovered. If DMARC is genuinely absent, a conservative initial policy may be added without disturbing the working mail configuration.
- Determine `EMAIL_REPLY_TO` and `ADMIN_ORDER_EMAIL` from actual project/business configuration. Never invent an address. Use an existing support/contact mailbox as `Reply-To` where appropriate.
- `order@petzone.com.bd` is the only intended mailbox. `ADMIN_ORDER_EMAIL` may fall back to it. Keep `EMAIL_REPLY_TO` unset unless the owner explicitly selects an existing reply mailbox later.

Expected non-secret production configuration:

```env
SMTP_HOST=smtp.titan.email
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=order@petzone.com.bd
SMTP_PASS=<server-only secret>
EMAIL_FROM_ADDRESS=order@petzone.com.bd
EMAIL_FROM_NAME=PetZone
EMAIL_REPLY_TO=
ADMIN_ORDER_EMAIL=
NEXT_PUBLIC_SITE_URL=https://petzone.com.bd/
```

### Secret Handling

- Never commit SMTP credentials or put them in client-side code, `NEXT_PUBLIC_*`, git-tracked files, logs, test snapshots, generated documentation, or final responses.
- Use server-only environment variables. `.env.example` may contain non-secret placeholders, and every `.env*` file must remain ignored.
- If Hostinger MCP cannot provide or set a required mailbox password, do not attempt to discover or print the existing password. Complete all other work and report the missing secret as the only manual blocker.
- Never expose API credentials, mailbox passwords, reset tokens, verification tokens, passwords, payment secrets, or unrestricted order data.

### Email Phase 1 — Repository Inspection

Before changing code, inspect the repository thoroughly and record the actual answers, not assumptions:

- package manager, Next.js version, Payload version, required Node version, project structure, `payload.config.*`, database adapter, deployment configuration, canonical/public URL, and logging/error conventions;
- whether deployment is Hostinger standalone, Hostinger VPS, Docker, Coolify, Vercel, another serverless platform, or another server;
- whether Payload Jobs Queue, cron, scheduler, or another job runner already exists;
- current environment-variable strategy, `.env.example`, ignored secret files, email packages/utilities, Nodemailer/SMTP code, and existing branding/site settings;
- staff and customer auth collections, email verification, forgot-password behavior, frontend reset routes, orders schema, checkout, payment providers/webhooks, fulfillment/shipping, refund/cancellation, admin notifications, contact forms, and support configuration.

Search at minimum for `sendEmail`, `nodemailer`, `SMTP`, `email`, `afterChange`, `orders`, `payment`, `stripe`, `webhook`, `shipping`, `fulfillment`, `refund`, `cancel`, `forgotPassword`, `verify`, `payload.jobs`, `jobs`, and `cron`. Do not assume filenames or architecture.

### Email Phase 2 — Hostinger/Titan Inspection

Use Hostinger MCP read operations to inspect the actual account before any write. Determine:

- hosting plan, active domains, the domain serving this project, DNS authority/location, and any VPS/cloud/server associated with it;
- whether Titan is the active provider, exact plan, included/free-period state, mailbox allowance/count/addresses/status, sending limits if exposed, domain/email verification, suspension state, aliases, and forwarders;
- complete relevant DNS: MX, SPF, DKIM, DMARC, mail-related CNAME, TXT verification, and whether another legitimate sender is authorized.

Do not assume generic Titan limits when account-specific data is available. Do not blindly replace DNS. There must be one valid root SPF policy, legitimate senders must be merged into that one policy, MX must not be removed before determining the inbound provider, unrelated DNS and DKIM selectors must be preserved, and Titan's account-specific/current DKIM must be verified through available Hostinger data.

Verify expected Titan values against the account where possible: `smtp.titan.email`, port `465` implicit TLS, port `587` STARTTLS fallback, MX `mx1.titan.email` priority 10 and `mx2.titan.email` priority 20, and Titan SPF authorization. DNS propagation may make immediate verification inconclusive; report pending propagation rather than treating it as failure.

### Email Phase 3 — Mailbox Strategy

- Inspect existing mailboxes and prefer a suitable dedicated transactional sender if one already exists.
- Prefer an address matching existing branding/configuration, such as an existing orders/shop/notifications/noreply mailbox, but the authoritative correction above fixes this project to `order@petzone.com.bd`.
- Never rename/delete an existing mailbox or reset a human-used mailbox password merely to make SMTP work.
- If the authoritative mailbox did not exist in a different project, first check for a free unused included mailbox. Create one only if MCP proves it is safe, free, and explicitly allowed; never buy, upgrade, or subscribe without confirmation.
- Use a real support/contact mailbox for `Reply-To` when available. Never use fake addresses or client-controlled sender addresses.

### Email Phase 4 — Hostinger/DNS Configuration

Only make safe, non-disruptive changes through Hostinger MCP when the audit proves they are needed:

- preserve working Titan MX, SPF, and DKIM in this project;
- if SPF is incomplete, maintain exactly one valid root SPF record and merge other legitimate senders instead of creating a second record;
- verify or add only appropriate account-specific Titan DKIM without deleting unrelated selectors;
- if DMARC is genuinely absent, add a conservative monitoring policy such as `p=none`; do not jump to `p=reject` without evidence;
- use aggregate-report addresses only when they actually exist or can be safely created at no cost;
- re-check MX/SPF/DKIM/DMARC/domain verification after changes and document propagation state.

Never purchase anything, upgrade a plan, create a paid mailbox, delete/rename/reset a mailbox, delete unrelated DNS, change unrelated hosting, change nameservers/domain registration, or expose API/mailbox credentials. If cost or disruption is realistic, stop that action, finish non-destructive work, and report it as manual.

### Titan Suitability Decision Rule

- Titan is preferred because it is already included and operational. Do not switch providers merely because another provider is fashionable.
- Use Titan when the actual deployment can connect and authenticate over supported TLS SMTP and the account's real limits are sufficient for the application's observed transactional volume.
- If Titan is unsuitable, document the concrete observed reason, such as outbound SMTP blocked by the actual deployment environment, clearly insufficient account-specific limits, inactive/expired service, or unavailable required SMTP functionality. Do not silently sign up for another provider.
- Even if Titan is unsuitable, finish the provider-independent Payload email abstraction, templates, outbox, and event architecture and report the specific blocker.

### Email Phase 5 — Payload Email Adapter

- Use Payload's official `@payloadcms/email-nodemailer` adapter at the exact installed Payload version. Do not arbitrarily upgrade Next.js or Payload.
- Configure the Payload `email` property with server-only environment variables and the repository's existing environment validation conventions.
- Use `smtp.titan.email`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER=order@petzone.com.bd`, and `SMTP_PASS` from the server-only secret store. Fall back to `587` with STARTTLS only when deployment networking requires it.
- Keep TLS certificate validation enabled (`rejectUnauthorized: true` or adapter equivalent), use bounded SMTP timeouts, and skip SMTP transport verification at application boot only when needed to keep startup reliable; perform explicit verification separately.
- The adapter must fail closed when the password is unavailable. It must never fall back to a console/test transport in production or log recipients/secrets.

### Email Phase 6 — Central Email Architecture

Do not scatter raw HTML or direct SMTP calls through route handlers or client components. Follow repository conventions and keep the layer small and maintainable. Provide:

- reusable HTML layout with PetZone branding, sensible typography, consistent footer, support information where available, accessible links/buttons, absolute production-safe URLs, and a plain-text fallback;
- escaped/sanitized user-controlled values, safe email validation, and no unsafe interpolation;
- centralized types, rendering, sending, routing, subjects, and templates for order confirmation, payment success/failure, shipping/status, cancellation/refund, admin new order, appointment/contact notification, contact acknowledgement when applicable, password reset, and verification;
- no large email-rendering framework unless a concrete repository need justifies it;
- no direct SMTP, email credentials, or sending from client components/browser code.

### Email Phase 7 — Durable Transactional Sending

- Ecommerce requests must not depend synchronously on SMTP availability.
- Use Payload Jobs Queue when supported by the installed version and compatible with Hostinger's persistent standalone Node process. Configure a reusable transactional send task, a real queue, retries (target three retries), and a functioning runner.
- `autoRun` is acceptable only when the deployment process actually stays alive and processes it. Otherwise use the existing cron/scheduler. Never silently queue jobs with no runner.
- Persist notification intents/outbox records with immutable event keys, event kind, channel, template, policy, recipient, sanitized payload, attempt/status/error/timestamps, and relevant customer/order/event references.
- Create intents in the same Payload transaction as the authoritative business event where possible; queue only after commit. If queueing fails, a periodic flush must recover pending intents.
- Delivery must claim/update processing state, recover stale processing records, retry transient failures, stop at a bounded terminal attempt count, avoid logging PII/secrets, and expose enough staff-only status for delivery observability.
- Password reset and verification use Payload native auth email mechanisms rather than a parallel authentication implementation.

#### Hardened local delivery semantics

- `notifications.attempts` counts actual SMTP delivery attempts, including the initial attempt. The maximum is four total attempts: the initial send plus three retries.
- Retry delays are deterministic: two minutes after attempt one, four minutes after attempt two, and eight minutes after attempt three. `nextAttemptAt` is always enforced by the claim transaction.
- Payload task retries are disabled for both notification tasks (`attempts: 0`); the notification outbox is the only SMTP retry authority, preventing accidental retry multiplication.
- The initial order/appointment route queues a `send-notification` job after commit. If that queue call fails, the persisted `pending` notification is rediscovered by the recurring `flush-notifications` task.
- `flush-notifications` is scheduled every minute in the `emails` queue. Payload's persistent process-local cron starts only at standalone server boot through `src/instrumentation.ts`; ordinary route-side Payload initialization, including the health path, is cronless so independent Next.js bundles cannot create duplicate runners. The schedule creates the flush job, and `autoRun` processes due jobs.
- Stale notification rows are reclaimed after five minutes. Stale scheduled queue rows are marked terminal before the next schedule is created so a stuck Payload job cannot block future recovery.
- Notification claims use a PostgreSQL transaction-scoped advisory lock keyed by notification ID. Duplicate queued jobs and multiple application processes therefore skip a row already claimed, sent, suppressed, failed, or waiting for `nextAttemptAt`.
- If SMTP accepts a message and the process crashes before `sent` is persisted, a later stale recovery can resend it. This is the remaining unavoidable at-least-once delivery edge case; deterministic `Message-ID` reduces provider-side duplication but cannot guarantee exactly-once SMTP delivery.
- Payload 3.86 native auth callbacks expose `generateEmailHTML` but no text-alternative callback. The shared templates still return HTML and text for transactional mail; native verification/reset mail remains HTML-only by upstream API limitation.

### Email Phase 8 — Ecommerce Lifecycle Integration

Inspect the real lifecycle and trigger at authoritative persisted events:

- order confirmation only after successful authenticated order creation/acceptance and transaction commit;
- payment success/failure from the authoritative persisted payment transition or verified provider webhook, never a browser redirect; only notify for meaningful persisted states and existing UX rules;
- shipping/fulfillment when the status actually enters the appropriate shipped/fulfilled state, including tracking only when present;
- cancellation/refund only on real state transitions and with existing stock/workflow rules preserved;
- admin new-order mail after a valid new order, containing order ID, customer identity needed by staff, total, payment status, and a reliable Payload Admin link, but no unnecessary sensitive payment data;
- appointment or other service notifications only for real implemented flows.

### Critical Requirement — Prevent Duplicate Emails

Before adding triggers, inspect existing webhook IDs, event logs, status guards, notification records, order timeline/history, job deduplication, and metadata. Reuse them where possible. At minimum:

- gate email on `previous state != target state`, never on every save of an already-paid/shipped/cancelled order;
- use deterministic unique event keys and a database unique constraint to make duplicate requests/webhooks safe;
- handle create-before-queue races and duplicate queue attempts idempotently;
- do not send a customer email when an order is edited for an unrelated field;
- avoid schema changes solely for deduplication when existing infrastructure suffices; when necessary, make the migration minimal, generate types, inspect `down`, and verify rollback behavior.

### Email Phase 9 — Payload Authentication Emails

- Inspect the actual staff/customer auth collections and preserve separate staff/customer session behavior.
- Configure branded native Payload verification and forgot-password subjects/HTML for customer auth, using the actual frontend routes found in the repository. Do not guess routes.
- Ensure reset/verification links use the production base URL, never hardcoded localhost in production, and do not expose tokens in logs, responses, snapshots, or analytics.
- Keep admin authentication separate from customer-facing flows. Use generic forgot-password responses to avoid account enumeration, bounded/rate-limited same-site routes, and secure HTTP-only session handling.

### Email Phase 10 — Contact and Support Forms

- Inspect for actual contact/support forms and endpoints before building anything.
- If a real form exists, validate it, retain anti-spam/rate-limiting, send server-side to the configured real support/admin mailbox, use `Reply-To` appropriately, optionally send an acknowledgement only when current UX calls for it, and never accept arbitrary client-supplied `From` headers.
- If no contact form exists, do not invent a contact system. Record that no contact workflow was added.

### Email Phase 11 — Environment and Deployment

- Update environment validation/schema, `.env.example`, deployment configuration, and useful documentation only as needed.
- Keep all SMTP credentials out of client code, `NEXT_PUBLIC_*`, tracked files, logs, snapshots, generated docs, and final responses. `.env.example` may contain non-secret placeholders only; `.env*` files must remain ignored.
- Set non-secret values from actual discovered configuration. Put `SMTP_PASS` only in the appropriate Hostinger/deployment secret store if MCP safely supports it; otherwise leave the placeholder and report the one manual action.
- Hostinger MCP does not necessarily control a separately deployed application's environment; verify the actual deployment target before claiming a secret was configured.
- After environment/config changes, restart the standalone Node process and verify the live app. Never print secret values.

### Email Phase 12 — SMTP Verification

Implement or run a safe test that verifies, in order:

1. DNS resolution for Titan SMTP.
2. TCP connection to `smtp.titan.email`.
3. TLS negotiation and certificate validation.
4. SMTP authentication with the supplied server-only secret.
5. Acceptance of a test message by Titan.

Use the transactional mailbox itself or a clearly existing internal/admin mailbox as the initial recipient. Never send tests to customers. If port 465 fails because of deployment restrictions, test 587 with STARTTLS. Do not weaken TLS to make a test pass. Do not claim authentication or delivery success when `SMTP_PASS` was unavailable.

### Email Phase 13 — Application Tests

Add focused tests with a mocked transport and no real email delivery. Cover, where the repository supports the event:

- no email on irrelevant order updates;
- order confirmation exactly once;
- payment success/failure only on transition;
- shipping only on transition;
- refund/cancellation only on transition;
- realistic template rendering, missing optional fields, escaped values, production-safe URLs, plain-text fallbacks;
- notification uniqueness, queue retry/terminal behavior, stale-job recovery, and secret/PII redaction where practical.

### Email Phase 14 — Validate the Project

Run the normal project commands and do not claim success if one fails: formatter if configured, `pnpm payload:generate`, lint, strict typecheck, focused tests, full tests, production build, migration status, and relevant route verification. Fix introduced errors; do not rewrite unrelated code just to remove pre-existing warnings.

### Email Phase 15 — Production-Readiness Audit

Before finishing, explicitly inspect for:

- committed SMTP secrets, email credentials in `NEXT_PUBLIC_*`, password/token logging, unsafe HTML interpolation, client/browser sending, direct SMTP in client components, customer-supplied `From`, hardcoded localhost production links, plaintext SMTP, or disabled TLS verification;
- duplicate SPF, incorrect MX, missing/incorrect Titan DKIM, missing DMARC, and unauthorized senders;
- duplicate webhook/state-triggered messages, ineffective deduplication, failed queue runner configuration, and jobs that never execute;
- accidental paid/disruptive Hostinger changes and any unverified production environment configuration.

### Expected Implementation Quality

Prioritize, in order: correctness; deliverability; no duplicate customer emails; secure secret handling; reliable retries; maintainability; minimal new dependencies; preservation of the existing architecture; and keeping Titan replaceable behind Payload's email abstraction.

### Hostinger MCP Safety Restrictions

- Read-only account inspection is safe; external writes require a concrete need and must preserve existing mail service.
- Never purchase anything, upgrade a plan, create a paid mailbox, delete/rename/reset a mailbox, delete unrelated DNS, modify unrelated hosting, change nameservers/domain registration, or expose API credentials/mailbox credentials.
- If an action has monetary cost or a realistic chance of disrupting an existing mail service, do not execute it automatically. Finish non-destructive work and report it as manual.

The final report must use these headings and report only observed facts:

```text
## Hostinger/Titan audit
## Changes made in Hostinger
## Code changes
## Email workflows
## Reliability
## Verification results
## Remaining manual actions
```

Include domain, provider, plan, mailbox, discovered limits, SMTP/MX/SPF/DKIM/DMARC status, actual Hostinger changes or `none`, files and purposes, exact event triggers, queue/retry/deduplication behavior, SMTP connectivity/authentication/test-email results, lint/typecheck/tests/build, and only genuine manual blockers. Never reveal passwords or API secrets. The report must explicitly state that the existing `order@petzone.com.bd` mailbox is operational, Hostinger manages domain/DNS/hosting/Titan, MCP enumeration was limited by API visibility, and no additional mailbox/email product was purchased or required.

### Retired Provider Zero-Match Gate

The previously approved removal of the retired legacy email provider and its alternate historical brand is mandatory. Ultimately there must be zero provider-specific content in tracked project files: code, dependencies, configuration, environment variables, comments, TODOs, documentation, project rules, roadmap references, or planned phases. Run a final case-insensitive tracked-file search for the two provider names, both provider domains, and both uppercase environment-variable prefixes. To keep this rule itself from reintroducing forbidden tracked matches, construct the markers at runtime rather than writing their literal names into repository files:

```bash
legacy_terms=(
  "$(printf 'br\\145vo')"
  "$(printf 's\\145ndin\\142lue')"
  "$(printf 'br\\145vo.com')"
  "$(printf 's\\145ndin\\142lue.com')"
  "$(printf 'BR\\105VO_')"
  "$(printf 'S\\105NDINBLUE_')"
)
for term in "${legacy_terms[@]}"; do
  git grep -inF -- "$term" -- ':!pnpm-lock.yaml' ':!docs/archive/**' || true
done
```

The final audit must confirm zero matches in tracked project files, including project rules and current documentation. Historical archived records may be inspected separately, but no active tracked file may retain provider-specific references.

### Email Implementation Progress Protocol

Maintain this ledger after meaningful email work. Repository state, migration status, actual deployment state, and actual Hostinger state are authoritative. A phase is complete only after its required focused checks, full suite, typecheck, lint, build, migration status where applicable, and relevant route/SMTP verification pass.

- **Completed:** Email Phases 1–3 repository/Hostinger/mailbox inspection and authoritative strategy; Phase 4 non-destructive DNS audit and conservative DMARC addition where genuinely absent; Phase 5 Payload Nodemailer adapter; Phase 6 central templates/layout/routing; core Phase 7 outbox/Jobs implementation; core Phase 8 order/admin/payment/status/appointment integrations; the duplicate-prevention gate with deterministic notification event keys and unique outbox records; Phase 9 branded native auth email configuration and customer routes; Phase 10 confirmed no contact form exists, so none was invented; Phase 13 focused local email tests; Phase 14 current local validation through build; legacy-provider tracked-file audit currently returns zero matches.
- **In progress:** Complete Phase 7/8/9 production verification after the transactional-email migration is applied; complete Phase 15 live queue execution, delivery-observability, and production-readiness audit. Local hardening now covers analytics token stripping, strict Titan transport combinations, bounded job errors, one outbox retry authority, process-boot recovery scheduling, and legacy email-less customer compatibility.
- **Blocked/manual action required:** Approve applying `20260812_190000_add_transactional_email` through the approved database workflow; provide `SMTP_PASS` only in the deployment secret store; run SMTP authentication and internal test-message acceptance; re-run production route and queue verification after the migration. Do not apply the migration automatically against shared Supabase without the approved change action.
- **Not started or intentionally deferred:** Provider-side bounce/suppression controls if Titan exposes them; a contact form because none currently exists; any paid mailbox/product action; unrelated ecommerce roadmap work listed later in this file.
- **Current verified local result after hardening:** `pnpm payload:generate`, `pnpm typecheck`, `pnpm test` (75 files: 74 passed, 1 skipped; 345 tests: 344 passed, 1 skipped), `pnpm build`, and `git diff --check` passed. Lint had zero errors and one known pre-existing checkout hook warning. One standalone server returned HTTP 200 twice for `/`, `/api/health`, `/checkout`, `/admin`, `/forgot-password`, `/reset-password`, and `/verify-email`, then was stopped. The server logged the expected missing `payload_jobs_stats` relation because the transactional-email migration remains intentionally unapplied. The configured-secret scan, tracked retired-provider audit, and production hardcoded tracking-ID scan returned zero real matches. Port 465 TLS connectivity succeeded previously; SMTP authentication and delivery remain unverified without the password. PostgreSQL migration, queue-schema, advisory-lock concurrency, and orphan-recovery behavior remain release gates.


## Product purpose

PetZone is an English Bangladesh pet-commerce and care website with a Bangla Blog Page and Bangla blog posts. It combines product discovery, authenticated ordering, pharmacy/vet information, protected order history, and Payload CMS administration.

## Locked business and UX rules

- Guest checkout and guest order tracking are forbidden. Do not add bypasses.
- Checkout and order creation require a valid Payload-authenticated user from secure HTTP-only cookies.
- Bank transfer is temporarily disabled. Checkout and storefront APIs accept only bKash and cash on delivery; retain the historical Payload enum value so old orders remain readable.
- Do not claim prescription upload, verification, or approval exists. The product schema may retain informational prescription metadata, but no customer upload/approval workflow is implemented.
- Titan Email via SMTP is the project's transactional email provider. Keep SMTP credentials server-only and never log them.
- GA4, Meta Pixel, and GTM are optional infrastructure only and are not currently intended to be enabled. Never invent or add tracking IDs. No tracker may load unless the owner explicitly supplies the relevant valid configuration; direct GA4 and Meta additionally require their explicit enable controls plus affirmative visitor consent. When GTM is explicitly configured it is the single loader; configure GA4/Meta inside GTM rather than double-loading direct scripts.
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
- `src/lib/storefront-products.ts` is the live nonlocalized Payload-backed product/brand reader and storefront mapper. Catalog queries use a slim `select` (no Lexical `description`/details) so layout/shop/search SSR payloads stay small.
- `src/lib/media-url.ts` owns `normalizeMediaURL`: Payload may emit absolute media URLs from `serverURL` (e.g. `https://petzone.com.bd/api/media/file/…?prefix=media`); strip those to same-origin `/api/media/…` or `/media/…` before `next/image`. Never pass un-normalized absolute app media hosts to `next/image`.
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

`postgresAdapter` uses `push: false`. Schema changes are migration-only. Never turn development schema push back on against the shared Supabase database. Pool is capped at `max: 3` with short idle/connection timeouts — Supabase session pooler returns `EMAXCONNSESSION` when too many clients open (seen under concurrent SSR).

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

### Production target — Hostinger (standalone)

`next.config.ts` sets `output: 'standalone'` unconditionally. The legacy hosting integration is fully removed from the repo (config file deleted, deployment-environment toggle removed, hosting-domain image patterns dropped). The four dated 2026-07-26 audit documents under `docs/` are archived migration and hosting audit records — historical evidence, not current deployment guidance.

**Supabase + SSR constraints (do not regress):**
- Storefront layout, cart, register, and sitemap are `force-dynamic`. Do not statically prerender CMS/DB routes during `pnpm build` — prerender opened too many session-pooler clients (`EMAXCONNSESSION`, pool_size 15) and failed `/cart`.
- Payload pg pool `max: 3`. Prefer transaction-mode pooler URL if session mode keeps exhausting under SSR.
- Catalog `getStorefrontProducts` must stay field-slim (no Lexical description bodies in the mapped catalog). Full description/details load only on PDP via `getStorefrontProductDocuments`.
- After a deploy, confirm `/api/health` and the key storefront routes respond before assuming production is fixed.

**Secrets scanning:**
- `SECRETS_SCAN_OMIT_KEYS = "NEXT_PUBLIC_SITE_URL,SUPABASE_S3_REGION"` excludes two public-config keys from scanning. Real secrets (`DATABASE_URI`, `PAYLOAD_SECRET`, `SUPABASE_S3_ACCESS_KEY_ID`, `SUPABASE_S3_SECRET_ACCESS_KEY`) are scanned across all source and build output.

**Environment variables in production:**
- No `.env*` files are tracked in git (`.gitignore` has `.env*` with zero exceptions).
- Import all env vars manually in the Hostinger dashboard before first deploy.
- Hostinger has `NEXT_PUBLIC_SITE_URL=https://petzone.com.bd/`. URL construction must normalize the trailing slash and must not produce double-slash paths.
- Restart the Node.js process after changing environment or configuration so the running standalone server picks it up.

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

Work in this order. Email delivery may proceed once its focused security, reliability, and deployment checks pass. A phase is complete only after focused tests, the full suite, typecheck, lint, build, migration status where applicable, and relevant route verification pass.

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
- [ ] Add customer forgot/reset-password delivery through the Titan-backed Payload email adapter; never return or log reset tokens.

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

### 8. Notification outbox readiness — IN PROGRESS

- [x] Add immutable notification intents with unique event keys, kind, customer, order/event relations, channel, template key, policy, and suppression reason.
- [x] Create intents in the same transaction as order/service events where applicable; native Payload auth emails remain handled by Payload's auth mechanism.
- [x] Mark notification intents with immutable event keys and dispatch only newly-created intents through the Titan-backed worker.
- [x] Define transactional templates and event payloads without adding delivery code or another provider.
- [ ] Keep marketing/newsletter consent separate from required transactional messages and analytics consent.

### 9. Titan transactional email — IN PROGRESS

- [x] Configure the Payload Nodemailer adapter for Titan SMTP with server-only environment variables.
- [x] Implement transactional order, payment, fulfillment, cancellation, appointment, and authentication templates.
- [x] Add durable notification intents, unique event keys, retries, and a functioning Payload Jobs Queue runner.
- [x] Add verified-email and generic-response forgot-password/reset-password storefront routes.
- [ ] Add delivery observability and provider-side bounce/suppression handling when the Titan account exposes those controls.
- [x] Prevent customer PII, bKash data, passwords, tokens, or unrestricted order data from entering logs.

### 10. Security, testing, and deployment gates — CONTINUOUS

- [ ] Audit Supabase Data API grants before changing RLS; do not blanket-enable RLS on Payload tables.
- [x] Revoke Payload table/function Data API access, enable deny-all RLS policies, and pin `pz_fix_lexical_node` to `search_path = pg_catalog`.
- [x] Remove Payload localization; keep English storefront + Bangla posts as nonlocalized fields; never recreate dropped `*_locales` tables for “missing relation” 500s caused by stale deploys.
- [x] Normalize storefront media URLs for `next/image`; allowlist Supabase/app hosts as backup.
- [x] SSR-safe storefront: `force-dynamic` on DB-backed shell routes; Payload pool `max: 3`; slim catalog `select` without Lexical bodies.
- [ ] Confirm homepage/PDP no longer 500/502 under full-catalog SSR on `petzone.com.bd`; keep shop/images/featured green.
- [ ] Review performance advisors individually; do not remove Payload-generated indexes without query evidence.
- [ ] Replace the in-memory rate limiter before any multi-instance/serverless production scale-out.
- [ ] Add authenticated browser checkout, customer account, address, order-detail, admin workflow, CSV round-trip, and preview tests.
- [ ] Verify 360, 390, 430, 600, 768, 820, 1024, 1366, 1440, and 1920 px in light and dark mode.
- [ ] Run the complete quality workflow and exactly one production smoke server before every deployment.
- [x] Production runs Hostinger standalone; legacy hosting integration fully removed from repo/config (config file deleted, deployment-environment toggle removed, hosting-domain image patterns dropped — removal verified against a read-only DB scan showing zero content references).

Still deployment-dependent or intentionally deferred:

- CMS editing is live for About/legal/blog/shared settings and product details. Home, Vet Care, Shop, Brands, Offer Zone, Cart, Checkout, Account, Orders, Tracking, and Registration still contain code-owned page-shell/editorial copy; add constrained CMS blocks/application slots without moving authentication, pricing, payment, or inventory behavior into CMS.
- Finish variant option/image presentation, variant-specific tests, and variant-aware cancellation stock restoration before declaring variable products production-complete.
- Profile editing, authenticated password change, multiple saved addresses, protected order details, immutable order/payment events, and courier tracking are pending.
- Preview/draft routes, revalidation hooks, staff storefront admin bar, and notification delivery observability remain pending.
- Titan transactional email is implemented behind Payload's email abstraction; mailbox credentials and deployment environment configuration remain operational prerequisites.
- Transactional-email migration `up`, Payload Jobs schema behavior, advisory-lock concurrency, and orphaned-notification recovery still require PostgreSQL-backed release verification. Do not block local hardening by searching for another disposable database unless one is explicitly provided.
- Full authenticated browser order placement and Payload Admin CSV round-trip require valid local staff/customer credentials and controlled test records.
- Production responsive/browser verification must cover 360, 390, 430, 600, 768, 820, 1024, 1366, 1440, and 1920 px in light/dark mode.
- Supabase RLS/search-path and legacy performance advisors require a dedicated grants/policy audit; do not delete Payload-generated indexes or bulk-enable RLS blindly.
- Homepage/PDP stability under full-catalog SSR still needs production verification after the slim-catalog + force-dynamic fixes; shop can return 200 while home/PDP 500 if a page-specific CMS/render path still throws.
