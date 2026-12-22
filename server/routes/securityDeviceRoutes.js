import crypto from 'node:crypto';
import { Router } from 'express';
import { recordSecurityEvent, securityStore } from '../services/securityStore.js';

const router = Router({ mergeParams: true });

securityStore.devices.set('dev-initial', {
  id: 'dev-initial',
  userId: 'user-1',
  name: 'Primary Laptop',
  platform: 'Windows / Chrome',
  trusted: true,
  lastIp: '127.0.0.1',
  lastSeenAt: '2026-12-22T06:30:00.000Z',
});

// 53. Devices - list devices
router.get('/devices', (req, res) => {
  const userId = req.query.userId ? String(req.query.userId) : null;
  const devices = [...securityStore.devices.values()].filter((d) => (!userId ? true : d.userId === userId));
  return res.json({ count: devices.length, devices });
});

// 53. Devices - trust/untrust device
router.post('/devices/:id/trust', (req, res) => {
  const device = securityStore.devices.get(req.params.id);
  if (!device) {
    return res.status(404).json({ error: 'Device not found' });
  }

  device.trusted = req.body?.trusted !== undefined ? Boolean(req.body.trusted) : true;
  device.lastSeenAt = new Date().toISOString();

  recordSecurityEvent({
    severity: 'info',
    category: 'device',
    message: `Device ${device.id} trusted=${device.trusted}`,
    actor: device.userId,
  });

  return res.json({ device });
});

// 53. Devices - remove device
router.delete('/devices/:id', (req, res) => {
  const existed = securityStore.devices.delete(req.params.id);
  if (!existed) {
    return res.status(404).json({ error: 'Device not found' });
  }
  return res.json({ deleted: true, deviceId: req.params.id });
});

// 53. Login History - list & record attempts
router.get('/login-history', (req, res) => {
  const userId = req.query.userId ? String(req.query.userId) : null;
  const items = userId
    ? securityStore.loginHistory.filter((h) => h.userId === userId)
    : securityStore.loginHistory;
  return res.json({ count: items.length, history: items });
});

router.post('/login-history', (req, res) => {
  const userId = String(req.body?.userId || 'user-1').trim();
  const status = req.body?.status === 'failed' ? 'failed' : 'success';
  const ip = String(req.body?.ip || req.ip || '0.0.0.0').trim();
  const deviceName = String(req.body?.deviceName || 'Unknown Device').trim();
  const location = String(req.body?.location || 'Unknown').trim();

  const deviceId = String(req.body?.deviceId || `dev-${crypto.randomUUID().slice(0, 6)}`);
  const existingDevice = securityStore.devices.get(deviceId);
  const isNewDevice = !existingDevice;

  securityStore.devices.set(deviceId, {
    id: deviceId,
    userId,
    name: existingDevice?.name || deviceName,
    platform: existingDevice?.platform || String(req.body?.platform || 'Web'),
    trusted: existingDevice?.trusted ?? false,
    lastIp: ip,
    lastSeenAt: new Date().toISOString(),
  });

  const entry = {
    id: `lh-${crypto.randomUUID().slice(0, 8)}`,
    userId,
    deviceId,
    deviceName,
    ip,
    location,
    status,
    isNewDevice,
    createdAt: new Date().toISOString(),
  };

  securityStore.loginHistory.unshift(entry);
  return res.status(201).json({ entry });
});

export default router;
