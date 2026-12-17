const { executeQuery } = require('../config/db');

class MerchantModel {
  static async findAllActive() {
    const sql = `
      SELECT merchant_id, merchant_code, merchant_name, email, status, created_at
      FROM merchants
      WHERE status = ?
      ORDER BY merchant_name ASC
    `;
    return executeQuery(sql, ['ACTIVE']);
  }

  static async findBranchesByMerchant(merchantId) {
    const sql = `
      SELECT branch_id, merchant_id, branch_code, branch_name, city, address, is_active
      FROM branches
      WHERE merchant_id = ? AND is_active = ?
      ORDER BY branch_name ASC
    `;
    return executeQuery(sql, [merchantId, true]);
  }

  static async getBillingSummary(merchantCode = null) {
    let sql = `
      SELECT
        m.merchant_id,
        m.merchant_code,
        m.merchant_name,
        b.branch_id,
        b.branch_code,
        b.branch_name,
        COUNT(o.order_id) AS active_order_count,
        COALESCE(SUM(o.subtotal), 0) AS total_subtotal,
        COALESCE(SUM(o.tax_amount), 0) AS total_tax,
        COALESCE(SUM(o.total_amount), 0) AS total_billing_amount
      FROM merchants m
      INNER JOIN branches b
        ON b.merchant_id = m.merchant_id
      INNER JOIN orders o
        ON o.branch_id = b.branch_id
      WHERE b.is_active = ?
        AND o.order_status = ?
    `;
    const params = [true, 'ACTIVE'];

    if (merchantCode) {
      sql += ' AND m.merchant_code = ?';
      params.push(merchantCode);
    }

    sql += `
      GROUP BY
        m.merchant_id,
        m.merchant_code,
        m.merchant_name,
        b.branch_id,
        b.branch_code,
        b.branch_name
      ORDER BY
        m.merchant_code ASC,
        total_billing_amount DESC
    `;

    return executeQuery(sql, params);
  }
}

module.exports = MerchantModel;
