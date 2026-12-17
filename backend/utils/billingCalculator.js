const DEFAULT_TAX_RATE = 0.05;

function roundCurrency(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Value must be a finite number.');
  }
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function calculateSubtotal(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Order items must be a non-empty array.');
  }

  let subtotal = 0;
  for (const item of items) {
    const unitPrice = Number(item && item.unitPrice);
    const quantity = Number(item && item.quantity);

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error('Each item must have a valid non-negative unitPrice.');
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error('Each item must have a positive integer quantity.');
    }

    const lineTotal = roundCurrency(unitPrice * quantity);
    subtotal = roundCurrency(subtotal + lineTotal);
  }

  return subtotal;
}

function calculateTax(amount, taxRate = DEFAULT_TAX_RATE) {
  const numericAmount = Number(amount);
  const numericRate = Number(taxRate);

  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    throw new Error('Taxable amount must be a non-negative number.');
  }
  if (!Number.isFinite(numericRate) || numericRate < 0 || numericRate > 1) {
    throw new Error('Tax rate must be between 0 and 1.');
  }

  return roundCurrency(numericAmount * numericRate);
}

function applyDiscount(subtotal, discount = null) {
  const numericSubtotal = Number(subtotal);
  if (!Number.isFinite(numericSubtotal) || numericSubtotal < 0) {
    throw new Error('Subtotal must be a non-negative number.');
  }

  if (!discount || !discount.type || discount.type === 'none') {
    return {
      discountAmount: 0,
      discountedSubtotal: roundCurrency(numericSubtotal)
    };
  }

  const value = Number(discount.value);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error('Discount value must be a non-negative number.');
  }

  let discountAmount = 0;
  if (discount.type === 'percentage') {
    if (value > 100) {
      throw new Error('Percentage discount cannot exceed 100.');
    }
    discountAmount = roundCurrency((numericSubtotal * value) / 100);
  } else if (discount.type === 'flat') {
    discountAmount = roundCurrency(Math.min(numericSubtotal, value));
  } else {
    throw new Error('Unsupported discount type.');
  }

  return {
    discountAmount,
    discountedSubtotal: roundCurrency(Math.max(0, numericSubtotal - discountAmount))
  };
}

function calculateSplitBilling(totalAmount, splitCount = 1) {
  const numericTotal = Number(totalAmount);
  if (!Number.isFinite(numericTotal) || numericTotal < 0) {
    throw new Error('Total amount must be a non-negative number.');
  }
  if (!Number.isInteger(splitCount) || splitCount <= 0) {
    throw new Error('Split count must be a positive integer.');
  }

  const totalCents = Math.round(roundCurrency(numericTotal) * 100);
  const baseCents = Math.floor(totalCents / splitCount);
  const remainderCents = totalCents % splitCount;

  const shares = Array.from({ length: splitCount }, (_, index) => {
    const cents = baseCents + (index < remainderCents ? 1 : 0);
    return cents / 100;
  });

  return {
    splitCount,
    perPersonBase: baseCents / 100,
    shares,
    totalAmount: totalCents / 100
  };
}

function calculateOrderTotals({ items, taxRate = DEFAULT_TAX_RATE, discount = null, splitCount = 1 }) {
  const subtotal = calculateSubtotal(items);
  const { discountAmount, discountedSubtotal } = applyDiscount(subtotal, discount);
  const taxAmount = calculateTax(discountedSubtotal, taxRate);
  const totalAmount = roundCurrency(discountedSubtotal + taxAmount);
  const split = calculateSplitBilling(totalAmount, splitCount);

  return {
    subtotal,
    discountAmount,
    discountedSubtotal,
    taxRate,
    taxAmount,
    totalAmount,
    split
  };
}

module.exports = {
  DEFAULT_TAX_RATE,
  roundCurrency,
  calculateSubtotal,
  calculateTax,
  applyDiscount,
  calculateSplitBilling,
  calculateOrderTotals
};
