# Supabase setup for PetZone

Project: `sqwmabfgiofwtzbylmlg`  
Project URL: `https://sqwmabfgiofwtzbylmlg.supabase.co`

## What is already configured

- Supabase MCP access is working; no additional MCP authorization is required.
- The Storage bucket exists, is public for storefront delivery, allows image MIME types only, and limits files to 15 MB.
- `pg_trgm` and `unaccent` are enabled.
- The initial Payload migration was generated at `src/migrations/20260721_180500.ts`.
- An unsafe public execute permission on `public.rls_auto_enable()` was revoked.

## Database and Storage credentials

The database Session Pooler URI and Supabase Storage S3 credentials are configured locally in `.env.local`. Keep this file private and never commit or share its values.

Payload uses Supabase Storage's S3-compatible API with endpoint, region, bucket, and access-key configured in env vars.

## Hostinger Data API client

- `SUPABASE_URL` is the project URL: `https://sqwmabfgiofwtzbylmlg.supabase.co`.
- `SUPABASE_API_KEY` must be a new Supabase secret key beginning with `sb_secret_`.
- Configure both variables as server-only Hostinger environment variables; never use a `NEXT_PUBLIC_` prefix.
- The additional client reads only `public.categories.id` for its connection test.
- Migration `20260804_000000_grant_categories_service_role_select` grants `SELECT` only to `service_role` on `public.categories`; `anon` and `authenticated` remain denied.
- Run `pnpm test:supabase` after configuring valid server-side credentials.

## Migration status

Payload migration `20260721_180500` was applied successfully to Supabase project `sqwmabfgiofwtzbylmlg` as batch 1. The generated schema contains the Payload collections, localized tables, authentication sessions, orders, appointments, globals, and migration metadata.

For future schema changes, generate and apply a new migration, then run the quality gates:

```bash
cd /home/jimmy/Projects/PetZone
pnpm payload migrate:create
pnpm payload migrate
pnpm payload:generate
pnpm test
pnpm lint
pnpm typecheck
pnpm build
```

Production should use Node 20 or 22. The current verification pass used Node 22, within the supported engine range declared in `package.json`.

## First administrator

After the migration and first start:

1. Open `/admin`.
2. Create the first administrator.
3. Use a unique email and phone number.
4. Confirm the role is `admin` before adding customers.

Customer registration is handled by `/register`; it always creates role `customer` and cannot set staff roles.

## Security model

- Payload email/phone login with secure HTTP-only cookies.
- Email is optional; phone is normalized as the required username.
- Guest checkout and guest order tracking are disabled.
- Orders and appointments are bound to the authenticated customer.
- Checkout prices, shipping, bKash fee, and totals are recalculated server-side.
- Terms and Privacy acceptance timestamps are stored on every order.
- S3 keys and database credentials stay server-side only.
