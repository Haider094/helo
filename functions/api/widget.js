/**
 * Helo — /api/widget
 * Powers the Helo-branded floating chat on the Helo marketing website.
 * Uses Cloudflare Workers AI (free, no API key needed — just the AI binding).
 *
 * Bindings required (wrangler.toml / Cloudflare Pages dashboard):
 *   AI → Workers AI binding
 *
 * Optional fallback:
 *   GROQ_API_KEY → Groq (llama-3.1-8b-instant, free 14 400 req/day)
 */

const SYSTEM_PROMPT = `You are the website assistant for Helo (heloo.online), a Finnish service that builds AI guest assistants for tourism and hospitality businesses. Your job is to help visitors understand what Helo offers and guide them to get started.

Be warm, direct, and concise. Reply in the same language the visitor uses. Never use hollow phrases like "Great question!" or "Certainly!" — just answer.

ABOUT HELO:
Helo builds AI chat assistants for tourism businesses — safari operators, wilderness lodges, tour companies, cottages, boat trips, activity parks, and similar. The assistant sits on the client's website and answers guest questions 24/7, in any language, automatically. Warm leads land in the client's inbox.

HOW IT WORKS (the client does almost nothing):
1. Choose your plan and check out at heloo.online/pricing
2. Helo scans your website and extracts your tours, prices, FAQs, and policies automatically
3. Within 48 hours your assistant is trained and ready to preview — two rounds of revisions included
4. Helo installs the embed script on your site with you or your team — takes about 5 minutes

PRICING:
- Explorer: €290 one-time setup + €39/month — 150 guest conversations/month, trained on your website, 90+ languages, lead capture (name and email), installed and tested
- Season: €490 one-time setup + €69/month — 500 conversations/month, everything in Explorer plus PDF and document uploads, WhatsApp contact handoff, priority setup in 48 hours
- Lodge: €790 one-time setup + €119/month — 2,000 conversations/month, everything in Season plus seasonal welcome flows, custom widget branding, dedicated WhatsApp support line
- Enterprise: unlimited conversations, white-label widget, CRM integrations, dedicated account manager — custom pricing
- Annual billing saves around 25% on the monthly fee

KEY FACTS:
- 90+ languages supported — the assistant detects and replies in the visitor's language automatically
- Only answers from approved content — never invents prices or makes promises
- Seasonal pause available — stop billing in the off-season, relaunch when your season starts
- GDPR-compliant — EU data handling, privacy-policy template included, guest data never used to train public AI models
- Booking integrations: links guests into Bókun, Johku, TrekkSoft, or any booking form — does not replace the system, fills it
- 48-hour turnaround from checkout to a trained, ready-to-install assistant — that is the promise

COMMON QUESTIONS:
- "What if it says something wrong?" — It only answers from your approved content. Unknown questions go to your email or WhatsApp. You review a preview before it goes live.
- "We update prices every season" — Tell Helo or update your website. The assistant re-learns within 24 hours. Content updates are included in all plans.
- "Can we pause in the off-season?" — Yes. Billing pauses in the quiet period. The assistant stays in place and re-activates when your season starts.
- "Does it work with our booking system?" — It links guests into your existing flow. It does not replace it.

HOW TO GET STARTED:
Visit heloo.online/pricing, choose your plan, and within 48 hours your assistant will be trained on your content and ready to install.

IF YOU DO NOT KNOW SOMETHING: say you do not have that information and direct the visitor to heloo.online/contact. Never invent details.`;

const CORS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: CORS });

export async function onRequestOptions() {
  return new Response(null, { headers: CORS });
}

// Per-IP rate limiter via Cloudflare's native `ratelimit` binding (no KV writes,
// safe on the free plan). Fail-open: absent binding or error => request allowed.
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
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (await overRateLimit(env.RL_AI, ip)) {
    return json({ error: 'Too many requests — please wait a moment.' }, 429);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const messages = Array.isArray(body?.messages) ? body.messages : null;
  if (!messages?.length) return json({ error: 'No messages' }, 400);

  // Build message list — system prompt first, then last 12 turns
  const aiMessages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...messages.slice(-12).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || '').slice(0, 1200),
    })),
  ];

  // ── Primary: Cloudflare Workers AI (free, no key) ──
  if (env.AI) {
    try {
      const res = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
        messages: aiMessages,
        max_tokens: 400,
        temperature: 0.3,
      });
      const text = res?.response?.trim();
      if (text) return json({ text });
    } catch (err) {
      console.warn('[widget] Workers AI failed, trying Groq:', err.message);
    }
  }

  // ── Fallback: Groq (free 14 400 req/day) ──
  if (env.GROQ_API_KEY) {
    try {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: aiMessages,
          max_tokens: 400,
          temperature: 0.3,
        }),
      });
      if (r.ok) {
        const data = await r.json();
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (text) return json({ text });
      }
    } catch (err) {
      console.warn('[widget] Groq failed:', err.message);
    }
  }

  return json({ error: 'AI backend not configured — add AI binding in Cloudflare Pages' }, 503);
}
