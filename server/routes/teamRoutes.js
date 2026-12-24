import { Router } from 'express';

import {
  text,
  validate,
} from '../management.js';

import {
  listMembers,
  getMember,
  saveMember,
  deleteMember,
} from '../controllers/teamController.js';

import {
  requireAuth,
  requireAdmin,
} from '../middleware/rbac.js';

const router = Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ALLOWED_ROLES = [
  'admin',
  'member',
  'lead',
  'viewer',
  'dev',
  'developer',
  'qa',
];
const ALLOWED_STATUSES = [
  'Active',
  'Invited',
  'Inactive',
  'Online',
  'Offline',
  'On Leave',
];

function nonEmptyText(max) {
  return (value) =>
    typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}

function isValidEmail(v) {
  return (
    typeof v === 'string' &&
    v.trim().length <= 160 &&
    EMAIL_PATTERN.test(v.trim().toLowerCase())
  );
}

function isValidRole(v) {
  return (
    typeof v === 'string' &&
    ALLOWED_ROLES.includes(v.trim().toLowerCase())
  );
}

function isValidStatus(v) {
  return typeof v === 'string' && ALLOWED_STATUSES.includes(v.trim());
}

function isValidCapacity(v) {
  return Number.isInteger(v) && v >= 0 && v <= 100;
}

function isValidActiveTasks(v) {
  return Number.isInteger(v) && v >= 0 && v <= 10000;
}

const createMemberCheck = validate(
  {
    name: nonEmptyText(120),
    email: isValidEmail,
    role: isValidRole,
    department: nonEmptyText(100),
    title: text(120),
    status: isValidStatus,
    capacity: isValidCapacity,
    activeTasks: isValidActiveTasks,
  },
  ['name', 'email']
);

const patchMemberCheck = validate(
  {
    name: nonEmptyText(120),
    email: isValidEmail,
    role: isValidRole,
    department: nonEmptyText(100),
    title: text(120),
    status: isValidStatus,
    capacity: isValidCapacity,
    activeTasks: isValidActiveTasks,
  },
  []
);

function rejectUnknownFields(allowedKeys) {
  return (req, _res, next) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      const err = new Error('Request body must be a JSON object.');
      err.status = 400;
      return next(err);
    }

    const unknown = Object.keys(req.body).filter((k) => !allowedKeys.includes(k));
    if (unknown.length > 0) {
      const err = new Error(`Unsupported fields: ${unknown.join(', ')}`);
      err.status = 400;
      return next(err);
    }
    return next();
  };
}

function requireNonEmptyPatchBody(req, _res, next) {
  if (!req.body || typeof req.body !== 'object' || Object.keys(req.body).length === 0) {
    const err = new Error('Patch request body must not be empty.');
    err.status = 400;
    return next(err);
  }
  return next();
}

function normalizeTeamPayload(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    if (typeof req.body.name === 'string') req.body.name = req.body.name.trim();
    if (typeof req.body.email === 'string') req.body.email = req.body.email.trim().toLowerCase();
    if (typeof req.body.role === 'string') req.body.role = req.body.role.trim().toLowerCase();
    if (typeof req.body.department === 'string') req.body.department = req.body.department.trim();
    if (typeof req.body.title === 'string') req.body.title = req.body.title.trim();
    if (typeof req.body.status === 'string') req.body.status = req.body.status.trim();
  }
  return next();
}

function validateMemberId(req, _res, next) {
  const id = String(req.params?.id || '').trim();
  if (!id || id.length > 120) {
    const err = new Error('Invalid team member id.');
    err.status = 400;
    return next(err);
  }
  return next();
}

function normalizeTeamQuery(req, res, next) {
  const rawPage = Array.isArray(req.query?.page) ? req.query.page[0] : req.query?.page;
  const rawLimit = Array.isArray(req.query?.limit) ? req.query.limit[0] : req.query?.limit;

  const page = Math.max(1, Number.parseInt(rawPage ?? '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(rawLimit ?? '20', 10) || 20));
  const search = String(req.query?.search ?? '').trim().toLowerCase();
  const role = String(req.query?.role ?? '').trim().toLowerCase();
  const status = String(req.query?.status ?? '').trim().toLowerCase();

  req.listOptions = { page, limit, search, role, status };

  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 400 || !body || typeof body !== 'object') {
      return originalJson(body);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'pagination')) {
      return originalJson(body);
    }

    const extract = () => {
      if (Array.isArray(body)) return { list: body, key: 'data', wrapper: null };
      if (Array.isArray(body.data)) {
        return { list: body.data, key: 'data', wrapper: body };
      }
      if (Array.isArray(body.team)) {
        return { list: body.team, key: 'team', wrapper: body };
      }
      if (Array.isArray(body.members)) {
        return { list: body.members, key: 'members', wrapper: body };
      }
      return null;
    };

    const found = extract();
    if (!found) {
      return originalJson(body);
    }

    const { search: q, role: r, status: st, page: p, limit: l } = req.listOptions;
    const filtered = found.list.filter((item) => {
      if (r && String(item?.role || '').toLowerCase() !== r) return false;
      if (st && String(item?.status || '').toLowerCase() !== st) return false;
      if (q) {
        const hay = `${item?.name || ''} ${item?.email || ''} ${item?.role || ''} ${item?.department || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / l));
    const safePage = Math.min(p, totalPages);
    const start = (safePage - 1) * l;
    const paginated = filtered.slice(start, start + l);

    if (!found.wrapper) {
      return originalJson({
        data: paginated,
        meta: { page: safePage, limit: l, total, totalPages },
      });
    }

    return originalJson({
      ...found.wrapper,
      [found.key]: paginated,
      meta: { page: safePage, limit: l, total, totalPages },
    });
  };

  return next();
}

const ALLOWED_BODY_KEYS = [
  'name',
  'email',
  'role',
  'department',
  'title',
  'status',
  'capacity',
  'activeTasks',
];

router.get('/', requireAuth, normalizeTeamQuery, listMembers);
router.get('/:id', requireAuth, validateMemberId, getMember);
router.post(
  '/',
  requireAuth,
  requireAdmin,
  rejectUnknownFields(ALLOWED_BODY_KEYS),
  normalizeTeamPayload,
  createMemberCheck,
  saveMember
);
router.patch(
  '/:id',
  requireAuth,
  requireAdmin,
  validateMemberId,
  requireNonEmptyPatchBody,
  rejectUnknownFields(ALLOWED_BODY_KEYS),
  normalizeTeamPayload,
  patchMemberCheck,
  saveMember
);
router.delete('/:id', requireAuth, requireAdmin, validateMemberId, deleteMember);

export default router;
