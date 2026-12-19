const express = require('express');
const MenuModel = require('../models/menuModel');
const {
  MENU_CACHE_TTL_SECONDS,
  getCache,
  setCache,
  delCache,
  getMenuCacheKey
} = require('../config/redis');
const { nsToMs } = require('../middleware/profiler');

const router = express.Router();

async function handleMenuRead(req, res, next, merchantId = null) {
  try {
    const cacheKey = getMenuCacheKey(merchantId);
    const cachedMenu = await getCache(cacheKey);

    if (cachedMenu !== null) {
      req.perf?.setCache('HIT');
      res.setHeader('X-Cache', 'HIT');
      res.setHeader('X-Cache-Key', cacheKey);
      return res.json({ data: cachedMenu });
    }

    req.perf?.setCache('MISS');
    const dbStartNs = process.hrtime.bigint();
    const menu = merchantId
      ? await MenuModel.findAvailableByMerchant(merchantId)
      : await MenuModel.findAllAvailable();
    const dbElapsedMs = nsToMs(process.hrtime.bigint() - dbStartNs);
    req.perf?.recordDb(dbElapsedMs);

    await setCache(cacheKey, menu, MENU_CACHE_TTL_SECONDS);

    res.setHeader('X-Cache', 'MISS');
    res.setHeader('X-Cache-Key', cacheKey);
    res.setHeader('X-Cache-TTL', String(MENU_CACHE_TTL_SECONDS));
    return res.json({ data: menu });
  } catch (err) {
    return next(err);
  }
}

router.get('/', async (req, res, next) => {
  const { merchantId } = req.query;
  if (merchantId !== undefined) {
    const parsedId = Number(merchantId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return res.status(400).json({ error: 'Invalid merchantId query parameter.' });
    }
    return handleMenuRead(req, res, next, parsedId);
  }
  return handleMenuRead(req, res, next, null);
});

router.get('/merchant/:merchantId', async (req, res, next) => {
  const merchantId = Number(req.params.merchantId);
  if (!Number.isInteger(merchantId) || merchantId <= 0) {
    return res.status(400).json({ error: 'Invalid merchantId parameter.' });
  }
  return handleMenuRead(req, res, next, merchantId);
});

router.put('/', async (req, res, next) => {
  try {
    const itemId = Number(req.body?.itemId);
    const merchantId = Number(req.body?.merchantId);
    const { itemName, basePrice, isAvailable } = req.body || {};

    if (!Number.isInteger(itemId) || itemId <= 0) {
      return res.status(400).json({ error: 'Valid itemId is required.' });
    }
    if (!Number.isInteger(merchantId) || merchantId <= 0) {
      return res.status(400).json({ error: 'Valid merchantId is required.' });
    }
    if (basePrice !== undefined && (!Number.isFinite(Number(basePrice)) || Number(basePrice) < 0)) {
      return res.status(400).json({ error: 'basePrice must be a non-negative number.' });
    }

    const dbStartNs = process.hrtime.bigint();
    const updateResult = await MenuModel.updateMenuItem({
      itemId,
      merchantId,
      itemName,
      basePrice: basePrice !== undefined ? Number(basePrice) : undefined,
      isAvailable
    });
    req.perf?.recordDb(nsToMs(process.hrtime.bigint() - dbStartNs));

    if (updateResult.affectedRows === 0) {
      return res.status(404).json({ error: 'Menu item not found for this merchant.' });
    }

    const merchantKey = getMenuCacheKey(merchantId);
    const allKey = getMenuCacheKey(null);
    await delCache(merchantKey, allKey);

    req.perf?.setCache('INVALIDATED');
    res.setHeader('X-Cache', 'INVALIDATED');
    return res.json({
      data: {
        itemId,
        merchantId,
        updated: true
      },
      cacheInvalidated: [merchantKey, allKey]
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
