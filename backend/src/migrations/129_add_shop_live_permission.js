const up = async ({ sequelize, transaction }) => {
  await sequelize.query(`
    UPDATE roles
    SET permissions = permissions || '["shop.live.view"]'::jsonb, updated_at = NOW()
    WHERE permissions ? 'shop.analytics.view'
      AND NOT (permissions ? 'shop.live.view');
  `, { transaction });
};

const down = async ({ sequelize, transaction }) => {
  await sequelize.query(`
    UPDATE roles
    SET permissions = permissions - 'shop.live.view', updated_at = NOW()
    WHERE permissions ? 'shop.live.view';
  `, { transaction });
};

module.exports = { name: '129_add_shop_live_permission', up, down };
