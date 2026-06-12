/**
 * Cloudflare Pages Function: /api/chat
 * Securely proxies the cinematic chat UI to the Chatbase API.
 * The secret key lives ONLY here, as an environment variable — never in browser code.
 *
 * Setup (once, after deploying to Cloudflare Pages):
 *   Cloudflare dashboard → your Pages project → Settings → Environment variables:
 *     CHATBASE_API_KEY   = (create in Chatbase → Settings → API Keys)
 *     CHATBASE_AGENT_ID  = vb0YrYR4noOZ2nvlmU1Lh   (or any agent you want the card to use)
 */
export async function onRequestPost({ request, env }) {
  const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });

  if (!env.CHATBASE_API_KEY || !env.CHATBASE_AGENT_ID) {
    return json({ error: 'Chat backend not configured yet' }, 503);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const messages = Array.isArray(body?.messages) ? body.messages : null;
  if (!messages || !messages.length) return json({ error: 'No messages' }, 400);

  // Trim history and sanitize roles/content — never trust the client blindly
  const trimmed = messages.slice(-12).map(m => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 1200)
  }));

  try {
    const r = await fetch('https://www.chatbase.co/api/v1/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${env.CHATBASE_API_KEY}`
      },
      body: JSON.stringify({
        chatbotId: env.CHATBASE_AGENT_ID,
        messages: trimmed,
        stream: false,
        temperature: 0
      })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: data?.message || 'Upstream error' }, 502);
    return json({ text: data.text || data.message || '' });
  } catch {
    return json({ error: 'Chat service unreachable' }, 502);
  }
}
