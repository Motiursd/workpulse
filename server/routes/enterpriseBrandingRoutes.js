import { Router } from 'express';

const router = Router({ mergeParams: true });

const brandingByWorkspace = new Map([
  [
    1,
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

// 46. Custom Workspace Branding - read config
router.get('/branding', (req, res) => {
  const workspaceId = Number(req.query.workspaceId || req.params.projectId || 1);
  if (!Number.isInteger(workspaceId) || workspaceId <= 0) {
    return res.status(400).json({ error: 'Valid workspaceId is required' });
  }

  const branding = brandingByWorkspace.get(workspaceId) || {
    workspaceId,
    brandName: 'WorkPulse',
    logoUrl: '/assets/logo.svg',
    primaryColor: '#0f172a',
    accentColor: '#2563eb',
    theme: 'light',
    tagline: 'Collaborative execution at team scale',
  };

  return res.json({ branding });
});

// 46. Custom Workspace Branding - update config
router.put('/branding', (req, res) => {
  const workspaceId = Number(req.body.workspaceId || req.query.workspaceId || req.params.projectId || 1);
  if (!Number.isInteger(workspaceId) || workspaceId <= 0) {
    return res.status(400).json({ error: 'Valid workspaceId is required' });
  }

  const current = brandingByWorkspace.get(workspaceId) || {
    workspaceId,
    brandName: 'WorkPulse',
    logoUrl: '/assets/logo.svg',
    primaryColor: '#0f172a',
    accentColor: '#2563eb',
    theme: 'light',
    tagline: 'Collaborative execution at team scale',
  };

  const brandName = req.body.brandName !== undefined ? String(req.body.brandName).trim() : current.brandName;
  const primaryColor = req.body.primaryColor ?? current.primaryColor;
  const accentColor = req.body.accentColor ?? current.accentColor;
  const theme = req.body.theme ?? current.theme;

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
    workspaceId,
    brandName,
    logoUrl: req.body.logoUrl !== undefined ? String(req.body.logoUrl).trim() : current.logoUrl,
    primaryColor,
    accentColor,
    theme,
    tagline: req.body.tagline !== undefined ? String(req.body.tagline).trim() : current.tagline,
  };

  brandingByWorkspace.set(workspaceId, updated);
  return res.json({ branding: updated });
});

export default router;
