import { Router } from 'express';
import {
  generateBase32Secret,
  generateRecoveryCodes,
  recordSecurityEvent,
  securityStore,
  sha256,
  timingSafeEqualStr,
} from '../services/securityStore.js';
import { getUserId, normalizeRole, requireAuth } from '../../middleware/rbac.js';

const router = Router({ mergeParams: true });

function resolveTargetUserId(req, res) {
  const actorId = getUserId(req.user);
  if (!actorId) {
    res.status(401).json({ error: 'Authentication required' });
    return null;
  }

  const requested = String(
    req.body?.userId || req.query?.userId || req.headers['x-user-id'] || actorId
  ).trim();

  const role = normalizeRole(req.workspaceRole || req.user?.role);
  const isPrivileged = role === 'admin' || role === 'owner';

  if (requested && requested !== actorId && !isPrivileged) {
    res.status(403).json({ error: 'Cannot manage 2FA for another user' });
    return null;
  }

  return requested || actorId;
}

router.use(requireAuth);

// 51. 2FA - initiate setup
router.post('/2fa/setup', (req, res) => {
  const userId = resolveTargetUserId(req, res);
  if (!userId) return;

  const actorId = getUserId(req.user);
  const secret = generateBase32Secret();
  const current = securityStore.twoFactor.get(userId) || { enabled: false };

  securityStore.twoFactor.set(userId, {
    ...current,
    userId,
    pendingSecret: secret,
    updatedAt: new Date().toISOString(),
  });

  recordSecurityEvent({
    severity: 'info',
    category: '2fa',
    message: '2FA setup initiated',
    actor: actorId,
    targetUserId: userId,
  });

  return res.status(201).json({
    userId,
    secret,
    otpauthUrl: `otpauth://totp/WorkPulse:${encodeURIComponent(userId)}?secret=${secret}&issuer=WorkPulse`,
  });
});

// 51. 2FA - verify code & enable
router.post('/2fa/verify', (req, res) => {
  const userId = resolveTargetUserId(req, res);
  if (!userId) return;

  const actorId = getUserId(req.user);
  const code = String(req.body?.code || '').trim();
  const record = securityStore.twoFactor.get(userId);

  if (!record || (!record.pendingSecret && !record.enabled)) {
    return res.status(400).json({ error: '2FA setup not initiated' });
  }

  // Recovery code check first
  const codeHash = sha256(code.toUpperCase());
  const recoveryHashes = Array.isArray(record.recoveryHashes) ? record.recoveryHashes : [];
  const recoveryIndex = recoveryHashes.findIndex((h) => timingSafeEqualStr(h, codeHash));

  if (recoveryIndex !== -1) {
    recoveryHashes.splice(recoveryIndex, 1);
    record.recoveryHashes = recoveryHashes;
    recordSecurityEvent({
      severity: 'warning',
      category: '2fa',
      message: '2FA recovery code consumed',
      actor: actorId,
      targetUserId: userId,
    });
    return res.json({
      verified: true,
      method: 'recovery_code',
      remainingRecoveryCodes: recoveryHashes.length,
    });
  }

  // Standard 6-digit TOTP token format check (hook real otplib/speakeasy verify here in prod)
  if (!/^\d{6}$/.test(code)) {
    recordSecurityEvent({
      severity: 'warning',
      category: '2fa',
      message: 'Invalid 2FA verification code attempt',
      actor: actorId,
      targetUserId: userId,
    });
    return res
      .status(400)
      .json({ error: 'Code must be a 6-digit token or valid recovery code' });
  }

  const recoveryCodes =
    record.enabled && recoveryHashes.length ? null : generateRecoveryCodes(8);
  const updated = {
    userId,
    enabled: true,
    secret: record.pendingSecret || record.secret,
    pendingSecret: null,
    recoveryHashes: recoveryCodes ? recoveryCodes.map(sha256) : recoveryHashes,
    verifiedAt: new Date().toISOString(),
  };
  securityStore.twoFactor.set(userId, updated);

  recordSecurityEvent({
    severity: 'info',
    category: '2fa',
    message: '2FA enabled and verified',
    actor: actorId,
    targetUserId: userId,
  });

  return res.json({
    verified: true,
    enabled: true,
    recoveryCodes, // shown once on initial enable
  });
});

// 51. 2FA - regenerate recovery codes
router.post('/2fa/recovery/regenerate', (req, res) => {
  const userId = resolveTargetUserId(req, res);
  if (!userId) return;

  const actorId = getUserId(req.user);
  const record = securityStore.twoFactor.get(userId);
  if (!record?.enabled) {
    return res.status(400).json({ error: '2FA is not enabled for this user' });
  }

  const recoveryCodes = generateRecoveryCodes(8);
  record.recoveryHashes = recoveryCodes.map(sha256);
  record.updatedAt = new Date().toISOString();

  recordSecurityEvent({
    severity: 'warning',
    category: '2fa',
    message: '2FA recovery codes regenerated',
    actor: actorId,
    targetUserId: userId,
  });

  return res.json({ userId, recoveryCodes });
});

// 51. 2FA - disable
router.post('/2fa/disable', (req, res) => {
  const userId = resolveTargetUserId(req, res);
  if (!userId) return;

  const actorId = getUserId(req.user);
  const record = securityStore.twoFactor.get(userId);
  if (!record?.enabled) {
    return res.status(404).json({ error: 'Active 2FA configuration not found' });
  }

  securityStore.twoFactor.set(userId, {
    userId,
    enabled: false,
    secret: null,
    pendingSecret: null,
    recoveryHashes: [],
    disabledAt: new Date().toISOString(),
  });

  recordSecurityEvent({
    severity: 'warning',
    category: '2fa',
    message: '2FA disabled',
    actor: actorId,
    targetUserId: userId,
  });

  return res.json({ userId, enabled: false });
});

export default router;
