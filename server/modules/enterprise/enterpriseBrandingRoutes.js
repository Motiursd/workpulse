import { Router } from 'express';
import {
  requireAuth,
  requireWorkspaceMember,
  requireWorkspacePermission,
} from '../../middleware/rbac.js';

const router = Router({ mergeParams: true });

const brandingByWorkspace = new Map([
  [
    '1',
    {
      workspaceId: 1,
      brandName: 'WorkPulse',
      logoUrl: '/assets/logo.svg',
      primaryColor: '#0f172a',
      accentColor: '#2563eb',
      theme: 'light',
      tagline: 'Collaborative execution at team scale',
    },
  ],
]);

function isValidHexColor(value) {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

function getDefaultBranding(workspaceId) {
  const numericId = Number(workspaceId);
  return {
    workspaceId: Number.isInteger(numericId) && numericId > 0 ? numericId : String(workspaceId),
    brandName: 'WorkPulse',
    logoUrl: '/assets/logo.svg',
    primaryColor: '#0f172a',
    accentColor: '#2563eb',
    theme: 'light',
    tagline: 'Collaborative execution at team scale',
  };
}

router.use(requireAuth, requireWorkspaceMember({ minRole: 'viewer' }));

// 46. Custom Workspace Branding - read config
router.get('/branding', requireWorkspacePermission('projects:read'), (req, res) => {
  const key = String(req.workspaceId);
  const branding = brandingByWorkspace.get(key) || getDefaultBranding(key);
  return res.json({ branding });
});

// 46. Custom Workspace Branding - update config
router.put('/branding', requireWorkspacePermission('settings:manage'), (req, res) => {
  const key = String(req.workspaceId);
  const body = req.body || {};
  const current = brandingByWorkspace.get(key) || getDefaultBranding(key);

  const brandName =
    body.brandName !== undefined ? String(body.brandName).trim() : current.brandName;
  const primaryColor = body.primaryColor ?? current.primaryColor;
  const accentColor = body.accentColor ?? current.accentColor;
  const theme = body.theme ?? current.theme;

  if (!brandName) {
    return res.status(400).json({ error: 'brandName is required' });
  }
  if (!isValidHexColor(primaryColor) || !isValidHexColor(accentColor)) {
    return res.status(400).json({ error: 'Colors must be valid #RRGGBB hex codes' });
  }
  if (!['light', 'dark', 'system'].includes(theme)) {
    return res.status(400).json({ error: 'theme must be light, dark, or system' });
  }

  const updated = {
    ...current,
    workspaceId: current.workspaceId,
    brandName,
    logoUrl: body.logoUrl !== undefined ? String(body.logoUrl).trim() : current.logoUrl,
    primaryColor,
    accentColor,
    theme,
    tagline: body.tagline !== undefined ? String(body.tagline).trim() : current.tagline,
  };

  brandingByWorkspace.set(key, updated);
  return res.json({ branding: updated });
});

export default router;
