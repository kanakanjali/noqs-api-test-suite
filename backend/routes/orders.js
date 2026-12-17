const express = require('express');
const OrderModel = require('../models/orderModel');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const branchId = Number(req.query.branchId);
    if (!Number.isInteger(branchId) || branchId <= 0) {
      return res.status(400).json({ error: 'Valid branchId query parameter is required.' });
    }
    const status = req.query.status ? String(req.query.status).trim().toUpperCase() : null;
    const orders = await OrderModel.findByBranch(branchId, status);
    res.json({ data: orders });
  } catch (err) {
    next(err);
  }
});

router.get('/:orderId', async (req, res, next) => {
  try {
    const orderId = Number(req.params.orderId);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ error: 'Invalid orderId parameter.' });
    }
    const order = await OrderModel.findByIdWithItems(orderId);
    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    res.json({ data: order });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const branchId = Number(req.body.branchId);
    const items = Array.isArray(req.body.items) ? req.body.items : [];

    if (!Number.isInteger(branchId) || branchId <= 0 || items.length === 0) {
      return res.status(400).json({ error: 'branchId and at least one order item are required.' });
    }

    const created = await OrderModel.createOrder({ branchId, items });
    res.status(201).json({ data: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/:orderId/status', async (req, res, next) => {
  try {
    const orderId = Number(req.params.orderId);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ error: 'Invalid orderId parameter.' });
    }
    const orderStatus = String(req.body.orderStatus || '').trim().toUpperCase();
    const updated = await OrderModel.updateStatus(orderId, orderStatus);
    if (!updated) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    res.json({ message: 'Order status updated.', orderId, orderStatus });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
