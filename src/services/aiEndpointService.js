import { createServiceLogger, handleServiceError, validatePayload } from './serverSupport.js';

const logger = createServiceLogger('AI-01');

const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 8;
const requestTimestamps = [];

function checkRateLimit(now = Date.now()) {
  while (requestTimestamps.length > 0 && now - requestTimestamps[0] > RATE_LIMIT_WINDOW_MS) {
    requestTimestamps.shift();
  }

  if (requestTimestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    const retryAfterSec = Math.ceil((RATE_LIMIT_WINDOW_MS - (now - requestTimestamps[0])) / 1000);
    return {
      allowed: false,
      retryAfterSec: Math.max(retryAfterSec, 1),
    };
  }

  requestTimestamps.push(now);
  return { allowed: true, retryAfterSec: 0 };
}

function readEnvConfig() {
  if (
    typeof globalThis !== 'undefined' &&
    globalThis.__WORKPULSE_ENV__ &&
    typeof globalThis.__WORKPULSE_ENV__ === 'object'
  ) {
    return globalThis.__WORKPULSE_ENV__;
  }
  if (typeof process !== 'undefined' && process.env && typeof process.env === 'object') {
    return process.env;
  }
  return {};
}

export function getAIConfig() {
  let env = { ...readEnvConfig() };

  try {
    const viteEnv = new Function(
      'return typeof import.meta !== "undefined" ? import.meta.env : null'
    )();
    if (viteEnv && typeof viteEnv === 'object') {
      env = { ...env, ...viteEnv };
    }
  } catch {
    // Non-module / Jest test runtime fallback
  }

  const apiKey = String(env.VITE_AI_API_KEY || '').trim();
  const endpointUrl =
    String(env.VITE_AI_ENDPOINT_URL || '/api/ai/assist').trim() || '/api/ai/assist';

  return {
    hasApiKey: Boolean(apiKey),
    apiKey,
    endpointUrl,
  };
}

export function buildSafeFallback({ prompt, context = 'WorkPulse', reason = 'fallback' }) {
  const safePrompt = String(prompt || '').trim();
  const safeContext = String(context || 'WorkPulse').trim() || 'WorkPulse';

  return {
    success: true,
    fallback: true,
    reason,
    context: safeContext,
    reply: [
      `Safe Fallback Response (${safeContext})`,
      `Topic: ${safePrompt}`,
      '- Break work into small testable increments.',
      '- Validate inputs and guard edge cases early.',
      '- Keep UI states clear across loading, empty, and error views.',
    ].join('\n'),
  };
}

export async function invokeAIEndpoint({ prompt, context = 'WorkPulse' }) {
  const validation = validatePayload({ prompt }, ['prompt']);
  if (!validation.valid) {
    return handleServiceError(
      Object.assign(new Error('Prompt is required for AI endpoint'), {
        statusCode: 400,
        details: validation.errors,
      })
    );
  }

  const rateCheck = checkRateLimit();
  if (!rateCheck.allowed) {
    logger('warn', `Rate limit reached. Retry after ${rateCheck.retryAfterSec}s`);
    return {
      ...buildSafeFallback({ prompt, context, reason: 'rate_limited' }),
      rateLimited: true,
      retryAfterSec: rateCheck.retryAfterSec,
    };
  }

  const config = getAIConfig();
  if (!config.hasApiKey) {
    logger('info', 'No VITE_AI_API_KEY found in .env; returning safe fallback response');
    return buildSafeFallback({ prompt, context, reason: 'missing_api_key' });
  }

  try {
    const response = await fetch(config.endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({ prompt: prompt.trim(), context }),
    });

    if (!response || !response.ok) {
      const statusCode =
        response && response.status !== undefined ? response.status : 'unknown';
      logger('warn', `AI endpoint returned HTTP ${statusCode}; using fallback`);
      return buildSafeFallback({ prompt, context, reason: `http_${statusCode}` });
    }

    const data = await response.json();
    const replyText = data?.reply || data?.message || data?.result;

    if (!replyText) {
      return buildSafeFallback({ prompt, context, reason: 'empty_response' });
    }

    logger('info', 'AI endpoint responded successfully');
    return {
      success: true,
      fallback: false,
      context,
      reply: String(replyText),
    };
  } catch (err) {
    handleServiceError(err, 'AI endpoint request failed');
    return buildSafeFallback({ prompt, context, reason: 'network_or_endpoint_error' });
  }
}