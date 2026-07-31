import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION public.pz_prevent_last_admin_change() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = pg_catalog, public
    AS $$
    BEGIN
      IF OLD.role = 'admin' AND (
        TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND NEW.role <> 'admin')
      ) THEN
        PERFORM pg_advisory_xact_lock(hashtext('petzone:last-admin'));
        IF NOT EXISTS (
          SELECT 1 FROM public.users
          WHERE role = 'admin' AND id <> OLD.id
        ) THEN
          RAISE EXCEPTION 'The final administrator cannot be removed or demoted'
            USING ERRCODE = '23514';
        END IF;
      END IF;
      IF TG_OP = 'DELETE' THEN
        RETURN OLD;
      END IF;
      RETURN NEW;
    END;
    $$;

    DROP TRIGGER IF EXISTS "users_protect_last_admin" ON public.users;
    CREATE TRIGGER "users_protect_last_admin"
      BEFORE DELETE OR UPDATE OF role ON public.users
      FOR EACH ROW EXECUTE FUNCTION public.pz_prevent_last_admin_change();
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP TRIGGER IF EXISTS "users_protect_last_admin" ON public.users;
    DROP FUNCTION IF EXISTS public.pz_prevent_last_admin_change();
  `)
}
