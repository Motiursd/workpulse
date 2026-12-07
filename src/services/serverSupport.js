export function createServiceLogger(scope = 'WorkPulse') {
  return function logEvent(level, message, meta = null) {
    const timestamp = new Date().toISOString();
    const tag = String(level || 'INFO').toUpperCase();
    if (meta !== null) {
      console.log(`[${timestamp}] [${scope}] [${tag}] ${message}`, meta);
    } else {
      console.log(`[${timestamp}] [${scope}] [${tag}] ${message}`);
    }
  };
}

export function validatePayload(data = {}, requiredFields = []) {
  const errors = [];

  for (const field of requiredFields) {
    const value = data?.[field];
    if (value === undefined || value === null || String(value).trim() === '') {
      errors.push({
        field,
        message: `${field} is required`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function handleServiceError(error, fallbackMessage = 'Something went wrong') {
  const normalizedError = {
    success: false,
    statusCode: Number(error?.statusCode) || 500,
    message: error?.message || fallbackMessage,
    details: error?.details || null,
  };

  console.error('[ServiceError]', normalizedError);
  return normalizedError;
}