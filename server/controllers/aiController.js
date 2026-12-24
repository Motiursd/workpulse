import { ok, fail, text, validate } from '../management.js';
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

export const validateAssist = validate(
  { prompt: text(2000), context: text(120), mode: text(40) },
  ['prompt']
);

export function createAssist(options = {}) {
  return async (req, res) => {
    try {
      const { prompt, context, mode, tasks, project } = req.body || {};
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
      const payload = {
        ...restResult,
        reply: restResult?.reply ?? '',
        fallback: Boolean(restResult?.fallback),
      };

      return ok(
        res,
        payload.fallback ? 'Fallback response' : 'AI response',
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
