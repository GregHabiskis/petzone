import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "products_variants"
      ADD CONSTRAINT "products_variants_price_nonnegative" CHECK ("price" >= 0),
      ADD CONSTRAINT "products_variants_stock_nonnegative" CHECK ("stock" >= 0),
      ADD CONSTRAINT "products_variants_weight_positive" CHECK ("weight_grams" >= 1),
      ADD CONSTRAINT "products_variants_compare_price_valid" CHECK ("compare_at_price" IS NULL OR "compare_at_price" >= "price");
    CREATE UNIQUE INDEX "products_sku_normalized_unique" ON "products" (lower(btrim("sku")));
    CREATE INDEX "orders_items_variant_id_idx" ON "orders_items" ("variant_id");
    ALTER TABLE "orders_items" ADD CONSTRAINT "orders_items_variant_id_products_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."products_variants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

    CREATE OR REPLACE FUNCTION public.pz_check_product_sku_collision() RETURNS trigger
    LANGUAGE plpgsql SET search_path = public AS $$
    BEGIN
      PERFORM pg_advisory_xact_lock(hashtext('petzone:sku:' || lower(btrim(NEW.sku))));
      IF EXISTS (SELECT 1 FROM products_variants WHERE lower(btrim(sku)) = lower(btrim(NEW.sku))) THEN
        RAISE EXCEPTION 'SKU already belongs to a product variant' USING ERRCODE = '23505';
      END IF;
      RETURN NEW;
    END;
    $$;

    CREATE OR REPLACE FUNCTION public.pz_check_variant_sku_collision() RETURNS trigger
    LANGUAGE plpgsql SET search_path = public AS $$
    BEGIN
      PERFORM pg_advisory_xact_lock(hashtext('petzone:sku:' || lower(btrim(NEW.sku))));
      IF EXISTS (SELECT 1 FROM products WHERE lower(btrim(sku)) = lower(btrim(NEW.sku))) THEN
        RAISE EXCEPTION 'SKU already belongs to a product' USING ERRCODE = '23505';
      END IF;
      RETURN NEW;
    END;
    $$;

    CREATE TRIGGER "products_sku_cross_table_unique" BEFORE INSERT OR UPDATE OF "sku" ON "products" FOR EACH ROW EXECUTE FUNCTION public.pz_check_product_sku_collision();
    CREATE TRIGGER "products_variants_sku_cross_table_unique" BEFORE INSERT OR UPDATE OF "sku" ON "products_variants" FOR EACH ROW EXECUTE FUNCTION public.pz_check_variant_sku_collision();
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP TRIGGER IF EXISTS "products_variants_sku_cross_table_unique" ON "products_variants";
    DROP TRIGGER IF EXISTS "products_sku_cross_table_unique" ON "products";
    DROP FUNCTION IF EXISTS public.pz_check_variant_sku_collision();
    DROP FUNCTION IF EXISTS public.pz_check_product_sku_collision();
    ALTER TABLE "orders_items" DROP CONSTRAINT IF EXISTS "orders_items_variant_id_products_variants_id_fk";
    DROP INDEX IF EXISTS "orders_items_variant_id_idx";
    DROP INDEX IF EXISTS "products_sku_normalized_unique";
    ALTER TABLE "products_variants" DROP CONSTRAINT IF EXISTS "products_variants_compare_price_valid";
    ALTER TABLE "products_variants" DROP CONSTRAINT IF EXISTS "products_variants_weight_positive";
    ALTER TABLE "products_variants" DROP CONSTRAINT IF EXISTS "products_variants_stock_nonnegative";
    ALTER TABLE "products_variants" DROP CONSTRAINT IF EXISTS "products_variants_price_nonnegative";
  `)
}
