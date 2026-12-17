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
}

module.exports = MenuModel;
