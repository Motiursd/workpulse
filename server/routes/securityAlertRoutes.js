import crypto from 'node:crypto';
import { Router } from 'express';
import { recordSecurityEvent, securityStore } from '../services/securityStore.js';

const router = Router({ mergeParams: true });

// 54. Alerts - list
router.get('/alerts', (req, res) => {
  const unresolvedOnly = req.query.unresolved === 'true';
  const alerts = unresolvedOnly
    ? securityStore.alerts.filter((a) => !a.acknowledgedAt)
    : securityStore.alerts;
  return res.json({ count: alerts.length, alerts });
});

// 54. Alerts - evaluate login attempt & generate risk alert
router.post('/alerts/evaluate', (req, res) => {
  const userId = String(req.body?.userId || 'user-1').trim();
  const ip = String(req.body?.ip || '').trim();
  const country = String(req.body?.country || 'BD').trim();
  const failedAttempts = Number(req.body?.failedAttempts || 0);
  const isNewDevice = Boolean(req.body?.isNewDevice);

  let riskScore = 0;
  const reasons = [];

  if (isNewDevice) {
    riskScore += 35;
    reasons.push('unrecognized_device');
  }
  if (failedAttempts >= 3) {
    riskScore += 40;
    reasons.push('multiple_failed_attempts');
  }
  if (ip && !ip.startsWith('127.') && !ip.startsWith('192.168.')) {
    riskScore += 15;
    reasons.push('external_ip');
  }
  if (country && !['BD', 'LOCAL'].includes(country.toUpperCase())) {
    riskScore += 25;
    reasons.push('geo_mismatch');
  }

  const level = riskScore >= 60 ? 'high' : riskScore >= 30 ? 'medium' : 'low';
  let alert = null;

  if (riskScore >= 30) {
    alert = {
      id: `al-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      ip,
      country,
      riskScore,
      level,
      reasons,
      acknowledgedAt: null,
      createdAt: new Date().toISOString(),
    };
    securityStore.alerts.unshift(alert);

    recordSecurityEvent({
      severity: level === 'high' ? 'critical' : 'warning',
      category: 'auth_alert',
      message: `Suspicious login alert (${level}, score=${riskScore})`,
      actor: userId,
      meta: { reasons, ip },
    });
  }

  return res.status(alert ? 201 : 200).json({ riskScore, level, reasons, alert });
});

// 54. Alerts - acknowledge
router.post('/alerts/:id/acknowledge', (req, res) => {
  const alert = securityStore.alerts.find((a) => a.id === req.params.id);
  if (!alert) {
    return res.status(404).json({ error: 'Alert not found' });
  }

  alert.acknowledgedAt = new Date().toISOString();
  alert.acknowledgedBy = String(req.body?.actor || 'security-admin');
  return res.json({ alert });
});

export default router;
