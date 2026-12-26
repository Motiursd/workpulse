
function fallback(reason, details = {}) {
  const baseReply =
    details.structuredReply ||
    '## WorkPulse AI Response\n- **Goal:** Clarify objective and scope\n- **Next Task:** Assign owner and deadline';
  return {
    reply: `${baseReply}\n- **Status:** AI is unavailable (${reason}).`,
    fallback: true,
    reason,
    mode: details.mode || 'general',
  };
}

function resolveMode(mode, prompt = '') {
  const normalizedMode = String(mode || '').trim().toLowerCase();
  if (
    normalizedMode === 'summarize_tasks' ||
    normalizedMode === 'project_brief' ||
    normalizedMode === 'task_suggestions' ||
    normalizedMode === 'risk_analysis'
  ) {
    return normalizedMode;
  }

  const text = String(prompt || '').toLowerCase();
  if (
    text.includes('project brief') ||
    text.includes('brief') ||
    text.includes('scope') ||
    text.includes('milestone')
  ) {
    return 'project_brief';
  }

  if (
    text.includes('risk') ||
    text.includes('edge case') ||
    text.includes('blocker')
  ) {
    return 'risk_analysis';
  }

  if (
    text.includes('break down') ||
    text.includes('subtask') ||
    text.includes('suggest tasks') ||
    text.includes('task suggestions')
  ) {
    return 'task_suggestions';
  }

  if (
    text.includes('summarize') ||
    text.includes('summary') ||
    text.includes('sprint')
  ) {
    return 'summarize_tasks';
  }

  return normalizedMode || 'general';
}

function buildSystemInstruction(mode) {
  if (mode === 'summarize_tasks') {
    return [
      'You are WorkPulse AI Assistant.',
      'Summarize or break down tasks, sprint status, or risks/edge cases clearly and concisely.',
      'Use markdown headings or bullet points for: Overview, Key Breakdown / Status, Risks & Blockers, and Next Action Items.',
      'Be accurate to the given input and do not invent tasks or owners.',
    ].join(' ');
  }

  if (mode === 'project_brief') {
    return [
      'You are WorkPulse AI Assistant.',
      'Generate a structured project brief from the user input.',
      'Include clear sections: Project Objective, Scope & Deliverables, Key Milestones, Risks & Dependencies, and Next Steps.',
      'Keep it actionable, concise, and well-formatted in markdown.',
    ].join(' ');
  }

  if (mode === 'task_suggestions') {
    return [
      'You are WorkPulse AI Assistant.',
      'Propose concrete, prioritized engineering and QA subtasks based on the goal and existing tasks.',
      'Group items clearly (Frontend, Backend, QA/Ops) and avoid inventing unrelated requirements.',
    ].join(' ');
  }

  if (mode === 'risk_analysis') {
    return [
      'You are WorkPulse AI Assistant.',
      'Identify delivery, security, data, and dependency risks with practical mitigations and severity levels.',
    ].join(' ');
  }

  return [
    'You are WorkPulse AI Assistant.',
    'Help summarize tasks, organize action items, and generate structured project briefs clearly and concisely.',
  ].join(' ');
}

function sanitizeProjectForPrompt(project) {
  if (!project || typeof project !== 'object') return null;
  return {
    id: project.id ?? null,
    name: String(project.name || project.title || '').slice(0, 180),
    status: String(project.status || '').slice(0, 60),
    description: String(project.description || '').slice(0, 800),
  };
}

function buildUserPrompt({ prompt, context, mode, tasks, project }) {
  const parts = [`Context: ${context || 'WorkPulse'}`];

  if (mode) {
    parts.push(`Mode: ${mode}`);
  }

  const safeProject = sanitizeProjectForPrompt(project);
  if (safeProject && (safeProject.name || safeProject.description || safeProject.id)) {
    parts.push(`Project Details: ${JSON.stringify(safeProject)}`);
  }

  if (Array.isArray(tasks) && tasks.length > 0) {
    const formattedTasks = tasks
      .slice(0, 50)
      .map((t, idx) => {
        if (typeof t === 'string') return `${idx + 1}. ${t.slice(0, 240)}`;
        const title = String(t?.title || t?.name || 'Untitled Task').slice(0, 160);
        const status = t?.status ? ` [${String(t.status).slice(0, 40)}]` : '';
        const assignee = t?.assignee ? ` — Owner: ${String(t.assignee).slice(0, 80)}` : '';
        const due = t?.dueDate ? ` — Due: ${String(t.dueDate).slice(0, 40)}` : '';
        return `${idx + 1}. ${title}${status}${assignee}${due}`;
      })
      .join('\n');
    parts.push(`Tasks:\n${formattedTasks}`);
  }

  parts.push(`Request:\n${prompt}`);
  return parts.join('\n\n');
}

