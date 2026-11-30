const up = async ({ sequelize, transaction }) => {
  await sequelize.query(`
    UPDATE channel_report_video_revenue_daily
    SET revenue = (raw_metrics -> 'attributed_gmv' ->> 'amount')::numeric(20, 4)
    WHERE NULLIF(raw_metrics -> 'attributed_gmv' ->> 'amount', '') ~ '^-?[0-9]+(\\.[0-9]+)?$'
      AND revenue IS DISTINCT FROM (raw_metrics -> 'attributed_gmv' ->> 'amount')::numeric(20, 4);
  `, { transaction });
};

const down = async ({ sequelize, transaction }) => {
  await sequelize.query(`
    UPDATE channel_report_video_revenue_daily
    SET revenue = (raw_metrics -> 'gmv' ->> 'amount')::numeric(20, 4)
    WHERE NULLIF(raw_metrics -> 'gmv' ->> 'amount', '') ~ '^-?[0-9]+(\\.[0-9]+)?$'
      AND revenue IS DISTINCT FROM (raw_metrics -> 'gmv' ->> 'amount')::numeric(20, 4);
  `, { transaction });
};

module.exports = { name: '128_backfill_channel_report_attributed_gmv', up, down };
