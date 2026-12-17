USE noqs_digital;

INSERT INTO merchants (merchant_code, merchant_name, email, status) VALUES
('MRC-001', 'NoQs Coffee Roasters', 'billing@noqscoffee.com', 'ACTIVE'),
('MRC-002', 'NoQs Urban Kitchen', 'accounts@noqskitchen.com', 'ACTIVE');

INSERT INTO branches (merchant_id, branch_code, branch_name, city, address, is_active) VALUES
(1, 'BR-BLR-01', 'Indiranagar Flagship', 'Bengaluru', '100 Feet Road, Indiranagar', TRUE),
(1, 'BR-BLR-02', 'Koramangala Hub', 'Bengaluru', '80 Feet Road, Koramangala', TRUE),
(2, 'BR-MUM-01', 'Bandra West Bistro', 'Mumbai', 'Hill Road, Bandra West', TRUE);

INSERT INTO menu_items (merchant_id, item_name, category, base_price, is_available) VALUES
(1, 'Artisan Espresso', 'Beverages', 180.00, TRUE),
(1, 'Cold Brew Tonic', 'Beverages', 220.00, TRUE),
(2, 'Truffle Mushroom Bowl', 'Mains', 420.00, TRUE);

INSERT INTO menu_variations (item_id, variation_name, price_delta, sku, is_available) VALUES
(1, 'Single Shot (Regular)', 0.00, 'SKU-ESP-REG', TRUE),
(1, 'Double Shot (Large)', 60.00, 'SKU-ESP-LRG', TRUE),
(2, 'Classic Citrus', 0.00, 'SKU-CBT-REG', TRUE),
(3, 'Regular Portion', 0.00, 'SKU-TMB-REG', TRUE),
(3, 'Extra Avocado & Feta', 90.00, 'SKU-TMB-EXT', TRUE);

INSERT INTO orders (branch_id, order_number, order_status, subtotal, tax_amount, total_amount) VALUES
(1, 'ORD-2026-1001', 'ACTIVE', 420.00, 21.00, 441.00),
(1, 'ORD-2026-1002', 'COMPLETED', 240.00, 12.00, 252.00),
(2, 'ORD-2026-1003', 'ACTIVE', 220.00, 11.00, 231.00),
(3, 'ORD-2026-1004', 'ACTIVE', 510.00, 25.50, 535.50);

INSERT INTO order_items (order_id, variation_id, quantity, unit_price, line_total) VALUES
(1, 1, 1, 180.00, 180.00),
(1, 2, 1, 240.00, 240.00),
(2, 2, 1, 240.00, 240.00),
(3, 3, 1, 220.00, 220.00),
(4, 5, 1, 510.00, 510.00);
