import { jest } from '@jest/globals';
import {
  buildSafeFallback,
  invokeAIEndpoint,
} from '../src/services/aiEndpointService.js';

describe('aiEndpointService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    delete globalThis.__WORKPULSE_ENV__;
    jest.restoreAllMocks();
  });

  test('returns validation error payload when prompt is missing', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = await invokeAIEndpoint({ prompt: '', context: 'Sprint 1' });

    expect(res.success).toBe(false);
    expect(res.statusCode).toBe(400);
  });

  test('returns safe fallback response when API key is not configured', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    const res = await invokeAIEndpoint({
      prompt: 'Break down dashboard tasks',
      context: 'WorkPulse',
    });

    expect(res.success).toBe(true);
    expect(res.fallback).toBe(true);
    expect(typeof res.reply).toBe('string');
  });

  test('returns live endpoint reply when API key is set and fetch succeeds', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    globalThis.__WORKPULSE_ENV__ = {
      VITE_AI_API_KEY: 'test-key-123',
      VITE_AI_ENDPOINT_URL: 'https://example.test/api/ai',
    };

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ reply: 'Generated sprint checklist' }),
    });

    const result = await invokeAIEndpoint({
      prompt: 'Create sprint checklist',
      context: 'WorkPulse',
    });

    expect(result.success).toBe(true);
    expect(result.fallback).toBe(false);
    expect(result.reply).toBe('Generated sprint checklist');
  });

  test('falls back safely when endpoint returns non-OK status or throws error', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    globalThis.__WORKPULSE_ENV__ = {
      VITE_AI_API_KEY: 'test-key-123',
      VITE_AI_ENDPOINT_URL: 'https://example.test/api/ai',
    };

    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({}),
    });

    const httpFallback = await invokeAIEndpoint({
      prompt: 'Check status',
      context: 'WorkPulse',
    });
    expect(httpFallback.success).toBe(true);
    expect(httpFallback.fallback).toBe(true);
    expect(httpFallback.reason).toBe('http_503');

    global.fetch = jest.fn().mockRejectedValueOnce(new Error('Network down'));
    const netFallback = await invokeAIEndpoint({
      prompt: 'Check network',
      context: 'WorkPulse',
    });
    expect(netFallback.success).toBe(true);
    expect(netFallback.fallback).toBe(true);
    expect(netFallback.reason).toBe('network_or_endpoint_error');
  });

  test('buildSafeFallback formats context and prompt cleanly', () => {
    const fb = buildSafeFallback({
      prompt: 'Check edge cases',
      context: 'Auth Module',
      reason: 'network_error',
    });

    expect(fb.success).toBe(true);
    expect(fb.fallback).toBe(true);
    expect(fb.reply).toContain('Auth Module');
  });
});