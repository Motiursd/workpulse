import { jest } from '@jest/globals';
import {
  createServiceLogger,
  handleServiceError,
  validatePayload,
} from '../src/services/serverSupport.js';

describe('serverSupport utilities', () => {
  test('validates required fields and catches missing or blank values', () => {
    const invalid = validatePayload({ prompt: '   ' }, ['prompt', 'context']);
    expect(invalid.valid).toBe(false);
    expect(invalid.errors).toHaveLength(2);

    const valid = validatePayload({ prompt: 'Plan sprint', context: 'WorkPulse' }, [
      'prompt',
      'context',
    ]);
    expect(valid.valid).toBe(true);
    expect(valid.errors).toEqual([]);
  });

  test('normalizes errors consistently with statusCode and message', () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const err = Object.assign(new Error('Invalid input'), { statusCode: 422 });

    const result = handleServiceError(err);
    expect(result.success).toBe(false);
    expect(result.statusCode).toBe(422);
    expect(result.message).toBe('Invalid input');

    const fallbackResult = handleServiceError(null, 'Default failure');
    expect(fallbackResult.statusCode).toBe(500);
    expect(fallbackResult.message).toBe('Default failure');

    errSpy.mockRestore();
  });

  test('creates logger that outputs formatted logs without throwing', () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const logger = createServiceLogger('TestScope');

    logger('info', 'Service started', { env: 'test' });
    logger('warn', 'Minor issue');

    expect(logSpy).toHaveBeenCalledTimes(2);
    logSpy.mockRestore();
  });
});