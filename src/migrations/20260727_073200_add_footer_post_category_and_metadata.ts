import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "category" varchar;
    UPDATE "posts" SET "category" = 'Pet Care' WHERE "category" IS NULL OR btrim("category") = '';
    ALTER TABLE "posts" ALTER COLUMN "category" SET NOT NULL;

    ALTER TABLE "_posts_v" ADD COLUMN IF NOT EXISTS "version_category" varchar;
    UPDATE "_posts_v" SET "version_category" = 'Pet Care' WHERE "version_category" IS NULL OR btrim("version_category") = '';
    ALTER TABLE "_posts_v" ALTER COLUMN "version_category" SET NOT NULL;

    ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "footer_settings_tagline" varchar;
    ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "footer_settings_copyright" varchar;

    ALTER TABLE "site_settings_locales" ADD COLUMN IF NOT EXISTS "ui_copy_go_to_top_label" varchar;
    ALTER TABLE "site_settings_locales" ADD COLUMN IF NOT EXISTS "ui_copy_whatsapp_label" varchar;
    ALTER TABLE "site_settings_locales" ADD COLUMN IF NOT EXISTS "ui_copy_analytics_accept_label" varchar;
    ALTER TABLE "site_settings_locales" ADD COLUMN IF NOT EXISTS "ui_copy_analytics_decline_label" varchar;

    CREATE TABLE IF NOT EXISTS "site_settings_footer_settings_columns" (
      "_order" integer NOT NULL,
      "_parent_id" integer NOT NULL,
      "id" varchar PRIMARY KEY NOT NULL,
      "heading" varchar NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "site_settings_footer_settings_columns_links" (
      "_order" integer NOT NULL,
      "_parent_id" varchar NOT NULL,
      "id" varchar PRIMARY KEY NOT NULL,
      "label" varchar NOT NULL,
      "url" varchar NOT NULL
    );

    DO $$ BEGIN
      ALTER TABLE "site_settings_footer_settings_columns"
        ADD CONSTRAINT "site_settings_footer_settings_columns_parent_id_fk"
        FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "site_settings_footer_settings_columns_links"
        ADD CONSTRAINT "site_settings_footer_settings_columns_links_parent_id_fk"
        FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings_footer_settings_columns"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;

    CREATE INDEX IF NOT EXISTS "site_settings_footer_settings_columns_order_idx"
      ON "site_settings_footer_settings_columns" USING btree ("_order");
    CREATE INDEX IF NOT EXISTS "site_settings_footer_settings_columns_parent_id_idx"
      ON "site_settings_footer_settings_columns" USING btree ("_parent_id");
    CREATE INDEX IF NOT EXISTS "site_settings_footer_settings_columns_links_order_idx"
      ON "site_settings_footer_settings_columns_links" USING btree ("_order");
    CREATE INDEX IF NOT EXISTS "site_settings_footer_settings_columns_links_parent_id_idx"
      ON "site_settings_footer_settings_columns_links" USING btree ("_parent_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP TABLE IF EXISTS "site_settings_footer_settings_columns_links" CASCADE;
    DROP TABLE IF EXISTS "site_settings_footer_settings_columns" CASCADE;

    ALTER TABLE "site_settings_locales" DROP COLUMN IF EXISTS "ui_copy_go_to_top_label";
    ALTER TABLE "site_settings_locales" DROP COLUMN IF EXISTS "ui_copy_whatsapp_label";
    ALTER TABLE "site_settings_locales" DROP COLUMN IF EXISTS "ui_copy_analytics_accept_label";
    ALTER TABLE "site_settings_locales" DROP COLUMN IF EXISTS "ui_copy_analytics_decline_label";
    ALTER TABLE "site_settings" DROP COLUMN IF EXISTS "footer_settings_tagline";
    ALTER TABLE "site_settings" DROP COLUMN IF EXISTS "footer_settings_copyright";
    ALTER TABLE "_posts_v" DROP COLUMN IF EXISTS "version_category";
    ALTER TABLE "posts" DROP COLUMN IF EXISTS "category";
  `)
}
