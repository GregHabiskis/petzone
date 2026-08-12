import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/** Preserve configured direct trackers while adding explicit enable controls. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "site_settings"
      ADD COLUMN IF NOT EXISTS "analytics_enable_google_analytics" boolean,
      ADD COLUMN IF NOT EXISTS "analytics_enable_meta_pixel" boolean;

    UPDATE "site_settings"
    SET
      "analytics_enable_google_analytics" = COALESCE(
        "analytics_enable_google_analytics",
        NULLIF(BTRIM("analytics_ga4_measurement_id"), '') IS NOT NULL
      ),
      "analytics_enable_meta_pixel" = COALESCE(
        "analytics_enable_meta_pixel",
        NULLIF(BTRIM("analytics_meta_pixel_id"), '') IS NOT NULL
      );

    ALTER TABLE "site_settings"
      ALTER COLUMN "analytics_enable_google_analytics" SET DEFAULT false,
      ALTER COLUMN "analytics_enable_meta_pixel" SET DEFAULT false;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "site_settings"
      DROP COLUMN IF EXISTS "analytics_enable_google_analytics",
      DROP COLUMN IF EXISTS "analytics_enable_meta_pixel";
  `)
}
