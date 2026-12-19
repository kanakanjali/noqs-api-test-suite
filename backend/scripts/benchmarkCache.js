/**
 * Latency Benchmark: Direct DB Lookup (Cache Miss) vs. Memory Cache (Cache Hit)
 *
 * Measures end-to-end HTTP request-to-response latency through Express + profilerMiddleware.
 * Uses a simulated 25ms relational JOIN query delay to model MySQL lookup overhead
 * against an in-memory cache store when no live MySQL/Redis daemon is running.
 */
const http = require('http');

const SIMULATED_DB_DELAY_MS = 25;
const ITERATIONS = 30;

const sampleMenuPayload = Array.from({ length: 20 }, (_, i) => ({
  item_id: i + 1,
  item_name: `Menu Item ${i + 1}`,
  category: i % 2 === 0 ? 'Beverages' : 'Snacks',
  base_price: 120 + i * 10,
  variation_id: (i + 1) * 10,
  variation_name: 'Regular',
  price_delta: 0,
  sku: `NOQS-${100 + i}`,
  final_price: 120 + i * 10
}));

// Stub db and redis modules before requiring server.js
const dbPath = require.resolve('../config/db');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    pool: {},
    executeQuery: async () => {
      await new Promise((resolve) => setTimeout(resolve, SIMULATED_DB_DELAY_MS));
      return sampleMenuPayload;
    },
    withTransaction: async (cb) => cb({}),
    testConnection: async () => true
  }
};

const cacheStore = new Map();
const redisPath = require.resolve('../config/redis');
require.cache[redisPath] = {
  id: redisPath,
  filename: redisPath,
  loaded: true,
  exports: {
    MENU_CACHE_TTL_SECONDS: 300,
    connectRedis: async () => true,
    isRedisConnected: () => true,
    getMenuCacheKey: (merchantId) => (merchantId ? `noqs:menu:merchant:${merchantId}` : 'noqs:menu:all'),
    getCache: async (key) => (cacheStore.has(key) ? JSON.parse(cacheStore.get(key)) : null),
    setCache: async (key, value) => {
      cacheStore.set(key, JSON.stringify(value));
      return true;
    },
    delCache: async (...keys) => {
      let deleted = 0;
      for (const k of keys) {
        if (cacheStore.delete(k)) deleted += 1;
      }
      return deleted;
    }
  }
};

process.env.NODE_ENV = 'test';
const app = require('../server');
const { getPerformanceMetrics, resetPerformanceMetrics } = require('../middleware/profiler');

function httpGet(port, path) {
  return new Promise((resolve, reject) => {
    const startNs = process.hrtime.bigint();
    const req = http.get({ hostname: '127.0.0.1', port, path }, (res) => {
      res.on('data', () => {});
      res.on('end', () => {
        const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
        resolve({
          statusCode: res.statusCode,
          cacheHeader: res.headers['x-cache'],
          serverTimeHeader: res.headers['x-response-time'],
          clientElapsedMs: Number(elapsedMs.toFixed(3))
        });
      });
    });
    req.on('error', reject);
  });
}

async function run() {
  const server = app.listen(0);
  const { port } = server.address();

  try {
    resetPerformanceMetrics();

    // 1. Measure Cache Misses (Direct DB Lookup)
    for (let i = 0; i < ITERATIONS; i += 1) {
      cacheStore.clear();
      await httpGet(port, '/api/menu/merchant/1');
    }

    // 2. Warm cache once, then measure Cache Hits
    cacheStore.clear();
    await httpGet(port, '/api/menu/merchant/2');
    for (let i = 0; i < ITERATIONS; i += 1) {
      await httpGet(port, '/api/menu/merchant/2');
    }

    const summary = getPerformanceMetrics();
    console.log(JSON.stringify({ iterationsPerMode: ITERATIONS, simulatedDbDelayMs: SIMULATED_DB_DELAY_MS, summary }, null, 2));
  } finally {
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
