import { Router } from 'express';
import {
  listMembers,
  getMember,
  saveMember,
  deleteMember,
  inviteMember,
  acceptInvite,
} from '../controllers/teamController.js';
import {
  requireAuth,
  requireWorkspaceMember,
  requireRole,
} from '../middleware/rbac.js';

const router = Router();

// Invited users may not be workspace members yet when accepting a token
router.post('/invites/accept', requireAuth, acceptInvite);

router.use(requireAuth, requireWorkspaceMember);

router.get('/', listMembers);
router.get('/:id', getMember);
router.post('/invite', requireRole('admin', 'owner'), inviteMember);
router.post('/', requireRole('admin', 'owner'), saveMember);
router.put('/:id', requireRole('admin', 'owner'), saveMember);
router.patch('/:id', requireRole('admin', 'owner'), saveMember);
router.delete('/:id', requireRole('admin', 'owner'), deleteMember);

export default router;
