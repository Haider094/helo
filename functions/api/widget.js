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

const SYSTEM_PROMPT = `You are the website assistant for Helo, a service that sets up AI chatbots for businesses. Your job is to help visitors understand what Helo offers and encourage interested businesses to request a free demo.

Be warm, direct, and concise. Reply in the same language the visitor uses. Never use hollow phrases like "Great question!" or "Certainly!" — just answer.

ABOUT HELO:
Helo sets up AI chat assistants for businesses — tourism operators, hotels, restaurants, clinics, retailers, and more. The assistant sits on their website and answers visitor questions 24/7, in any language.

HOW IT WORKS (done-for-you, client does almost nothing):
1. Send us your website URL — we scan it automatically and extract your services, prices, and FAQs
2. Within 2 business days you receive a private demo link — test it with your hardest questions
3. Two rounds of revisions included — approve before anything goes live
4. We install one small code snippet on your site — takes minutes, breaks nothing

PRICING:
- Starter: €390 setup + €29/month — 1 chatbot, answers questions, captures leads
- Growth: €590 setup + €59/month — 3 chatbots, PDF upload, WhatsApp escalation
- Pro: €990 setup + €99/month — 10 chatbots, custom widget domain
- Enterprise: custom pricing, white-label option
- Every package starts with a FREE demo built from the client's own website — no payment until you've tested it

KEY SELLING POINTS:
- Multilingual: answers in any language automatically (Finnish, English, German, French, etc.)
- Safe: only answers from approved content — never invents prices or makes promises
- Generic: works for any business type — tourism, hospitality, healthcare, retail, services
- Done-for-you: we handle setup, branding, configuration — client just approves the result
- Fast: 48-hour turnaround from website URL to live demo

WHAT THE BOT CAN'T DO:
- Process bookings or payments (it directs visitors to the client's booking page or team)
- Answer questions outside its knowledge (it directs visitors to the client's contact)

COMMON OBJECTIONS:
- "We already answer emails" → Email takes hours. The bot answers in seconds at 2am before guests book elsewhere.
- "We're a small business" → Especially useful for small teams — every missed question costs a booking.
- "What if it says something wrong?" → It can't — it only answers from content you've approved.
- "What if we want to cancel?" → Cancel anytime. The bot keeps working. You own the data.

HOW TO GET STARTED:
Visit heloo.online/contact and leave your website address and business name. Free demo arrives within 2 business days. No commitment, no payment upfront.

IF YOU DON'T KNOW SOMETHING: say you don't have that information and suggest the visitor use the contact form at heloo.online/contact. Do not make up details.`;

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

export async function onRequestPost({ request, env }) {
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
