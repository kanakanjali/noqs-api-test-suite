jest.mock('../../config/db', () => ({
  pool: {},
  executeQuery: jest.fn(),
  withTransaction: jest.fn(),
  testConnection: jest.fn()
}));

const request = require('supertest');
const app = require('../../server');
const db = require('../../config/db');

describe('NoQs API Integration Tests (Mocked Database)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/health & CORS', () => {
    test('returns 200 and connected status when database ping succeeds', async () => {
      db.testConnection.mockResolvedValueOnce(true);

      const res = await request(app)
        .get('/api/health')
        .set('Origin', 'http://localhost:3000');

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');
      expect(res.body).toEqual({
        status: 'ok',
        database: 'connected',
        allowedOrigins: ['http://localhost:3000', 'http://127.0.0.1:3000']
      });
    });

    test('returns 503 when database ping fails', async () => {
      db.testConnection.mockRejectedValueOnce(new Error('ECONNREFUSED'));

      const res = await request(app).get('/api/health');

      expect(res.statusCode).toBe(503);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({
        status: 'degraded',
        database: 'disconnected',
        message: 'ECONNREFUSED'
      });
    });

    test('returns 403 for unauthorized CORS origin', async () => {
      const res = await request(app)
        .get('/api/health')
        .set('Origin', 'https://unauthorized.example.com');

      expect(res.statusCode).toBe(403);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body.error).toMatch(/CORS policy blocked/);
    });
  });

  describe('GET /api/merchants', () => {
    test('returns 200 and list of active merchants', async () => {
      const mockMerchants = [
        { merchant_id: 1, merchant_code: 'NOQS01', merchant_name: 'NoQs Cafe', status: 'ACTIVE' }
      ];
      db.executeQuery.mockResolvedValueOnce(mockMerchants);

      const res = await request(app).get('/api/merchants');

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({ data: mockMerchants });
      expect(db.executeQuery).toHaveBeenCalledWith(expect.any(String), ['ACTIVE']);
    });

    test('returns 500 when database query throws', async () => {
      db.executeQuery.mockRejectedValueOnce(new Error('DB failure'));

      const res = await request(app).get('/api/merchants');

      expect(res.statusCode).toBe(500);
      expect(res.body).toEqual({ error: 'DB failure' });
    });
  });

  describe('GET /api/merchants/:merchantId/branches', () => {
    test('returns 200 and branches for valid merchantId', async () => {
      const mockBranches = [
        { branch_id: 10, merchant_id: 1, branch_code: 'BLR01', branch_name: 'Indiranagar', is_active: 1 }
      ];
      db.executeQuery.mockResolvedValueOnce(mockBranches);

      const res = await request(app).get('/api/merchants/1/branches');

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({ data: mockBranches });
      expect(db.executeQuery).toHaveBeenCalledWith(expect.any(String), [1, true]);
    });

    test('returns 400 for invalid merchantId', async () => {
      const res = await request(app).get('/api/merchants/abc/branches');

      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'Invalid merchantId parameter.' });
      expect(db.executeQuery).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/merchants/billing-summary', () => {
    test('returns 200 with billing summary filtered by merchantCode', async () => {
      const mockSummary = [
        {
          merchant_id: 1,
          merchant_code: 'NOQS01',
          branch_id: 10,
          active_order_count: 3,
          total_subtotal: 500,
          total_tax: 25,
          total_billing_amount: 525
        }
      ];
      db.executeQuery.mockResolvedValueOnce(mockSummary);

      const res = await request(app).get('/api/merchants/billing-summary?merchantCode=NOQS01');

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ data: mockSummary });
      expect(db.executeQuery).toHaveBeenCalledWith(expect.any(String), [true, 'ACTIVE', 'NOQS01']);
    });
  });

  describe('GET /api/menu/merchant/:merchantId', () => {
    test('returns 200 and available menu variations for valid merchantId', async () => {
      const mockMenu = [
        { item_id: 1, item_name: 'Cold Brew', variation_id: 11, variation_name: 'Large', final_price: 180 }
      ];
      db.executeQuery.mockResolvedValueOnce(mockMenu);

      const res = await request(app).get('/api/menu/merchant/1');

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body).toEqual({ data: mockMenu });
      expect(db.executeQuery).toHaveBeenCalledWith(expect.any(String), [1, true, true]);
    });

    test('returns 400 for non-positive merchantId', async () => {
      const res = await request(app).get('/api/menu/merchant/0');

      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'Invalid merchantId parameter.' });
    });
  });

  describe('GET /api/orders', () => {
    test('returns 200 and branch orders filtered by status', async () => {
      const mockOrders = [
        { order_id: 101, branch_id: 10, order_status: 'ACTIVE', total_amount: 210 }
      ];
      db.executeQuery.mockResolvedValueOnce(mockOrders);

      const res = await request(app).get('/api/orders?branchId=10&status=active');

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ data: mockOrders });
      expect(db.executeQuery).toHaveBeenCalledWith(expect.any(String), [10, 'ACTIVE']);
    });

    test('returns 400 when branchId is missing or invalid', async () => {
      const res = await request(app).get('/api/orders');

      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'Valid branchId query parameter is required.' });
    });
  });

  describe('GET /api/orders/:orderId', () => {
    test('returns 200 and order with items when found', async () => {
      const mockOrder = {
        order_id: 101,
        branch_id: 10,
        order_number: 'ORD-101',
        order_status: 'ACTIVE',
        subtotal: 200,
        tax_amount: 10,
        total_amount: 210
      };
      const mockItems = [
        { order_item_id: 1, variation_id: 11, item_name: 'Latte', quantity: 2, unit_price: 100, line_total: 200 }
      ];
      db.executeQuery
        .mockResolvedValueOnce([mockOrder])
        .mockResolvedValueOnce(mockItems);

      const res = await request(app).get('/api/orders/101');

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ data: { ...mockOrder, items: mockItems } });
    });

    test('returns 404 when order does not exist', async () => {
      db.executeQuery.mockResolvedValueOnce([]);

      const res = await request(app).get('/api/orders/999');

      expect(res.statusCode).toBe(404);
      expect(res.body).toEqual({ error: 'Order not found.' });
    });

    test('returns 400 for invalid orderId', async () => {
      const res = await request(app).get('/api/orders/not-a-number');

      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'Invalid orderId parameter.' });
    });
  });

  describe('POST /api/orders', () => {
    test('returns 201 and created order with calculated subtotal, tax, and total', async () => {
      const mockConnection = {
        execute: jest
          .fn()
          .mockResolvedValueOnce([[{ branch_id: 10 }]])
          .mockResolvedValueOnce([[{ variation_id: 11, unit_price: 120 }]])
          .mockResolvedValueOnce([{ insertId: 501 }])
          .mockResolvedValueOnce([{ insertId: 1 }])
      };
      db.withTransaction.mockImplementationOnce(async (callback) => callback(mockConnection));

      const res = await request(app)
        .post('/api/orders')
        .send({
          branchId: 10,
          items: [{ variationId: 11, quantity: 2 }]
        });

      expect(res.statusCode).toBe(201);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.body.data).toMatchObject({
        order_id: 501,
        branch_id: 10,
        order_status: 'ACTIVE',
        subtotal: 240,
        tax_amount: 12,
        total_amount: 252,
        items: [{ variationId: 11, quantity: 2, unitPrice: 120, lineTotal: 240 }]
      });
      expect(res.body.data.order_number).toMatch(/^ORD-/);
    });

    test('returns 400 when branchId or items are missing', async () => {
      const res = await request(app)
        .post('/api/orders')
        .send({ branchId: 10, items: [] });

      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'branchId and at least one order item are required.' });
      expect(db.withTransaction).not.toHaveBeenCalled();
    });

    test('returns 404 when branch is inactive or does not exist', async () => {
      const mockConnection = {
        execute: jest.fn().mockResolvedValueOnce([[]])
      };
      db.withTransaction.mockImplementationOnce(async (callback) => callback(mockConnection));

      const res = await request(app)
        .post('/api/orders')
        .send({ branchId: 99, items: [{ variationId: 11, quantity: 1 }] });

      expect(res.statusCode).toBe(404);
      expect(res.body).toEqual({ error: 'Selected branch does not exist or is inactive.' });
    });

    test('returns 400 when menu variation is unavailable', async () => {
      const mockConnection = {
        execute: jest
          .fn()
          .mockResolvedValueOnce([[{ branch_id: 10 }]])
          .mockResolvedValueOnce([[]])
      };
      db.withTransaction.mockImplementationOnce(async (callback) => callback(mockConnection));

      const res = await request(app)
        .post('/api/orders')
        .send({ branchId: 10, items: [{ variationId: 999, quantity: 1 }] });

      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'Menu variation 999 is unavailable or does not exist.' });
    });
  });

  describe('PATCH /api/orders/:orderId/status', () => {
    test('returns 200 when order status is updated', async () => {
      db.executeQuery.mockResolvedValueOnce({ affectedRows: 1 });

      const res = await request(app)
        .patch('/api/orders/101/status')
        .send({ orderStatus: 'completed' });

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({
        message: 'Order status updated.',
        orderId: 101,
        orderStatus: 'COMPLETED'
      });
      expect(db.executeQuery).toHaveBeenCalledWith(expect.any(String), ['COMPLETED', 101]);
    });

    test('returns 400 for invalid status value', async () => {
      const res = await request(app)
        .patch('/api/orders/101/status')
        .send({ orderStatus: 'UNKNOWN' });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toMatch(/Invalid status/);
    });

    test('returns 404 when order is not found', async () => {
      db.executeQuery.mockResolvedValueOnce({ affectedRows: 0 });

      const res = await request(app)
        .patch('/api/orders/999/status')
        .send({ orderStatus: 'CANCELLED' });

      expect(res.statusCode).toBe(404);
      expect(res.body).toEqual({ error: 'Order not found.' });
    });
  });
});
