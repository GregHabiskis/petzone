import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/** Repair version-table columns omitted from the live schema despite the catalog migration being applied. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "_orders_v_version_items"
      ADD COLUMN IF NOT EXISTS "variant_id" varchar,
      ADD COLUMN IF NOT EXISTS "variant_options" jsonb;
  `)
}

// These columns belong to the variable-product schema migration. Keep them when
// reverting this repair marker so that migration rollback does not double-drop them.
export async function down(_args: MigrateDownArgs): Promise<void> {}
