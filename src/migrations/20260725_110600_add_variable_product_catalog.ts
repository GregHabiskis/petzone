import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_products_product_type" AS ENUM('simple', 'variable');
  ALTER TABLE "products_variants" ALTER COLUMN "sku" SET NOT NULL;
  ALTER TABLE "products_variants" ALTER COLUMN "price" SET NOT NULL;
  ALTER TABLE "products_variants" ALTER COLUMN "stock" SET DEFAULT 0;
  ALTER TABLE "products_variants" ALTER COLUMN "stock" SET NOT NULL;
  ALTER TABLE "products_variants_locales" ALTER COLUMN "name" SET NOT NULL;
  ALTER TABLE "products_variants" ADD COLUMN "options" jsonb NOT NULL;
  ALTER TABLE "products_variants" ADD COLUMN "compare_at_price" numeric;
  ALTER TABLE "products_variants" ADD COLUMN "weight_grams" numeric NOT NULL;
  ALTER TABLE "products_variants" ADD COLUMN "image_id" integer;
  ALTER TABLE "products" ADD COLUMN "product_type" "enum_products_product_type" DEFAULT 'simple' NOT NULL;
  ALTER TABLE "products" ADD COLUMN "attributes" jsonb;
  ALTER TABLE "products" ADD COLUMN "featured" boolean DEFAULT false;
  ALTER TABLE "products" ADD COLUMN "featured_order" numeric;
  ALTER TABLE "orders_items" ADD COLUMN "variant_id" varchar;
  ALTER TABLE "orders_items" ADD COLUMN "variant_options" jsonb;
  ALTER TABLE "_orders_v_version_items" ADD COLUMN "variant_id" varchar;
  ALTER TABLE "_orders_v_version_items" ADD COLUMN "variant_options" jsonb;
  ALTER TABLE "products_variants" ADD CONSTRAINT "products_variants_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "products_variants_image_idx" ON "products_variants" USING btree ("image_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "products_variants" DROP CONSTRAINT "products_variants_image_id_media_id_fk";
  
  DROP INDEX "products_variants_image_idx";
  ALTER TABLE "products_variants" ALTER COLUMN "sku" DROP NOT NULL;
  ALTER TABLE "products_variants" ALTER COLUMN "price" DROP NOT NULL;
  ALTER TABLE "products_variants" ALTER COLUMN "stock" DROP DEFAULT;
  ALTER TABLE "products_variants" ALTER COLUMN "stock" DROP NOT NULL;
  ALTER TABLE "products_variants_locales" ALTER COLUMN "name" DROP NOT NULL;
  ALTER TABLE "products_variants" DROP COLUMN "options";
  ALTER TABLE "products_variants" DROP COLUMN "compare_at_price";
  ALTER TABLE "products_variants" DROP COLUMN "weight_grams";
  ALTER TABLE "products_variants" DROP COLUMN "image_id";
  ALTER TABLE "products" DROP COLUMN "product_type";
  ALTER TABLE "products" DROP COLUMN "attributes";
  ALTER TABLE "products" DROP COLUMN "featured";
  ALTER TABLE "products" DROP COLUMN "featured_order";
  ALTER TABLE "orders_items" DROP COLUMN "variant_id";
  ALTER TABLE "orders_items" DROP COLUMN "variant_options";
  ALTER TABLE "_orders_v_version_items" DROP COLUMN "variant_id";
  ALTER TABLE "_orders_v_version_items" DROP COLUMN "variant_options";
  DROP TYPE "public"."enum_products_product_type";`)
}
