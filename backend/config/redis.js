const { createClient } = require('redis');
require('dotenv').config();

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const MENU_CACHE_TTL_SECONDS = Number(process.env.MENU_CACHE_TTL_SECONDS || 300);

const client = createClient({
  url: REDIS_URL,
  socket: {
    reconnectStrategy: (retries) => {
      if (retries > 3) {
        return false;
      }
      return Math.min(retries * 100, 1000);
    }
  }
});

let isConnected = false;

client.on('ready', () => {
  isConnected = true;
});

client.on('end', () => {
  isConnected = false;
});

client.on('error', (err) => {
  isConnected = false;
  if (process.env.NODE_ENV !== 'test') {
    console.warn(`[Redis] Warning: ${err.message}`);
  }
});

async function connectRedis() {
  if (isConnected || client.isOpen) {
    return true;
  }
  try {
    await client.connect();
    isConnected = true;
    return true;
  } catch (err) {
    isConnected = false;
    return false;
  }
}

async function getCache(key) {
  if (!isConnected) {
    return null;
  }
  try {
    const raw = await client.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

async function setCache(key, value, ttlSeconds = MENU_CACHE_TTL_SECONDS) {
  if (!isConnected) {
    return false;
  }
  try {
    await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
    return true;
  } catch (err) {
    return false;
  }
}

async function delCache(...keys) {
  if (!isConnected || keys.length === 0) {
    return 0;
  }
  try {
    return await client.del(keys);
  } catch (err) {
    return 0;
  }
}

function getMenuCacheKey(merchantId) {
  return merchantId ? `noqs:menu:merchant:${merchantId}` : 'noqs:menu:all';
}

module.exports = {
  client,
  MENU_CACHE_TTL_SECONDS,
  connectRedis,
  getCache,
  setCache,
  delCache,
  getMenuCacheKey,
  isRedisConnected: () => isConnected
};
