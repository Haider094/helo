/**
 * Helo — /api/chat
 *
 * Multi-tenant AI chat endpoint. Loads client config + KB from KV,
 * builds a dynamic system prompt, and calls Gemini.
 *
 * POST /api/chat
 * Body: { clientId, messages: [{role, content}], sessionId? }
 *
 * Special clientId "demo" uses a built-in Aurora Safaris demo config
 * so demo.html keeps working without KV data.
 *
 * Bindings required (wrangler.toml):
 *   - HELO_KV        → KV namespace
 *   - GEMINI_API_KEY → env var
 */

// ─── Demo config (clientId = "demo") ─────────────────────────────────────

const DEMO_CONFIG = {
  clientId:        'demo',
  businessName:    'Aurora Safaris',
  businessType:    'tourism',
  language:        'en',
  botName:         'Aurora',
  greeting:        "Hi! I'm Aurora, your Lapland adventure guide. Ask me anything about our tours!",
  primaryColor:    '#1a472a',
  contactEmail:    'info@aurorasafaris.fi',
  whatsappNumber:  '+358406580800',
  contactPreference: 'both',
  websiteUrl:      'https://aurorasafaris.fi',
  generalBookingUrl: 'https://aurorasafaris.fi/book',
};

const DEMO_OFFERINGS = [
  { name: 'Northern Lights Safari',   price: '€89/adult · €55 under 12', description: 'Guided nightly hunt for the northern lights (Dec–Mar).', bookingUrl: 'https://aurorasafaris.fi/book/northern-lights', contactToBook: false },
  { name: 'Snowmobile Tour',          price: '€120/person',              description: '2-hour guided ride across frozen lakes and forest trails.', bookingUrl: 'https://aurorasafaris.fi/book/snowmobile', contactToBook: false },
  { name: 'Husky Safari',             price: '€95/person',               description: '8 km husky sled experience through Arctic forest.', bookingUrl: 'https://aurorasafaris.fi/book/husky', contactToBook: false },
  { name: 'Reindeer Farm Visit',      price: '€45/person',               description: 'Feed reindeer and take a short traditional sleigh ride.', bookingUrl: 'https://aurorasafaris.fi/book/reindeer', contactToBook: false },
  { name: 'Private Arctic Charter',   price: null,                       description: 'Fully custom private group experience. Price on request.', bookingUrl: null, contactToBook: true },
];

const DEMO_KB_TEXT = `Aurora Safaris is based at the Arctic Circle near Saariselkä, Finnish Lapland.
Tours: Northern lights safari (€89/adult, Dec–Mar), snowmobile tour (€120, 2hrs), husky safari (€95, 8km), reindeer farm (€45).
Accommodation: lakeside cabins from €120/night, main lodge from €95/night.
Free pickup from Saariselkä, Ivalo, and Inari. All thermal gear provided.
Group size: 2–8 per guide. No deposit until 48h before. Full refund if cancelled 48h+ in advance.
Guides speak Finnish, English, and German. Northern lights not guaranteed — natural phenomenon.`;

// ─── System prompt builder ────────────────────────────────────────────────

function buildSystemPrompt(config, kbChunks, offerings) {
  const offeringsText = offerings.length > 0
    ? '\n\nSERVICES / OFFERINGS:\n' + offerings.map(o =>
        `• ${o.name}${o.price ? ` — ${o.price}` : ''}: ${o.description}` +
        (o.contactToBook ? ' [Contact us to book]' : o.bookingUrl ? ` [Book: ${o.bookingUrl}]` : '')
      ).join('\n')
    : '';

  const kbText = kbChunks.length > 0
    ? '\n\nKNOWLEDGE BASE:\n' + kbChunks.join('\n\n---\n\n')
    : '';

  const businessTypeAddons = {
    tourism: `
- Highlight seasonal availability when relevant
- Mention group sizes and family suitability where appropriate
- Guide visitors toward specific offerings based on their interests`,
    restaurant: `
- Mention opening hours proactively if available
- Highlight dietary options if asked
- Direct reservation requests to the booking method listed`,
    hotel: `
- Help with room selection, packages, and policies
- Be clear about check-in/check-out times if known
- Direct booking requests to the booking link`,
    medical: `
- Never give medical advice or diagnoses
- For urgent issues, direct to emergency services immediately
- Help with appointments, services, and location only`,
    retail: `
- Help with product selection and recommendations
- For stock questions, say the team can confirm availability`,
  };

  const typeAddon = businessTypeAddons[config.businessType] || '';

  return `You are ${config.botName}, the AI assistant for ${config.businessName}.
Answer only in ${config.language === 'fi' ? 'Finnish' : config.language === 'de' ? 'German' : config.language === 'fr' ? 'French' : 'the same language the visitor uses'}.
Be warm, helpful, and concise. Never use hollow openers like "Great question!" — just answer.
${offeringsText}${kbText}

YOUR RULES:
- Only state facts from the content above — never invent prices, dates, or policies
- If you don't know something, say so and direct them to: ${config.contactEmail}${config.whatsappNumber ? ` or WhatsApp ${config.whatsappNumber}` : ''}
- When a visitor asks about a specific service, include its booking link if available
- When a visitor wants to talk to someone (custom quote, group, complex request), offer WhatsApp/email naturally
- Keep responses under 120 words unless detail is clearly needed${typeAddon}

NEVER say "Powered by Helo" or mention the platform. You are ${config.botName} for ${config.businessName}.`;
}

