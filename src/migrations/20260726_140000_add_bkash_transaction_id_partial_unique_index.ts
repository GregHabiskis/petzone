import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   -- Convert whitespace-only bKash references to NULL (they convey no
   -- meaningful transaction identity and must not block legitimate orders).
   UPDATE "orders"
   SET "bkash_transaction_id" = NULL
   WHERE "bkash_transaction_id" IS NOT NULL
     AND trim("bkash_transaction_id") = '';

   -- Normalize remaining references: uppercase and trim. Every write path
   -- (route handler, Admin, Local API, scripts) should do this before
   -- storage, but the expression index makes the constraint independent of
   -- application-level normalization.
   UPDATE "orders"
   SET "bkash_transaction_id" = upper(trim("bkash_transaction_id"))
   WHERE "bkash_transaction_id" IS NOT NULL
     AND "bkash_transaction_id" != upper(trim("bkash_transaction_id"));

   -- Expression-based partial unique index:
   --   - upper(trim(...)) normalizes case and whitespace so '  txn123  '
   --     and 'TXN123' collide and are rejected.
   --   - The partial predicate applies only to bKash orders, so
   --     bank_transfer and cash_on_delivery orders are never constrained.
   --   - Expression indexes are supported in PostgreSQL 9.4+ (the Supabase
   --     project runs 15+). They are transaction-safe, MVCC-aware, and
   --     compatible with the READ COMMITTED isolation level used by Payload.
   CREATE UNIQUE INDEX "orders_bkash_transaction_id_normalized_unique"
   ON "orders" (upper(trim("bkash_transaction_id")))
   WHERE "payment_method" = 'bkash'
     AND "bkash_transaction_id" IS NOT NULL
     AND trim("bkash_transaction_id") <> '';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX IF EXISTS "orders_bkash_transaction_id_normalized_unique";`)
}
