require('dotenv').config();

const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs/promises');
const path = require('path');
const { QueryTypes } = require('sequelize');
const seedData = require('./002_seed_data');
const { sequelize } = require('../models');
const migrations = [
  require('./001_create_tables'),
  require('./003_add_tiktok_token_lifecycle'),
  require('./004_add_kpi_indexes'),
  require('./005_add_facebook_chatbot_tables'),
  require('./006_add_chatbot_settings'),
  require('./007_add_chatbot_message_profile_fields'),
  require('./008_add_facebook_user_avatar_url'),
  require('./009_add_facebook_page_avatar_url'),
  require('./010_drop_teams'),
  require('./011_create_bookings'),
  require('./012_create_tiktok_partner_authorizations'),
  require('./013_add_tiktok_partner_creator_metadata'),
  require('./013_unique_tiktok_partner_open_id'),
  require('./014_add_tiktok_partner_sync_result'),
  require('./015_create_tiktok_partner_sync_logs'),
  require('./016_add_unique_video_daily_stats'),
  require('./017_create_tiktok_shop_analytics'),
  require('./018_create_roles'),
  require('./019_add_user_avatar_url'),
  require('./020_add_koc_tiktok_channel_mapping'),
  require('./021_create_tiktok_creator_performance'),
  require('./022_add_creator_performance_profile'),
  require('./023_add_creator_performance_open_id'),
  require('./024_create_scheduled_jobs'),
  require('./025_create_tiktok_creator_profiles'),
  require('./026_create_tiktok_base_performance_snapshots'),
  require('./027_create_whatsapp_tables'),
  require('./028_create_tiktok_api_cooldowns'),
  require('./029_allow_booking_deadline_null'),
  require('./030_create_tiktok_marketplace_creator_details'),
  require('./031_create_tiktok_marketplace_search_snapshots'),
  require('./032_create_tiktok_marketplace_request_gates'),
  require('./033_create_tiktok_marketplace_discovery_store'),
  require('./034_add_creator_performance_full_metrics'),
  require('./035_create_tiktok_creator_contact_histories'),
  require('./036_allow_booking_target_creators'),
  require('./037_add_booking_timestamps'),
  require('./038_create_booking_evaluations'),
  require('./039_add_weekly_report_public_sharing'),
  require('./040_create_booking_video_performance'),
  require('./041_create_shop_video_catalog'),
  require('./042_improve_booking_evaluation_data'),
  require('./043_add_creator_performance_six_month_schedule'),
  require('./044_add_channel_content_attribution_rules'),
  require('./045_create_content_teams'),
  require('./046_add_marketplace_discovery_crawl_state'),
  require('./047_expand_video_title'),
  require('./048_backfill_marketplace_creator_profiles'),
  require('./049_add_marketplace_discovery_recovery_state'),
  require('./050_add_marketplace_discovery_segment_limits'),
  require('./051_cleanup_duplicate_video_indexes'),
  require('./052_create_tiktok_video_performance_exports'),
  require('./053_add_video_performance_schedule'),
  require('./054_merge_creator_performance_schedules'),
  require('./055_update_affiliate_video_schedule_periods'),
  require('./056_add_users_is_active'),
  require('./057_add_role_permissions'),
  require('./058_remove_chatbots_permission'),
  require('./059_remove_whatsapp'),
  require('./060_create_order_product_categories'),
  require('./061_create_channel_report_revenue_daily'),
  require('./062_create_tiktok_affiliate_order_ledger'),
  require('./063_rename_affiliate_order_job'),
  require('./064_rename_tiktok_channel_metrics_job'),
  require('./065_rename_tiktok_shop_video_catalog_job'),
  require('./066_create_tiktok_shop_products'),
  require('./067_cleanup_duplicate_unique_indexes'),
  require('./068_add_creator_performance_backfill_schedule'),
  require('./069_add_tiktok_api_cooldown_streak'),
  require('./070_update_creator_performance_schedule'),
  require('./071_create_compass_request_state'),
  require('./072_create_scheduled_run_events'),
  require('./073_add_booking_start_end_dates'),
  require('./074_add_booking_committed_videos'),
  require('./075_add_video_status'),
  require('./076_clear_booking_dates'),
  require('./077_set_booking_date'),
  require('./078_create_tiktok_video_detail_snapshots'),
  require('./079_backfill_tiktok_video_detail_snapshots'),
  require('./080_split_booking_video_detail_schedule'),
  require('./081_remove_booking_committed_videos'),
  require('./082_add_booking_video_refund_commission'),
  require('./083_optimize_dashboard_video_analytics'),
  require('./084_add_custom_app_support_to_tiktok_shops'),
  require('./085_scope_shop_authorization_open_id_unique'),
  require('./086_link_shop_avatar_channels'),
  require('./087_add_order_source_sync_coverage'),
  require('./088_add_booking_video_product_attribution'),
  require('./089_expand_tiktok_permissions'),
  require('./090_add_admin_users_view_permission'),
  require('./091_create_tiktok_apps'),
  require('./092_seed_initial_tiktok_apps'),
  require('./093_add_app_manage_permission'),
  require('./094_update_oms_app_region_to_my'),
  require('./095_seed_tiktok_channel_app'),
  require('./096_link_connections_to_tiktok_apps'),
  require('./097_optimize_booking_list_queries'),
  require('./098_optimize_dashboard_video_sales_lookup'),
  require('./099_add_booking_video_product_attribution_verification'),
  require('./100_remove_unused_facebook_chatbot_weekly_reports'),
  require('./101_remove_legacy_video_products'),
  require('./102_remove_legacy_video_assignments'),
  require('./103_cleanup_legacy_booking_columns'),
  require('./104_move_booking_videos_to_child_table'),
  require('./105_optimize_high_traffic_indexes'),
  require('./106_denormalize_latest_shop_video_performance'),
  require('./107_add_normalized_shop_video_creator_index'),
  require('./108_add_scheduled_run_events_started_at_index'),
  require('./109_cleanup_duplicate_indexes_and_add_base_snapshots_export_idx'),
  require('./110_drop_unused_legacy_columns'),
  require('./111_allow_multiple_apps_and_add_capabilities'),
  require('./112_add_tiktok_auth_scheduled_job'),
  require('./113_remove_target_collaboration_permission'),
  require('./114_scope_shop_authorizations_to_app'),
  require('./115_backfill_live_orders_from_room_id'),
  require('./116_remove_tiktok_booking_video_detail_job'),
  require('./117_create_live_session_hosts'),
  require('./118_add_comment_to_live_session_hosts'),
  require('./119_remove_comment_from_live_session_hosts'),
  require('./120_create_tiktok_ads_and_live_session_ads'),
  require('./121_seed_tiktok_ads_app'),
  require('./122_add_tiktok_ads_scheduled_job'),
  require('./123_rename_tiktok_ads_scheduled_job_to_ads_cost'),
  require('./124_create_live_session_performances'),
  require('./125_add_advertiser_details_to_tiktok_ads_authorizations'),
  require('./126_add_currency_exchange_rates_scheduled_job'),
  require('./127_allow_multi_team_content_attributions'),
  require('./128_backfill_channel_report_attributed_gmv'),
  require('./129_add_shop_live_permission'),
];

