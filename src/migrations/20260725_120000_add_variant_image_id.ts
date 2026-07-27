import type { MigrateDownArgs, MigrateUpArgs } from '@payloadcms/db-postgres'

// The preceding reconstructed migration includes the final variant-image
// schema. This marker preserves the two names already applied to production.
export async function up(_args: MigrateUpArgs): Promise<void> {}
export async function down(_args: MigrateDownArgs): Promise<void> {}
