const API_BASE_URL = 'http://localhost:4000/api';

const state = {
  cart: new Map()
};

const el = {
  apiStatus: document.getElementById('api-status'),
  merchantSelect: document.getElementById('merchant-select'),
  branchSelect: document.getElementById('branch-select'),
  menuList: document.getElementById('menu-list'),
  cartSummary: document.getElementById('cart-summary'),
  placeOrderBtn: document.getElementById('place-order-btn'),
  orderFeedback: document.getElementById('order-feedback'),
  statusFilter: document.getElementById('status-filter'),
  ordersList: document.getElementById('orders-list'),
  billingSummary: document.getElementById('billing-summary')
};

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || payload.message || 'API request failed');
  }
  return payload;
}

async function checkHealth() {
  try {
    const res = await apiRequest('/health');
    el.apiStatus.textContent = `API: ${res.status} | DB: ${res.database}`;
    el.apiStatus.className = 'status-badge ok';
  } catch (err) {
    el.apiStatus.textContent = `API/DB Error: ${err.message}`;
    el.apiStatus.className = 'status-badge err';
  }
}

async function loadMerchants() {
  const { data } = await apiRequest('/merchants');
  el.merchantSelect.innerHTML = data
    .map((m) => `<option value="${m.merchant_id}">${m.merchant_name} (${m.merchant_code})</option>`)
    .join('');
  if (data.length > 0) {
    await onMerchantChange();
  }
}

async function onMerchantChange() {
  const merchantId = el.merchantSelect.value;
  state.cart.clear();
  updateCartSummary();

  const [branchesRes, menuRes] = await Promise.all([
    apiRequest(`/merchants/${merchantId}/branches`),
    apiRequest(`/menu/merchant/${merchantId}`)
  ]);

  el.branchSelect.innerHTML = branchesRes.data
    .map((b) => `<option value="${b.branch_id}">${b.branch_name} (${b.city})</option>`)
    .join('');

  renderMenu(menuRes.data);
  await loadOrders();
}

function renderMenu(items) {
  if (!items.length) {
    el.menuList.innerHTML = '<p>No available menu variations for this merchant.</p>';
    return;
  }

  el.menuList.innerHTML = items
    .map(
      (item) => `
      <div class="menu-item">
        <strong>${item.item_name}</strong>
        <span class="meta">${item.variation_name} (${item.category})</span>
        <span>&#8377;${Number(item.final_price).toFixed(2)}</span>
        <div class="qty-row">
          <label for="qty-${item.variation_id}">Qty</label>
          <input
            id="qty-${item.variation_id}"
            type="number"
            min="0"
            value="0"
            data-variation-id="${item.variation_id}"
          />
        </div>
      </div>`
    )
    .join('');

  el.menuList.querySelectorAll('input[type="number"]').forEach((input) => {
    input.addEventListener('change', () => {
      const variationId = Number(input.dataset.variationId);
      const qty = Number(input.value);
      if (qty > 0) {
        state.cart.set(variationId, qty);
      } else {
        state.cart.delete(variationId);
      }
      updateCartSummary();
    });
  });
}

function updateCartSummary() {
  let totalQty = 0;
  for (const qty of state.cart.values()) {
    totalQty += qty;
  }
  el.cartSummary.textContent = `${totalQty} item(s) selected`;
  el.placeOrderBtn.disabled = totalQty === 0 || !el.branchSelect.value;
}

async function placeOrder() {
  el.orderFeedback.textContent = '';
  const branchId = Number(el.branchSelect.value);
  const items = Array.from(state.cart.entries()).map(([variationId, quantity]) => ({
    variationId,
    quantity
  }));

  try {
    const { data } = await apiRequest('/orders', {
      method: 'POST',
      body: JSON.stringify({ branchId, items })
    });
    el.orderFeedback.textContent = `Order ${data.order_number} created! Total: ₹${Number(data.total_amount).toFixed(2)}`;
    state.cart.clear();
    el.menuList.querySelectorAll('input[type="number"]').forEach((i) => {
      i.value = '0';
    });
    updateCartSummary();
    await Promise.all([loadOrders(), loadBillingSummary()]);
  } catch (err) {
    el.orderFeedback.textContent = `Error: ${err.message}`;
  }
}

async function loadOrders() {
  const branchId = el.branchSelect.value;
  if (!branchId) {
    el.ordersList.innerHTML = '<p>Select a branch to view orders.</p>';
    return;
  }
  const status = el.statusFilter.value;
  const query = status ? `?branchId=${branchId}&status=${encodeURIComponent(status)}` : `?branchId=${branchId}`;
  const { data } = await apiRequest(`/orders${query}`);

  if (!data.length) {
    el.ordersList.innerHTML = '<p>No orders found for this branch.</p>';
    return;
  }

  el.ordersList.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Order #</th>
          <th>Status</th>
          <th>Subtotal</th>
          <th>Tax</th>
          <th>Total</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${data
          .map(
            (o) => `
          <tr>
            <td>${o.order_number}</td>
            <td>${o.order_status}</td>
            <td>&#8377;${Number(o.subtotal).toFixed(2)}</td>
            <td>&#8377;${Number(o.tax_amount).toFixed(2)}</td>
            <td>&#8377;${Number(o.total_amount).toFixed(2)}</td>
            <td>
              ${
                o.order_status === 'ACTIVE'
                  ? `<button type="button" data-complete-id="${o.order_id}">Mark Completed</button>`
                  : '-'
              }
            </td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `;

  el.ordersList.querySelectorAll('button[data-complete-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/orders/${btn.dataset.completeId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ orderStatus: 'COMPLETED' })
      });
      await Promise.all([loadOrders(), loadBillingSummary()]);
    });
  });
}

async function loadBillingSummary() {
  const { data } = await apiRequest('/merchants/billing-summary');
  if (!data.length) {
    el.billingSummary.innerHTML = '<p>No active branch billing data yet.</p>';
    return;
  }

  el.billingSummary.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Merchant</th>
          <th>Branch</th>
          <th>Active Orders</th>
          <th>Total Billing</th>
        </tr>
      </thead>
      <tbody>
        ${data
          .map(
            (row) => `
          <tr>
            <td>${row.merchant_name} (${row.merchant_code})</td>
            <td>${row.branch_name} (${row.branch_code})</td>
            <td>${row.active_order_count}</td>
            <td>&#8377;${Number(row.total_billing_amount).toFixed(2)}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `;
}

el.merchantSelect.addEventListener('change', onMerchantChange);
el.branchSelect.addEventListener('change', loadOrders);
el.statusFilter.addEventListener('change', loadOrders);
el.placeOrderBtn.addEventListener('click', placeOrder);

(async function init() {
  await checkHealth();
  await Promise.all([loadMerchants(), loadBillingSummary()]);
})();
