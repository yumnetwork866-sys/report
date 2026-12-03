const express = require('express');
const controller = require('../controllers/tiktokShopController');
const { requireAnyPermission, requirePermission } = require('../lib/session');
const { validateBody, validateParams, validateQuery } = require('../middleware/validateRequest');
const { z } = require('zod');
const { positiveId } = require('../schemas/commonSchemas');
const { endpoint } = require('../controllers/controllerAdapter');
const liveHostService = require('../services/liveHostService');
const liveHostExportService = require('../services/liveHostExportService');
const { getLiveMarketScope } = require('../lib/permissions');
const { requireLiveView, requireLiveShop, canViewLiveShop, listLiveShopIds, denyLiveAccess } = require('../middleware/liveAccess');
const {
  applicationParamsSchema,
  authorizationParamsSchema,
  creatorParamsSchema,
  shopAvatarChannelBodySchema,
  shopAnalyticsBodySchema,
  shopAnalyticsQuerySchema,
  shopListQuerySchema,
  shopOrderParamsSchema,
  shopParamsSchema,
  shopVideoParamsSchema,
} = require('../schemas/tiktokShopSchemas');

const adminRouter = express.Router();
const liveOrdersQuerySchema = z.object({
  create_time_ge: z.coerce.number().int().nonnegative().optional(),
  create_time_lt: z.coerce.number().int().nonnegative().optional(),
  page_size: z.coerce.number().int().min(1).max(500).optional(),
  page_token: z.coerce.number().int().nonnegative().optional(),
}).transform((query) => ({ ...query, source: 'db', content_type: 'LIVE', finance_source: 'db' }));

const scopeLiveHosts = async (req, res, next) => {
  const markets = getLiveMarketScope(req.session);
  if (markets === null) return next();
  try {
    if (req.query.shop_id) {
      return await canViewLiveShop(req.session, req.query.shop_id) ? next() : denyLiveAccess(res);
    }
    req.query.shop_ids = await listLiveShopIds(markets);
    return next();
  } catch (error) {
    return next(error);
  }
};

adminRouter.get('/live-shops', requireLiveView, controller.listLiveShops);
adminRouter.get('/live-channels', requireLiveView, controller.listLiveChannels);
adminRouter.get('/live-hosts', requireLiveView, validateQuery(z.object({ shop_id: positiveId('shop ID').optional() })), scopeLiveHosts, endpoint(liveHostService, 'list'));
adminRouter.post('/live-hosts/export', requireLiveView,
  validateBody(z.object({
    shopName: z.string().max(255).optional(),
    startDate: z.string().max(64).optional(),
    endDate: z.string().max(64).optional(),
    currency: z.string().max(16).optional(),
    hosts: z.array(z.record(z.unknown())).max(500),
  })), liveHostExportService.exportHostLeaderboard);
adminRouter.get('/shops/:shopId/live-analytics', requireLiveView, validateParams(shopParamsSchema), requireLiveShop, validateQuery(shopAnalyticsQuerySchema), controller.getShopLiveAnalytics);
adminRouter.get('/shops/:shopId/live-performance', requireLiveView, validateParams(shopParamsSchema), requireLiveShop, validateQuery(shopAnalyticsQuerySchema), controller.listShopLivePerformance);
adminRouter.get('/shops/:shopId/live-orders', requireLiveView, validateParams(shopParamsSchema), requireLiveShop, validateQuery(liveOrdersQuerySchema), controller.listAffiliateOrders);

adminRouter.use(requireAnyPermission(['shop.analytics.view', 'shop.live.view', 'shop.videos.library.view', 'shop.videos.performance.view', 'shop.affiliate.open.view', 'shop.affiliate.discovery.view', 'shop.affiliate.performance.view', 'shop.affiliate.creators.view', 'shop.orders.view', 'shop.bookings.video.view', 'shop.bookings.product_performance.view', 'shop.bookings.by_product.view', 'shop.bookings.manage', 'shop.affiliate.invite', 'shop.affiliate.message', 'admin.shops.manage']));
adminRouter.get('/live-host-users', requirePermission('admin.shops.manage'), endpoint(liveHostService, 'users'));
adminRouter.put('/shops/:shopId/live-sessions/:sessionId/host', requirePermission('admin.shops.manage'),
  validateParams(z.object({ shopId: positiveId('shop ID'), sessionId: z.string().trim().min(1).max(128).refine((id) => id !== 'unknown') })),
  validateBody(z.object({
    user_id: positiveId('user ID').nullable().optional(),
  })), endpoint(liveHostService, 'save'));
