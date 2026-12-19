const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { testConnection } = require('./config/db');
const { connectRedis, isRedisConnected, MENU_CACHE_TTL_SECONDS } = require('./config/redis');
const { profilerMiddleware, getPerformanceMetrics } = require('./middleware/profiler');
const merchantRoutes = require('./routes/merchants');
const menuRoutes = require('./routes/menu');
const orderRoutes = require('./routes/orders');

const app = express();
const PORT = Number(process.env.PORT || 4000);

const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    const err = new Error(`CORS policy blocked request from unauthorized origin: ${origin}`);
    err.statusCode = 403;
    return callback(err);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
};

app.use(cors(corsOptions));
app.use(express.json());
app.use(profilerMiddleware);

app.get('/api/health', async (req, res) => {
  try {
    await testConnection();
    res.json({ status: 'ok', database: 'connected', allowedOrigins });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      database: 'disconnected',
      message: err.message
    });
  }
});

app.get('/api/metrics', (req, res) => {
  res.json({
    redis: isRedisConnected() ? 'connected' : 'disconnected',
    ttlSeconds: MENU_CACHE_TTL_SECONDS,
    metrics: getPerformanceMetrics()
  });
});

app.use('/api/merchants', merchantRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);

app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message || 'Internal server error'
  });
});

if (require.main === module) {
  connectRedis().then((connected) => {
    console.log(`Redis cache: ${connected ? 'connected' : 'unavailable (falling back to DB)'}`);
  });
  app.listen(PORT, () => {
    console.log(`NoQs Digital API listening on http://localhost:${PORT}`);
    console.log(`CORS allowed origins: ${allowedOrigins.join(', ')}`);
  });
}

module.exports = app;
