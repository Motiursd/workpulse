const QUEUE_KEY = 'workpulse_offline_queue_v1';

export function enqueueOfflineAction(action) {
  const existing = getOfflineQueue();
  const next = [...existing, { ...action, queuedAt: Date.now() }];
  localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  return next;
}

export function getOfflineQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function flushOfflineQueue(fetcher = fetch) {
  const queue = getOfflineQueue();
  if (!queue.length || !navigator.onLine) return { flushed: 0, remaining: queue.length };

  const remaining = [];
  let flushed = 0;

  for (const item of queue) {
    try {
      const res = await fetcher(item.url, {
        method: item.method || 'POST',
        headers: { 'Content-Type': 'application/json', ...(item.headers || {}) },
        body: item.body ? JSON.stringify(item.body) : undefined,
      });
      if (res.ok) {
        flushed += 1;
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
  return { flushed, remaining: remaining.length };
}
