import crypto from 'crypto';

export function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export function requireApiScope(requiredScope, lookupKeyByHash) {
  return async (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ success: false, message: 'Missing API key' });
    }

    const record = await lookupKeyByHash(hashApiKey(token));
    if (!record) {
      return res.status(403).json({ success: false, message: 'Invalid API key' });
    }

    const scopes = Array.isArray(record.scopes) ? record.scopes : [];
    if (requiredScope && !scopes.includes(requiredScope)) {
      return res.status(403).json({ success: false, message: 'Insufficient API scope' });
    }

    req.apiKey = record;
    return next();
  };
}
