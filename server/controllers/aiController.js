import { ok, text, validate } from '../management.js';
import { getAssistance } from '../services/aiAssist.js';

export const validateAssist = validate(
  { prompt: text(2000), context: text(120) },
  ['prompt']
);

export function createAssist(options) {
  return async (req, res) => {
    const { prompt, context } = req.body;
    const result = await getAssistance(
      { prompt, context: context || 'WorkPulse' },
      options
    );
    return ok(res, result.fallback ? 'Fallback response' : 'AI response', result);
  };
}