import { AppError } from './errors.js';

const ALLOWED_STATUSES = new Set(['todo', 'in-progress', 'review', 'completed']);
const ALLOWED_PRIORITIES = new Set(['low', 'medium', 'high', 'urgent']);

export function validateBody(schemaFn) {
  return (req, res, next) => {
    try {
      req.body = schemaFn(req.body ?? {});
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export function validateTaskPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new AppError('Invalid request body.', 400, 'VALIDATION_ERROR');
  }

  const title = String(raw.title ?? '').trim();
  if (title.length < 2 || title.length > 160) {
    throw new AppError('Task title must be between 2 and 160 characters.', 400, 'VALIDATION_ERROR');
  }

  const rawStatus = String(raw.status ?? 'todo').trim().toLowerCase().replace(/\s+/g, '-');
  const status = rawStatus === 'done' || rawStatus === 'shipped' ? 'completed' : rawStatus;
  if (!ALLOWED_STATUSES.has(status)) {
    throw new AppError('Invalid task status.', 400, 'VALIDATION_ERROR');
  }

  const priority = String(raw.priority ?? 'medium').trim().toLowerCase();
  if (!ALLOWED_PRIORITIES.has(priority)) {
    throw new AppError('Invalid task priority.', 400, 'VALIDATION_ERROR');
  }

  const email = raw.userEmail ? String(raw.userEmail).trim().toLowerCase() : '';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError('Invalid userEmail format.', 400, 'VALIDATION_ERROR');
  }

  return {
    ...raw,
    title,
    status,
    priority,
    userEmail: email,
    assignee: raw.assignee ? String(raw.assignee).trim() : 'Unassigned',
  };
}

export function parseListQuery(query = {}) {
  const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit ?? '20', 10) || 20));
  const search = String(query.search ?? '').trim().toLowerCase();
  const status = String(query.status ?? '').trim().toLowerCase();
  const priority = String(query.priority ?? '').trim().toLowerCase();
  const assignee = String(query.assignee ?? '').trim().toLowerCase();

  return { page, limit, search, status, priority, assignee };
}

export function paginateAndFilter(items, query, matcher) {
  const list = Array.isArray(items) ? items : [];
  const filtered = list.filter((item) => {
    if (query.status && String(item?.status || '').toLowerCase() !== query.status) {
      return false;
    }
    if (query.priority && String(item?.priority || '').toLowerCase() !== query.priority) {
      return false;
    }
    if (query.assignee && String(item?.assignee || '').toLowerCase() !== query.assignee) {
      return false;
    }
    if (query.search) {
      const hay = `${item?.title || ''} ${item?.name || ''} ${item?.assignee || ''} ${item?.projectName || ''}`.toLowerCase();
      if (!hay.includes(query.search)) return false;
    }
    return matcher ? matcher(item) : true;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / query.limit));
  const safePage = Math.min(query.page, totalPages);
  const start = (safePage - 1) * query.limit;

  return {
    data: filtered.slice(start, start + query.limit),
    meta: {
      page: safePage,
      limit: query.limit,
      total,
      totalPages,
    },
  };
}
