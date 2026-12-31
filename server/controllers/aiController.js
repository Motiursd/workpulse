import { ok, fail, text, validate } from '../validation.js';
import { getAssistance } from '../services/aiAssist.js';
import { recordAuditLog } from '../middleware/securityGuards.js';

const ALLOWED_MODES = new Set([
  'general',
  'summarize_tasks',
  'project_brief',
  'task_suggestions',
  'risk_analysis',
]);

const MAX_TASKS_IN_CONTEXT = 50;
const DISALLOWED_CLIENT_CREDENTIAL_KEYS = [
  'apiKey',
  'api_key',
  'clientKey',
  'client_key',
  'providerKey',
  'provider_key',
  'credentials',
];

export const validateAssist = validate(
  { prompt: text(2000), context: text(120), mode: text(40) },
  ['prompt']
);

function validateAssistBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Invalid request body';
  }

  for (const key of DISALLOWED_CLIENT_CREDENTIAL_KEYS) {
    if (Object.prototype.hasOwnProperty.call(body, key) && body[key] !== undefined) {
      return 'Client credentials are not allowed';
    }
  }

  if (typeof body.prompt !== 'string' || body.prompt.trim().length === 0) {
    return 'Prompt is required';
  }
  if (body.prompt.length > 2000) {
    return 'Prompt exceeds maximum length';
  }

  if (body.context !== undefined && body.context !== null) {
    if (typeof body.context !== 'string' || body.context.length > 120) {
      return 'Invalid context';
    }
  }

  if (body.mode !== undefined && body.mode !== null) {
    if (typeof body.mode !== 'string' || body.mode.length > 40) {
      return 'Invalid mode';
    }
  }

  return null;
}

export function createAssist(options = {}) {
  return async (req, res) => {
    try {
      const body = req.body || {};
      const validationError = validateAssistBody(body);
      if (validationError) {
        return fail(res, 400, validationError);
      }

      const { prompt, context, mode, tasks, project } = body;
      const requestedMode = String(mode || '').trim();
      const normalizedMode = ALLOWED_MODES.has(requestedMode)
        ? requestedMode
        : 'general';

      const boundedTasks = Array.isArray(tasks)
        ? tasks.slice(0, MAX_TASKS_IN_CONTEXT)
        : undefined;

      const boundedProject =
        project && typeof project === 'object' && !Array.isArray(project)
          ? {
              id: project.id ?? null,
              name: String(project.name || '').slice(0, 180),
              status: String(project.status || '').slice(0, 60),
              description: String(project.description || '').slice(0, 1000),
            }
          : undefined;

      const result = await getAssistance(
        {
          prompt: String(prompt || '').trim(),
          context: String(context || 'WorkPulse').trim() || 'WorkPulse',
          mode: normalizedMode,
          tasks: boundedTasks,
          project: boundedProject,
          actor: req.user
            ? { id: req.user.id, email: req.user.email, role: req.user.role }
            : null,
        },
        options
      );

      if (typeof recordAuditLog === 'function' && req.user) {
        recordAuditLog({
          actorId: req.user.id,
          actorEmail: req.user.email,
          action: 'ai.assist',
          resourceType: 'ai',
          resourceId: boundedProject?.id ? String(boundedProject.id) : null,
          meta: { mode: normalizedMode, fallback: Boolean(result?.fallback) },
        });
      }

      const { mode: _ignoredMode, ...restResult } = result || {};
      const isFallback = Boolean(restResult?.fallback);
      const payload = {
        ...restResult,
        reply: restResult?.reply ?? '',
        fallback: isFallback,
        ...(isFallback && restResult?.reason ? { reason: restResult.reason } : {}),
      };

      return ok(
        res,
        isFallback ? 'Fallback response' : 'AI response',
        payload
      );
    } catch (err) {
      return fail(
        res,
        Number(err?.status) || 500,
        err?.message || 'Failed to generate AI assistance'
      );
    }
  };
}
