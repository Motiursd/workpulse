import crypto from 'node:crypto';
import { Router } from 'express';
import { recordSecurityEvent, securityStore, sha256 } from '../services/securityStore.js';

const router = Router({ mergeParams: true });

// 56. Backups - list
router.get('/backups', (req, res) => {
  return res.json({ count: securityStore.backups.length, backups: securityStore.backups });
});

// 56. Backups - schedule read/update
router.get('/backups/schedule', (req, res) => {
  return res.json({ schedule: securityStore.backupSchedule });
});

router.put('/backups/schedule', (req, res) => {
  const cron = req.body?.cron ? String(req.body.cron).trim() : securityStore.backupSchedule.cron;
  const retentionDays =
    req.body?.retentionDays !== undefined ? Number(req.body.retentionDays) : securityStore.backupSchedule.retentionDays;
  const enabled = req.body?.enabled !== undefined ? Boolean(req.body.enabled) : securityStore.backupSchedule.enabled;

  if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
    return res.status(400).json({ error: 'retentionDays must be between 1 and 3650' });
  }

  securityStore.backupSchedule = {
    ...securityStore.backupSchedule,
    cron,
    retentionDays,
    enabled,
    updatedAt: new Date().toISOString(),
  };

  recordSecurityEvent({
    severity: 'info',
    category: 'backup',
    message: 'Updated automated backup schedule',
    actor: String(req.body?.actor || 'admin'),
    meta: securityStore.backupSchedule,
  });

  return res.json({ schedule: securityStore.backupSchedule });
});

// 56. Backups - trigger snapshot
router.post('/backups/run', (req, res) => {
  const id = `bk-${crypto.randomUUID().slice(0, 8)}`;
  const engine = String(req.body?.engine || 'postgresql').trim();
  const backup = {
    id,
    status: 'completed',
    engine,
    sizeMb: Number((120 + Math.random() * 80).toFixed(1)),
    checksumSha256: sha256(`${id}-${Date.now()}`),
    createdAt: new Date().toISOString(),
  };

  securityStore.backups.unshift(backup);
  recordSecurityEvent({
    severity: 'info',
    category: 'backup',
    message: `Completed backup ${id}`,
    actor: String(req.body?.actor || 'scheduler'),
    meta: { engine, checksumSha256: backup.checksumSha256 },
  });

  return res.status(201).json({ backup });
});

export default router;
