export function text(maxLength = 255) {
  return (value) => {
    if (value === undefined || value === null) return true;
    if (typeof value === 'string') return value.length <= maxLength;
    if (value && typeof value.maxLength === 'number') {
      return value.maxLength <= maxLength;
    }
    return false;
  };
}

export function date(value) {
  if (value === undefined || value === null) return true;
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return !Number.isNaN(Date.parse(trimmed));
}

export function validate(schema = {}, requiredFields = []) {
  return (req, res, next) => {
    const body = req?.body && typeof req.body === 'object' ? req.body : {};

    for (const field of requiredFields) {
      const val = body[field];
      if (val === undefined || val === null || String(val).trim() === '') {
        return fail(res, 400, `${field} is required`);
      }
    }

    for (const [field, rule] of Object.entries(schema)) {
      if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
      const value = body[field];
      if (value === undefined) continue;

      if (typeof rule === 'function') {
        if (!rule(value)) {
          return fail(res, 400, `Invalid ${field}`);
        }
      } else if (rule && typeof rule.validate === 'function') {
        if (!rule.validate(value)) {
          return fail(res, 400, `Invalid ${field}`);
        }
      }
    }

    return next();
  };
}

export function ok(res, messageOrData = 'OK', dataOrStatus = undefined, statusArg = 200) {
  if (typeof messageOrData === 'string') {
    const status = typeof dataOrStatus === 'number' ? dataOrStatus : statusArg;
    const data = typeof dataOrStatus === 'object' && dataOrStatus !== null ? dataOrStatus : {};
    return res.status(status).json({
      ok: true,
      success: true,
      message: messageOrData,
      data,
    });
  }
  const status = typeof dataOrStatus === 'number' ? dataOrStatus : 200;
  return res.status(status).json({
    ok: true,
    success: true,
    data: messageOrData,
  });
}

export function fail(
  res,
  statusOrMessage = 400,
  messageOrCode = 'Request failed',
  code = 'BAD_REQUEST',
  details = null
) {
  if (typeof statusOrMessage === 'number') {
    const status = statusOrMessage;
    const message = typeof messageOrCode === 'string' ? messageOrCode : 'Request failed';
    return res.status(status).json({
      ok: false,
      success: false,
      data: null,
      message,
      error: {
        code,
        message,
        ...(details ? { details } : {}),
      },
    });
  }

  const message = typeof statusOrMessage === 'string' ? statusOrMessage : 'Request failed';
  return res.status(400).json({
    ok: false,
    success: false,
    data: null,
    message,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  });
}
