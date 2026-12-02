export function createRateLimiter(options = {}) {
  const windowMs = Number(options.windowMs || 60_000);
  const max = Number(options.max || process.env.RATE_LIMIT_MAX || 60);
  const hits = new Map();

  return (req, res, next) => {
    const key = String(req.ip || req.headers['x-forwarded-for'] || 'local');
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= max) {
      res.status(429).json({ success: false, message: 'Too many requests; please retry shortly' });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
