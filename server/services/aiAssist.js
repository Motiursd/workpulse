function fallback(reason) {
  return {
    reply: 'AI is unavailable. Try listing the goal, next task, owner and deadline.',
    fallback: true,
    reason
  };
}

export async function getAssistance(
  { prompt, context },
  { env = process.env, fetchImpl = fetch } = {}
) {
  const key = env.AI_API_KEY?.trim();
  const model = env.AI_MODEL?.trim();
  const endpoint = env.AI_API_URL?.trim();

  if (env.AI_ENABLED !== 'true' || !key || key === 'your_ai_api_key' ||
      !model || !endpoint || !URL.canParse(endpoint)) {
    return fallback('not_configured');
  }

  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password ||
      url.search || url.hash) {
    return fallback('not_configured');
  }

  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'user', content: 'Context: ' + context + '\n' + prompt }
        ]
      }),
      signal: AbortSignal.timeout(8000),
      redirect: 'error'
    });

    if (!response.ok) return fallback('unavailable');

    const result = await response.json();
    const reply = result?.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim() ||
        reply.length > 12_000 || reply.includes(key)) {
      return fallback('unavailable');
    }

    return { reply: reply.trim(), fallback: false };
  } catch {
    return fallback('unavailable');
  }
}