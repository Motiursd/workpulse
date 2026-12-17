function fallback(reason, details = {}) {
  const baseReply =
    details.structuredReply ||
    'AI is unavailable. Try listing the goal, next task, owner and deadline.';
  return {
    reply: baseReply,
    fallback: true,
    reason,
  };
}

function buildSystemInstruction(mode) {
  if (mode === 'summarize_tasks') {
    return [
      'You are WorkPulse AI Assistant.',
      'Summarize the provided tasks clearly and concisely.',
      'Use markdown headings or bullet points for: Overview, In Progress / Completed, Blockers & Risks, and Next Action Items.',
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

  return [
    'You are WorkPulse AI Assistant.',
    'Help summarize tasks, organize action items, and generate structured project briefs clearly and concisely.',
  ].join(' ');
}

function buildUserPrompt({ prompt, context, mode, tasks, project }) {
  const parts = [`Context: ${context || 'WorkPulse'}`];

  if (mode) {
    parts.push(`Mode: ${mode}`);
  }

  if (project && typeof project === 'object') {
    parts.push(`Project Details: ${JSON.stringify(project)}`);
  }

  if (Array.isArray(tasks) && tasks.length > 0) {
    const formattedTasks = tasks
      .slice(0, 50)
      .map((t, idx) => {
        if (typeof t === 'string') return `${idx + 1}. ${t}`;
        const title = t?.title || t?.name || 'Untitled Task';
        const status = t?.status ? ` [${t.status}]` : '';
        const assignee = t?.assignee ? ` — Owner: ${t.assignee}` : '';
        const due = t?.dueDate ? ` — Due: ${t.dueDate}` : '';
        return `${idx + 1}. ${title}${status}${assignee}${due}`;
      })
      .join('\n');
    parts.push(`Tasks:\n${formattedTasks}`);
  }

  parts.push(`Request:\n${prompt}`);
  return parts.join('\n\n');
}

function buildStructuredFallbackReply({ prompt, mode, tasks, project }) {
  if (mode === 'project_brief') {
    const projectName =
      (typeof project === 'object' && (project?.name || project?.title)) ||
      'Project Brief Draft';
    return [
      `## ${projectName}`,
      '### 1. Objective & Summary',
      prompt,
      '### 2. Scope & Key Deliverables',
      '- Define core requirements, owners, and acceptance criteria',
      '- Build and verify primary workflows end-to-end',
      '### 3. Risks & Next Steps',
      '- Confirm timeline, dependencies, and immediate next task',
    ].join('\n');
  }

  if (mode === 'summarize_tasks' || (Array.isArray(tasks) && tasks.length > 0)) {
    const lines = ['## Task Summary'];
    if (Array.isArray(tasks) && tasks.length > 0) {
      lines.push(`- Total items reviewed: ${tasks.length}`);
      tasks.slice(0, 10).forEach((t, i) => {
        const label =
          typeof t === 'string'
            ? t
            : `${t?.title || t?.name || 'Task'}${t?.status ? ` (${t.status})` : ''}`;
        lines.push(`  - ${i + 1}. ${label}`);
      });
    }
    lines.push('### Focus & Next Steps', `- ${prompt}`);
    return lines.join('\n');
  }

  return 'AI is unavailable. Try listing the goal, next task, owner and deadline.';
}

export async function getAssistance(
  { prompt, context, mode, tasks, project },
  { env = process.env, fetchImpl = fetch } = {}
) {
  const key = env.AI_API_KEY?.trim();
  const model = env.AI_MODEL?.trim();
  const endpoint = env.AI_API_URL?.trim();
  const structuredReply = buildStructuredFallbackReply({
    prompt,
    mode,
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
    return fallback('not_configured', { structuredReply });
  }

  const url = new URL(endpoint);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    return fallback('not_configured', { structuredReply });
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
          { role: 'system', content: buildSystemInstruction(mode) },
          {
            role: 'user',
            content: buildUserPrompt({ prompt, context, mode, tasks, project }),
          },
        ],
      }),
      signal: AbortSignal.timeout(8000),
      redirect: 'error',
    });

    if (!response.ok) {
      return fallback('unavailable', { structuredReply });
    }

    const result = await response.json();
    const reply = result?.choices?.[0]?.message?.content;
    if (
      typeof reply !== 'string' ||
      !reply.trim() ||
      reply.length > 12_000 ||
      reply.includes(key)
    ) {
      return fallback('unavailable', { structuredReply });
    }

    return { reply: reply.trim(), fallback: false };
  } catch {
    return fallback('unavailable', { structuredReply });
  }
}
