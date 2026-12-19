const { executeQuery } = require('../config/db');

class MenuModel {
  static async findAvailableByMerchant(merchantId) {
    const sql = `
      SELECT
        mi.item_id,
        mi.item_name,
        mi.category,
        mi.base_price,
        mv.variation_id,
        mv.variation_name,
        mv.price_delta,
        mv.sku,
        (mi.base_price + mv.price_delta) AS final_price
      FROM menu_items mi
      INNER JOIN menu_variations mv
        ON mv.item_id = mi.item_id
      WHERE mi.merchant_id = ?
        AND mi.is_available = ?
        AND mv.is_available = ?
      ORDER BY mi.category ASC, mi.item_name ASC, final_price ASC
    `;
    return executeQuery(sql, [merchantId, true, true]);
  }

  static async findAllAvailable() {
    const sql = `
      SELECT
        mi.merchant_id,
        mi.item_id,
        mi.item_name,
        mi.category,
        mi.base_price,
        mv.variation_id,
        mv.variation_name,
        mv.price_delta,
        mv.sku,
        (mi.base_price + mv.price_delta) AS final_price
      FROM menu_items mi
      INNER JOIN menu_variations mv
        ON mv.item_id = mi.item_id
      WHERE mi.is_available = ?
        AND mv.is_available = ?
      ORDER BY mi.merchant_id ASC, mi.category ASC, mi.item_name ASC, final_price ASC
    `;
    return executeQuery(sql, [true, true]);
  }

  static async updateMenuItem({ itemId, merchantId, itemName, basePrice, isAvailable }) {
    const updates = [];
    const params = [];

    if (itemName !== undefined) {
      updates.push('item_name = ?');
      params.push(itemName);
    }
    if (basePrice !== undefined) {
      updates.push('base_price = ?');
      params.push(basePrice);
    }
    if (isAvailable !== undefined) {
      updates.push('is_available = ?');
      params.push(Boolean(isAvailable));
    }

    if (updates.length === 0) {
      const err = new Error('At least one updatable field (itemName, basePrice, isAvailable) is required.');
      err.statusCode = 400;
      throw err;
    }

    const sql = `
      UPDATE menu_items
      SET ${updates.join(', ')}
      WHERE item_id = ? AND merchant_id = ?
    `;
    params.push(itemId, merchantId);

    const result = await executeQuery(sql, params);
    return {
      affectedRows: result?.affectedRows ?? 0,
      itemId,
      merchantId
    };
  }
}

module.exports = MenuModel;
