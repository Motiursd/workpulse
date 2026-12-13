import { Router } from 'express';

import {
  date,
  text,
  validate
} from '../management.js';

import {
  listTasks,
  getTask,
  saveTask,
  deleteTask
} from '../controllers/taskController.js';

const router = Router();

const check = validate({
  title: text(180),

  projectId: v =>
    text(100)(v) && v.length > 0,

  project: v =>
    text(150)(v) && v.length > 0,

  description: text(2000),
  assignee: text(120),
  dueDate: date,

  priority: v => [
    'Low',
    'Medium',
    'High'
  ].includes(v),

  status: v => [
    'Todo',
    'In Progress',
    'Completed'
  ].includes(v)

}, ['title']);

router.get('/', listTasks);
router.get('/:id', getTask);

router.post('/', check, saveTask);

router.patch('/:id', check, saveTask);

router.delete('/:id', deleteTask);

export default router;