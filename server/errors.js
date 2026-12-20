export class AppError extends Error {
  constructor(message, status = 500, code = 'INTERNAL_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function badRequest(message = 'Invalid request.', details = null) {
  return new AppError(message, 400, 'BAD_REQUEST', details);
}

export function unauthorized(message = 'Authentication required.') {
  return new AppError(message, 401, 'UNAUTHORIZED');
}

export function forbidden(message = 'Access denied.') {
  return new AppError(message, 403, 'FORBIDDEN');
}

export function notFound(message = 'Resource not found.') {
  return new AppError(message, 404, 'NOT_FOUND');
}
