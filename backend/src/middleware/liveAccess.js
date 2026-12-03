const { getLiveMarketScope, normalizeLiveMarket } = require('../lib/permissions');
const shopRepository = require('../repositories/tiktokShopRepository');

const denyLiveAccess = (res) => res.status(403).json({ message: 'Không có quyền truy cập thị trường LIVE này' });

const requireLiveView = (req, res, next) => {
  if (!req.session) return res.status(401).json({ message: 'Authentication is required' });
  const markets = getLiveMarketScope(req.session);
  return markets === null || markets.length ? next() : denyLiveAccess(res);
};

const canViewLiveShop = async (session, shopId) => {
  const markets = getLiveMarketScope(session);
  if (markets === null) return true;
  if (!markets.length || !/^\d+$/.test(String(shopId))) return false;
  const shop = await shopRepository.findShopById(Number(shopId), { attributes: ['region'] });
  return Boolean(shop) && markets.includes(normalizeLiveMarket(shop.region));
};

const requireLiveShop = async (req, res, next) => {
  try {
    return await canViewLiveShop(req.session, req.params.shopId) ? next() : denyLiveAccess(res);
  } catch (error) {
    return next(error);
  }
};

const listLiveShopIds = async (markets) => {
  if (!markets.length) return [];
  const shops = await shopRepository.findShops({ attributes: ['id', 'region'] });
  return shops.filter((shop) => markets.includes(normalizeLiveMarket(shop.region))).map((shop) => shop.id);
};

module.exports = { requireLiveView, requireLiveShop, canViewLiveShop, listLiveShopIds, denyLiveAccess };
