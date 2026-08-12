import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

/** Repair punctuation introduced by the em-dash cleanup without changing document structure. */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    UPDATE public.products
    SET short_description = replace(short_description, 'long-lasting freshness and is ideal for sensitive cats!', 'long-lasting freshness, making it ideal for sensitive cats!'),
        seo_description = replace(seo_description, 'long-lasting freshness and is ideal for sensitive cats!', 'long-lasting freshness, making it ideal for sensitive cats!')
    WHERE short_description LIKE '%long-lasting freshness and is ideal for sensitive cats!%'
       OR seo_description LIKE '%long-lasting freshness and is ideal for sensitive cats!%';

    UPDATE public.products
    SET short_description = replace(short_description, 'scents, providing a clean, fresh, and dust-free.', 'scents, providing a clean, fresh, and dust-free experience.'),
        seo_description = replace(seo_description, 'scents, providing a clean, fresh, and dust-free.', 'scents, providing a clean, fresh, and dust-free experience.')
    WHERE short_description LIKE '%scents, providing a clean, fresh, and dust-free.%'
       OR seo_description LIKE '%scents, providing a clean, fresh, and dust-free.%';

    UPDATE public.posts
    SET excerpt = replace(excerpt, 'যেমন:মানুষের', 'যেমন: মানুষের'),
        seo_description = replace(seo_description, 'যেমন:মানুষের', 'যেমন: মানুষের'),
        content = replace(content::text, 'যেমন:মানুষের', 'যেমন: মানুষের')::jsonb
    WHERE excerpt LIKE '%যেমন:মানুষের%'
       OR seo_description LIKE '%যেমন:মানুষের%'
       OR content::text LIKE '%যেমন:মানুষের%';

    UPDATE public._posts_v
    SET version_excerpt = replace(version_excerpt, 'যেমন:মানুষের', 'যেমন: মানুষের'),
        version_seo_description = replace(version_seo_description, 'যেমন:মানুষের', 'যেমন: মানুষের'),
        version_content = replace(version_content::text, 'যেমন:মানুষের', 'যেমন: মানুষের')::jsonb
    WHERE version_excerpt LIKE '%যেমন:মানুষের%'
       OR version_seo_description LIKE '%যেমন:মানুষের%'
       OR version_content::text LIKE '%যেমন:মানুষের%';

    UPDATE public.products
    SET seo_description = replace(seo_description, '?. Pet Zone Bangladesh', '? Pet Zone Bangladesh')
    WHERE seo_description LIKE '%.?%Pet Zone Bangladesh%'
       OR seo_description LIKE '%?. Pet Zone Bangladesh%';
  `)
}

export async function down(_args: MigrateDownArgs): Promise<void> {}
