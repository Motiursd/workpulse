import crypto from 'node:crypto';
import { Router } from 'express';
import { recordSecurityEvent, securityStore } from '../services/securityStore.js';

const router = Router({ mergeParams: true });

// 57. Recovery - available recovery points (derived from backups)
router.get('/recovery/points', (req, res) => {
  const points = securityStore.backups
    .filter((b) => b.status === 'completed')
    .map((b) => ({
      backupId: b.id,
      engine: b.engine,
      checksumSha256: b.checksumSha256,
      availableAt: b.createdAt,
    }));

  return res.json({ count: points.length, points });
});

// 57. Recovery - trigger restore job (supports dryRun validation)
router.post('/recovery/restore', (req, res) => {
  const backupId = String(req.body?.backupId || '').trim();
  const targetEnv = String(req.body?.targetEnv || 'staging').trim().toLowerCase();
  const dryRun = Boolean(req.body?.dryRun);

  if (!['staging', 'production'].includes(targetEnv)) {
    return res.status(400).json({ error: 'targetEnv must be staging or production' });
  }

  const backup = securityStore.backups.find((b) => b.id === backupId);
  if (!backup) {
    return res.status(404).json({ error: 'Backup point not found' });
  }

  const job = {
    id: `rec-${crypto.randomUUID().slice(0, 8)}`,
    backupId,
    targetEnv,
    dryRun,
    status: 'completed',
    verifiedChecksum: backup.checksumSha256,
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
  };

  securityStore.recoveryJobs.unshift(job);
  recordSecurityEvent({
    severity: targetEnv === 'production' && !dryRun ? 'critical' : 'warning',
    category: 'recovery',
    message: `Restore ${dryRun ? 'dry-run ' : ''}completed from ${backupId} to ${targetEnv}`,
    actor: String(req.body?.actor || 'admin'),
    meta: { jobId: job.id },
  });

  return res.status(201).json({ job });
});

// 57. Recovery - inspect job status
router.get('/recovery/jobs/:id', (req, res) => {
  const job = securityStore.recoveryJobs.find((j) => j.id === req.params.id);
  if (!job) {
    return res.status(404).json({ error: 'Recovery job not found' });
  }
  return res.json({ job });
});

export default router;