const createMigrationRunner = ({
  sequelizeInstance = sequelize,
  migrationsList = migrations,
  seed = seedData,
  fsModule = fs,
  pathModule = path,
  execFileFn = promisify(execFile),
} = {}) => {
  const createMigrationTable = () => sequelizeInstance.query(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(255) PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);

  const getDatabaseUrl = () => {
    if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
    const required = ['DB_NAME', 'DB_USER', 'DB_PASSWORD', 'DB_HOST'];
    if (required.some((key) => !process.env[key])) throw new Error('DATABASE_URL or DB_* variables are required for a backup.');
    const user = encodeURIComponent(process.env.DB_USER);
    const password = encodeURIComponent(process.env.DB_PASSWORD);
    return `postgresql://${user}:${password}@${process.env.DB_HOST}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME}`;
  };

  const backup = async () => {
    const backupDir = pathModule.resolve(process.env.DB_BACKUP_DIR || pathModule.join(__dirname, '../../backups'));
    await fsModule.mkdir(backupDir, { recursive: true });
    const filename = `report-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
    const output = pathModule.join(backupDir, filename);
    await execFileFn('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', '--file', output, getDatabaseUrl()]);
    console.log(`Database backup created: ${output}`);
    return output;
  };

  const appliedMigrationNames = async () => {
    const rows = await sequelizeInstance.query('SELECT name FROM schema_migrations ORDER BY name ASC', { type: QueryTypes.SELECT });
    return new Set(rows.map((row) => row.name));
  };

  const migrate = async () => {
    await createMigrationTable();
    const applied = await appliedMigrationNames();
    for (const migration of migrationsList) {
      if (applied.has(migration.name)) continue;
      await sequelizeInstance.transaction(async (transaction) => {
        await migration.up({ sequelize: sequelizeInstance, transaction });
        await sequelizeInstance.query('INSERT INTO schema_migrations (name) VALUES (:name)', {
          replacements: { name: migration.name }, transaction,
        });
      });
      console.log(`Applied migration: ${migration.name}`);
    }
  };

  const rollback = async () => {
    await createMigrationTable();
    const rows = await sequelizeInstance.query('SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1', { type: QueryTypes.SELECT });
    if (!rows.length) {
      console.log('No migration to roll back.');
      return;
    }
    const migration = migrationsList.find((item) => item.name === rows[0].name);
    if (!migration) throw new Error(`Migration ${rows[0].name} is not available in this release.`);
    await sequelizeInstance.transaction(async (transaction) => {
      await migration.down({ sequelize: sequelizeInstance, transaction });
      await sequelizeInstance.query('DELETE FROM schema_migrations WHERE name = :name', {
        replacements: { name: migration.name }, transaction,
      });
    });
    console.log(`Rolled back migration: ${migration.name}`);
  };

  const rollbackAll = async () => {
    while (true) {
      const rows = await sequelizeInstance.query('SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1', { type: QueryTypes.SELECT });
      if (!rows.length) return;
      await rollback();
    }
  };

  const tasks = {
    backup,
    migrate,
    rollback,
    seed: async () => { await migrate(); await seed.up(); },
    init: async () => { await migrate(); await seed.up(); },
    reset: async () => { await seed.down(); await rollbackAll(); },
  };

  return {
    backup,
    migrate,
    rollback,
    rollbackAll,
    close: () => sequelizeInstance.close(),
    tasks,
  };
};

const runTask = async ({ taskName = process.argv[2] || 'migrate', skipBackup = process.argv.includes('--no-backup'), runner = createMigrationRunner() } = {}) => {
  const task = runner.tasks[taskName];
  if (!task) {
    throw new Error(`Unknown migration task: ${taskName}`);
  }

  try {
    if (!skipBackup && taskName !== 'backup') await runner.backup();
    await task();
  } finally {
    if (typeof runner.close === 'function') {
      await runner.close();
    }
  }
};

if (require.main === module) {
  runTask().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { createMigrationRunner, runTask };
