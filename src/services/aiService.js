import apiClient, { ApiConnectionError } from './apiClient.js';

export const PROMPT_TEMPLATES = [
  {
    id: 'breakdown',
    label: 'Break Down Tasks',
    mode: 'summarize_tasks',
    prompt: 'Break down this feature into clear actionable frontend and backend subtasks.',
  },
  {
    id: 'summary',
    label: 'Sprint Status Summary',
    mode: 'summarize_tasks',
    prompt: 'Summarize completed tasks, current blockers, and next priorities for the team.',
  },
  {
    id: 'risks',
    label: 'Identify Risks & Edge Cases',
    mode: 'summarize_tasks',
    prompt: 'List key edge cases, validation checks, and potential failure points to handle.',
  },
];

function buildFallbackResponse(promptText, contextLabel = 'WorkPulse') {
  const cleanPrompt = String(promptText || '').trim();
  const lower = cleanPrompt.toLowerCase();

  if (lower.includes('brief') || lower.includes('project')) {
    return [
      `## Project Brief — ${contextLabel}`,
      '### 1. Project Objective',
      `- ${cleanPrompt}`,
      '### 2. Scope & Deliverables',
      '- Define core requirements, roles, and acceptance criteria',
      '- Implement frontend and backend features with proper validation',
      '### 3. Risks & Next Steps',
      '- Verify edge cases, API integration, and assign task owners',
    ].join('\n');
  }

  return [
    `## Structured Guidance — ${contextLabel}`,
    `- **Focus:** ${cleanPrompt}`,
    '1. Clarify inputs, validation rules, and expected states.',
    '2. Implement the core flow with loading, empty, and error handling.',
    '3. Verify behavior across light/dark themes and mobile/desktop screens.',
    '',
    '(Offline suggestion: the WorkPulse backend could not be reached.)',
  ].join('\n');
}

export async function generateAIAssistance({
  prompt,
  contextTitle = 'WorkPulse',
  mode,
  tasks,
  project,
}) {
  const cleanPrompt = String(prompt || '').trim();
  if (!cleanPrompt) throw new Error('Please enter a prompt or select a template.');

  try {
    const raw = await apiClient.post('/ai/assist', {
      prompt: cleanPrompt,
      context: contextTitle,
      ...(mode ? { mode } : {}),
      ...(Array.isArray(tasks) ? { tasks } : {}),
      ...(project && typeof project === 'object' ? { project } : {}),
    });

    const data = raw?.data && typeof raw.data === 'object' && 'reply' in raw.data
      ? raw.data
      : raw;

    if (
      typeof data?.reply !== 'string' ||
      !data.reply.trim() ||
      typeof data?.fallback !== 'boolean'
    ) {
      throw new Error('The WorkPulse API returned an invalid AI response.');
    }

    return {
      text: data.reply.trim(),
      source: data.fallback ? 'fallback' : 'backend',
    };
  } catch (error) {
    if (!(error instanceof ApiConnectionError)) throw error;
    return {
      text: buildFallbackResponse(cleanPrompt, contextTitle),
      source: 'fallback',
    };
  }
}