import * as migration_20260721_180500 from './20260721_180500';
import * as migration_20260722_042651_add_coupons_and_order_snapshots from './20260722_042651_add_coupons_and_order_snapshots';
import * as migration_20260722_055932_required_product_sku from './20260722_055932_required_product_sku';
import * as migration_20260722_081625_move_customers_out_of_admin from './20260722_081625_move_customers_out_of_admin';
import * as migration_20260722_233000_add_reviews_locked_docs from './20260722_233000_add_reviews_locked_docs';
import * as migration_20260723_111900_add_order_idempotency_and_review_uniqueness from './20260723_111900_add_order_idempotency_and_review_uniqueness';
import * as migration_20260723_121200_remove_small_pets_pet_type from './20260723_121200_remove_small_pets_pet_type';
import * as migration_20260723_160000_add_product_short_description from './20260723_160000_add_product_short_description';
import * as migration_20260723_remove_reptile_pet_type from './20260723_remove_reptile_pet_type';
import * as migration_20260725_110600_add_variable_product_catalog from './20260725_110600_add_variable_product_catalog';
import * as migration_20260725_120000_add_variant_image_id from './20260725_120000_add_variant_image_id';
import * as migration_20260726_122725_add_order_stock_fields_and_versions from './20260726_122725_add_order_stock_fields_and_versions';
import * as migration_20260726_140000_add_bkash_transaction_id_partial_unique_index from './20260726_140000_add_bkash_transaction_id_partial_unique_index';
import * as migration_20260726_153000_enforce_global_variant_skus from './20260726_153000_enforce_global_variant_skus';
import * as migration_20260726_160558_add_page_hero_and_layout_blocks from './20260726_160558_add_page_hero_and_layout_blocks';
import * as migration_20260727_073200_add_footer_post_category_and_metadata from './20260727_073200_add_footer_post_category_and_metadata';
import * as migration_20260727_081322_harden_payload_database_access from './20260727_081322_harden_payload_database_access';
import * as migration_20260727_000000_remove_localization_complete_phase_2 from './20260727_000000_remove_localization_complete_phase_2';
import * as migration_20260731_130000_protect_last_admin from './20260731_130000_protect_last_admin';
import * as migration_20260731_140000_add_order_workflow_events from './20260731_140000_add_order_workflow_events';
import * as migration_20260804_000000_grant_categories_service_role_select from './20260804_000000_grant_categories_service_role_select';
import * as migration_20260812_091500_repair_order_version_variant_columns from './20260812_091500_repair_order_version_variant_columns';
import * as migration_20260812_120000_remove_em_dashes_from_content from './20260812_120000_remove_em_dashes_from_content';
import * as migration_20260812_121500_repair_em_dash_cleanup_punctuation from './20260812_121500_repair_em_dash_cleanup_punctuation';
import * as migration_20260812_130000_add_analytics_enable_flags from './20260812_130000_add_analytics_enable_flags';
import * as migration_20260812_140000_add_popup_manager from './20260812_140000_add_popup_manager';
import * as migration_20260812_190000_add_transactional_email from './20260812_190000_add_transactional_email';
import * as migration_20260822_000000_add_shipping_delivery_unavailable_areas from './20260822_000000_add_shipping_delivery_unavailable_areas';

