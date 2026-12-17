const { executeQuery, withTransaction } = require('../config/db');
const { DEFAULT_TAX_RATE, roundCurrency, calculateTax } = require('../utils/billingCalculator');

const TAX_RATE = DEFAULT_TAX_RATE;
const ALLOWED_STATUSES = ['ACTIVE', 'COMPLETED', 'CANCELLED'];

class OrderModel {
  static async findByBranch(branchId, status = null) {
    let sql = `
      SELECT
        o.order_id,
        o.branch_id,
        b.branch_name,
        b.branch_code,
        o.order_number,
        o.order_status,
        o.subtotal,
        o.tax_amount,
        o.total_amount,
        o.created_at
      FROM orders o
      INNER JOIN branches b
        ON b.branch_id = o.branch_id
      WHERE o.branch_id = ?
    `;
    const params = [branchId];

    if (status) {
      sql += ' AND o.order_status = ?';
      params.push(status);
    }

    sql += ' ORDER BY o.created_at DESC, o.order_id DESC';
    return executeQuery(sql, params);
  }

  static async findByIdWithItems(orderId) {
    const orderRows = await executeQuery(
      `SELECT order_id, branch_id, order_number, order_status, subtotal, tax_amount, total_amount, created_at
       FROM orders
       WHERE order_id = ?`,
      [orderId]
    );

    if (orderRows.length === 0) {
      return null;
    }

    const items = await executeQuery(
      `SELECT
         oi.order_item_id,
         oi.variation_id,
         mv.variation_name,
         mi.item_name,
         oi.quantity,
         oi.unit_price,
         oi.line_total
       FROM order_items oi
       INNER JOIN menu_variations mv ON mv.variation_id = oi.variation_id
       INNER JOIN menu_items mi ON mi.item_id = mv.item_id
       WHERE oi.order_id = ?`,
      [orderId]
    );

    return { ...orderRows[0], items };
  }

  static async createOrder({ branchId, items }) {
    return withTransaction(async (connection) => {
      const [branchRows] = await connection.execute(
        'SELECT branch_id FROM branches WHERE branch_id = ? AND is_active = ?',
        [branchId, true]
      );
      if (branchRows.length === 0) {
        const err = new Error('Selected branch does not exist or is inactive.');
        err.statusCode = 404;
        throw err;
      }

      let subtotal = 0;
      const resolvedItems = [];

      for (const item of items) {
        const variationId = Number(item.variationId);
        const quantity = Number(item.quantity);
        if (!Number.isInteger(variationId) || variationId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
          const err = new Error('Each order item must have a valid variationId and positive integer quantity.');
          err.statusCode = 400;
          throw err;
        }

        const [varRows] = await connection.execute(
          `SELECT mv.variation_id, (mi.base_price + mv.price_delta) AS unit_price
           FROM menu_variations mv
           INNER JOIN menu_items mi ON mi.item_id = mv.item_id
           WHERE mv.variation_id = ? AND mv.is_available = ? AND mi.is_available = ?`,
          [variationId, true, true]
        );

        if (varRows.length === 0) {
          const err = new Error(`Menu variation ${variationId} is unavailable or does not exist.`);
          err.statusCode = 400;
          throw err;
        }

        const unitPrice = Number(varRows[0].unit_price);
        const lineTotal = roundCurrency(unitPrice * quantity);
        subtotal = roundCurrency(subtotal + lineTotal);

        resolvedItems.push({ variationId, quantity, unitPrice, lineTotal });
      }

      const taxAmount = calculateTax(subtotal, TAX_RATE);
      const totalAmount = roundCurrency(subtotal + taxAmount);
      const orderNumber = `ORD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

      const [orderResult] = await connection.execute(
        `INSERT INTO orders (branch_id, order_number, order_status, subtotal, tax_amount, total_amount)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [branchId, orderNumber, 'ACTIVE', subtotal, taxAmount, totalAmount]
      );

      const orderId = orderResult.insertId;

      for (const line of resolvedItems) {
        await connection.execute(
          `INSERT INTO order_items (order_id, variation_id, quantity, unit_price, line_total)
           VALUES (?, ?, ?, ?, ?)`,
          [orderId, line.variationId, line.quantity, line.unitPrice, line.lineTotal]
        );
      }

      return {
        order_id: orderId,
        branch_id: branchId,
        order_number: orderNumber,
        order_status: 'ACTIVE',
        subtotal,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        items: resolvedItems
      };
    });
  }

  static async updateStatus(orderId, orderStatus) {
    if (!ALLOWED_STATUSES.includes(orderStatus)) {
      const err = new Error(`Invalid status. Allowed values: ${ALLOWED_STATUSES.join(', ')}`);
      err.statusCode = 400;
      throw err;
    }

    const result = await executeQuery(
      'UPDATE orders SET order_status = ? WHERE order_id = ?',
      [orderStatus, orderId]
    );

    return result.affectedRows > 0;
  }
}

module.exports = OrderModel;
