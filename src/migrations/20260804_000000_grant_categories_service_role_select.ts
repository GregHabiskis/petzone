import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    GRANT SELECT ON TABLE public.categories TO service_role;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    REVOKE SELECT ON TABLE public.categories FROM service_role;
  `)
}
