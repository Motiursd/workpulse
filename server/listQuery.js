import { fail, ok } from './validation.js';

const controls = ['search', 'page', 'limit', 'sortBy', 'order'];
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const priorityRank = { Low: 1, Medium: 2, High: 3 };

function normalize(value) {
  return String(value ?? '').normalize('NFC').toLowerCase();
}

function positiveInteger(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

function compare(a, b, key) {
  if (key === 'priority') return priorityRank[a] - priorityRank[b];
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collator.compare(String(a ?? ''), String(b ?? ''));
}

export function sendList(req, res, records, config) {
  const rawQuery = req.query && typeof req.query === 'object' ? req.query : {};
  const query = {};
  for (const [key, value] of Object.entries(rawQuery)) {
    if (key === 'workspaceId' || value === undefined) continue;
    query[key] = value;
  }

  for (const [key, value] of Object.entries(query)) {
    if (!controls.includes(key) && !config.filters.includes(key)) {
      return fail(res, 400, 'Unsupported query field: ' + key);
    }
    if (Array.isArray(value) || typeof value !== 'string' || !value.trim() || value.length > 200) {
      return fail(res, 400, 'Invalid query value: ' + key);
    }
  }

  const { sortBy, order = 'asc' } = query;
  if (sortBy && !config.sort.includes(sortBy)) {
    return fail(res, 400, 'Unsupported sort field');
  }
  if ((query.order && !sortBy) || !['asc', 'desc'].includes(order)) {
    return fail(res, 400, 'Use order=asc or desc with sortBy');
  }

  const page = positiveInteger(query.page, 1);
  const limit = positiveInteger(query.limit, 10);
  if (!page || !limit || limit > 100 || !Number.isSafeInteger(page * limit)) {
    return fail(res, 400, 'Use a positive page and a limit between 1 and 100');
  }

  const term = normalize(query.search?.trim());
  const filters = config.filters.filter((key) => query[key] !== undefined);
  const matches = records.filter((record) => {
    const exact = filters.every((key) => {
      const value = query[key].trim();
      if (key === 'projectId') return record[key] === value;
      return normalize(record[key]) === normalize(value);
    });
    return exact && (!term || config.search.some((key) => normalize(record[key]).includes(term)));
  });

  // Array.sort is stable, so ties retain their original insertion order.
  if (sortBy) {
    const direction = order === 'desc' ? -1 : 1;
    matches.sort((a, b) => direction * compare(a[sortBy], b[sortBy], sortBy));
  }

  // Existing clients request a complete list without pagination parameters.
  if (query.page === undefined && query.limit === undefined) {
    return ok(res, config.message, matches);
  }

  const total = matches.length;
  const start = (page - 1) * limit;
  return res.status(200).json({
    success: true,
    message: config.message,
    data: matches.slice(start, start + limit),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}