function buildStructuredFallbackReply({ prompt, mode, tasks, project }) {
  const cleanPrompt = String(prompt || '').trim() || 'Workspace assistance request';
  const lower = cleanPrompt.toLowerCase();
  const effectiveMode = resolveMode(mode, cleanPrompt);

  if (effectiveMode === 'project_brief') {
    const projectName =
      (typeof project === 'object' && (project?.name || project?.title)) ||
      'Structured Project Brief';
    return [
      `## ${projectName}`,
      '### 1. Project Objective',
      `- ${cleanPrompt}`,
      '### 2. Scope & Deliverables',
      '- Define core user flows, role permissions, and acceptance criteria',
      '- Implement frontend UI & backend API endpoints with validation and error handling',
      '- Add automated/manual test coverage and deployment verification',
      '### 3. Risks & Next Steps',
      '- Verify environment variables, auth/CORS rules, and edge cases',
      '- Assign task owners, set target deadlines, and kick off milestone 1',
    ].join('\n');
  }

  if (effectiveMode === 'risk_analysis' || lower.includes('risk') || lower.includes('edge case')) {
    return [
      '## Key Risks & Edge Cases',
      `- **Scope:** ${cleanPrompt}`,
      '### Edge Cases & Validation',
      '- Empty, whitespace-only, or overly long inputs and missing required fields',
      '- Unauthorized access, expired tokens, or invalid/malformed payloads',
      '### Failure Points & Mitigation',
      '- Network timeouts, 4xx/5xx API errors, or unexpected non-JSON responses',
      '- Ensure clear user feedback, safe fallbacks, and proper logging',
    ].join('\n');
  }

  if (effectiveMode === 'task_suggestions' || lower.includes('break down') || lower.includes('subtask')) {
    return [
      '## Actionable Task Breakdown',
      `- **Target:** ${cleanPrompt}`,
      '### Frontend Tasks',
      '- Build/update UI components, form/input states, and loading/error/empty views',
      '- Wire API service calls and verify responsive layout across screens',
      '### Backend & QA Tasks',
      '- Validate request payload, auth/permissions, and structured response format',
      '- Test edge cases, error responses, and end-to-end integration',
    ].join('\n');
  }

  if (effectiveMode === 'summarize_tasks' || (Array.isArray(tasks) && tasks.length > 0)) {
    const lines = ['## Sprint & Task Summary'];
    if (Array.isArray(tasks) && tasks.length > 0) {
      lines.push(`- **Total Items Reviewed:** ${tasks.length}`);
      tasks.slice(0, 10).forEach((t, i) => {
        const label =
          typeof t === 'string'
            ? t
            : `${t?.title || t?.name || 'Task'}${t?.status ? ` (${t.status})` : ''}${
                t?.assignee ? ` — ${t.assignee}` : ''
              }`;
        lines.push(`  - ${i + 1}. ${label}`);
      });
    } else {
      lines.push('- **Completed / In Progress:** Core workflows active; review open sprint items');
      lines.push('- **Blockers & Risks:** Check pending dependencies, API/env configs, and open bugs');
    }
    lines.push('### Next Priorities');
    lines.push(`- ${cleanPrompt}`);
    lines.push('- Confirm owners, resolve top blockers first, and update task statuses');
    return lines.join('\n');
  }

  return [
    '## WorkPulse AI Summary',
    `- **Goal:** ${cleanPrompt}`,
    '- **Next Task:** Break the goal into concrete steps, assign an owner, and set a deadline',
  ].join('\n');
}

export async function getAssistance(
  { prompt, context, mode, tasks, project },
  { env = process.env, fetchImpl = fetch } = {}
) {
  const key = env.AI_API_KEY?.trim();
  const model = env.AI_MODEL?.trim();
  const endpoint = env.AI_API_URL?.trim();
  const effectiveMode = resolveMode(mode, prompt);

  const structuredReply = buildStructuredFallbackReply({
    prompt,
    mode: effectiveMode,
    tasks,
    project,
  });

  if (
    env.AI_ENABLED !== 'true' ||
    !key ||
    key === 'your_ai_api_key' ||
    !model ||
    !endpoint ||
    !URL.canParse(endpoint)
  ) {
    return fallback('not_configured', { structuredReply, mode: effectiveMode });
  }

  const url = new URL(endpoint);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    return fallback('not_configured', { structuredReply, mode: effectiveMode });
  }

  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: buildSystemInstruction(effectiveMode) },
          {
            role: 'user',
            content: buildUserPrompt({
              prompt,
              context,
              mode: effectiveMode,
              tasks,
              project,
            }),
          },
        ],
      }),
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });

    if (!response.ok) {
      return fallback('unavailable', { structuredReply, mode: effectiveMode });
    }

    const result = await response.json();
    const reply = result?.choices?.[0]?.message?.content;
    if (
      typeof reply !== 'string' ||
      !reply.trim() ||
      reply.length > 12_000 ||
      reply.includes(key)
    ) {
      return fallback('unavailable', { structuredReply, mode: effectiveMode });
    }

    return { reply: reply.trim(), fallback: false, mode: effectiveMode };
  } catch {
    return fallback('unavailable', { structuredReply, mode: effectiveMode });
  }
}