adminRouter.get('/exchange-rates', controller.getExchangeRates);
adminRouter.get('/oauth/start', requirePermission('admin.shops.manage'), controller.startShopOauth);
adminRouter.get('/connections', controller.listShopConnections);
adminRouter.get('/shops', controller.listShops);
adminRouter.patch('/shops/:shopId/avatar-channel', requirePermission('admin.shops.manage'), validateParams(shopParamsSchema), validateBody(shopAvatarChannelBodySchema), controller.updateShopAvatarChannel);
adminRouter.delete('/shops/:shopId', requirePermission('admin.shops.manage'), validateParams(shopParamsSchema), controller.disconnectShop);
adminRouter.get('/shops/:shopId/analytics', requirePermission('shop.analytics.view'), validateParams(shopParamsSchema), validateQuery(shopAnalyticsQuerySchema), controller.getShopAnalytics);
adminRouter.post('/shops/:shopId/analytics/sync', requirePermission('admin.shops.manage'), validateParams(shopParamsSchema), validateBody(shopAnalyticsBodySchema), controller.syncShopAnalytics);
adminRouter.get('/shops/:shopId/video-analytics', requirePermission('shop.videos.performance.view'), validateParams(shopParamsSchema), validateQuery(shopAnalyticsQuerySchema), controller.listShopVideoPerformance);
adminRouter.post('/shops/:shopId/video-performance/sync', requirePermission('admin.shops.manage'), validateParams(shopParamsSchema), validateBody(shopAnalyticsBodySchema), controller.syncVideoPerformanceApi);
adminRouter.get('/shops/:shopId/video-performance', requirePermission('shop.videos.performance.view'), validateParams(shopParamsSchema), validateQuery(shopAnalyticsQuerySchema), controller.listVideoPerformanceApi);
adminRouter.post('/shops/:shopId/video-export/import', requirePermission('admin.shops.manage'), validateParams(shopParamsSchema), controller.importVideoPerformanceExport);
adminRouter.get('/shops/:shopId/video-export', requirePermission('shop.videos.library.view'), validateParams(shopParamsSchema), controller.listVideoPerformanceExport);
adminRouter.get('/shops/:shopId/video-thumbnails/:videoId', requireAnyPermission(['shop.videos.library.view', 'shop.videos.performance.view']), validateParams(shopVideoParamsSchema), controller.getShopVideoThumbnail);
adminRouter.get('/shops/:shopId/affiliate/open-collaborations', requireAnyPermission(['shop.affiliate.open.view', 'shop.bookings.manage']), validateParams(shopParamsSchema), validateQuery(shopListQuerySchema), controller.listOpenCollaborations);
adminRouter.get('/shops/:shopId/affiliate/creator-invitations', requirePermission('shop.affiliate.invite'), validateParams(shopParamsSchema), controller.listCreatorInvitations);
adminRouter.get('/shops/:shopId/affiliate/orders/export', requirePermission('shop.orders.view'), validateParams(shopParamsSchema), validateQuery(shopListQuerySchema), controller.exportAffiliateOrders);
adminRouter.get('/shops/:shopId/affiliate/orders', requirePermission('shop.orders.view'), validateParams(shopParamsSchema), validateQuery(shopListQuerySchema), controller.listAffiliateOrders);
adminRouter.get('/shops/:shopId/affiliate/order-overview', requirePermission('shop.orders.view'), validateParams(shopParamsSchema), validateQuery(shopListQuerySchema), controller.listAffiliateOrderOverview);
adminRouter.get('/shops/:shopId/orders/:orderId/tracking', requirePermission('shop.orders.view'), validateParams(shopOrderParamsSchema), controller.getOrderTracking);
adminRouter.get('/shops/:shopId/affiliate/creators', requirePermission('shop.affiliate.creators.view'), validateParams(shopParamsSchema), controller.listAffiliateCreators);
adminRouter.get('/shops/:shopId/affiliate/creators/:applicationId/fulfillments', requirePermission('shop.affiliate.creators.view'), validateParams(applicationParamsSchema), controller.showAffiliateCreatorFulfillments);
adminRouter.get('/shops/:shopId/affiliate/marketplace-creators', requirePermission('shop.affiliate.discovery.view'), validateParams(shopParamsSchema), validateQuery(shopListQuerySchema), controller.listMarketplaceCreators);
adminRouter.get('/shops/:shopId/affiliate/marketplace-creators/:creatorId', requirePermission('shop.affiliate.discovery.view'), validateParams(creatorParamsSchema), controller.showMarketplaceCreator);
adminRouter.post('/shops/:shopId/affiliate/marketplace-creators/:creatorId/invitations', requirePermission('shop.affiliate.invite'), validateParams(creatorParamsSchema), controller.createMarketplaceCreatorInvitation);
adminRouter.post('/shops/:shopId/affiliate/marketplace-creators/:creatorId/invitations/:collaborationId/creators', requirePermission('shop.affiliate.invite'), validateParams(creatorParamsSchema), controller.addMarketplaceCreatorToInvitation);
adminRouter.get('/shops/:shopId/affiliate/marketplace-creators/:creatorId/conversation', requireAnyPermission(['shop.affiliate.discovery.view', 'shop.affiliate.message']), validateParams(creatorParamsSchema), controller.getMarketplaceCreatorConversation);
adminRouter.post('/shops/:shopId/affiliate/marketplace-creators/:creatorId/conversation/messages', requirePermission('shop.affiliate.message'), validateParams(creatorParamsSchema), controller.sendMarketplaceCreatorMessage);
adminRouter.get('/shops/:shopId/affiliate/creator-content-details', requirePermission('shop.affiliate.creators.view'), validateParams(shopParamsSchema), controller.listCreatorContentDetails);
adminRouter.get('/shops/:shopId/creator-performance', requirePermission('shop.affiliate.performance.view'), validateParams(shopParamsSchema), validateQuery(shopListQuerySchema), controller.listCreatorPerformance);
adminRouter.post('/shops/:shopId/creator-performance/sync', requirePermission('admin.shops.manage'), validateParams(shopParamsSchema), controller.syncCreatorPerformance);
adminRouter.get('/shops/:shopId/affiliate/open-collaboration-settings', requirePermission('shop.affiliate.open.view'), validateParams(shopParamsSchema), controller.showOpenCollaborationSettings);
adminRouter.delete('/connections/:authorizationId', requirePermission('admin.shops.manage'), validateParams(authorizationParamsSchema), controller.disconnectShopAuthorization);

module.exports = { adminRouter };
