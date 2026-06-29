/**
 * Helo — /api/leads-capture
 *
 * Called by the widget when a visitor submits their contact info.
 * Stores the lead in KV and sends an email alert to the business owner.
 *
 * POST /api/leads-capture
 * Body: { clientId, name, email, firstQuestion? }
 *
 * Bindings required (wrangler.toml):
 *   - HELO_KV        → KV namespace
 *   - RESEND_API_KEY → env var
 *   - FROM_EMAIL     → env var (e.g. "team@heloo.online")
 */

// Escape untrusted values before embedding them in notification email HTML.
const esc = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

// Anti-spam per-IP rate limiter via Cloudflare's native `ratelimit` binding
// (no KV writes, safe on the free plan). Fail-open on absent binding / error.
async function overRateLimit(limiter, ip) {
  try {
    if (!limiter || !ip) return false;
    const { success } = await limiter.limit({ key: ip });
    return !success;
  } catch {
    return false;
  }
}

export async function onRequestPost({ request, env }) {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
  const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: cors });

  // Anti-spam: cap lead submissions per IP (edge binding, fail-open).
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (await overRateLimit(env.RL_LEAD, ip)) {
    return json({ error: 'Too many submissions — please try again later.' }, 429);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const { clientId, name, email, firstQuestion = '' } = body;

  if (!clientId || !name || !email) {
    return json({ error: 'clientId, name, and email are required' }, 400);
  }

  // Basic email format check
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'Invalid email address' }, 400);
  }

  // Demo mode — just acknowledge, no storage
  if (clientId === 'demo') {
    return json({ success: true, message: 'Demo lead logged (not stored)' });
  }

  if (!env.HELO_KV) return json({ error: 'KV not configured' }, 503);

  // Load config for email + business name
  const config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
  if (!config) return json({ error: `Unknown client: ${clientId}` }, 404);

  // Don't accept leads for clients whose service is not active.
  if (['suspended', 'cancelled', 'payment_failed'].includes(config.status)) {
    return json({ error: 'This chatbot is not currently active.' }, 403);
  }

  // Build lead record
  const lead = {
    name,
    email,
    firstQuestion,
    capturedAt: new Date().toISOString(),
    contactMethod: 'email',
  };

  // Append to leads list in KV
  const leadsKey = `client:${clientId}:leads`;
  const existing = await env.HELO_KV.get(leadsKey, 'json') ?? [];
  existing.push(lead);
  await env.HELO_KV.put(leadsKey, JSON.stringify(existing));

  // Update usage stats
  const monthKey = `client:${clientId}:usage:${new Date().toISOString().slice(0, 7)}`;
  const usage    = await env.HELO_KV.get(monthKey, 'json') ?? { messages: 0, leads: 0 };
  usage.leads    = (usage.leads ?? 0) + 1;
  await env.HELO_KV.put(monthKey, JSON.stringify(usage));

  // Send email alert to business owner via Resend
  // Must be awaited — Cloudflare terminates the Worker on return, killing fire-and-forget fetches
  if (env.RESEND_API_KEY && config.contactEmail) {
    const fromEmail = env.FROM_EMAIL || 'team@heloo.online';
    const emailBody = {
      from:    `Helo Lead Alerts <${fromEmail}>`,
      to:      [config.contactEmail],
      subject: `New lead from your chatbot: ${name}`,
      html: `
        <p>Hi there,</p>
        <p>You have a new lead from your Helo chatbot on <strong>${esc(config.businessName)}</strong>.</p>
        <table style="border-collapse:collapse;width:100%;max-width:480px">
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Name</td><td style="padding:8px">${esc(name)}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Email</td><td style="padding:8px"><a href="mailto:${encodeURIComponent(email)}">${esc(email)}</a></td></tr>
          ${firstQuestion ? `<tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Their question</td><td style="padding:8px">${esc(firstQuestion)}</td></tr>` : ''}
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Captured at</td><td style="padding:8px">${new Date().toLocaleString('en-FI', { timeZone: 'Europe/Helsinki' })} (Helsinki)</td></tr>
        </table>
        <p style="margin-top:20px">
          Reply directly to this email to reach them, or view all leads in your dashboard.
        </p>
        <p style="color:#888;font-size:12px;margin-top:32px">
          Powered by <a href="https://heloo.online" style="color:#888">Helo</a>
        </p>
      `,
    };

    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        },
        body: JSON.stringify(emailBody),
      });
      if (!r.ok) {
        const errText = await r.text().catch(() => '');
        console.error('[leads-capture] Resend error:', r.status, errText);
      } else {
        console.log(`[leads-capture] Lead email sent to ${config.contactEmail}`);
      }
    } catch (err) {
      console.error('[leads-capture] Resend fetch failed:', err.message);
    }
  }

  return json({ success: true });
}

// CORS preflight
export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
