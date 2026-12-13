import { Router } from 'express';
import { text, validate } from '../management.js';
import {
  listMembers,
  getMember,
  saveMember,
  deleteMember
} from '../controllers/teamController.js';

const router = Router();
const check = validate({
  name: text(120),
  email: value => text(150)(value) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
  role: value => text(120)(value) && value.length > 0,
  department: value => text(100)(value) && value.length > 0,
  status: value => ['Active', 'On Leave'].includes(value),
  activeTasks: value => Number.isSafeInteger(value) && value >= 0
}, ['name', 'email']);

router.get('/', listMembers);
router.get('/:id', getMember);
router.post('/', check, saveMember);
router.patch('/:id', check, saveMember);
router.delete('/:id', deleteMember);

export default router;
