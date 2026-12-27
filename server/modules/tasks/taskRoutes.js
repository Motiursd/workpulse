import { Router } from 'express';

import {
  date,
  text,
  validate,
} from '../../management.js';

import {
  listTasks,
  getTask,
  saveTask,
  deleteTask,
} from '../../controllers/taskController.js';

import {
  requireAuth,
  requireAdmin,
  requireWorkspaceMember,
  filterItemsForUser,
} from '../../middleware/rbac.js';

import taskCommentRoutes from './taskCommentRoutes.js';
import taskAttachmentRoutes from './taskAttachmentRoutes.js';

const router = Router();

const ALLOWED_PRIORITIES = ['Low', 'Medium', 'High'];
const ALLOWED_STATUSES = ['Todo', 'In Progress', 'Completed'];

const STATUS_CANONICAL = new Map([
  ['todo', 'Todo'],
  ['in progress', 'In Progress'],
  ['in_progress', 'In Progress'],
  ['completed', 'Completed'],
  ['done', 'Completed'],
]);

function normalizeStatusValue(v) {
  const key = String(v ?? '').trim().toLowerCase();
  return STATUS_CANONICAL.get(key) || null;
}

const isValidProgress = (v) =>
  v === undefined ||
  v === null ||
  (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 100);

const createCheck = validate(
  {
    title: text(180),
    projectId: (v) => text(100)(v) && v.length > 0,
    project: (v) => text(150)(v) && v.length > 0,
    description: text(2000),
    assignee: text(120),
    startDate: date,
    dueDate: date,
    progressPercent: isValidProgress,
    priority: (v) => ALLOWED_PRIORITIES.includes(v),
    status: (v) => Boolean(normalizeStatusValue(v)),
  },
  ['title']
);

const patchCheck = validate(
  {
    title: text(180),
    projectId: (v) => text(100)(v) && v.length > 0,
    project: (v) => text(150)(v) && v.length > 0,
    description: text(2000),
    assignee: text(120),
    startDate: date,
    dueDate: date,
    progressPercent: isValidProgress,
    priority: (v) => ALLOWED_PRIORITIES.includes(v),
    status: (v) => Boolean(normalizeStatusValue(v)),
  },
  []
);

function requireNonEmptyPatchBody(req, _res, next) {
  if (!req.body || typeof req.body !== 'object' || Object.keys(req.body).length === 0) {
    const err = new Error('Patch payload cannot be empty.');
    err.status = 400;
    return next(err);
  }
  return next();
}

function setRequestQuery(req, value) {
  Object.defineProperty(req, 'query', {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
}

function normalizeTaskQuery(req, res, next) {
  const page = Math.max(1, Number.parseInt(req.query?.page ?? '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query?.limit ?? '20', 10) || 20));
  const search = String(req.query?.search ?? '').trim().toLowerCase();
  const status = String(req.query?.status ?? '').trim().toLowerCase();
  const priority = String(req.query?.priority ?? '').trim().toLowerCase();
  const assignee = String(req.query?.assignee ?? '').trim().toLowerCase();
  const projectId = String(req.query?.projectId ?? '').trim();

  setRequestQuery(req, {
    ...req.query,
    page: String(page),
    limit: String(limit),
  });

  req.listOptions = { page, limit, search, status, priority, assignee, projectId };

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
      if (body && typeof body === 'object' && Array.isArray(body.tasks)) {
        return { list: body.tasks, key: 'tasks', wrapper: body };
      }
      return null;
    };

    const extracted = extractList();
    if (!extracted) {
      return originalJson(body);
    }

    const scoped = filterItemsForUser(extracted.list, req.user, req.workspaceRole);
    const {
      search: q,
      status: st,
      priority: pr,
      assignee: asg,
      projectId: pid,
      page: p,
      limit: l,
    } = req.listOptions;

    const filtered = scoped.filter((item) => {
      if (pid && String(item?.projectId || '') !== pid) return false;
      if (st && String(item?.status || '').toLowerCase() !== st) return false;
      if (pr && String(item?.priority || '').toLowerCase() !== pr) return false;
      if (asg && !String(item?.assignee || '').toLowerCase().includes(asg)) return false;
      if (q) {
        const hay = `${item?.title || ''} ${item?.project || ''} ${item?.projectName || ''} ${item?.assignee || ''}`.toLowerCase();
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

function attachTaskActorMetadata(req, _res, next) {
  if (req.user) {
    req.actor = {
      userId: req.user.id,
      userEmail: req.user.email,
      createdBy: req.user.id,
    };
  }
  return next();
}

function validateTaskId(req, _res, next) {
  const id = String(req.params?.id || '').trim();
  if (!id || id.length > 120) {
    const err = new Error('Invalid task id.');
    err.status = 400;
    return next(err);
  }
  return next();
}

function validateDateRange(req, _res, next) {
  const startRaw = req.body?.startDate ?? req.body?.start_date;
  const dueRaw = req.body?.dueDate ?? req.body?.due_date;
  if (startRaw && dueRaw) {
    const startMs = Date.parse(startRaw);
    const dueMs = Date.parse(dueRaw);
    if (!Number.isNaN(startMs) && !Number.isNaN(dueMs) && dueMs < startMs) {
      const err = new Error('dueDate cannot be earlier than startDate.');
      err.status = 400;
      return next(err);
    }
  }
  return next();
}

async function updateTaskStatus(req, res, next) {
  try {
    const canonical = normalizeStatusValue(req.body?.status);
    if (!canonical || !ALLOWED_STATUSES.includes(canonical)) {
      const err = new Error('Invalid task status.');
      err.status = 400;
      return next(err);
    }
    req.body = { ...(req.body || {}), status: canonical };
    return await saveTask(req, res, next);
  } catch (err) {
    return next(err);
  }
}

router.get('/', requireAuth, requireWorkspaceMember(), normalizeTaskQuery, listTasks);
router.get('/timeline', requireAuth, requireWorkspaceMember(), normalizeTaskQuery, listTasks);
router.get('/:id', requireAuth, requireWorkspaceMember(), validateTaskId, getTask);
router.use('/:id/comments', requireAuth, requireWorkspaceMember(), validateTaskId, taskCommentRoutes);
router.use('/:id/attachments', requireAuth, requireWorkspaceMember(), validateTaskId, taskAttachmentRoutes);
router.post(
  '/',
  requireAuth,
  requireWorkspaceMember({ minRole: 'admin' }),
  requireAdmin,
  validateDateRange,
  createCheck,
  attachTaskActorMetadata,
  saveTask
);
router.patch(
  '/:id',
  requireAuth,
  requireWorkspaceMember({ minRole: 'admin' }),
  requireAdmin,
  requireNonEmptyPatchBody,
  validateTaskId,
  validateDateRange,
  patchCheck,
  attachTaskActorMetadata,
  saveTask
);
router.patch(
  '/:id/dates',
  requireAuth,
  requireWorkspaceMember({ minRole: 'admin' }),
  requireAdmin,
  requireNonEmptyPatchBody,
  validateTaskId,
  validateDateRange,
  patchCheck,
  attachTaskActorMetadata,
  saveTask
);
router.patch(
  '/:id/status',
  requireAuth,
  requireWorkspaceMember(),
  validateTaskId,
  updateTaskStatus
);
router.delete(
  '/:id',
  requireAuth,
  requireWorkspaceMember({ minRole: 'admin' }),
  requireAdmin,
  validateTaskId,
  deleteTask
);

export default router;