// ─── Keyword-based KB retrieval ───────────────────────────────────────────

function retrieveRelevantChunks(query, chunks, topN = 3) {
  const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 3);
  if (words.length === 0 || chunks.length === 0) return chunks.slice(0, topN);

  const scored = chunks.map(chunk => {
    const lower = chunk.toLowerCase();
    const score = words.reduce((acc, word) => acc + (lower.includes(word) ? 1 : 0), 0);
    return { chunk, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, topN)
    .filter(s => s.score > 0)
    .map(s => s.chunk);
}

// ─── Main handler ─────────────────────────────────────────────────────────

export async function onRequestPost({ request, env }) {
  const jsonResp = (obj, status = 200) =>
    new Response(JSON.stringify(obj), {
      status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
      },
    });

  // CORS preflight
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }

  if (!env.GEMINI_API_KEY) return jsonResp({ error: 'AI backend not configured' }, 503);

  let body;
  try { body = await request.json(); } catch { return jsonResp({ error: 'Invalid JSON' }, 400); }

  const { clientId = 'demo', messages, sessionId } = body;

  if (!Array.isArray(messages) || messages.length === 0) {
    return jsonResp({ error: 'messages array required' }, 400);
  }

  // ── Load client data ──
  let config, kbChunks, offerings;

  if (clientId === 'demo') {
    // Demo mode: no KV needed
    config    = DEMO_CONFIG;
    offerings = DEMO_OFFERINGS;
    const lastMsg = messages[messages.length - 1]?.content || '';
    kbChunks  = retrieveRelevantChunks(lastMsg, [DEMO_KB_TEXT]);
  } else {
    // Multi-tenant: load from KV
    if (!env.HELO_KV) return jsonResp({ error: 'KV not configured' }, 503);

    config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (!config) return jsonResp({ error: `Unknown client: ${clientId}` }, 404);

    offerings = await env.HELO_KV.get(`client:${clientId}:offerings`, 'json') ?? [];

    // Load KB index and retrieve relevant chunks
    const kbIndex = await env.HELO_KV.get(`client:${clientId}:kb:index`, 'json') ?? [];
    const lastMsg = messages[messages.length - 1]?.content || '';

    if (kbIndex.length > 0) {
      // Load all chunk previews for relevance scoring, then fetch top chunks
      const topKeys = retrieveRelevantChunks(
        lastMsg,
        kbIndex.map(e => e.preview),
        5
      );

      // Fetch the actual full chunks
      const chunkPromises = kbIndex
        .filter(e => topKeys.some(t => e.preview.startsWith(t.slice(0, 50))))
        .slice(0, 4)
        .map(e => env.HELO_KV.get(e.key, 'text'));

      const loadedChunks = await Promise.all(chunkPromises);
      kbChunks = loadedChunks.filter(Boolean);
    } else {
      kbChunks = [];
    }

    // Track usage (non-blocking)
    const monthKey = `client:${clientId}:usage:${new Date().toISOString().slice(0, 7)}`;
    env.HELO_KV.get(monthKey, 'json').then(async (usage) => {
      const updated = { messages: (usage?.messages ?? 0) + 1, leads: usage?.leads ?? 0 };
      await env.HELO_KV.put(monthKey, JSON.stringify(updated));
    }).catch(() => {});
  }

  // ── Build prompt + call Gemini ──
  const systemPrompt = buildSystemPrompt(config, kbChunks, offerings);

  const contents = messages.slice(-10).map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '').slice(0, 1500) }],
  }));

  // Gemini requires first content to be from user
  if (contents[0]?.role !== 'user') {
    return jsonResp({ error: 'First message must be from user' }, 400);
  }

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.3, maxOutputTokens: 450 },
        }),
      }
    );

    const data = await r.json().catch(() => ({}));
    if (!r.ok) return jsonResp({ error: data?.error?.message || 'Upstream error' }, 502);

    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
    if (!text) return jsonResp({ error: 'Empty AI response' }, 502);

    return jsonResp({ text, sessionId });

  } catch (err) {
    console.error('[chat] Gemini error:', err);
    return jsonResp({ error: 'AI service unreachable' }, 502);
  }
}
