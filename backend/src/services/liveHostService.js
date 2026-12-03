const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');

const createLiveHostService = (db = sequelize) => ({
  async execute(action, { params = {}, query = {}, body = {} }) {
    const select = (sql, replacements = {}) => db.query(sql, { type: QueryTypes.SELECT, replacements });
    if (action === 'users') {
      return { body: await select(`SELECT u.id, u.name, u.email, u.avatar_url,
        NULLIF(STRING_AGG(DISTINCT t.name, ', ' ORDER BY t.name), '') AS team_name, u.role,
        EXISTS (SELECT 1 FROM live_session_hosts h WHERE h.user_id = u.id) AS has_hosted
        FROM users u
        LEFT JOIN user_content_attributions uca ON uca.user_id = u.id
        LEFT JOIN content_teams t ON t.id = uca.team_id
        WHERE u.is_active = TRUE
        GROUP BY u.id, u.name, u.email, u.avatar_url, u.role
        ORDER BY LOWER(u.name), u.id`) };
    }
    if (action === 'list') {
      if (query.shop_ids && !query.shop_ids.length) return { body: [] };
      return { body: await select(`SELECT h.shop_id, h.session_id, u.id, u.name, u.email, u.avatar_url
        FROM live_session_hosts h LEFT JOIN users u ON u.id = h.user_id
        WHERE ${query.shop_ids ? 'h.shop_id IN (:shopIds)' : '(:shopId::int IS NULL OR h.shop_id = :shopId)'}`,
      query.shop_ids ? { shopIds: query.shop_ids } : { shopId: query.shop_id || null }) };
    }
    if (action !== 'save') throw new Error('Unknown Live Host action');
    const shopId = Number(params.shopId);
    const sessionId = params.sessionId;
    const shops = await select('SELECT id FROM tiktok_shops WHERE id = :shopId', { shopId });
    if (!shops.length) return { status: 404, body: { message: 'Shop not found.' } };

    const userId = body.user_id;

    if (userId === null || userId === undefined) {
      await db.query('DELETE FROM live_session_hosts WHERE shop_id = :shopId AND session_id = :sessionId', {
        replacements: { shopId, sessionId },
      });
      return { body: { host: null } };
    }

    const users = await select(`SELECT id, name, email, avatar_url FROM users
      WHERE id = :userId AND is_active = TRUE`, { userId });
    if (!users.length) return { status: 400, body: { message: 'Active user not found.' } };
    const user = users[0];

    await db.query(`INSERT INTO live_session_hosts (shop_id, session_id, user_id)
      VALUES (:shopId, :sessionId, :userId)
      ON CONFLICT (shop_id, session_id) DO UPDATE SET user_id = EXCLUDED.user_id, updated_at = NOW()`, {
      replacements: { shopId, sessionId, userId },
    });

    return { body: { host: user } };
  },
});

module.exports = { ...createLiveHostService(), createLiveHostService };
