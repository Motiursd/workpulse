import { Router } from 'express';

import {
  date,
  text,
  validate,
} from '../management.js';

import {
  listTasks,
  getTask,
  saveTask,
  deleteTask,
} from '../controllers/taskController.js';

import {
  requireAuth,
  requireAdmin,
  filterItemsForUser,
} from '../middleware/rbac.js';

const router = Router();

const check = validate(
  {
    title: text(180),

    projectId: (v) =>
      text(100)(v) && v.length > 0,

    project: (v) =>
      text(150)(v) && v.length > 0,

    description: text(2000),
    assignee: text(120),
    dueDate: date,

    priority: (v) =>
      [
        'Low',
        'Medium',
        'High',
      ].includes(v),

    status: (v) =>
      [
        'Todo',
        'In Progress',
        'Completed',
      ].includes(v),
  },
  ['title']
);

function attachTaskActorMetadata(req, _res, next) {
  if (req.user && req.body && typeof req.body === 'object') {
    if (!req.body.userId) req.body.userId = req.user.id;
    if (!req.body.userEmail) req.body.userEmail = req.user.email;
    if (!req.body.createdBy) req.body.createdBy = req.user.id;
  }
  return next();
}

<<<<<<< HEAD
function scopeTasksResponse(req, res, next) {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (Array.isArray(body)) {
      return originalJson(filterItemsForUser(body, req.user));
    }
    if (body && typeof body === 'object' && Array.isArray(body.data)) {
      return originalJson({
        ...body,
        data: filterItemsForUser(body.data, req.user),
      });
    }
    if (body && typeof body === 'object' && Array.isArray(body.tasks)) {
      return originalJson({
        ...body,
        tasks: filterItemsForUser(body.tasks, req.user),
      });
    }
    return originalJson(body);
  };
  return next();
}
=======
router.get('/', listTasks);
router.get('/:id', getTask);
>>>>>>> f1f1d60983b3edbab74341d4b351084a96f5daa3

router.get('/', requireAuth, scopeTasksResponse, listTasks);

router.post('/', requireAuth, requireAdmin, attachTaskActorMetadata, check, saveTask);

router.patch('/:id', requireAuth, requireAdmin, check, saveTask);

router.delete('/:id', requireAuth, requireAdmin, deleteTask);

export default router;
