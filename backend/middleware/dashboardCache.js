import { getCacheJson, setCacheJson } from '../services/cacheService.js';

const ADMIN_DASHBOARD_TTL_SECONDS = 120;
const inFlight = new Map();

export function dashboardCache(keyFactory, ttlSeconds = ADMIN_DASHBOARD_TTL_SECONDS) {
  return async (req, res, next) => {
    const key = String(keyFactory(req));
    if (!key || (req.query?.refresh === '1')) return next();

    try {
      const cached = await getCacheJson(key);
      if (cached) {
        console.info('[CACHE] dashboard hit', JSON.stringify({ path: req.path }));
        res.set('X-Cache', 'HIT');
        return res.json(cached);
      }

      const pending = inFlight.get(key);
      if (pending) {
        const value = await pending;
        if (value) {
          console.info('[CACHE] dashboard single-flight hit', JSON.stringify({ path: req.path }));
          res.set('X-Cache', 'HIT');
          return res.json(value);
        }
      }
    } catch {
      // Cache is optional; continue to PostgreSQL on cache failure.
    }

    res.set('X-Cache', 'MISS');
    console.info('[CACHE] dashboard miss', JSON.stringify({ path: req.path }));
    let resolveFlight;
    const flight = new Promise((resolve) => { resolveFlight = resolve; });
    inFlight.set(key, flight);
    const cleanupTimer = setTimeout(() => {
      if (inFlight.get(key) === flight) inFlight.delete(key);
      resolveFlight(null);
    }, 15_000);
    cleanupTimer.unref?.();
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (body?.success === true) {
        void setCacheJson(key, body, ttlSeconds);
        resolveFlight(body);
      } else {
        resolveFlight(null);
      }
      clearTimeout(cleanupTimer);
      if (inFlight.get(key) === flight) inFlight.delete(key);
      return originalJson(body);
    };
    return next();
  };
}

export function adminDashboardCache(name, getVariant = () => 'current') {
  return dashboardCache(
    (req) => `dashboard:admin:${name}:${String(getVariant(req) || 'current')}`
  );
}
