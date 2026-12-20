import { Router } from 'express';
import projectRoutes from './projectRoutes.js';
import taskRoutes from './taskRoutes.js';
import teamRoutes from './teamRoutes.js';

const router = Router();

router.use((_req, res, next) => {
  res.setHeader('X-API-Version', '1.0.0');
  return next();
});

router.use('/projects', projectRoutes);
router.use('/tasks', taskRoutes);
router.use('/team', teamRoutes);

export default router;
