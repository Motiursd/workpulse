import crypto from 'crypto';

export function signWebhookPayload(secret, rawBody) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

export async function dispatchWebhook(webhook, secret, event, payload) {
  const rawBody = JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    data: payload,
  });

  const signature = signWebhookPayload(secret, rawBody);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(webhook.target_url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-WorkPulse-Event': event,
        'X-WorkPulse-Signature': `sha256=${signature}`,
      },
      body: rawBody,
      signal: controller.signal,
    });
    return { ok: res.ok, status: res.status };
  } finally {
    clearTimeout(timeout);
  }
}
