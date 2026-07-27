import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon, authenticated, service_role;
    REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated, service_role;
    REVOKE ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated, service_role;

    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
      REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
      REVOKE ALL PRIVILEGES ON SEQUENCES FROM anon, authenticated, service_role;
    ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
      REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated, service_role;

    DO $block$
    DECLARE
      target record;
    BEGIN
      FOR target IN
        SELECT n.nspname AS schema_name, c.relname AS table_name
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
      LOOP
        EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', target.schema_name, target.table_name);

        IF NOT EXISTS (
          SELECT 1
          FROM pg_policy p
          WHERE p.polrelid = format('%I.%I', target.schema_name, target.table_name)::regclass
            AND p.polname = 'petzone_data_api_deny_all'
        ) THEN
          EXECUTE format(
            'CREATE POLICY petzone_data_api_deny_all ON %I.%I AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)',
            target.schema_name,
            target.table_name
          );
        END IF;
      END LOOP;
    END
    $block$;

    ALTER FUNCTION public.pz_fix_lexical_node(jsonb) SET search_path = pg_catalog;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DO $block$
    DECLARE
      target record;
    BEGIN
      FOR target IN
        SELECT n.nspname AS schema_name, c.relname AS table_name
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind IN ('r', 'p')
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS petzone_data_api_deny_all ON %I.%I', target.schema_name, target.table_name);
      END LOOP;
    END
    $block$;

    ALTER FUNCTION public.pz_fix_lexical_node(jsonb) RESET search_path;
  `)
}
