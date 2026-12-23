import { Router } from 'express';

import {
  date,
  text,
  validate,
} from '../management.js';

import {
  listProjects,
  getProject,
  saveProject,
  deleteProject,
} from '../controllers/projectController.js';

import {
  requireAuth,
  requireAdmin,
  filterItemsForUser,
} from '../middleware/rbac.js';

const router = Router();

const ALLOWED_STATUSES = [
  'Planning',
  'Active',
  'In Progress',
  'On Hold',
  'Completed',
];

const createCheck = validate(
  {
    name: text(150),
    category: text(100),
    lead: text(120),
    description: text(2000),
    deadline: date,
    progress: (v) => Number.isInteger(v) && v >= 0 && v <= 100,
    status: (v) => ALLOWED_STATUSES.includes(v),
  },
  ['name']
);

const patchCheck = validate(
  {
    name: text(150),
    category: text(100),
    lead: text(120),
    description: text(2000),
    deadline: date,
    progress: (v) => Number.isInteger(v) && v >= 0 && v <= 100,
    status: (v) => ALLOWED_STATUSES.includes(v),
  },
  []
);

function setRequestQuery(req, value) {
  Object.defineProperty(req, 'query', {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
}

function normalizeProjectQuery(req, res, next) {
  const page = Math.max(1, Number.parseInt(req.query?.page ?? '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query?.limit ?? '20', 10) || 20));
  const search = String(req.query?.search ?? '').trim().toLowerCase();
  const status = String(req.query?.status ?? '').trim().toLowerCase();
  const category = String(req.query?.category ?? '').trim().toLowerCase();
  const lead = String(req.query?.lead ?? '').trim().toLowerCase();

  setRequestQuery(req, {
    ...req.query,
    page: String(page),
    limit: String(limit),
  });

  req.listOptions = { page, limit, search, status, category, lead };

  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 400) {
      return originalJson(body);
    }

    const extractList = () => {
      if (Array.isArray(body)) return { list: body, key: 'data', wrapper: null };
      if (body && typeof body === 'object' && Array.isArray(body.data)) {
        return { list: body.data, key: 'data', wrapper: body };
      }
      if (body && typeof body === 'object' && Array.isArray(body.projects)) {
        return { list: body.projects, key: 'projects', wrapper: body };
      }
      return null;
    };

    const extracted = extractList();
    if (!extracted) {
      return originalJson(body);
    }

    const scoped = filterItemsForUser(extracted.list, req.user);
    const { search: q, status: st, category: cat, lead: ld, page: p, limit: l } = req.listOptions;

    const filtered = scoped.filter((item) => {
      if (st && String(item?.status || '').toLowerCase() !== st) return false;
      if (cat && String(item?.category || '').toLowerCase() !== cat) return false;
      if (ld) {
        const owner = String(item?.lead || item?.assignee || '').toLowerCase();
        if (!owner.includes(ld)) return false;
      }
      if (q) {
        const hay = `${item?.name || ''} ${item?.title || ''} ${item?.category || ''} ${item?.lead || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / l));
    const safePage = Math.min(p, totalPages);
    const start = (safePage - 1) * l;
    const paginated = filtered.slice(start, start + l);

    if (!extracted.wrapper) {
      return originalJson({
        data: paginated,
        meta: { page: safePage, limit: l, total, totalPages },
      });
    }

    return originalJson({
      ...extracted.wrapper,
      [extracted.key]: paginated,
      meta: { page: safePage, limit: l, total, totalPages },
    });
  };

  return next();
}

function attachActorMetadata(req, res, next) {
  if (req.user) {
    const actor = {
      userId: req.user.id,
      userEmail: req.user.email,
      createdBy: req.user.id,
    };
    req.actor = actor;
    if (res && res.locals) {
      res.locals.actor = actor;
    }
  }
  return next();
}

function validateProjectId(req, _res, next) {
  const id = String(req.params?.id || '').trim();
  if (!id || id.length > 120) {
    const err = new Error('Invalid project id.');
    err.status = 400;
    return next(err);
  }
  return next();
}

router.get('/', requireAuth, normalizeProjectQuery, listProjects);
router.get('/:id', requireAuth, validateProjectId, getProject);
router.post('/', requireAuth, requireAdmin, attachActorMetadata, createCheck, saveProject);
router.patch('/:id', requireAuth, requireAdmin, validateProjectId, patchCheck, saveProject);
router.put('/:id', requireAuth, requireAdmin, validateProjectId, patchCheck, saveProject);
router.delete('/:id', requireAuth, requireAdmin, validateProjectId, deleteProject);

export default router;
