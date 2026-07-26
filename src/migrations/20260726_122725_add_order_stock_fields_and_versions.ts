import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum__orders_v_version_shipping_method" AS ENUM('home_delivery', 'local_pickup');
  CREATE TYPE "public"."enum__orders_v_version_shipping_class" AS ENUM('Light Weight', 'Medium Weight', 'Heavy Weight', 'Very Heavy Weight', 'Local Pickup');
  CREATE TYPE "public"."enum__orders_v_version_payment_method" AS ENUM('bkash', 'bank_transfer', 'cash_on_delivery');
  CREATE TYPE "public"."enum__orders_v_version_payment_status" AS ENUM('pending', 'submitted', 'verified', 'failed', 'refunded');
  CREATE TYPE "public"."enum__orders_v_version_status" AS ENUM('received', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled');

  CREATE TABLE "_orders_v_version_items" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "product_id" integer,
    "product_name" varchar NOT NULL,
    "sku" varchar,
    "variant" varchar,
    "quantity" numeric NOT NULL,
    "unit_price" numeric NOT NULL,
    "unit_weight_grams" numeric NOT NULL,
    "_uuid" varchar
  );

  CREATE TABLE "_orders_v" (
    "id" serial PRIMARY KEY NOT NULL,
    "parent_id" integer,
    "version_order_number" varchar NOT NULL,
    "version_customer_id" integer NOT NULL,
    "version_idempotency_key" varchar,
    "version_contact_first_name" varchar NOT NULL,
    "version_contact_last_name" varchar NOT NULL,
    "version_contact_phone" varchar NOT NULL,
    "version_contact_email" varchar,
    "version_contact_street_address" varchar NOT NULL,
    "version_contact_city" varchar NOT NULL,
    "version_contact_postal_code" varchar NOT NULL,
    "version_subtotal" numeric NOT NULL,
    "version_coupon_id" integer,
    "version_coupon_code" varchar,
    "version_coupon_discount" numeric DEFAULT 0 NOT NULL,
    "version_total_weight_grams" numeric NOT NULL,
    "version_shipping_method" "enum__orders_v_version_shipping_method" DEFAULT 'home_delivery' NOT NULL,
    "version_shipping_class" "enum__orders_v_version_shipping_class" NOT NULL,
    "version_shipping_cost" numeric NOT NULL,
    "version_payment_method" "enum__orders_v_version_payment_method" DEFAULT 'bkash' NOT NULL,
    "version_bkash_number" varchar,
    "version_bkash_transaction_id" varchar,
    "version_bkash_fee" numeric DEFAULT 0 NOT NULL,
    "version_total" numeric NOT NULL,
    "version_terms_accepted_at" timestamp(3) with time zone NOT NULL,
    "version_privacy_accepted_at" timestamp(3) with time zone NOT NULL,
    "version_note" varchar,
    "version_payment_status" "enum__orders_v_version_payment_status" DEFAULT 'pending' NOT NULL,
    "version_status" "enum__orders_v_version_status" DEFAULT 'received' NOT NULL,
    "version_stock_restored" boolean DEFAULT false,
    "version_stock_restored_at" timestamp(3) with time zone,
    "version_updated_at" timestamp(3) with time zone,
    "version_created_at" timestamp(3) with time zone,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "orders" ADD COLUMN "stock_restored" boolean DEFAULT false;
  ALTER TABLE "orders" ADD COLUMN "stock_restored_at" timestamp(3) with time zone;

  ALTER TABLE "_orders_v_version_items" ADD CONSTRAINT "_orders_v_version_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_orders_v_version_items" ADD CONSTRAINT "_orders_v_version_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_orders_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_orders_v" ADD CONSTRAINT "_orders_v_parent_id_orders_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."orders"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_orders_v" ADD CONSTRAINT "_orders_v_version_customer_id_customers_id_fk" FOREIGN KEY ("version_customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_orders_v" ADD CONSTRAINT "_orders_v_version_coupon_id_coupons_id_fk" FOREIGN KEY ("version_coupon_id") REFERENCES "public"."coupons"("id") ON DELETE set null ON UPDATE no action;

  CREATE INDEX "_orders_v_version_items_order_idx" ON "_orders_v_version_items" USING btree ("_order");
  CREATE INDEX "_orders_v_version_items_parent_id_idx" ON "_orders_v_version_items" USING btree ("_parent_id");
  CREATE INDEX "_orders_v_version_items_product_idx" ON "_orders_v_version_items" USING btree ("product_id");
  CREATE INDEX "_orders_v_parent_idx" ON "_orders_v" USING btree ("parent_id");
  CREATE INDEX "_orders_v_version_version_order_number_idx" ON "_orders_v" USING btree ("version_order_number");
  CREATE INDEX "_orders_v_version_version_customer_idx" ON "_orders_v" USING btree ("version_customer_id");
  CREATE INDEX "_orders_v_version_version_idempotency_key_idx" ON "_orders_v" USING btree ("version_idempotency_key");
  CREATE INDEX "_orders_v_version_version_coupon_idx" ON "_orders_v" USING btree ("version_coupon_id");
  CREATE INDEX "_orders_v_version_version_updated_at_idx" ON "_orders_v" USING btree ("version_updated_at");
  CREATE INDEX "_orders_v_version_version_created_at_idx" ON "_orders_v" USING btree ("version_created_at");
  CREATE INDEX "_orders_v_created_at_idx" ON "_orders_v" USING btree ("created_at");
  CREATE INDEX "_orders_v_updated_at_idx" ON "_orders_v" USING btree ("updated_at");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX IF EXISTS "_orders_v_updated_at_idx";
  DROP INDEX IF EXISTS "_orders_v_created_at_idx";
  DROP INDEX IF EXISTS "_orders_v_version_version_created_at_idx";
  DROP INDEX IF EXISTS "_orders_v_version_version_updated_at_idx";
  DROP INDEX IF EXISTS "_orders_v_version_version_coupon_idx";
  DROP INDEX IF EXISTS "_orders_v_version_version_idempotency_key_idx";
  DROP INDEX IF EXISTS "_orders_v_version_version_customer_idx";
  DROP INDEX IF EXISTS "_orders_v_version_version_order_number_idx";
  DROP INDEX IF EXISTS "_orders_v_parent_idx";
  DROP INDEX IF EXISTS "_orders_v_version_items_product_idx";
  DROP INDEX IF EXISTS "_orders_v_version_items_parent_id_idx";
  DROP INDEX IF EXISTS "_orders_v_version_items_order_idx";

  ALTER TABLE "_orders_v" DROP CONSTRAINT IF EXISTS "_orders_v_version_coupon_id_coupons_id_fk";
  ALTER TABLE "_orders_v" DROP CONSTRAINT IF EXISTS "_orders_v_version_customer_id_customers_id_fk";
  ALTER TABLE "_orders_v" DROP CONSTRAINT IF EXISTS "_orders_v_parent_id_orders_id_fk";
  ALTER TABLE "_orders_v_version_items" DROP CONSTRAINT IF EXISTS "_orders_v_version_items_parent_id_fk";
  ALTER TABLE "_orders_v_version_items" DROP CONSTRAINT IF EXISTS "_orders_v_version_items_product_id_products_id_fk";

  ALTER TABLE "orders" DROP COLUMN IF EXISTS "stock_restored_at";
  ALTER TABLE "orders" DROP COLUMN IF EXISTS "stock_restored";

  DROP TABLE IF EXISTS "_orders_v_version_items" CASCADE;
  DROP TABLE IF EXISTS "_orders_v" CASCADE;

  DROP TYPE IF EXISTS "public"."enum__orders_v_version_status";
  DROP TYPE IF EXISTS "public"."enum__orders_v_version_payment_status";
  DROP TYPE IF EXISTS "public"."enum__orders_v_version_payment_method";
  DROP TYPE IF EXISTS "public"."enum__orders_v_version_shipping_class";
  DROP TYPE IF EXISTS "public"."enum__orders_v_version_shipping_method";`)
}
