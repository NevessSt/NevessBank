const Redis = require('ioredis');

function createRedisClient() {
  const url = process.env.REDIS_URL;
  if (url) {
    return new Redis(url, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
    });
  }
  const host = process.env.REDIS_HOST;
  const port = parseInt(process.env.REDIS_PORT || '6379', 10);
  const password = process.env.REDIS_PASSWORD || undefined;
  if (host) {
    return new Redis({ host, port, password, maxRetriesPerRequest: 2, enableReadyCheck: true, lazyConnect: true });
  }
  return null; // No Redis configured
}

const redisClient = createRedisClient();
const redisEnabled = !!redisClient;

module.exports = { redisClient, redisEnabled, createRedisClient };