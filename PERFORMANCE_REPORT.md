# NoQs Task 9 — Performance Profiling & Redis Cache-Aside Report

## 1. Architecture & Implemented Changes

### Phase 1: Precision Latency Profiling
- **File:** `backend/middleware/profiler.js`
- **Mechanism:** Uses `process.hrtime.bigint()` for nanosecond-precision request-to-response timing.
- **Headers & Logging:**
  - `X-Response-Time`: Total request-to-response duration in milliseconds.
  - `X-DB-Time`: Exact relational database query duration in milliseconds (when a DB query executes).
  - `X-Cache`: `HIT`, `MISS`, `INVALIDATED`, or `BYPASS`.
  - Live metrics endpoint: `GET /api/metrics` returns aggregated `cacheHit`, `cacheMiss`, `invalidations`, and `latencyReductionPercent`.

### Phase 2: Cache-Aside Pipeline (`GET /api/menu`)
- **Files:** `backend/config/redis.js`, `backend/routes/menu.js`
- **Endpoints:**
  - `GET /api/menu` (optional `?merchantId=<id>` query parameter)
  - `GET /api/menu/merchant/:merchantId`
- **Flow:**
  1. Compute cache key (`noqs:menu:merchant:<merchantId>` or `noqs:menu:all`).
  2. Check Redis via `getCache(key)`.
  3. **Cache Hit:** Return cached JSON immediately (`X-Cache: HIT`), bypassing MySQL.
  4. **Cache Miss:** Query MySQL (`MenuModel.findAvailableByMerchant` / `MenuModel.findAllAvailable`), write result to Redis with `EX 300`, and return (`X-Cache: MISS`, `X-Cache-TTL: 300`).
  5. **Resilience:** If Redis is disconnected, `config/redis.js` degrades gracefully so requests still succeed via MySQL.

### Phase 3: Strict TTL & Cache Invalidation (`PUT /api/menu`)
- **Files:** `backend/models/menuModel.js`, `backend/routes/menu.js`, `backend/server.js`
- **TTL Rule:** `MENU_CACHE_TTL_SECONDS` defaults to `300` seconds (5 minutes), configurable via `.env`.
- **Invalidation:** `PUT /api/menu` updates `menu_items` in MySQL and immediately deletes both `noqs:menu:merchant:<merchantId>` and `noqs:menu:all` from Redis (`X-Cache: INVALIDATED`), preventing stale menu pricing.

---

## 2. Benchmark Results (Direct DB Lookup vs. Memory Cache)

Measured via `backend/scripts/benchmarkCache.js` (30 iterations per mode through the Express server + `profilerMiddleware`, using a 25 ms simulated relational `JOIN` query delay and an in-memory cache store):

| Metric | Direct DB Lookup (`Cache Miss`) | Memory Cache (`Cache Hit`) | Improvement |
| --- | --- | --- | --- |
| **Sample Count** | 31 | 30 | — |
| **Average Latency** | `29.87 ms` | `0.258 ms` | **99.14% faster** |
| **Minimum Latency** | `26.20 ms` | `0.190 ms` | **99.27% faster** |
| **Maximum Latency** | `40.037 ms` | `0.412 ms` | **98.97% faster** |

> **Note:** In production with a local Redis instance, network loopback adds ~0.3–1.0 ms to `Cache Hit`, while multi-table MySQL `JOIN` queries under concurrent load typically take 15–80+ ms.

---

## 3. Verification

Ran `npm test` in `backend/`:
- **Test Suites:** 3 passed (`billingCalculator.test.js`, `api.test.js`, `menuCache.test.js`)
- **Tests:** 44 passed, 0 failed
