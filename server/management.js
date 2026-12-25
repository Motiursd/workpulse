import { validatePayload } from '../src/services/serverSupport.js';

export function ok(res, message, data, status = 200) {
  return res.status(status).json({
    success: true,
    message,
    data,
  });
}

export function fail(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
    data: null,
  });
}

export const text = (max) => (value) =>
  typeof value === 'string' && value.length <= max;

export function date(value) {
  if (typeof value !== 'string') {
    return false;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

export function validate(rules, required) {
  return (req, res, next) => {
    const body = req.body;

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).length === 0
    ) {
      return fail(res, 400, 'Send a non-empty JSON object');
    }

    for (const key of Object.keys(body)) {
      if (!Object.hasOwn(rules, key)) {
        return fail(res, 400, 'Unknown field: ' + key);
      }

      if (typeof body[key] === 'string') {
        body[key] = body[key].trim();
      }

      if (!rules[key](body[key])) {
        return fail(res, 400, 'Invalid field: ' + key);
      }
    }

    const fields =
      req.method === 'PATCH'
        ? required.filter((key) => Object.hasOwn(body, key))
        : required;

    const result = validatePayload(body, fields);

    if (!result.valid) {
      return fail(res, 400, result.errors[0].message);
    }

    next();
  };
}

export function jsonError(err, req, res, next) {
  if (err?.type === 'entity.parse.failed') {
    return fail(res, 400, 'Invalid JSON');
  }

  next(err);
}
