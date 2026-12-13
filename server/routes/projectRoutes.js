import { Router } from 'express';

import {
  date,
  text,
  validate
} from '../management.js';

import {
  listProjects,
  getProject,
  saveProject,
  deleteProject
} from '../controllers/projectController.js';

const router = Router();

const check = validate({
  name: text(150),
  category: text(100),
  lead: text(120),
  description: text(2000),
  deadline: date,

  progress: v =>
    Number.isInteger(v) && v >= 0 && v <= 100,

  status: v => [
    'Planning',
    'Active',
    'In Progress',
    'On Hold',
    'Completed'
  ].includes(v)

}, ['name']);

router.get('/', listProjects);
router.get('/:id', getProject);

router.post('/', check, saveProject);

router.patch('/:id', check, saveProject);

router.delete('/:id', deleteProject);

export default router;