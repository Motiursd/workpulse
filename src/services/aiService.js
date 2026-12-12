import apiClient, { ApiConnectionError } from './apiClient.js';

export const PROMPT_TEMPLATES = [
  {
    id: 'breakdown',
    label: 'Break Down Tasks',
    prompt: 'Break down this feature into clear actionable frontend and backend subtasks.',
  },
  {
    id: 'summary',
    label: 'Sprint Status Summary',
    prompt: 'Summarize completed tasks, current blockers, and next priorities for the team.',
  },
  {
    id: 'risks',
    label: 'Identify Risks & Edge Cases',
    prompt: 'List key edge cases, validation checks, and potential failure points to handle.',
  },
];

function buildFallbackResponse(promptText, contextLabel = 'WorkPulse') {
  const cleanPrompt = String(promptText || '').trim();
  return [
    `Structured guidance for "${contextLabel}"`,
    '',
    `Focus Area: ${cleanPrompt}`,
    '1. Clarify inputs, validation rules, and expected states.',
    '2. Implement the core flow with loading, empty, and error handling.',
    '3. Verify behavior across light/dark themes and mobile/desktop screens.',
    '',
    '(Offline suggestion: the WorkPulse backend could not be reached.)',
  ].join('\n');
}

export async function generateAIAssistance({ prompt, contextTitle = 'WorkPulse' }) {
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) throw new Error('Please enter a prompt or select a template.');

  try {
    const data = await apiClient.post('/ai/assist', {
      prompt: cleanPrompt,
      context: contextTitle
    });
    if (typeof data?.reply !== 'string' || !data.reply.trim() ||
        typeof data.fallback !== 'boolean') {
      throw new Error('The WorkPulse API returned an invalid AI response.');
    }
    return { text: data.reply, source: data.fallback ? 'fallback' : 'backend' };
  } catch (error) {
    if (!(error instanceof ApiConnectionError)) throw error;
    return { text: buildFallbackResponse(cleanPrompt, contextTitle), source: 'fallback' };
  }
}