export const migrations = [
  {
    up: migration_20260721_180500.up,
    down: migration_20260721_180500.down,
    name: '20260721_180500',
  },
  {
    up: migration_20260722_042651_add_coupons_and_order_snapshots.up,
    down: migration_20260722_042651_add_coupons_and_order_snapshots.down,
    name: '20260722_042651_add_coupons_and_order_snapshots',
  },
  {
    up: migration_20260722_055932_required_product_sku.up,
    down: migration_20260722_055932_required_product_sku.down,
    name: '20260722_055932_required_product_sku',
  },
  {
    up: migration_20260722_081625_move_customers_out_of_admin.up,
    down: migration_20260722_081625_move_customers_out_of_admin.down,
    name: '20260722_081625_move_customers_out_of_admin',
  },
  {
    up: migration_20260722_233000_add_reviews_locked_docs.up,
    down: migration_20260722_233000_add_reviews_locked_docs.down,
    name: '20260722_233000_add_reviews_locked_docs',
  },
  {
    up: migration_20260723_111900_add_order_idempotency_and_review_uniqueness.up,
    down: migration_20260723_111900_add_order_idempotency_and_review_uniqueness.down,
    name: '20260723_111900_add_order_idempotency_and_review_uniqueness',
  },
  {
    up: migration_20260723_121200_remove_small_pets_pet_type.up,
    down: migration_20260723_121200_remove_small_pets_pet_type.down,
    name: '20260723_121200_remove_small_pets_pet_type',
  },
  {
    up: migration_20260723_160000_add_product_short_description.up,
    down: migration_20260723_160000_add_product_short_description.down,
    name: '20260723_160000_add_product_short_description',
  },
  {
    up: migration_20260723_remove_reptile_pet_type.up,
    down: migration_20260723_remove_reptile_pet_type.down,
    name: '20260723_remove_reptile_pet_type',
  },
  {
    up: migration_20260725_110600_add_variable_product_catalog.up,
    down: migration_20260725_110600_add_variable_product_catalog.down,
    name: '20260725_110600_add_variable_product_catalog',
  },
  {
    up: migration_20260725_120000_add_variant_image_id.up,
    down: migration_20260725_120000_add_variant_image_id.down,
    name: '20260725_120000_add_variant_image_id',
  },
  {
    up: migration_20260726_122725_add_order_stock_fields_and_versions.up,
    down: migration_20260726_122725_add_order_stock_fields_and_versions.down,
    name: '20260726_122725_add_order_stock_fields_and_versions',
  },
  {
    up: migration_20260726_140000_add_bkash_transaction_id_partial_unique_index.up,
    down: migration_20260726_140000_add_bkash_transaction_id_partial_unique_index.down,
    name: '20260726_140000_add_bkash_transaction_id_partial_unique_index',
  },
  {
    up: migration_20260726_153000_enforce_global_variant_skus.up,
    down: migration_20260726_153000_enforce_global_variant_skus.down,
    name: '20260726_153000_enforce_global_variant_skus',
  },
  {
    up: migration_20260726_160558_add_page_hero_and_layout_blocks.up,
    down: migration_20260726_160558_add_page_hero_and_layout_blocks.down,
    name: '20260726_160558_add_page_hero_and_layout_blocks'
  },
  {
    up: migration_20260727_073200_add_footer_post_category_and_metadata.up,
    down: migration_20260727_073200_add_footer_post_category_and_metadata.down,
    name: '20260727_073200_add_footer_post_category_and_metadata'
  },
  {
    up: migration_20260727_081322_harden_payload_database_access.up,
    down: migration_20260727_081322_harden_payload_database_access.down,
    name: '20260727_081322_harden_payload_database_access'
  },
  {
    up: migration_20260727_000000_remove_localization_complete_phase_2.up,
    down: migration_20260727_000000_remove_localization_complete_phase_2.down,
    name: '20260727_000000_remove_localization_complete_phase_2'
  },
  {
    up: migration_20260731_130000_protect_last_admin.up,
    down: migration_20260731_130000_protect_last_admin.down,
    name: '20260731_130000_protect_last_admin'
  },
  {
    up: migration_20260731_140000_add_order_workflow_events.up,
    down: migration_20260731_140000_add_order_workflow_events.down,
    name: '20260731_140000_add_order_workflow_events'
  },
  {
    up: migration_20260804_000000_grant_categories_service_role_select.up,
    down: migration_20260804_000000_grant_categories_service_role_select.down,
    name: '20260804_000000_grant_categories_service_role_select'
  },
  {
    up: migration_20260812_091500_repair_order_version_variant_columns.up,
    down: migration_20260812_091500_repair_order_version_variant_columns.down,
    name: '20260812_091500_repair_order_version_variant_columns'
  },
  {
    up: migration_20260812_120000_remove_em_dashes_from_content.up,
    down: migration_20260812_120000_remove_em_dashes_from_content.down,
    name: '20260812_120000_remove_em_dashes_from_content'
  },
  {
    up: migration_20260812_121500_repair_em_dash_cleanup_punctuation.up,
    down: migration_20260812_121500_repair_em_dash_cleanup_punctuation.down,
    name: '20260812_121500_repair_em_dash_cleanup_punctuation'
  },
  {
    up: migration_20260812_130000_add_analytics_enable_flags.up,
    down: migration_20260812_130000_add_analytics_enable_flags.down,
    name: '20260812_130000_add_analytics_enable_flags'
  },
  {
    up: migration_20260812_140000_add_popup_manager.up,
    down: migration_20260812_140000_add_popup_manager.down,
    name: '20260812_140000_add_popup_manager'
  },
  {
    up: migration_20260812_190000_add_transactional_email.up,
    down: migration_20260812_190000_add_transactional_email.down,
    name: '20260812_190000_add_transactional_email',
  },
  {
    up: migration_20260822_000000_add_shipping_delivery_unavailable_areas.up,
    down: migration_20260822_000000_add_shipping_delivery_unavailable_areas.down,
    name: '20260822_000000_add_shipping_delivery_unavailable_areas',
  },
];
