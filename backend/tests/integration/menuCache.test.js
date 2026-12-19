jest.mock('../../config/db', () => ({
  pool: {},
  executeQuery: jest.fn(),
  withTransaction: jest.fn(),
  testConnection: jest.fn()
}));

jest.mock('../../config/redis', () => {
  const store = new Map();
  return {
    MENU_CACHE_TTL_SECONDS: 300,
    connectRedis: jest.fn(async () => true),
    isRedisConnected: jest.fn(() => true),
    getMenuCacheKey: (merchantId) => (merchantId ? `noqs:menu:merchant:${merchantId}` : 'noqs:menu:all'),
    getCache: jest.fn(async (key) => (store.has(key) ? JSON.parse(store.get(key)) : null)),
    setCache: jest.fn(async (key, value) => {
      store.set(key, JSON.stringify(value));
      return true;
    }),
    delCache: jest.fn(async (...keys) => {
      let deleted = 0;
      for (const key of keys) {
        if (store.delete(key)) deleted += 1;
      }
      return deleted;
    }),
    __resetStore: () => store.clear()
  };
});

const request = require('supertest');
const app = require('../../server');
const db = require('../../config/db');
const redis = require('../../config/redis');
const { resetPerformanceMetrics } = require('../../middleware/profiler');

describe('Menu Cache-Aside, TTL & Invalidation Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    redis.__resetStore();
    resetPerformanceMetrics();
  });

  test('GET /api/menu?merchantId=1 serves MISS from DB then HIT from Redis', async () => {
    const mockMenu = [
      { item_id: 1, item_name: 'Cold Brew', variation_id: 11, variation_name: 'Large', final_price: 180 }
    ];
    db.executeQuery.mockResolvedValueOnce(mockMenu);

    const missRes = await request(app).get('/api/menu?merchantId=1');
    expect(missRes.statusCode).toBe(200);
    expect(missRes.headers['x-cache']).toBe('MISS');
    expect(missRes.headers['x-cache-ttl']).toBe('300');
    expect(missRes.headers['x-response-time']).toMatch(/ms$/);
    expect(missRes.body).toEqual({ data: mockMenu });
    expect(db.executeQuery).toHaveBeenCalledTimes(1);
    expect(redis.setCache).toHaveBeenCalledWith('noqs:menu:merchant:1', mockMenu, 300);

    const hitRes = await request(app).get('/api/menu?merchantId=1');
    expect(hitRes.statusCode).toBe(200);
    expect(hitRes.headers['x-cache']).toBe('HIT');
    expect(hitRes.headers['x-response-time']).toMatch(/ms$/);
    expect(hitRes.body).toEqual({ data: mockMenu });
    expect(db.executeQuery).toHaveBeenCalledTimes(1);
  });

  test('GET /api/menu without merchantId caches all available menus', async () => {
    const mockAllMenus = [
      { merchant_id: 1, item_id: 1, item_name: 'Cold Brew', final_price: 180 },
      { merchant_id: 2, item_id: 5, item_name: 'Masala Chai', final_price: 60 }
    ];
    db.executeQuery.mockResolvedValueOnce(mockAllMenus);

    const missRes = await request(app).get('/api/menu');
    expect(missRes.statusCode).toBe(200);
    expect(missRes.headers['x-cache']).toBe('MISS');
    expect(redis.setCache).toHaveBeenCalledWith('noqs:menu:all', mockAllMenus, 300);

    const hitRes = await request(app).get('/api/menu');
    expect(hitRes.statusCode).toBe(200);
    expect(hitRes.headers['x-cache']).toBe('HIT');
    expect(db.executeQuery).toHaveBeenCalledTimes(1);
  });

  test('PUT /api/menu updates DB and invalidates cached menu keys', async () => {
    const initialMenu = [{ item_id: 1, item_name: 'Cold Brew', base_price: 150 }];
    const updatedMenu = [{ item_id: 1, item_name: 'Cold Brew', base_price: 190 }];

    db.executeQuery
      .mockResolvedValueOnce(initialMenu)
      .mockResolvedValueOnce({ affectedRows: 1 })
      .mockResolvedValueOnce(updatedMenu);

    await request(app).get('/api/menu/merchant/1');

    const putRes = await request(app)
      .put('/api/menu')
      .send({ itemId: 1, merchantId: 1, basePrice: 190 });

    expect(putRes.statusCode).toBe(200);
    expect(putRes.headers['x-cache']).toBe('INVALIDATED');
    expect(putRes.body.cacheInvalidated).toEqual(['noqs:menu:merchant:1', 'noqs:menu:all']);
    expect(redis.delCache).toHaveBeenCalledWith('noqs:menu:merchant:1', 'noqs:menu:all');

    const afterPutRes = await request(app).get('/api/menu/merchant/1');
    expect(afterPutRes.statusCode).toBe(200);
    expect(afterPutRes.headers['x-cache']).toBe('MISS');
    expect(afterPutRes.body).toEqual({ data: updatedMenu });
  });

  test('PUT /api/menu returns 404 when item does not exist', async () => {
    db.executeQuery.mockResolvedValueOnce({ affectedRows: 0 });

    const res = await request(app)
      .put('/api/menu')
      .send({ itemId: 999, merchantId: 1, basePrice: 100 });

    expect(res.statusCode).toBe(404);
    expect(redis.delCache).not.toHaveBeenCalled();
  });

  test('GET /api/metrics returns Cache Hit vs Cache Miss latency stats', async () => {
    db.executeQuery.mockResolvedValueOnce([{ item_id: 1, item_name: 'Latte' }]);

    await request(app).get('/api/menu/merchant/1');
    await request(app).get('/api/menu/merchant/1');

    const metricsRes = await request(app).get('/api/metrics');
    expect(metricsRes.statusCode).toBe(200);
    expect(metricsRes.body.redis).toBe('connected');
    expect(metricsRes.body.ttlSeconds).toBe(300);
    expect(metricsRes.body.metrics.cacheMiss.count).toBe(1);
    expect(metricsRes.body.metrics.cacheHit.count).toBe(1);
  });
});
