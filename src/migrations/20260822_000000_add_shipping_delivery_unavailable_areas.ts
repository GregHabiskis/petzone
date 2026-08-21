import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE "shipping" (
      "id" serial PRIMARY KEY NOT NULL,
      "updated_at" timestamp(3) with time zone,
      "created_at" timestamp(3) with time zone
    );

    CREATE TABLE "shipping_delivery_unavailable_areas" (
      "_order" integer NOT NULL,
      "_parent_id" integer NOT NULL,
      "id" varchar PRIMARY KEY NOT NULL,
      "area" varchar NOT NULL
    );

    ALTER TABLE "shipping_delivery_unavailable_areas" ADD CONSTRAINT "shipping_delivery_unavailable_areas_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."shipping"("id") ON DELETE cascade ON UPDATE no action;
    CREATE INDEX "shipping_delivery_unavailable_areas_order_idx" ON "shipping_delivery_unavailable_areas" USING btree ("_order");
    CREATE INDEX "shipping_delivery_unavailable_areas_parent_id_idx" ON "shipping_delivery_unavailable_areas" USING btree ("_parent_id");

    REVOKE ALL PRIVILEGES ON TABLE "shipping", "shipping_delivery_unavailable_areas" FROM anon, authenticated, service_role;
    REVOKE ALL PRIVILEGES ON SEQUENCE "shipping_id_seq" FROM anon, authenticated, service_role;
    ALTER TABLE "shipping" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "shipping_delivery_unavailable_areas" ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "petzone_data_api_deny_all" ON "shipping" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
    CREATE POLICY "petzone_data_api_deny_all" ON "shipping_delivery_unavailable_areas" AS RESTRICTIVE FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP POLICY IF EXISTS "petzone_data_api_deny_all" ON "shipping_delivery_unavailable_areas";
    DROP POLICY IF EXISTS "petzone_data_api_deny_all" ON "shipping";
    DROP INDEX IF EXISTS "shipping_delivery_unavailable_areas_parent_id_idx";
    DROP INDEX IF EXISTS "shipping_delivery_unavailable_areas_order_idx";
    ALTER TABLE "shipping_delivery_unavailable_areas" DROP CONSTRAINT IF EXISTS "shipping_delivery_unavailable_areas_parent_id_fk";
    DROP TABLE IF EXISTS "shipping_delivery_unavailable_areas" CASCADE;
    DROP TABLE IF EXISTS "shipping" CASCADE;
  `)
}
