import { Router } from 'express';
import teamChatRoutes from './teamChatRoutes.js';
import directMessageRoutes from './directMessageRoutes.js';
import groupConversationRoutes from './groupConversationRoutes.js';
import mentionRoutes from './mentionRoutes.js';
import activityFeedRoutes from './activityFeedRoutes.js';
import collaborativeDocRoutes from './collaborativeDocRoutes.js';
import fileShareRoutes from './fileShareRoutes.js';
import meetingScheduleRoutes from './meetingScheduleRoutes.js';

const router = Router({ mergeParams: true });

router.use('/chat', teamChatRoutes);
router.use('/direct-messages', directMessageRoutes);
router.use('/conversations', groupConversationRoutes);
router.use('/mentions', mentionRoutes);
router.use('/activity', activityFeedRoutes);
router.use('/docs', collaborativeDocRoutes);
router.use('/files', fileShareRoutes);
router.use('/meetings', meetingScheduleRoutes);

router.use('/projects/:projectId/chat', teamChatRoutes);
router.use('/projects/:projectId/docs', collaborativeDocRoutes);
router.use('/projects/:projectId/files', fileShareRoutes);
router.use('/projects/:projectId/meetings', meetingScheduleRoutes);

export default router;
