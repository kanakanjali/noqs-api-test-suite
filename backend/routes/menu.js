const express = require('express');
const MenuModel = require('../models/menuModel');

const router = express.Router();

router.get('/merchant/:merchantId', async (req, res, next) => {
  try {
    const merchantId = Number(req.params.merchantId);
    if (!Number.isInteger(merchantId) || merchantId <= 0) {
      return res.status(400).json({ error: 'Invalid merchantId parameter.' });
    }
    const menu = await MenuModel.findAvailableByMerchant(merchantId);
    res.json({ data: menu });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
