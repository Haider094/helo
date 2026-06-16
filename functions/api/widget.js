/**
 * Helo — /api/widget
 * Powers the Helo-branded floating chat on the Helo marketing website.
 * Uses Google Gemini API (free tier) with Helo's own KB as context.
 *
 * Setup: Cloudflare dashboard → Pages project → Settings → Environment variables:
 *   GEMINI_API_KEY = (same key as /api/chat)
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

export async function onRequestPost({ request, env }) {
  const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });

  if (!env.GEMINI_API_KEY) return json({ error: 'AI backend not configured' }, 503);

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const messages = Array.isArray(body?.messages) ? body.messages : null;
  if (!messages?.length) return json({ error: 'No messages' }, 400);

  const contents = messages.slice(-12).map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '').slice(0, 1200) }]
  }));

  if (contents[0]?.role !== 'user') return json({ error: 'Invalid message order' }, 400);

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          generationConfig: { temperature: 0.3, maxOutputTokens: 400 }
        })
      }
    );
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: data?.error?.message || 'Upstream error' }, 502);
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    if (!text) return json({ error: 'Empty response' }, 502);
    return json({ text });
  } catch {
    return json({ error: 'AI service unreachable' }, 502);
  }
}
