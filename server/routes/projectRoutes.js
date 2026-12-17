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

const check = validate(
  {
    name: text(150),
    category: text(100),
    lead: text(120),
    description: text(2000),
    deadline: date,

    progress: (v) =>
      Number.isInteger(v) && v >= 0 && v <= 100,

    status: (v) =>
      [
        'Planning',
        'Active',
        'In Progress',
        'On Hold',
        'Completed',
      ].includes(v),
  },
  ['name']
);

function attachActorMetadata(req, _res, next) {
  if (req.user && req.body && typeof req.body === 'object') {
    if (!req.body.userId) req.body.userId = req.user.id;
    if (!req.body.userEmail) req.body.userEmail = req.user.email;
    if (!req.body.createdBy) req.body.createdBy = req.user.id;
  }
  return next();
}

<<<<<<< HEAD
function scopeProjectsResponse(req, res, next) {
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
    if (body && typeof body === 'object' && Array.isArray(body.projects)) {
      return originalJson({
        ...body,
        projects: filterItemsForUser(body.projects, req.user),
      });
    }
    return originalJson(body);
  };
  return next();
}
=======
router.get('/', listProjects);
router.get('/:id', getProject);
>>>>>>> f1f1d60983b3edbab74341d4b351084a96f5daa3

router.get('/', requireAuth, scopeProjectsResponse, listProjects);

router.post('/', requireAuth, requireAdmin, attachActorMetadata, check, saveProject);

router.patch('/:id', requireAuth, requireAdmin, check, saveProject);

router.delete('/:id', requireAuth, requireAdmin, deleteProject);

export default router;
