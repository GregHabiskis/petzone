import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TYPE "public"."enum_notifications_kind" AS ENUM('order_confirmation', 'admin_new_order', 'payment_status', 'order_status', 'appointment_request');
    CREATE TYPE "public"."enum_notifications_channel" AS ENUM('email');
    CREATE TYPE "public"."enum_notifications_policy" AS ENUM('transactional');
    CREATE TYPE "public"."enum_notifications_status" AS ENUM('pending', 'processing', 'sent', 'failed', 'suppressed');
    CREATE TYPE "public"."enum_payload_jobs_log_task_slug" AS ENUM('inline', 'send-notification', 'flush-notifications');
    CREATE TYPE "public"."enum_payload_jobs_log_state" AS ENUM('failed', 'succeeded');
    CREATE TYPE "public"."enum_payload_jobs_task_slug" AS ENUM('inline', 'send-notification', 'flush-notifications');

    ALTER TABLE "customers" ADD COLUMN "_verified" boolean;
    ALTER TABLE "customers" ADD COLUMN "_verificationtoken" varchar;
    -- Existing accounts, including phone-only legacy rows, remain usable.
    -- New registrations require email in the storefront route.
    UPDATE "customers" SET "_verified" = true WHERE "_verified" IS NULL;
    CREATE TABLE "notifications" (
      "id" serial PRIMARY KEY NOT NULL, "event_key" varchar NOT NULL, "kind" "enum_notifications_kind" NOT NULL,
      "channel" "enum_notifications_channel" DEFAULT 'email' NOT NULL, "template_key" varchar NOT NULL,
      "policy" "enum_notifications_policy" DEFAULT 'transactional' NOT NULL,
      "status" "enum_notifications_status" DEFAULT 'pending' NOT NULL, "suppression_reason" varchar,
      "customer_id" integer, "order_id" integer, "order_event_id" integer,
      "recipient" varchar NOT NULL, "reply_to" varchar,
      "subject" varchar NOT NULL, "payload" jsonb NOT NULL, "attempts" numeric DEFAULT 0 NOT NULL,
      "last_attempt_at" timestamp(3) with time zone, "sent_at" timestamp(3) with time zone,
      "next_attempt_at" timestamp(3) with time zone, "provider_message_id" varchar, "error_code" varchar,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL, "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE UNIQUE INDEX "notifications_event_key_idx" ON "notifications" USING btree ("event_key");
    CREATE INDEX "notifications_kind_idx" ON "notifications" USING btree ("kind");
    CREATE INDEX "notifications_status_idx" ON "notifications" USING btree ("status");
    CREATE INDEX "notifications_customer_idx" ON "notifications" USING btree ("customer_id");
    CREATE INDEX "notifications_order_idx" ON "notifications" USING btree ("order_id");
    CREATE INDEX "notifications_order_event_idx" ON "notifications" USING btree ("order_event_id");
    CREATE INDEX "notifications_updated_at_idx" ON "notifications" USING btree ("updated_at");
    CREATE INDEX "notifications_created_at_idx" ON "notifications" USING btree ("created_at");
    ALTER TABLE "notifications" ADD CONSTRAINT "notifications_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
    ALTER TABLE "notifications" ADD CONSTRAINT "notifications_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
    ALTER TABLE "notifications" ADD CONSTRAINT "notifications_order_event_id_order_events_id_fk" FOREIGN KEY ("order_event_id") REFERENCES "public"."order_events"("id") ON DELETE set null ON UPDATE no action;
    CREATE TABLE "payload_jobs" (
      "id" serial PRIMARY KEY NOT NULL, "input" jsonb, "completed_at" timestamp(3) with time zone,
      "total_tried" numeric DEFAULT 0, "has_error" boolean DEFAULT false, "error" jsonb,
      "task_slug" "enum_payload_jobs_task_slug", "queue" varchar DEFAULT 'default',
      "wait_until" timestamp(3) with time zone, "processing" boolean DEFAULT false, "meta" jsonb,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL, "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );
    CREATE TABLE "payload_jobs_log" (
      "_order" integer NOT NULL, "_parent_id" integer NOT NULL, "id" varchar PRIMARY KEY NOT NULL,
      "executed_at" timestamp(3) with time zone NOT NULL, "completed_at" timestamp(3) with time zone NOT NULL,
      "task_slug" "enum_payload_jobs_log_task_slug" NOT NULL, "task_i_d" varchar NOT NULL, "input" jsonb,
      "output" jsonb, "state" "enum_payload_jobs_log_state" NOT NULL, "error" jsonb
    );
    ALTER TABLE "payload_jobs_log" ADD CONSTRAINT "payload_jobs_log_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."payload_jobs"("id") ON DELETE cascade ON UPDATE no action;
    CREATE INDEX "payload_jobs_log_order_idx" ON "payload_jobs_log" USING btree ("_order");
    CREATE INDEX "payload_jobs_log_parent_id_idx" ON "payload_jobs_log" USING btree ("_parent_id");
    CREATE INDEX "payload_jobs_completed_at_idx" ON "payload_jobs" USING btree ("completed_at");
    CREATE INDEX "payload_jobs_total_tried_idx" ON "payload_jobs" USING btree ("total_tried");
    CREATE INDEX "payload_jobs_has_error_idx" ON "payload_jobs" USING btree ("has_error");
    CREATE INDEX "payload_jobs_task_slug_idx" ON "payload_jobs" USING btree ("task_slug");
    CREATE INDEX "payload_jobs_queue_idx" ON "payload_jobs" USING btree ("queue");
    CREATE INDEX "payload_jobs_wait_until_idx" ON "payload_jobs" USING btree ("wait_until");
    CREATE INDEX "payload_jobs_processing_idx" ON "payload_jobs" USING btree ("processing");
    CREATE INDEX "payload_jobs_updated_at_idx" ON "payload_jobs" USING btree ("updated_at");
    CREATE INDEX "payload_jobs_created_at_idx" ON "payload_jobs" USING btree ("created_at");
    CREATE TABLE "payload_jobs_stats" (
      "id" serial PRIMARY KEY NOT NULL, "stats" jsonb, "updated_at" timestamp(3) with time zone, "created_at" timestamp(3) with time zone
    );
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "notifications_id" integer;
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_notifications_fk" FOREIGN KEY ("notifications_id") REFERENCES "public"."notifications"("id") ON DELETE cascade ON UPDATE no action;
    CREATE INDEX "payload_locked_documents_rels_notifications_id_idx" ON "payload_locked_documents_rels" USING btree ("notifications_id");
    REVOKE ALL PRIVILEGES ON TABLE "notifications", "payload_jobs", "payload_jobs_log", "payload_jobs_stats" FROM anon, authenticated, service_role;
    REVOKE ALL PRIVILEGES ON SEQUENCE "notifications_id_seq", "payload_jobs_id_seq", "payload_jobs_stats_id_seq" FROM anon, authenticated, service_role;
    ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "payload_jobs" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "payload_jobs_log" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "payload_jobs_stats" ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "petzone_data_api_deny_all" ON "notifications" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    CREATE POLICY "petzone_data_api_deny_all" ON "payload_jobs" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    CREATE POLICY "petzone_data_api_deny_all" ON "payload_jobs_log" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    CREATE POLICY "petzone_data_api_deny_all" ON "payload_jobs_stats" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "payload_locked_documents_rels_notifications_id_idx";
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_notifications_fk";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "notifications_id";
    ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS "notifications_order_event_id_order_events_id_fk";
    ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS "notifications_order_id_orders_id_fk";
    ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS "notifications_customer_id_customers_id_fk";
    DROP INDEX IF EXISTS "notifications_order_event_idx";
    DROP INDEX IF EXISTS "notifications_order_idx";
    DROP INDEX IF EXISTS "notifications_customer_idx";
    DROP POLICY IF EXISTS "petzone_data_api_deny_all" ON "payload_jobs_stats";
    DROP POLICY IF EXISTS "petzone_data_api_deny_all" ON "payload_jobs_log";
    DROP POLICY IF EXISTS "petzone_data_api_deny_all" ON "payload_jobs";
    DROP POLICY IF EXISTS "petzone_data_api_deny_all" ON "notifications";
    DROP TABLE IF EXISTS "payload_jobs_stats";
    DROP TABLE IF EXISTS "payload_jobs_log";
    DROP TABLE IF EXISTS "payload_jobs";
    DROP TABLE IF EXISTS "notifications";
    DROP TYPE IF EXISTS "public"."enum_payload_jobs_task_slug";
    DROP TYPE IF EXISTS "public"."enum_payload_jobs_log_state";
    DROP TYPE IF EXISTS "public"."enum_payload_jobs_log_task_slug";
    DROP TYPE IF EXISTS "public"."enum_notifications_status";
    DROP TYPE IF EXISTS "public"."enum_notifications_policy";
    DROP TYPE IF EXISTS "public"."enum_notifications_channel";
    DROP TYPE IF EXISTS "public"."enum_notifications_kind";
    ALTER TABLE "customers" DROP COLUMN IF EXISTS "_verificationtoken";
    ALTER TABLE "customers" DROP COLUMN IF EXISTS "_verified";
  `)
}
