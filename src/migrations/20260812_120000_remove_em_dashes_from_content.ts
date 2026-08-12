import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/** Clean authored public copy while preserving Lexical JSON structure. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION public.pz_clean_em_dash_text(input text)
    RETURNS text
    LANGUAGE plpgsql
    IMMUTABLE
    AS $function$
    DECLARE
      dash constant text := chr(8212);
      cleaned text := input;
    BEGIN
      IF input IS NULL THEN
        RETURN NULL;
      END IF;

      cleaned := replace(cleaned, 'Reflex Plus Adult Cat Food ' || dash || ' Salmon', 'Reflex Plus Adult Cat Food (Salmon)');
      cleaned := replace(cleaned, 'Wanpy Grain Free Kitten Food ' || dash || ' Chicken', 'Wanpy Grain Free Kitten Food (Chicken)');

      cleaned := regexp_replace(cleaned, 'জানুন[[:space:]]*' || dash || '[[:space:]]*', 'জানুন: ', 'g');
      cleaned := regexp_replace(cleaned, 'যেমন[[:space:]]*' || dash || '[[:space:]]*', 'যেমন: ', 'g');
      cleaned := replace(cleaned, 'কী' || dash || 'তা', 'কী, তা');
      cleaned := replace(cleaned, 'হবে' || dash || 'এসব', 'হবে, এসব');
      cleaned := regexp_replace(cleaned, 'option[[:space:]]*' || dash || '[[:space:]]*it[[:space:]]*is', 'option because it is', 'gi');
      cleaned := regexp_replace(cleaned, 'more than just food[[:space:]]*' || dash || '[[:space:]]*it[[:space:]]*is', 'more than just food; it is', 'gi');
      cleaned := regexp_replace(cleaned, 'more than a meal[[:space:]]*' || dash || '[[:space:]]*it[[:space:]]*is', 'more than a meal; it is', 'gi');
      cleaned := regexp_replace(cleaned, 'feeding your kitten[[:space:]]*' || dash || '[[:space:]]*you[[:space:]]*are', 'feeding your kitten means you are', 'gi');
      cleaned := regexp_replace(cleaned, 'mealtime is a breeze[[:space:]]*' || dash || '[[:space:]]*just', 'mealtime is a breeze: just', 'gi');
      cleaned := regexp_replace(cleaned, 'effective[[:space:]]*' || dash || '[[:space:]]*Cat[’'']s[[:space:]]*Way', 'effective: Cat''s Way', 'gi');
      cleaned := regexp_replace(cleaned, 'shiny coat[[:space:]]*' || dash || '[[:space:]]*all critical', 'shiny coat. These benefits are all critical', 'gi');

      cleaned := regexp_replace(cleaned, '[[:space:]]*' || dash || '[[:space:]]*Pet Zone Bangladesh, petzone[.]com[.]bd[.]', '. Pet Zone Bangladesh, petzone.com.bd.', 'g');
      cleaned := regexp_replace(cleaned, 'scents[[:space:]]*' || dash || '[[:space:]]*', 'scents: ', 'gi');
      cleaned := regexp_replace(cleaned, 'variants[[:space:]]*' || dash || '[[:space:]]*', 'variants: ', 'gi');
      cleaned := regexp_replace(cleaned, 'fragrances[[:space:]]*' || dash || '[[:space:]]*', 'fragrances: ', 'gi');
      cleaned := regexp_replace(cleaned, 'Cleaning is simple[[:space:]]*' || dash || '[[:space:]]*', 'Cleaning is simple: ', 'gi');
      cleaned := regexp_replace(cleaned, 'long-lasting freshness[[:space:]]*' || dash || '[[:space:]]*ideal', 'long-lasting freshness, making it ideal', 'gi');
      cleaned := regexp_replace(cleaned, 'scented[[:space:]]*' || dash || '[[:space:]]*delivering', 'scented, delivering', 'gi');
      cleaned := regexp_replace(cleaned, 'scents[[:space:]]*:[[:space:]]*clean, fresh, and dust-free[.]?', 'scents, providing a clean, fresh, and dust-free experience.', 'gi');
      cleaned := regexp_replace(cleaned, '[[:space:]]*' || dash || '[[:space:]]*each', '; each', 'gi');

      RETURN regexp_replace(cleaned, '[[:space:]]*' || dash || '[[:space:]]*', ', ', 'g');
    END
    $function$;

    CREATE OR REPLACE FUNCTION public.pz_clean_em_dash_jsonb(input jsonb)
    RETURNS jsonb
    LANGUAGE plpgsql
    IMMUTABLE
    AS $function$
    DECLARE
      result jsonb;
      object_key text;
      object_value jsonb;
    BEGIN
      IF input IS NULL THEN
        RETURN NULL;
      END IF;

      CASE jsonb_typeof(input)
        WHEN 'string' THEN
          RETURN to_jsonb(public.pz_clean_em_dash_text(input #>> '{}'));
        WHEN 'array' THEN
          SELECT COALESCE(jsonb_agg(public.pz_clean_em_dash_jsonb(item) ORDER BY position), '[]'::jsonb)
          INTO result
          FROM jsonb_array_elements(input) WITH ORDINALITY AS entries(item, position);
          RETURN result;
        WHEN 'object' THEN
          result := '{}'::jsonb;
          FOR object_key, object_value IN
            SELECT key, value FROM jsonb_each(input)
          LOOP
            result := result || jsonb_build_object(object_key, public.pz_clean_em_dash_jsonb(object_value));
          END LOOP;
          RETURN result;
        ELSE
          RETURN input;
      END CASE;
    END
    $function$;

    DO $migration$
    DECLARE
      target record;
    BEGIN
      FOR target IN
        SELECT * FROM (VALUES
          ('products', 'name', 'text'),
          ('products', 'short_description', 'text'),
          ('products', 'seo_description', 'text'),
          ('products', 'description', 'jsonb'),
          ('products', 'details_ingredients', 'jsonb'),
          ('products', 'details_usage', 'jsonb'),
          ('products', 'details_storage', 'jsonb'),
          ('products', 'attributes', 'jsonb'),
          ('products_variants', 'name', 'text'),
          ('products_variants', 'options', 'jsonb'),
          ('media', 'alt', 'text'),
          ('media', 'caption', 'text'),
          ('pages', 'title', 'text'),
          ('pages', 'hero_eyebrow', 'text'),
          ('pages', 'hero_heading', 'text'),
          ('pages', 'hero_lead', 'jsonb'),
          ('pages', 'content', 'jsonb'),
          ('pages', 'seo_title', 'text'),
          ('pages', 'seo_description', 'text'),
          ('pages_hero_actions', 'label', 'text'),
          ('pages_blocks_rich_text', 'content', 'jsonb'),
          ('pages_blocks_media_text', 'eyebrow', 'text'),
          ('pages_blocks_media_text', 'heading', 'text'),
          ('pages_blocks_media_text', 'content', 'jsonb'),
          ('pages_blocks_media_text_actions', 'label', 'text'),
          ('pages_blocks_cta', 'eyebrow', 'text'),
          ('pages_blocks_cta', 'heading', 'text'),
          ('pages_blocks_cta', 'content', 'jsonb'),
          ('pages_blocks_cta_actions', 'label', 'text'),
          ('pages_blocks_feature_cards', 'eyebrow', 'text'),
          ('pages_blocks_feature_cards', 'heading', 'text'),
          ('pages_blocks_feature_cards', 'content', 'jsonb'),
          ('pages_blocks_feature_cards_cards', 'title', 'text'),
          ('pages_blocks_feature_cards_cards', 'content', 'jsonb'),
          ('pages_blocks_product_archive', 'eyebrow', 'text'),
          ('pages_blocks_product_archive', 'heading', 'text'),
          ('pages_blocks_product_archive', 'content', 'jsonb'),
          ('pages_blocks_post_archive', 'eyebrow', 'text'),
          ('pages_blocks_post_archive', 'heading', 'text'),
          ('pages_blocks_post_archive', 'content', 'jsonb'),
          ('pages_blocks_notice', 'content', 'jsonb'),
          ('posts', 'title', 'text'),
          ('posts', 'excerpt', 'text'),
          ('posts', 'content', 'jsonb'),
          ('posts', 'seo_title', 'text'),
          ('posts', 'seo_description', 'text'),
          ('site_settings', 'announcement', 'text'),
          ('site_settings', 'contact_address', 'text'),
          ('site_settings', 'footer', 'jsonb'),
          ('site_settings', 'footer_settings_tagline', 'text'),
          ('site_settings', 'footer_settings_copyright', 'text'),
          ('site_settings', 'ui_copy_go_to_top_label', 'text'),
          ('site_settings', 'ui_copy_whatsapp_label', 'text'),
          ('site_settings', 'ui_copy_analytics_accept_label', 'text'),
          ('site_settings', 'ui_copy_analytics_decline_label', 'text'),
          ('site_settings', 'analytics_consent_text', 'text'),
          ('site_settings', 'default_seo_title', 'text'),
          ('site_settings', 'default_seo_description', 'text'),
          ('site_settings_navigation', 'label', 'text'),
          ('site_settings_footer_settings_columns', 'heading', 'text'),
          ('site_settings_footer_settings_columns_links', 'label', 'text'),
          ('_pages_v', 'version_title', 'text'),
          ('_pages_v', 'version_hero_eyebrow', 'text'),
          ('_pages_v', 'version_hero_heading', 'text'),
          ('_pages_v', 'version_hero_lead', 'jsonb'),
          ('_pages_v', 'version_content', 'jsonb'),
          ('_pages_v', 'version_seo_title', 'text'),
          ('_pages_v', 'version_seo_description', 'text'),
          ('_pages_v_version_hero_actions', 'label', 'text'),
          ('_pages_v_blocks_rich_text', 'content', 'jsonb'),
          ('_pages_v_blocks_media_text', 'eyebrow', 'text'),
          ('_pages_v_blocks_media_text', 'heading', 'text'),
          ('_pages_v_blocks_media_text', 'content', 'jsonb'),
          ('_pages_v_blocks_media_text_actions', 'label', 'text'),
          ('_pages_v_blocks_cta', 'eyebrow', 'text'),
          ('_pages_v_blocks_cta', 'heading', 'text'),
          ('_pages_v_blocks_cta', 'content', 'jsonb'),
          ('_pages_v_blocks_cta_actions', 'label', 'text'),
          ('_pages_v_blocks_feature_cards', 'eyebrow', 'text'),
          ('_pages_v_blocks_feature_cards', 'heading', 'text'),
          ('_pages_v_blocks_feature_cards', 'content', 'jsonb'),
          ('_pages_v_blocks_feature_cards_cards', 'title', 'text'),
          ('_pages_v_blocks_feature_cards_cards', 'content', 'jsonb'),
          ('_pages_v_blocks_product_archive', 'eyebrow', 'text'),
          ('_pages_v_blocks_product_archive', 'heading', 'text'),
          ('_pages_v_blocks_product_archive', 'content', 'jsonb'),
          ('_pages_v_blocks_post_archive', 'eyebrow', 'text'),
          ('_pages_v_blocks_post_archive', 'heading', 'text'),
          ('_pages_v_blocks_post_archive', 'content', 'jsonb'),
          ('_pages_v_blocks_notice', 'content', 'jsonb'),
          ('_posts_v', 'version_title', 'text'),
          ('_posts_v', 'version_excerpt', 'text'),
          ('_posts_v', 'version_content', 'jsonb'),
          ('_posts_v', 'version_seo_title', 'text'),
          ('_posts_v', 'version_seo_description', 'text')
        ) AS targets(table_name, column_name, value_type)
      LOOP
        IF target.value_type = 'jsonb' THEN
          EXECUTE format(
            'UPDATE public.%I SET %I = public.pz_clean_em_dash_jsonb(%I) WHERE %I::text LIKE ''%%'' || chr(8212) || ''%%''',
            target.table_name, target.column_name, target.column_name, target.column_name
          );
        ELSE
          EXECUTE format(
            'UPDATE public.%I SET %I = public.pz_clean_em_dash_text(%I) WHERE %I LIKE ''%%'' || chr(8212) || ''%%''',
            target.table_name, target.column_name, target.column_name, target.column_name
          );
        END IF;
      END LOOP;
    END
    $migration$;

    DROP FUNCTION public.pz_clean_em_dash_jsonb(jsonb);
    DROP FUNCTION public.pz_clean_em_dash_text(text);
  `)
}

// Content cleanup is intentionally irreversible. Running the migration again is safe because cleaned values no longer match.
export async function down(_args: MigrateDownArgs): Promise<void> {}
