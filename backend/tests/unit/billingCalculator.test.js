const {
  DEFAULT_TAX_RATE,
  roundCurrency,
  calculateSubtotal,
  calculateTax,
  applyDiscount,
  calculateSplitBilling,
  calculateOrderTotals
} = require('../../utils/billingCalculator');

describe('Billing Calculator Unit Tests', () => {
  describe('roundCurrency', () => {
    test('rounds floating point numbers to 2 decimal places', () => {
      expect(roundCurrency(10.005)).toBe(10.01);
      expect(roundCurrency(19.994)).toBe(19.99);
      expect(roundCurrency(0)).toBe(0);
    });

    test('throws on non-finite values', () => {
      expect(() => roundCurrency(NaN)).toThrow();
      expect(() => roundCurrency(Infinity)).toThrow();
      expect(() => roundCurrency('10')).toThrow();
    });
  });

  describe('calculateSubtotal', () => {
    test('calculates subtotal across multiple items', () => {
      const subtotal = calculateSubtotal([
        { unitPrice: 120.5, quantity: 2 },
        { unitPrice: 45.25, quantity: 3 }
      ]);
      expect(subtotal).toBe(376.75);
    });

    test('handles zero unitPrice items', () => {
      expect(calculateSubtotal([{ unitPrice: 0, quantity: 2 }])).toBe(0);
    });

    test('throws for empty array or invalid item inputs', () => {
      expect(() => calculateSubtotal([])).toThrow();
      expect(() => calculateSubtotal(null)).toThrow();
      expect(() => calculateSubtotal([{ unitPrice: -5, quantity: 1 }])).toThrow();
      expect(() => calculateSubtotal([{ unitPrice: 10, quantity: 0 }])).toThrow();
      expect(() => calculateSubtotal([{ unitPrice: 10, quantity: 1.5 }])).toThrow();
    });
  });

  describe('calculateTax', () => {
    test('calculates default 5% tax accurately', () => {
      expect(DEFAULT_TAX_RATE).toBe(0.05);
      expect(calculateTax(200)).toBe(10);
      expect(calculateTax(99.99)).toBe(5);
    });

    test('supports custom tax rates including 0%', () => {
      expect(calculateTax(150, 0)).toBe(0);
      expect(calculateTax(100, 0.18)).toBe(18);
      expect(calculateTax(33.33, 0.12)).toBe(4);
    });

    test('throws for negative amount or out-of-range tax rate', () => {
      expect(() => calculateTax(-10, 0.05)).toThrow();
      expect(() => calculateTax(100, -0.01)).toThrow();
      expect(() => calculateTax(100, 1.5)).toThrow();
    });
  });

  describe('applyDiscount', () => {
    test('returns unchanged subtotal when no discount is provided', () => {
      expect(applyDiscount(250)).toEqual({ discountAmount: 0, discountedSubtotal: 250 });
      expect(applyDiscount(250, { type: 'none', value: 50 })).toEqual({
        discountAmount: 0,
        discountedSubtotal: 250
      });
    });

    test('applies percentage discount including 0% and 100%', () => {
      expect(applyDiscount(200, { type: 'percentage', value: 15 })).toEqual({
        discountAmount: 30,
        discountedSubtotal: 170
      });
      expect(applyDiscount(200, { type: 'percentage', value: 0 })).toEqual({
        discountAmount: 0,
        discountedSubtotal: 200
      });
      expect(applyDiscount(200, { type: 'percentage', value: 100 })).toEqual({
        discountAmount: 200,
        discountedSubtotal: 0
      });
    });

    test('applies flat discount and caps it at subtotal', () => {
      expect(applyDiscount(200, { type: 'flat', value: 45.5 })).toEqual({
        discountAmount: 45.5,
        discountedSubtotal: 154.5
      });
      expect(applyDiscount(50, { type: 'flat', value: 80 })).toEqual({
        discountAmount: 50,
        discountedSubtotal: 0
      });
    });

    test('throws for invalid discount inputs', () => {
      expect(() => applyDiscount(-10, { type: 'flat', value: 5 })).toThrow();
      expect(() => applyDiscount(100, { type: 'percentage', value: 105 })).toThrow();
      expect(() => applyDiscount(100, { type: 'flat', value: -5 })).toThrow();
      expect(() => applyDiscount(100, { type: 'coupon', value: 10 })).toThrow();
    });
  });

  describe('calculateSplitBilling', () => {
    test('splits evenly when total divides cleanly', () => {
      expect(calculateSplitBilling(300, 3)).toEqual({
        splitCount: 3,
        perPersonBase: 100,
        shares: [100, 100, 100],
        totalAmount: 300
      });
    });

    test('distributes remainder cents without losing precision', () => {
      const result = calculateSplitBilling(100, 3);
      expect(result.splitCount).toBe(3);
      expect(result.perPersonBase).toBe(33.33);
      expect(result.shares).toEqual([33.34, 33.33, 33.33]);
      expect(roundCurrency(result.shares.reduce((a, b) => a + b, 0))).toBe(100);
    });

    test('handles single-person split and zero total', () => {
      expect(calculateSplitBilling(0, 4)).toEqual({
        splitCount: 4,
        perPersonBase: 0,
        shares: [0, 0, 0, 0],
        totalAmount: 0
      });
      expect(calculateSplitBilling(85.5, 1)).toEqual({
        splitCount: 1,
        perPersonBase: 85.5,
        shares: [85.5],
        totalAmount: 85.5
      });
    });

    test('throws for invalid total or split count', () => {
      expect(() => calculateSplitBilling(-10, 2)).toThrow();
      expect(() => calculateSplitBilling(100, 0)).toThrow();
      expect(() => calculateSplitBilling(100, -2)).toThrow();
      expect(() => calculateSplitBilling(100, 2.5)).toThrow();
    });
  });

  describe('calculateOrderTotals', () => {
    test('computes subtotal, discount, tax, total, and split billing together', () => {
      const result = calculateOrderTotals({
        items: [
          { unitPrice: 100, quantity: 2 },
          { unitPrice: 50, quantity: 1 }
        ],
        discount: { type: 'percentage', value: 20 },
        taxRate: 0.05,
        splitCount: 2
      });

      expect(result).toEqual({
        subtotal: 250,
        discountAmount: 50,
        discountedSubtotal: 200,
        taxRate: 0.05,
        taxAmount: 10,
        totalAmount: 210,
        split: {
          splitCount: 2,
          perPersonBase: 105,
          shares: [105, 105],
          totalAmount: 210
        }
      });
    });
  });
});
