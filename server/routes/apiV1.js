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
import workflowBuilderRoutes from './workflowBuilderRoutes.js';
import workflowStatusReminderRoutes from './workflowStatusReminderRoutes.js';
import workflowApprovalTriggerRoutes from './workflowApprovalTriggerRoutes.js';
import analyticsBurndownRoutes from './analyticsBurndownRoutes.js';
import analyticsVelocityRoutes from './analyticsVelocityRoutes.js';
import analyticsCostRoutes from './analyticsCostRoutes.js';
import analyticsUtilizationRoutes from './analyticsUtilizationRoutes.js';
import analyticsTimesheetRoutes from './analyticsTimesheetRoutes.js';
import analyticsBillableRoutes from './analyticsBillableRoutes.js';
import analyticsReportRoutes from './analyticsReportRoutes.js';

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

router.use('/workflows', workflowBuilderRoutes);
router.use('/workflows', workflowStatusReminderRoutes);
router.use('/workflows', workflowApprovalTriggerRoutes);

router.use('/analytics', analyticsBurndownRoutes);
router.use('/analytics', analyticsVelocityRoutes);
router.use('/analytics', analyticsCostRoutes);
router.use('/analytics', analyticsUtilizationRoutes);
router.use('/analytics', analyticsTimesheetRoutes);
router.use('/analytics', analyticsBillableRoutes);
router.use('/analytics', analyticsReportRoutes);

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
router.use('/projects/:projectId/workflows', workflowBuilderRoutes);
router.use('/projects/:projectId/workflows', workflowStatusReminderRoutes);
router.use('/projects/:projectId/workflows', workflowApprovalTriggerRoutes);
router.use('/projects/:projectId/analytics', analyticsBurndownRoutes);
router.use('/projects/:projectId/analytics', analyticsVelocityRoutes);
router.use('/projects/:projectId/analytics', analyticsCostRoutes);
router.use('/projects/:projectId/analytics', analyticsUtilizationRoutes);
router.use('/projects/:projectId/analytics', analyticsTimesheetRoutes);
router.use('/projects/:projectId/analytics', analyticsBillableRoutes);
router.use('/projects/:projectId/analytics', analyticsReportRoutes);

export default router;
