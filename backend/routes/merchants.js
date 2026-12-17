const express = require('express');
const MerchantModel = require('../models/merchantModel');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const merchants = await MerchantModel.findAllActive();
    res.json({ data: merchants });
  } catch (err) {
    next(err);
  }
});

router.get('/:merchantId/branches', async (req, res, next) => {
  try {
    const merchantId = Number(req.params.merchantId);
    if (!Number.isInteger(merchantId) || merchantId <= 0) {
      return res.status(400).json({ error: 'Invalid merchantId parameter.' });
    }
    const branches = await MerchantModel.findBranchesByMerchant(merchantId);
    res.json({ data: branches });
  } catch (err) {
    next(err);
  }
});

router.get('/billing-summary', async (req, res, next) => {
  try {
    const merchantCode = req.query.merchantCode ? String(req.query.merchantCode).trim() : null;
    const summary = await MerchantModel.getBillingSummary(merchantCode);
    res.json({ data: summary });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
