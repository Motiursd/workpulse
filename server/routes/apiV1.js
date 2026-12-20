import { Router } from 'express';
import taskRoutes from './taskRoutes.js';
import taskDependencyRoutes from './taskDependencyRoutes.js';
import subtaskRoutes from './subtaskRoutes.js';
import milestoneRoutes from './milestoneRoutes.js';
import sprintRoutes from './sprintRoutes.js';
import backlogRoutes from './backlogRoutes.js';
import recurringTaskRoutes from './recurringTaskRoutes.js';
import projectTemplateRoutes from './projectTemplateRoutes.js';

const router = Router();

router.use('/tasks', taskRoutes);
router.use('/tasks/:taskId/subtasks', subtaskRoutes);
router.use('/projects/:projectId/dependencies', taskDependencyRoutes);
router.use('/projects/:projectId/milestones', milestoneRoutes);
router.use('/projects/:projectId/sprints', sprintRoutes);
router.use('/projects/:projectId/backlog', backlogRoutes);
router.use('/projects/:projectId/recurring-tasks', recurringTaskRoutes);
router.use('/project-templates', projectTemplateRoutes);
router.use('/workspaces/:workspaceId/project-templates', projectTemplateRoutes);

export default router;
