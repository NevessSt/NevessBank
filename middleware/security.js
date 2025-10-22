const { RateLimiterRedis, RateLimiterMemory } = require('rate-limiter-flexible');
const { redisClient, redisEnabled } = require('../config/redis');

const isTestEnv = process.env.NODE_ENV === 'test' || process.env.DISABLE_LIMITERS === 'true';

function buildRateLimiter({
  points = 100,
  duration = 900, // 15 minutes
  blockDuration = 0,
  keyGenerator = (req) => req.ip,
  limiterName = 'generalLimiter',
  execEvenly = false,
  fireImmediately = false,
}) {
  if (isTestEnv) {
    // Disable rate limiting in tests to prevent flakiness
    return function passthroughLimiter(req, res, next) { next(); };
  }

  const opts = {
    points,
    duration,
    blockDuration,
    execEvenly,
    fireImmediately,
    keyPrefix: `rlf:${limiterName}`,
  };

  const limiter = redisEnabled
    ? new RateLimiterRedis({ ...opts, storeClient: redisClient })
    : new RateLimiterMemory(opts);

  return async function rateLimitMiddleware(req, res, next) {
    const key = keyGenerator(req);
    try {
      const rlRes = await limiter.consume(key);
      if (rlRes && typeof rlRes.remainingPoints === 'number') {
        res.setHeader('X-RateLimit-Limit', String(points));
        res.setHeader('X-RateLimit-Remaining', String(rlRes.remainingPoints));
      }
      next();
    } catch (rejRes) {
      const retrySec = Math.ceil((rejRes.msBeforeNext || 1000) / 1000);
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({ message: 'Too many requests' });
    }
  };
}

// Default limiters
const generalLimiter = buildRateLimiter({ points: 300, duration: 900, limiterName: 'general' });
const loginLimiter = buildRateLimiter({ points: 5, duration: 60, blockDuration: 300, limiterName: 'login' });
const registerLimiter = buildRateLimiter({ points: 5, duration: 60, blockDuration: 300, limiterName: 'register' });
const walletTransferLimiter = buildRateLimiter({ points: 10, duration: 60, limiterName: 'walletTransfer' });
const walletTopupLimiter = buildRateLimiter({ points: 20, duration: 60, limiterName: 'walletTopup' });

module.exports = {
  buildRateLimiter,
  generalLimiter,
  loginLimiter,
  registerLimiter,
  walletTransferLimiter,
  walletTopupLimiter,
};