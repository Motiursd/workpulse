import apiClient from './apiClient';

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
    '(Fallback mode active — ready to connect to live /api/ai endpoint once backend is available.)',
  ].join('\n');
}

export async function generateAIAssistance({ prompt, contextTitle = 'WorkPulse' }) {
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) {
    throw new Error('Please enter a prompt or select a template.');
  }

  try {
    if (apiClient && typeof apiClient.post === 'function') {
      const response = await apiClient.post('/ai/assist', {
        prompt: cleanPrompt,
        context: contextTitle,
      });
      const data = response?.data ?? response;
      const replyText = data?.reply || data?.message || data?.result;
      if (replyText) {
        return { text: String(replyText), source: 'backend' };
      }
    }
  } catch {
    // Graceful fallback when backend AI route is not yet wired or times out
  }

  await new Promise((resolve) => setTimeout(resolve, 450));
  return {
    text: buildFallbackResponse(cleanPrompt, contextTitle),
    source: 'fallback',
  };
}