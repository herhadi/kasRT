import { getCacheJson, setCacheJson } from '../services/cacheService.js';

const ADMIN_DASHBOARD_TTL_SECONDS = 120;

export function adminDashboardCache(name, getVariant = () => 'current') {
  return async (req, res, next) => {
    const variant = String(getVariant(req) || 'current');
    const key = `dashboard:admin:${name}:${variant}`;
    try {
      const cached = await getCacheJson(key);
      if (cached) {
        res.set('X-Cache', 'HIT');
        return res.json(cached);
      }
    } catch {
      // Cache is optional; continue to PostgreSQL on cache failure.
    }

    res.set('X-Cache', 'MISS');
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (body?.success === true) {
        void setCacheJson(key, body, ADMIN_DASHBOARD_TTL_SECONDS);
      }
      return originalJson(body);
    };
    return next();
  };
}
