import { type MigrateDownArgs, type MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    -- Fail before changing the schema if a required value cannot be selected.
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM "media" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "media_locales" l
          WHERE l."_parent_id" = p."id" AND l."_locale" = 'en' AND l."alt" IS NOT NULL
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: media requires an English alt value'; END IF;

      IF EXISTS (
        SELECT 1 FROM "brands" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "brands_locales" l
          WHERE l."_parent_id" = p."id" AND l."_locale" = 'en' AND l."name" IS NOT NULL
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: brands require an English name'; END IF;

      IF EXISTS (
        SELECT 1 FROM "categories" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "categories_locales" l
          WHERE l."_parent_id" = p."id" AND l."_locale" = 'en' AND l."name" IS NOT NULL
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: categories require an English name'; END IF;

      IF EXISTS (
        SELECT 1 FROM "products" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "products_locales" l
          WHERE l."_parent_id" = p."id" AND l."_locale" = 'en' AND l."name" IS NOT NULL
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: products require an English name'; END IF;

      IF EXISTS (
        SELECT 1 FROM "products_variants" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "products_variants_locales" l
          WHERE l."_parent_id" = p."id" AND l."_locale" = 'en' AND l."name" IS NOT NULL
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: product variants require an English name'; END IF;

      IF EXISTS (
        SELECT 1 FROM "coupons" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "coupons_locales" l
          WHERE l."_parent_id" = p."id" AND l."_locale" = 'en' AND l."name" IS NOT NULL
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: coupons require an English name'; END IF;

      IF EXISTS (
        SELECT 1 FROM "site_settings_navigation" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "site_settings_navigation_locales" l
          WHERE l."_parent_id" = p."id" AND l."_locale" = 'en' AND l."label" IS NOT NULL
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: navigation entries require an English label'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_locales" l
          WHERE l."_parent_id" = p."id"
            AND l."title" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: pages require the selected source title'; END IF;

      IF EXISTS (
        SELECT 1 FROM "posts" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "posts_locales" l
          WHERE l."_parent_id" = p."id" AND l."_locale" IN ('bn', 'en') AND l."title" IS NOT NULL
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: posts require a Bangla or English title'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_hero_actions" b JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_hero_actions_locales" l
          WHERE l."_parent_id" = b."id" AND l."label" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page hero actions require the selected label'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_blocks_rich_text" b JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_blocks_rich_text_locales" l
          WHERE l."_parent_id" = b."id" AND l."content" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page rich-text blocks require the selected content'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_blocks_media_text" b JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_blocks_media_text_locales" l
          WHERE l."_parent_id" = b."id" AND l."heading" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page media/text blocks require the selected heading'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_blocks_media_text_actions" a
        JOIN "pages_blocks_media_text" b ON b."id" = a."_parent_id"
        JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_blocks_media_text_actions_locales" l
          WHERE l."_parent_id" = a."id" AND l."label" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page media/text actions require the selected label'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_blocks_cta" b JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_blocks_cta_locales" l
          WHERE l."_parent_id" = b."id" AND l."heading" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page CTA blocks require the selected heading'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_blocks_cta_actions" a
        JOIN "pages_blocks_cta" b ON b."id" = a."_parent_id"
        JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_blocks_cta_actions_locales" l
          WHERE l."_parent_id" = a."id" AND l."label" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page CTA actions require the selected label'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_blocks_feature_cards" b JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_blocks_feature_cards_locales" l
          WHERE l."_parent_id" = b."id" AND l."heading" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page feature-card blocks require the selected heading'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_blocks_feature_cards_cards" c
        JOIN "pages_blocks_feature_cards" b ON b."id" = c."_parent_id"
        JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_blocks_feature_cards_cards_locales" l
          WHERE l."_parent_id" = c."id" AND l."title" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page feature cards require the selected title'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_blocks_product_archive" b JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_blocks_product_archive_locales" l
          WHERE l."_parent_id" = b."id" AND l."heading" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page product archives require the selected heading'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_blocks_post_archive" b JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_blocks_post_archive_locales" l
          WHERE l."_parent_id" = b."id" AND l."heading" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page post archives require the selected heading'; END IF;

      IF EXISTS (
        SELECT 1 FROM "pages_blocks_notice" b JOIN "pages" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (
          SELECT 1 FROM "pages_blocks_notice_locales" l
          WHERE l."_parent_id" = b."id" AND l."content" IS NOT NULL
            AND ((p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page notice blocks require the selected content'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "_pages_v_locales" l
          WHERE l."_parent_id" = p."id" AND l."version_title" IS NOT NULL
            AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en'))
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page versions require the selected source title'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_posts_v" p
        WHERE NOT EXISTS (
          SELECT 1 FROM "_posts_v_locales" l
          WHERE l."_parent_id" = p."id" AND l."_locale" IN ('bn', 'en') AND l."version_title" IS NOT NULL
        )
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Post versions require a Bangla or English title'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_version_hero_actions" b JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_version_hero_actions_locales" l WHERE l."_parent_id" = b."id" AND l."label" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version hero actions require the selected label'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_blocks_rich_text" b JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_blocks_rich_text_locales" l WHERE l."_parent_id" = b."id" AND l."content" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version rich-text blocks require the selected content'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_blocks_media_text" b JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_blocks_media_text_locales" l WHERE l."_parent_id" = b."id" AND l."heading" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version media/text blocks require the selected heading'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_blocks_media_text_actions" a JOIN "_pages_v_blocks_media_text" b ON b."id" = a."_parent_id" JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_blocks_media_text_actions_locales" l WHERE l."_parent_id" = a."id" AND l."label" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version media/text actions require the selected label'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_blocks_cta" b JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_blocks_cta_locales" l WHERE l."_parent_id" = b."id" AND l."heading" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version CTA blocks require the selected heading'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_blocks_cta_actions" a JOIN "_pages_v_blocks_cta" b ON b."id" = a."_parent_id" JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_blocks_cta_actions_locales" l WHERE l."_parent_id" = a."id" AND l."label" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version CTA actions require the selected label'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_blocks_feature_cards" b JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_blocks_feature_cards_locales" l WHERE l."_parent_id" = b."id" AND l."heading" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version feature-card blocks require the selected heading'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_blocks_feature_cards_cards" c JOIN "_pages_v_blocks_feature_cards" b ON b."id" = c."_parent_id" JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_blocks_feature_cards_cards_locales" l WHERE l."_parent_id" = c."id" AND l."title" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version feature cards require the selected title'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_blocks_product_archive" b JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_blocks_product_archive_locales" l WHERE l."_parent_id" = b."id" AND l."heading" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version product archives require the selected heading'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_blocks_post_archive" b JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_blocks_post_archive_locales" l WHERE l."_parent_id" = b."id" AND l."heading" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version post archives require the selected heading'; END IF;

      IF EXISTS (
        SELECT 1 FROM "_pages_v_blocks_notice" b JOIN "_pages_v" p ON p."id" = b."_parent_id"
        WHERE NOT EXISTS (SELECT 1 FROM "_pages_v_blocks_notice_locales" l WHERE l."_parent_id" = b."id" AND l."content" IS NOT NULL AND ((p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')))
      ) THEN RAISE EXCEPTION 'Localization removal preflight failed: Page version notice blocks require the selected content'; END IF;
    END $$;

    -- Add the flat columns generated by the non-localized final config.
    ALTER TABLE "media" ADD COLUMN "alt" varchar;
    ALTER TABLE "media" ADD COLUMN "caption" varchar;
    ALTER TABLE "brands" ADD COLUMN "name" varchar;
    ALTER TABLE "brands" ADD COLUMN "description" varchar;
    ALTER TABLE "brands" ADD COLUMN "seo_title" varchar;
    ALTER TABLE "brands" ADD COLUMN "seo_description" varchar;
    ALTER TABLE "categories" ADD COLUMN "name" varchar;
    ALTER TABLE "categories" ADD COLUMN "description" varchar;
    ALTER TABLE "categories" ADD COLUMN "seo_title" varchar;
    ALTER TABLE "categories" ADD COLUMN "seo_description" varchar;
    ALTER TABLE "products_variants" ADD COLUMN "name" varchar;
    ALTER TABLE "products" ADD COLUMN "name" varchar;
    ALTER TABLE "products" ADD COLUMN "description" jsonb;
    ALTER TABLE "products" ADD COLUMN "short_description" varchar;
    ALTER TABLE "products" ADD COLUMN "details_ingredients" jsonb;
    ALTER TABLE "products" ADD COLUMN "details_usage" jsonb;
    ALTER TABLE "products" ADD COLUMN "details_storage" jsonb;
    ALTER TABLE "products" ADD COLUMN "details_safety_note" varchar;
    ALTER TABLE "products" ADD COLUMN "seo_title" varchar;
    ALTER TABLE "products" ADD COLUMN "seo_description" varchar;
    ALTER TABLE "coupons" ADD COLUMN "name" varchar;

    ALTER TABLE "pages" ADD COLUMN "title" varchar;
    ALTER TABLE "pages" ADD COLUMN "hero_eyebrow" varchar;
    ALTER TABLE "pages" ADD COLUMN "hero_heading" varchar;
    ALTER TABLE "pages" ADD COLUMN "hero_lead" jsonb;
    ALTER TABLE "pages" ADD COLUMN "content" jsonb;
    ALTER TABLE "pages" ADD COLUMN "seo_title" varchar;
    ALTER TABLE "pages" ADD COLUMN "seo_description" varchar;
    ALTER TABLE "pages_hero_actions" ADD COLUMN "label" varchar;
    ALTER TABLE "pages_blocks_rich_text" ADD COLUMN "content" jsonb;
    ALTER TABLE "pages_blocks_media_text_actions" ADD COLUMN "label" varchar;
    ALTER TABLE "pages_blocks_media_text" ADD COLUMN "eyebrow" varchar;
    ALTER TABLE "pages_blocks_media_text" ADD COLUMN "heading" varchar;
    ALTER TABLE "pages_blocks_media_text" ADD COLUMN "content" jsonb;
    ALTER TABLE "pages_blocks_cta_actions" ADD COLUMN "label" varchar;
    ALTER TABLE "pages_blocks_cta" ADD COLUMN "eyebrow" varchar;
    ALTER TABLE "pages_blocks_cta" ADD COLUMN "heading" varchar;
    ALTER TABLE "pages_blocks_cta" ADD COLUMN "content" jsonb;
    ALTER TABLE "pages_blocks_feature_cards_cards" ADD COLUMN "title" varchar;
    ALTER TABLE "pages_blocks_feature_cards_cards" ADD COLUMN "content" jsonb;
    ALTER TABLE "pages_blocks_feature_cards" ADD COLUMN "eyebrow" varchar;
    ALTER TABLE "pages_blocks_feature_cards" ADD COLUMN "heading" varchar;
    ALTER TABLE "pages_blocks_feature_cards" ADD COLUMN "content" jsonb;
    ALTER TABLE "pages_blocks_product_archive" ADD COLUMN "eyebrow" varchar;
    ALTER TABLE "pages_blocks_product_archive" ADD COLUMN "heading" varchar;
    ALTER TABLE "pages_blocks_product_archive" ADD COLUMN "content" jsonb;
    ALTER TABLE "pages_blocks_post_archive" ADD COLUMN "eyebrow" varchar;
    ALTER TABLE "pages_blocks_post_archive" ADD COLUMN "heading" varchar;
    ALTER TABLE "pages_blocks_post_archive" ADD COLUMN "content" jsonb;
    ALTER TABLE "pages_blocks_notice" ADD COLUMN "content" jsonb;

    ALTER TABLE "_pages_v" ADD COLUMN "version_title" varchar;
    ALTER TABLE "_pages_v" ADD COLUMN "version_hero_eyebrow" varchar;
    ALTER TABLE "_pages_v" ADD COLUMN "version_hero_heading" varchar;
    ALTER TABLE "_pages_v" ADD COLUMN "version_hero_lead" jsonb;
    ALTER TABLE "_pages_v" ADD COLUMN "version_content" jsonb;
    ALTER TABLE "_pages_v" ADD COLUMN "version_seo_title" varchar;
    ALTER TABLE "_pages_v" ADD COLUMN "version_seo_description" varchar;
    ALTER TABLE "_pages_v_version_hero_actions" ADD COLUMN "label" varchar;
    ALTER TABLE "_pages_v_blocks_rich_text" ADD COLUMN "content" jsonb;
    ALTER TABLE "_pages_v_blocks_media_text_actions" ADD COLUMN "label" varchar;
    ALTER TABLE "_pages_v_blocks_media_text" ADD COLUMN "eyebrow" varchar;
    ALTER TABLE "_pages_v_blocks_media_text" ADD COLUMN "heading" varchar;
    ALTER TABLE "_pages_v_blocks_media_text" ADD COLUMN "content" jsonb;
    ALTER TABLE "_pages_v_blocks_cta_actions" ADD COLUMN "label" varchar;
    ALTER TABLE "_pages_v_blocks_cta" ADD COLUMN "eyebrow" varchar;
    ALTER TABLE "_pages_v_blocks_cta" ADD COLUMN "heading" varchar;
    ALTER TABLE "_pages_v_blocks_cta" ADD COLUMN "content" jsonb;
    ALTER TABLE "_pages_v_blocks_feature_cards_cards" ADD COLUMN "title" varchar;
    ALTER TABLE "_pages_v_blocks_feature_cards_cards" ADD COLUMN "content" jsonb;
    ALTER TABLE "_pages_v_blocks_feature_cards" ADD COLUMN "eyebrow" varchar;
    ALTER TABLE "_pages_v_blocks_feature_cards" ADD COLUMN "heading" varchar;
    ALTER TABLE "_pages_v_blocks_feature_cards" ADD COLUMN "content" jsonb;
    ALTER TABLE "_pages_v_blocks_product_archive" ADD COLUMN "eyebrow" varchar;
    ALTER TABLE "_pages_v_blocks_product_archive" ADD COLUMN "heading" varchar;
    ALTER TABLE "_pages_v_blocks_product_archive" ADD COLUMN "content" jsonb;
    ALTER TABLE "_pages_v_blocks_post_archive" ADD COLUMN "eyebrow" varchar;
    ALTER TABLE "_pages_v_blocks_post_archive" ADD COLUMN "heading" varchar;
    ALTER TABLE "_pages_v_blocks_post_archive" ADD COLUMN "content" jsonb;
    ALTER TABLE "_pages_v_blocks_notice" ADD COLUMN "content" jsonb;

    ALTER TABLE "posts" ADD COLUMN "title" varchar;
    ALTER TABLE "posts" ADD COLUMN "excerpt" varchar;
    ALTER TABLE "posts" ADD COLUMN "content" jsonb;
    ALTER TABLE "posts" ADD COLUMN "seo_title" varchar;
    ALTER TABLE "posts" ADD COLUMN "seo_description" varchar;
    ALTER TABLE "_posts_v" ADD COLUMN "version_title" varchar;
    ALTER TABLE "_posts_v" ADD COLUMN "version_excerpt" varchar;
    ALTER TABLE "_posts_v" ADD COLUMN "version_content" jsonb;
    ALTER TABLE "_posts_v" ADD COLUMN "version_seo_title" varchar;
    ALTER TABLE "_posts_v" ADD COLUMN "version_seo_description" varchar;

    ALTER TABLE "site_settings_navigation" ADD COLUMN "label" varchar;
    ALTER TABLE "site_settings" ADD COLUMN "announcement" varchar;
    ALTER TABLE "site_settings" ADD COLUMN "contact_address" varchar;
    ALTER TABLE "site_settings" ADD COLUMN "footer" jsonb;
    ALTER TABLE "site_settings" ADD COLUMN "ui_copy_go_to_top_label" varchar;
    ALTER TABLE "site_settings" ADD COLUMN "ui_copy_whatsapp_label" varchar;
    ALTER TABLE "site_settings" ADD COLUMN "ui_copy_analytics_accept_label" varchar;
    ALTER TABLE "site_settings" ADD COLUMN "ui_copy_analytics_decline_label" varchar;
    ALTER TABLE "site_settings" ADD COLUMN "analytics_consent_text" varchar;
    ALTER TABLE "site_settings" ADD COLUMN "default_seo_title" varchar;
    ALTER TABLE "site_settings" ADD COLUMN "default_seo_description" varchar;

    -- Keep these declarations here so the final structured footer exists even
    -- if the preceding hand-authored phase was prepared but not applied.
    ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "footer_settings_tagline" varchar;
    ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "footer_settings_copyright" varchar;
    CREATE TABLE IF NOT EXISTS "site_settings_footer_settings_columns" (
      "_order" integer NOT NULL,
      "_parent_id" integer NOT NULL,
      "id" varchar PRIMARY KEY NOT NULL,
      "heading" varchar NOT NULL
    );
    CREATE TABLE IF NOT EXISTS "site_settings_footer_settings_columns_links" (
      "_order" integer NOT NULL,
      "_parent_id" varchar NOT NULL,
      "id" varchar PRIMARY KEY NOT NULL,
      "label" varchar NOT NULL,
      "url" varchar NOT NULL
    );
    DO $$ BEGIN
      ALTER TABLE "site_settings_footer_settings_columns"
        ADD CONSTRAINT "site_settings_footer_settings_columns_parent_id_fk"
        FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN
      ALTER TABLE "site_settings_footer_settings_columns_links"
        ADD CONSTRAINT "site_settings_footer_settings_columns_links_parent_id_fk"
        FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings_footer_settings_columns"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    CREATE INDEX IF NOT EXISTS "site_settings_footer_settings_columns_order_idx" ON "site_settings_footer_settings_columns" ("_order");
    CREATE INDEX IF NOT EXISTS "site_settings_footer_settings_columns_parent_id_idx" ON "site_settings_footer_settings_columns" ("_parent_id");
    CREATE INDEX IF NOT EXISTS "site_settings_footer_settings_columns_links_order_idx" ON "site_settings_footer_settings_columns_links" ("_order");
    CREATE INDEX IF NOT EXISTS "site_settings_footer_settings_columns_links_parent_id_idx" ON "site_settings_footer_settings_columns_links" ("_parent_id");

    -- All non-blog content is deliberately flattened from English.
    UPDATE "media" t SET "alt" = l."alt", "caption" = l."caption"
      FROM "media_locales" l WHERE l."_parent_id" = t."id" AND l."_locale" = 'en';
    UPDATE "brands" t SET "name" = l."name", "description" = l."description", "seo_title" = l."seo_title", "seo_description" = l."seo_description"
      FROM "brands_locales" l WHERE l."_parent_id" = t."id" AND l."_locale" = 'en';
    UPDATE "categories" t SET "name" = l."name", "description" = l."description", "seo_title" = l."seo_title", "seo_description" = l."seo_description"
      FROM "categories_locales" l WHERE l."_parent_id" = t."id" AND l."_locale" = 'en';
    UPDATE "products_variants" t SET "name" = l."name"
      FROM "products_variants_locales" l WHERE l."_parent_id" = t."id" AND l."_locale" = 'en';
    UPDATE "products" t SET
      "name" = l."name", "description" = l."description", "short_description" = l."short_description",
      "details_ingredients" = l."details_ingredients", "details_usage" = l."details_usage",
      "details_storage" = l."details_storage", "details_safety_note" = l."details_safety_note",
      "seo_title" = l."seo_title", "seo_description" = l."seo_description"
      FROM "products_locales" l WHERE l."_parent_id" = t."id" AND l."_locale" = 'en';
    UPDATE "coupons" t SET "name" = l."name"
      FROM "coupons_locales" l WHERE l."_parent_id" = t."id" AND l."_locale" = 'en';
    UPDATE "site_settings_navigation" t SET "label" = l."label"
      FROM "site_settings_navigation_locales" l WHERE l."_parent_id" = t."id" AND l."_locale" = 'en';
    UPDATE "site_settings" t SET
      "announcement" = l."announcement", "contact_address" = l."contact_address", "footer" = l."footer",
      "ui_copy_go_to_top_label" = l."ui_copy_go_to_top_label", "ui_copy_whatsapp_label" = l."ui_copy_whatsapp_label",
      "ui_copy_analytics_accept_label" = l."ui_copy_analytics_accept_label",
      "ui_copy_analytics_decline_label" = l."ui_copy_analytics_decline_label",
      "analytics_consent_text" = l."analytics_consent_text", "default_seo_title" = l."default_seo_title",
      "default_seo_description" = l."default_seo_description"
      FROM "site_settings_locales" l WHERE l."_parent_id" = t."id" AND l."_locale" = 'en';

    -- Posts prefer Bangla and fall back to English. This keeps the seeded live
    -- Bangla articles that currently reside in the English locale.
    WITH source AS (
      SELECT DISTINCT ON ("_parent_id") "_parent_id", "title", "excerpt", "content", "seo_title", "seo_description"
      FROM "posts_locales" WHERE "_locale" IN ('bn', 'en')
      ORDER BY "_parent_id", ("title" IS NULL), CASE "_locale" WHEN 'bn' THEN 0 ELSE 1 END
    )
    UPDATE "posts" t SET "title" = s."title", "excerpt" = s."excerpt", "content" = s."content",
      "seo_title" = s."seo_title", "seo_description" = s."seo_description"
      FROM source s WHERE s."_parent_id" = t."id";
    WITH source AS (
      SELECT DISTINCT ON ("_parent_id") "_parent_id", "version_title", "version_excerpt", "version_content", "version_seo_title", "version_seo_description"
      FROM "_posts_v_locales" WHERE "_locale" IN ('bn', 'en')
      ORDER BY "_parent_id", ("version_title" IS NULL), CASE "_locale" WHEN 'bn' THEN 0 ELSE 1 END
    )
    UPDATE "_posts_v" t SET "version_title" = s."version_title", "version_excerpt" = s."version_excerpt",
      "version_content" = s."version_content", "version_seo_title" = s."version_seo_title",
      "version_seo_description" = s."version_seo_description"
      FROM source s WHERE s."_parent_id" = t."id";

    -- Pages use English, except the blog shell which prefers Bangla then English.
    WITH source AS (
      SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."title", l."hero_eyebrow", l."hero_heading", l."hero_lead",
        l."content", l."seo_title", l."seo_description"
      FROM "pages_locales" l JOIN "pages" p ON p."id" = l."_parent_id"
      WHERE (p."slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')
      ORDER BY l."_parent_id", (l."title" IS NULL), CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END
    )
    UPDATE "pages" t SET "title" = s."title", "hero_eyebrow" = s."hero_eyebrow", "hero_heading" = s."hero_heading",
      "hero_lead" = s."hero_lead", "content" = s."content", "seo_title" = s."seo_title", "seo_description" = s."seo_description"
      FROM source s WHERE s."_parent_id" = t."id";
    WITH source AS (
      SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."version_title", l."version_hero_eyebrow", l."version_hero_heading",
        l."version_hero_lead", l."version_content", l."version_seo_title", l."version_seo_description"
      FROM "_pages_v_locales" l JOIN "_pages_v" p ON p."id" = l."_parent_id"
      WHERE (p."version_slug" = 'blog' AND l."_locale" IN ('bn', 'en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale" = 'en')
      ORDER BY l."_parent_id", (l."version_title" IS NULL), CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END
    )
    UPDATE "_pages_v" t SET "version_title" = s."version_title", "version_hero_eyebrow" = s."version_hero_eyebrow",
      "version_hero_heading" = s."version_hero_heading", "version_hero_lead" = s."version_hero_lead",
      "version_content" = s."version_content", "version_seo_title" = s."version_seo_title",
      "version_seo_description" = s."version_seo_description"
      FROM source s WHERE s."_parent_id" = t."id";

    -- Flatten every live Page block/action/card locale table using its owning Page.
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."label" FROM "pages_hero_actions_locales" l JOIN "pages_hero_actions" b ON b."id"=l."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."label" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_hero_actions" t SET "label"=s."label" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."content" FROM "pages_blocks_rich_text_locales" l JOIN "pages_blocks_rich_text" b ON b."id"=l."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."content" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_blocks_rich_text" t SET "content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."label" FROM "pages_blocks_media_text_actions_locales" l JOIN "pages_blocks_media_text_actions" a ON a."id"=l."_parent_id" JOIN "pages_blocks_media_text" b ON b."id"=a."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."label" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_blocks_media_text_actions" t SET "label"=s."label" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."eyebrow",l."heading",l."content" FROM "pages_blocks_media_text_locales" l JOIN "pages_blocks_media_text" b ON b."id"=l."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."heading" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_blocks_media_text" t SET "eyebrow"=s."eyebrow","heading"=s."heading","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."label" FROM "pages_blocks_cta_actions_locales" l JOIN "pages_blocks_cta_actions" a ON a."id"=l."_parent_id" JOIN "pages_blocks_cta" b ON b."id"=a."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."label" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_blocks_cta_actions" t SET "label"=s."label" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."eyebrow",l."heading",l."content" FROM "pages_blocks_cta_locales" l JOIN "pages_blocks_cta" b ON b."id"=l."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."heading" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_blocks_cta" t SET "eyebrow"=s."eyebrow","heading"=s."heading","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."title",l."content" FROM "pages_blocks_feature_cards_cards_locales" l JOIN "pages_blocks_feature_cards_cards" c ON c."id"=l."_parent_id" JOIN "pages_blocks_feature_cards" b ON b."id"=c."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."title" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_blocks_feature_cards_cards" t SET "title"=s."title","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."eyebrow",l."heading",l."content" FROM "pages_blocks_feature_cards_locales" l JOIN "pages_blocks_feature_cards" b ON b."id"=l."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."heading" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_blocks_feature_cards" t SET "eyebrow"=s."eyebrow","heading"=s."heading","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."eyebrow",l."heading",l."content" FROM "pages_blocks_product_archive_locales" l JOIN "pages_blocks_product_archive" b ON b."id"=l."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."heading" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_blocks_product_archive" t SET "eyebrow"=s."eyebrow","heading"=s."heading","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."eyebrow",l."heading",l."content" FROM "pages_blocks_post_archive_locales" l JOIN "pages_blocks_post_archive" b ON b."id"=l."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."heading" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_blocks_post_archive" t SET "eyebrow"=s."eyebrow","heading"=s."heading","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id", l."content" FROM "pages_blocks_notice_locales" l JOIN "pages_blocks_notice" b ON b."id"=l."_parent_id" JOIN "pages" p ON p."id"=b."_parent_id" WHERE ((p."slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."content" IS NOT NULL ORDER BY l."_parent_id", CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "pages_blocks_notice" t SET "content"=s."content" FROM s WHERE s."_parent_id"=t."id";

    -- Flatten every Page version block/action/card locale table by version slug.
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."label" FROM "_pages_v_version_hero_actions_locales" l JOIN "_pages_v_version_hero_actions" b ON b."id"=l."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."label" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_version_hero_actions" t SET "label"=s."label" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."content" FROM "_pages_v_blocks_rich_text_locales" l JOIN "_pages_v_blocks_rich_text" b ON b."id"=l."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."content" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_blocks_rich_text" t SET "content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."label" FROM "_pages_v_blocks_media_text_actions_locales" l JOIN "_pages_v_blocks_media_text_actions" a ON a."id"=l."_parent_id" JOIN "_pages_v_blocks_media_text" b ON b."id"=a."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."label" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_blocks_media_text_actions" t SET "label"=s."label" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."eyebrow",l."heading",l."content" FROM "_pages_v_blocks_media_text_locales" l JOIN "_pages_v_blocks_media_text" b ON b."id"=l."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."heading" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_blocks_media_text" t SET "eyebrow"=s."eyebrow","heading"=s."heading","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."label" FROM "_pages_v_blocks_cta_actions_locales" l JOIN "_pages_v_blocks_cta_actions" a ON a."id"=l."_parent_id" JOIN "_pages_v_blocks_cta" b ON b."id"=a."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."label" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_blocks_cta_actions" t SET "label"=s."label" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."eyebrow",l."heading",l."content" FROM "_pages_v_blocks_cta_locales" l JOIN "_pages_v_blocks_cta" b ON b."id"=l."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."heading" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_blocks_cta" t SET "eyebrow"=s."eyebrow","heading"=s."heading","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."title",l."content" FROM "_pages_v_blocks_feature_cards_cards_locales" l JOIN "_pages_v_blocks_feature_cards_cards" c ON c."id"=l."_parent_id" JOIN "_pages_v_blocks_feature_cards" b ON b."id"=c."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."title" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_blocks_feature_cards_cards" t SET "title"=s."title","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."eyebrow",l."heading",l."content" FROM "_pages_v_blocks_feature_cards_locales" l JOIN "_pages_v_blocks_feature_cards" b ON b."id"=l."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."heading" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_blocks_feature_cards" t SET "eyebrow"=s."eyebrow","heading"=s."heading","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."eyebrow",l."heading",l."content" FROM "_pages_v_blocks_product_archive_locales" l JOIN "_pages_v_blocks_product_archive" b ON b."id"=l."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."heading" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_blocks_product_archive" t SET "eyebrow"=s."eyebrow","heading"=s."heading","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."eyebrow",l."heading",l."content" FROM "_pages_v_blocks_post_archive_locales" l JOIN "_pages_v_blocks_post_archive" b ON b."id"=l."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."heading" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_blocks_post_archive" t SET "eyebrow"=s."eyebrow","heading"=s."heading","content"=s."content" FROM s WHERE s."_parent_id"=t."id";
    WITH s AS (SELECT DISTINCT ON (l."_parent_id") l."_parent_id",l."content" FROM "_pages_v_blocks_notice_locales" l JOIN "_pages_v_blocks_notice" b ON b."id"=l."_parent_id" JOIN "_pages_v" p ON p."id"=b."_parent_id" WHERE ((p."version_slug"='blog' AND l."_locale" IN ('bn','en')) OR (p."version_slug" IS DISTINCT FROM 'blog' AND l."_locale"='en')) AND l."content" IS NOT NULL ORDER BY l."_parent_id",CASE l."_locale" WHEN 'bn' THEN 0 ELSE 1 END) UPDATE "_pages_v_blocks_notice" t SET "content"=s."content" FROM s WHERE s."_parent_id"=t."id";

    UPDATE "posts" SET "category" = 'Pet Care' WHERE "category" IS NULL OR btrim("category") = '';
    UPDATE "_posts_v" SET "version_category" = 'Pet Care' WHERE "version_category" IS NULL OR btrim("version_category") = '';

    ALTER TABLE "media" ALTER COLUMN "alt" SET NOT NULL;
    ALTER TABLE "brands" ALTER COLUMN "name" SET NOT NULL;
    ALTER TABLE "categories" ALTER COLUMN "name" SET NOT NULL;
    ALTER TABLE "products_variants" ALTER COLUMN "name" SET NOT NULL;
    ALTER TABLE "products" ALTER COLUMN "name" SET NOT NULL;
    ALTER TABLE "coupons" ALTER COLUMN "name" SET NOT NULL;
    ALTER TABLE "pages" ALTER COLUMN "title" SET NOT NULL;
    ALTER TABLE "posts" ALTER COLUMN "title" SET NOT NULL;
    ALTER TABLE "posts" ALTER COLUMN "category" SET NOT NULL;
    ALTER TABLE "_posts_v" ALTER COLUMN "version_category" SET NOT NULL;
    ALTER TABLE "site_settings_navigation" ALTER COLUMN "label" SET NOT NULL;

    ALTER TABLE "posts" DROP COLUMN "content_html";
    ALTER TABLE "_posts_v" DROP COLUMN "version_content_html";

    -- Locale tables have no remaining consumers; drop each explicitly.
    DROP TABLE "_pages_v_version_hero_actions_locales";
    DROP TABLE "_pages_v_blocks_rich_text_locales";
    DROP TABLE "_pages_v_blocks_media_text_actions_locales";
    DROP TABLE "_pages_v_blocks_media_text_locales";
    DROP TABLE "_pages_v_blocks_cta_actions_locales";
    DROP TABLE "_pages_v_blocks_cta_locales";
    DROP TABLE "_pages_v_blocks_feature_cards_cards_locales";
    DROP TABLE "_pages_v_blocks_feature_cards_locales";
    DROP TABLE "_pages_v_blocks_product_archive_locales";
    DROP TABLE "_pages_v_blocks_post_archive_locales";
    DROP TABLE "_pages_v_blocks_notice_locales";
    DROP TABLE "pages_hero_actions_locales";
    DROP TABLE "pages_blocks_rich_text_locales";
    DROP TABLE "pages_blocks_media_text_actions_locales";
    DROP TABLE "pages_blocks_media_text_locales";
    DROP TABLE "pages_blocks_cta_actions_locales";
    DROP TABLE "pages_blocks_cta_locales";
    DROP TABLE "pages_blocks_feature_cards_cards_locales";
    DROP TABLE "pages_blocks_feature_cards_locales";
    DROP TABLE "pages_blocks_product_archive_locales";
    DROP TABLE "pages_blocks_post_archive_locales";
    DROP TABLE "pages_blocks_notice_locales";
    DROP TABLE "media_locales";
    DROP TABLE "brands_locales";
    DROP TABLE "categories_locales";
    DROP TABLE "products_variants_locales";
    DROP TABLE "products_locales";
    DROP TABLE "pages_locales";
    DROP TABLE "_pages_v_locales";
    DROP TABLE "posts_locales";
    DROP TABLE "_posts_v_locales";
    DROP TABLE "coupons_locales";
    DROP TABLE "site_settings_navigation_locales";
    DROP TABLE "site_settings_locales";

    DROP INDEX "_pages_v_published_locale_idx";
    DROP INDEX "_pages_v_snapshot_idx";
    ALTER TABLE "_pages_v" DROP COLUMN "published_locale";
    ALTER TABLE "_pages_v" DROP COLUMN "snapshot";
    DROP TYPE "public"."enum__pages_v_published_locale";
    DROP INDEX "_posts_v_published_locale_idx";
    DROP INDEX "_posts_v_snapshot_idx";
    ALTER TABLE "_posts_v" DROP COLUMN "published_locale";
    ALTER TABLE "_posts_v" DROP COLUMN "snapshot";
    DROP TYPE "public"."enum__posts_v_published_locale";
    DROP TYPE "public"."_locales";
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DO $$
    BEGIN
      RAISE EXCEPTION '20260727_000000_remove_localization_complete_phase_2 is one-way; restore the pre-migration database backup to roll back';
    END $$;
  `)
}
