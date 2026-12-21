import { Router } from 'express';
import teamChatRoutes from './teamChatRoutes.js';
import directMessageRoutes from './directMessageRoutes.js';
import groupConversationRoutes from './groupConversationRoutes.js';
import mentionRoutes from './mentionRoutes.js';
import activityFeedRoutes from './activityFeedRoutes.js';
import collaborativeDocRoutes from './collaborativeDocRoutes.js';
import fileShareRoutes from './fileShareRoutes.js';
import meetingScheduleRoutes from './meetingScheduleRoutes.js';
import workloadRoutes from './workloadRoutes.js';
import capacityRoutes from './capacityRoutes.js';
import skillAssignmentRoutes from './skillAssignmentRoutes.js';
import availabilityRoutes from './availabilityRoutes.js';
import performanceComparisonRoutes from './performanceComparisonRoutes.js';
import customRolesRoutes from './customRolesRoutes.js';
import aiPlanTaskRoutes from './aiPlanTaskRoutes.js';
import aiRiskSummaryRoutes from './aiRiskSummaryRoutes.js';
import aiMeetingWorkloadRoutes from './aiMeetingWorkloadRoutes.js';
import aiProductivityReportRoutes from './aiProductivityReportRoutes.js';

const router = Router({ mergeParams: true });

router.use('/chat', teamChatRoutes);
router.use('/direct-messages', directMessageRoutes);
router.use('/conversations', groupConversationRoutes);
router.use('/mentions', mentionRoutes);
router.use('/activity', activityFeedRoutes);
router.use('/docs', collaborativeDocRoutes);
router.use('/files', fileShareRoutes);
router.use('/meetings', meetingScheduleRoutes);

router.use('/workload', workloadRoutes);
router.use('/capacity', capacityRoutes);
router.use('/skills', skillAssignmentRoutes);
router.use('/availability', availabilityRoutes);
router.use('/performance', performanceComparisonRoutes);
router.use('/roles', customRolesRoutes);

router.use('/ai', aiPlanTaskRoutes);
router.use('/ai', aiRiskSummaryRoutes);
router.use('/ai', aiMeetingWorkloadRoutes);
router.use('/ai', aiProductivityReportRoutes);

router.use('/projects/:projectId/chat', teamChatRoutes);
router.use('/projects/:projectId/docs', collaborativeDocRoutes);
router.use('/projects/:projectId/files', fileShareRoutes);
router.use('/projects/:projectId/meetings', meetingScheduleRoutes);
router.use('/projects/:projectId/workload', workloadRoutes);
router.use('/projects/:projectId/capacity', capacityRoutes);
router.use('/projects/:projectId/skills', skillAssignmentRoutes);
router.use('/projects/:projectId/ai', aiPlanTaskRoutes);
router.use('/projects/:projectId/ai', aiRiskSummaryRoutes);
router.use('/projects/:projectId/ai', aiMeetingWorkloadRoutes);
router.use('/projects/:projectId/ai', aiProductivityReportRoutes);

export default router;
