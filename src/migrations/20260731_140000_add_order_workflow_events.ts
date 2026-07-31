import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TYPE "public"."enum_order_events_event_type" AS ENUM('status', 'payment');
    CREATE TYPE "public"."enum_order_events_status" AS ENUM('received', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled');
    CREATE TYPE "public"."enum_order_events_payment_status" AS ENUM('pending', 'submitted', 'verified', 'failed', 'refunded');
    CREATE TYPE "public"."enum_order_events_source" AS ENUM('staff', 'system');

    ALTER TABLE "orders" ADD COLUMN "cancellation_reason" varchar;
    ALTER TABLE "orders" ADD COLUMN "payment_failure_reason" varchar;
    ALTER TABLE "orders" ADD COLUMN "refund_reason" varchar;
    ALTER TABLE "_orders_v" ADD COLUMN "version_cancellation_reason" varchar;
    ALTER TABLE "_orders_v" ADD COLUMN "version_payment_failure_reason" varchar;
    ALTER TABLE "_orders_v" ADD COLUMN "version_refund_reason" varchar;

    CREATE TABLE "order_events" (
      "id" serial PRIMARY KEY NOT NULL,
      "order_id" integer NOT NULL,
      "event_type" "enum_order_events_event_type" NOT NULL,
      "status" "enum_order_events_status",
      "payment_status" "enum_order_events_payment_status",
      "actor_id" integer,
      "source" "enum_order_events_source" DEFAULT 'staff' NOT NULL,
      "reason" varchar,
      "note" varchar,
      "visible_to_customer" boolean DEFAULT true NOT NULL,
      "occurred_at" timestamp(3) with time zone NOT NULL,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;
    ALTER TABLE "order_events" ADD CONSTRAINT "order_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
    ALTER TABLE "order_events" ADD CONSTRAINT "order_events_event_shape_check" CHECK (
      ("event_type" = 'status' AND "status" IS NOT NULL AND "payment_status" IS NULL)
      OR ("event_type" = 'payment' AND "payment_status" IS NOT NULL AND "status" IS NULL)
    );

    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "order_events_id" integer;
    ALTER TABLE "payload_preferences_rels" ADD COLUMN "order_events_id" integer;
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_order_events_fk" FOREIGN KEY ("order_events_id") REFERENCES "public"."order_events"("id") ON DELETE cascade ON UPDATE no action;
    ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_order_events_fk" FOREIGN KEY ("order_events_id") REFERENCES "public"."order_events"("id") ON DELETE cascade ON UPDATE no action;
    CREATE INDEX "payload_locked_documents_rels_order_events_id_idx" ON "payload_locked_documents_rels" USING btree ("order_events_id");
    CREATE INDEX "payload_preferences_rels_order_events_id_idx" ON "payload_preferences_rels" USING btree ("order_events_id");

    CREATE INDEX "order_events_order_idx" ON "order_events" USING btree ("order_id");
    CREATE INDEX "order_events_actor_idx" ON "order_events" USING btree ("actor_id");
    CREATE INDEX "order_events_occurred_at_idx" ON "order_events" USING btree ("occurred_at");
    CREATE INDEX "order_events_updated_at_idx" ON "order_events" USING btree ("updated_at");
    CREATE INDEX "order_events_created_at_idx" ON "order_events" USING btree ("created_at");

    REVOKE ALL PRIVILEGES ON TABLE "order_events" FROM anon, authenticated, service_role;
    REVOKE ALL PRIVILEGES ON SEQUENCE "order_events_id_seq" FROM anon, authenticated, service_role;
    ALTER TABLE "order_events" ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "petzone_data_api_deny_all" ON "order_events" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "order_events_occurred_at_idx";
    DROP INDEX IF EXISTS "order_events_created_at_idx";
    DROP INDEX IF EXISTS "order_events_updated_at_idx";
    DROP INDEX IF EXISTS "order_events_actor_idx";
    DROP INDEX IF EXISTS "order_events_order_idx";
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_order_events_fk";
    ALTER TABLE "payload_preferences_rels" DROP CONSTRAINT IF EXISTS "payload_preferences_rels_order_events_fk";
    DROP INDEX IF EXISTS "payload_locked_documents_rels_order_events_id_idx";
    DROP INDEX IF EXISTS "payload_preferences_rels_order_events_id_idx";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "order_events_id";
    ALTER TABLE "payload_preferences_rels" DROP COLUMN IF EXISTS "order_events_id";
    DROP POLICY IF EXISTS "petzone_data_api_deny_all" ON "order_events";
    ALTER TABLE "order_events" DROP CONSTRAINT IF EXISTS "order_events_event_shape_check";
    ALTER TABLE "order_events" DROP CONSTRAINT IF EXISTS "order_events_actor_id_users_id_fk";
    ALTER TABLE "order_events" DROP CONSTRAINT IF EXISTS "order_events_order_id_orders_id_fk";
    DROP TABLE IF EXISTS "order_events" CASCADE;
    ALTER TABLE "_orders_v" DROP COLUMN IF EXISTS "version_refund_reason";
    ALTER TABLE "_orders_v" DROP COLUMN IF EXISTS "version_payment_failure_reason";
    ALTER TABLE "_orders_v" DROP COLUMN IF EXISTS "version_cancellation_reason";
    ALTER TABLE "orders" DROP COLUMN IF EXISTS "refund_reason";
    ALTER TABLE "orders" DROP COLUMN IF EXISTS "payment_failure_reason";
    ALTER TABLE "orders" DROP COLUMN IF EXISTS "cancellation_reason";
    DROP TYPE IF EXISTS "public"."enum_order_events_source";
    DROP TYPE IF EXISTS "public"."enum_order_events_payment_status";
    DROP TYPE IF EXISTS "public"."enum_order_events_status";
    DROP TYPE IF EXISTS "public"."enum_order_events_event_type";
  `)
}
