import { ok, text, validate } from '../management.js';
import { getAssistance } from '../services/aiAssist.js';

const ALLOWED_MODES = new Set(['general', 'summarize_tasks', 'project_brief']);

export const validateAssist = validate(
  { prompt: text(2000), context: text(120), mode: text(40) },
  ['prompt']
);

export function createAssist(options) {
  return async (req, res) => {
    const { prompt, context, mode, tasks, project } = req.body || {};
    const normalizedMode = ALLOWED_MODES.has(String(mode || '').trim())
      ? String(mode).trim()
      : 'general';

    const result = await getAssistance(
      {
        prompt,
        context: context || 'WorkPulse',
        mode: normalizedMode,
        tasks: Array.isArray(tasks) ? tasks : undefined,
        project: project && typeof project === 'object' ? project : undefined,
      },
      options
    );

    return ok(
      res,
      result.fallback ? 'Fallback response' : 'AI response',
      result
    );
  };
}
