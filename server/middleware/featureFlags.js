export function createFeatureFlagGuard(flagKey, getFlagState) {
  return async (req, res, next) => {
    try {
      const userId = req.user?.id;
      const enabled = await getFlagState(flagKey, userId);
      if (!enabled) {
        return res.status(403).json({
          success: false,
          message: `Feature '${flagKey}' is not enabled for this user`,
        });
      }
      return next();
    } catch (err) {
      console.error('Feature flag check failed:', err);
      return res.status(500).json({ message: 'Failed to evaluate feature flag' });
    }
  };
}
