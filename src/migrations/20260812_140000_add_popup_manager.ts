import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TYPE "public"."enum_popups_display_location" AS ENUM('homepage', 'product', 'shop', 'blog', 'vet-care', 'offer-zone', 'global');
    CREATE TYPE "public"."enum_popups_duration_type" AS ENUM('days', 'weeks', 'months', 'permanent');
    CREATE TYPE "public"."enum_popups_open_link_in" AS ENUM('same_tab', 'new_tab');

    CREATE TABLE "popup_media" (
      "id" serial PRIMARY KEY NOT NULL,
      "alt" varchar NOT NULL,
      "caption" varchar,
      "prefix" varchar DEFAULT 'popup-media',
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "url" varchar,
      "thumbnail_u_r_l" varchar,
      "filename" varchar,
      "mime_type" varchar,
      "filesize" numeric,
      "width" numeric,
      "height" numeric
    );

    CREATE TABLE "popups" (
      "id" serial PRIMARY KEY NOT NULL,
      "title" varchar NOT NULL,
      "active" boolean DEFAULT false NOT NULL,
      "image_id" integer NOT NULL,
      "display_location" "enum_popups_display_location" NOT NULL,
      "product_id" integer,
      "start_at" timestamp(3) with time zone,
      "duration_type" "enum_popups_duration_type" DEFAULT 'permanent' NOT NULL,
      "duration" numeric,
      "expires_at" timestamp(3) with time zone,
      "priority" numeric DEFAULT 0 NOT NULL,
      "destination_u_r_l" varchar,
      "open_link_in" "enum_popups_open_link_in" DEFAULT 'same_tab',
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    ALTER TABLE "popups" ADD CONSTRAINT "popups_image_id_popup_media_id_fk"
      FOREIGN KEY ("image_id") REFERENCES "public"."popup_media"("id") ON DELETE set null ON UPDATE no action;
    ALTER TABLE "popups" ADD CONSTRAINT "popups_product_id_products_id_fk"
      FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;

    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "popup_media_id" integer;
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "popups_id" integer;
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_popup_media_fk"
      FOREIGN KEY ("popup_media_id") REFERENCES "public"."popup_media"("id") ON DELETE cascade ON UPDATE no action;
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_popups_fk"
      FOREIGN KEY ("popups_id") REFERENCES "public"."popups"("id") ON DELETE cascade ON UPDATE no action;

    CREATE INDEX "popup_media_updated_at_idx" ON "popup_media" USING btree ("updated_at");
    CREATE INDEX "popup_media_created_at_idx" ON "popup_media" USING btree ("created_at");
    CREATE UNIQUE INDEX "popup_media_filename_idx" ON "popup_media" USING btree ("filename");
    CREATE INDEX "popups_image_idx" ON "popups" USING btree ("image_id");
    CREATE INDEX "popups_product_idx" ON "popups" USING btree ("product_id");
    CREATE INDEX "popups_updated_at_idx" ON "popups" USING btree ("updated_at");
    CREATE INDEX "popups_created_at_idx" ON "popups" USING btree ("created_at");
    CREATE INDEX "payload_locked_documents_rels_popup_media_id_idx" ON "payload_locked_documents_rels" USING btree ("popup_media_id");
    CREATE INDEX "payload_locked_documents_rels_popups_id_idx" ON "payload_locked_documents_rels" USING btree ("popups_id");

    REVOKE ALL PRIVILEGES ON TABLE "popup_media", "popups" FROM anon, authenticated, service_role;
    REVOKE ALL PRIVILEGES ON SEQUENCE "popup_media_id_seq", "popups_id_seq" FROM anon, authenticated, service_role;
    ALTER TABLE "popup_media" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "popups" ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "petzone_data_api_deny_all" ON "popup_media" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    CREATE POLICY "petzone_data_api_deny_all" ON "popups" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "payload_locked_documents_rels_popups_id_idx";
    DROP INDEX IF EXISTS "payload_locked_documents_rels_popup_media_id_idx";
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_popups_fk";
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_popup_media_fk";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "popups_id";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "popup_media_id";

    DROP INDEX IF EXISTS "popups_created_at_idx";
    DROP INDEX IF EXISTS "popups_updated_at_idx";
    DROP INDEX IF EXISTS "popups_product_idx";
    DROP INDEX IF EXISTS "popups_image_idx";
    ALTER TABLE "popups" DROP CONSTRAINT IF EXISTS "popups_product_id_products_id_fk";
    ALTER TABLE "popups" DROP CONSTRAINT IF EXISTS "popups_image_id_popup_media_id_fk";
    DROP POLICY IF EXISTS "petzone_data_api_deny_all" ON "popups";
    DROP TABLE IF EXISTS "popups" CASCADE;

    DROP POLICY IF EXISTS "petzone_data_api_deny_all" ON "popup_media";
    DROP INDEX IF EXISTS "popup_media_filename_idx";
    DROP INDEX IF EXISTS "popup_media_created_at_idx";
    DROP INDEX IF EXISTS "popup_media_updated_at_idx";
    DROP TABLE IF EXISTS "popup_media" CASCADE;

    DROP TYPE IF EXISTS "public"."enum_popups_open_link_in";
    DROP TYPE IF EXISTS "public"."enum_popups_duration_type";
    DROP TYPE IF EXISTS "public"."enum_popups_display_location";
  `)
}
