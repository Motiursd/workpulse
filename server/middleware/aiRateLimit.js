import { fail } from '../management.js';

const windowMs = 60_000;
const maxRequests = 8;
const maxClients = 10_000;

export function aiRateLimit(now = Date.now) {
  const clients = new Map();
  let nextSweep = 0;

  return (req, res, next) => {
    const time = now();
    const cutoff = time - windowMs;
    const ip = req.ip;

    if (time >= nextSweep) {
      for (const [key, times] of clients) {
        if (times.at(-1) <= cutoff) clients.delete(key);
      }
      nextSweep = time + windowMs;
    }

    if (!clients.has(ip) && clients.size >= maxClients) {
      res.set('Retry-After', '60');
      return fail(res, 503, 'Service busy. Please retry later.');
    }

    const times = (clients.get(ip) || []).filter(t => t > cutoff);
    if (times.length >= maxRequests) {
      const seconds = Math.ceil((times[0] - cutoff) / 1000);
      res.set('Retry-After', String(seconds));
      return fail(res, 429, 'Too many requests. Please retry later.');
    }

    times.push(time);
    clients.set(ip, times);
    next();
  };
}