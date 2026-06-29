/**
 * Helo — /api/chat
 *
 * Multi-tenant AI chat endpoint. Loads client config + KB from KV,
 * builds a dynamic system prompt, and calls the AI provider.
 *
 * AI priority:
 *   1. Cloudflare Workers AI (@cf/meta/llama-3.1-8b-instruct) — free, no key
 *   2. Groq (llama-3.1-8b-instant) — free 14,400 req/day, needs GROQ_API_KEY
 *
 * POST /api/chat
 * Body: { clientId, messages: [{role, content}], sessionId? }
 *
 * Special clientId "demo" uses a built-in Aurora Safaris demo config
 * so demo.html works without KV data.
 *
 * Bindings required (wrangler.toml):
 *   - HELO_KV  → KV namespace
 *   - AI       → Workers AI binding (free, no key needed)
 * Optional:
 *   - GROQ_API_KEY → Groq fallback (get free at console.groq.com)
 */

// ─── Demo config (clientId = "demo") ─────────────────────────────────────

const DEMO_CONFIG = {
  clientId:          'demo',
  businessName:      'Aurora Safaris',
  businessType:      'tourism',
  language:          'en',
  botName:           'Aurora',
  greeting:          "Hi! I'm Aurora, your Lapland adventure guide. Ask me anything about our tours!",
  primaryColor:      '#1a472a',
  contactEmail:      'info@aurorasafaris.fi',
  whatsappNumber:    '+358406580800',
  contactPreference: 'both',
  websiteUrl:        'https://aurorasafaris.fi',
  generalBookingUrl: 'https://aurorasafaris.fi/book',
};

const DEMO_OFFERINGS = [
  { name: 'Northern Lights Safari',  price: '€89/adult · €55 under 12', description: 'Guided nightly hunt for the northern lights (Dec–Mar).', bookingUrl: 'https://aurorasafaris.fi/book/northern-lights', contactToBook: false },
  { name: 'Snowmobile Tour',         price: '€120/person',              description: '2-hour guided ride across frozen lakes and forest trails.', bookingUrl: 'https://aurorasafaris.fi/book/snowmobile', contactToBook: false },
  { name: 'Husky Safari',            price: '€95/person',               description: '8 km husky sled experience through Arctic forest.', bookingUrl: 'https://aurorasafaris.fi/book/husky', contactToBook: false },
  { name: 'Reindeer Farm Visit',     price: '€45/person',               description: 'Feed reindeer and take a short traditional sleigh ride.', bookingUrl: 'https://aurorasafaris.fi/book/reindeer', contactToBook: false },
  { name: 'Private Arctic Charter',  price: null,                       description: 'Fully custom private group experience. Price on request.', bookingUrl: null, contactToBook: true },
];

const DEMO_KB_TEXT = `Aurora Safaris is based at the Arctic Circle near Saariselkä, Finnish Lapland.
Tours: Northern lights safari (€89/adult, Dec–Mar), snowmobile tour (€120, 2hrs), husky safari (€95, 8km), reindeer farm (€45).
Accommodation: lakeside cabins from €120/night, main lodge from €95/night.
Free pickup from Saariselkä, Ivalo, and Inari. All thermal gear provided.
Group size: 2–8 per guide. No deposit until 48h before. Full refund if cancelled 48h+ in advance.
Guides speak Finnish, English, and German. Northern lights not guaranteed — natural phenomenon.`;

// ─── AI caller — Workers AI primary, Groq fallback ───────────────────────

async function callAI(env, systemPrompt, userMessages) {
  // Build unified OpenAI-format message array
  const messages = [
    { role: 'system', content: systemPrompt },
    ...userMessages.slice(-10).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || '').slice(0, 1500),
    })),
  ];

  // ── Primary: Cloudflare Workers AI ──
  // Free 10,000 requests/day. Requires [ai] binding in wrangler.toml.
  // Enable in CF dashboard: Pages project → Settings → Functions → AI Binding
  if (env.AI) {
    try {
      const res = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
        messages,
        max_tokens: 450,
        temperature: 0.3,
      });
      const text = res?.response?.trim();
      if (text) {
        console.log('[chat] Responded via Workers AI');
        return text;
      }
    } catch (err) {
      console.warn('[chat] Workers AI failed, trying Groq:', err.message);
    }
  }

  // ── Fallback: Groq ──
  // Free 14,400 req/day. Get key at console.groq.com (no credit card).
  // Set as Cloudflare secret: npx wrangler pages secret put GROQ_API_KEY
  if (env.GROQ_API_KEY) {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages,
        max_tokens: 450,
        temperature: 0.3,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content?.trim();
      if (text) {
        console.log('[chat] Responded via Groq');
        return text;
      }
    } else {
      const err = await res.text().catch(() => '');
      console.error('[chat] Groq error', res.status, err);
      throw new Error(`Groq error ${res.status}`);
    }
  }

  throw new Error('No AI provider available. Enable Workers AI binding or set GROQ_API_KEY.');
}

// ─── System prompt builder ────────────────────────────────────────────────

function buildSystemPrompt(config, kbChunks, offerings) {
  const offeringsText = offerings.length > 0
    ? '\n\nSERVICES / OFFERINGS:\n' + offerings.map(o =>
        `• ${o.name}${o.price ? ` (${o.price})` : ''}: ${o.description}` +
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

// ─── KB retrieval: vector search primary, keyword fallback ────────────────────

async function retrieveChunks(query, clientId, kbIndex, env) {

  // ── Vector search (Vectorize + Workers AI embeddings) ──────────────────────
  if (env.VECTORIZE && env.AI && kbIndex.length > 0) {
    try {
      const embedRes = await env.AI.run('@cf/baai/bge-small-en-v1.5', {
        text: [query.slice(0, 500)],
      });
      const vec = embedRes?.data?.[0];
      if (vec?.length) {
        const results = await env.VECTORIZE.query(vec, {
          topK:           5,
          filter:         { clientId: { $eq: clientId } },
          returnMetadata: 'all',
        });
        // Vector ID == KV chunk key (set in scan.js)
        const keys = (results.matches ?? [])
          .filter(m => m.score > 0.25)              // minimum semantic relevance
          .sort((a, b) => b.score - a.score)
          .map(m => m.id);

        if (keys.length > 0) {
          const chunks = await Promise.all(keys.map(k => env.HELO_KV.get(k, 'text')));
          const valid  = chunks.filter(Boolean);
          if (valid.length > 0) {
            console.log(`[chat] Vector retrieval: ${valid.length} chunks (top score: ${(results.matches[0]?.score ?? 0).toFixed(3)})`);
            return valid;
          }
        }
      }
    } catch (err) {
      console.warn('[chat] Vector search failed, using keyword fallback:', err.message);
    }
  }

  // ── Keyword fallback (always works, no extra bindings needed) ─────────────
  if (kbIndex.length === 0) return [];

  const words = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);
  if (words.length === 0) {
    // No usable words — return first few chunks as context
    const chunks = await Promise.all(kbIndex.slice(0, 3).map(e => env.HELO_KV.get(e.key, 'text')));
    return chunks.filter(Boolean);
  }

  const scored = kbIndex.map(entry => {
    const lower = (entry.preview || '').toLowerCase();
    const score = words.reduce((n, w) => n + (lower.includes(w) ? 1 : 0), 0);
    return { key: entry.key, score };
  });

  const topKeys = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .filter(e => e.score > 0)
    .map(e => e.key);

  // If nothing scored, return first chunk as a last resort
  const keysToLoad = topKeys.length > 0 ? topKeys : [kbIndex[0].key];
  const chunks     = await Promise.all(keysToLoad.map(k => env.HELO_KV.get(k, 'text')));
  console.log(`[chat] Keyword retrieval: ${chunks.filter(Boolean).length} chunks`);
  return chunks.filter(Boolean);
}

// ─── Per-IP rate limiter (edge binding, no KV writes) ────────────────────────
// Uses Cloudflare's native `ratelimit` binding — counts at the edge, costs no KV
// quota (safe on the free plan). Fail-open: if the binding is absent or errors,
// the request is allowed so legitimate traffic is never blocked.
async function overRateLimit(limiter, ip) {
  try {
    if (!limiter || !ip) return false;
    const { success } = await limiter.limit({ key: ip });
    return !success;
  } catch {
    return false;
  }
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

  // Per-IP abuse throttle (edge binding, fail-open). Generous for a real user.
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (await overRateLimit(env.RL_AI, ip)) {
    return jsonResp({ error: 'Too many requests. Please slow down and try again shortly.' }, 429);
  }

  let body;
  try { body = await request.json(); } catch { return jsonResp({ error: 'Invalid JSON' }, 400); }

  const { clientId = 'demo', messages } = body;
  // Always have a sessionId so usage is counted. The official widget sends one;
  // if a caller omits it (e.g. to dodge the limit), we assign one server-side so
  // the conversation still counts against the monthly quota.
  const sessionId = (typeof body.sessionId === 'string' && body.sessionId) ? body.sessionId : crypto.randomUUID();

  if (!Array.isArray(messages) || messages.length === 0) {
    return jsonResp({ error: 'messages array required' }, 400);
  }

  // Validate first message is from user
  if (messages[0]?.role !== 'user') {
    return jsonResp({ error: 'First message must be from user' }, 400);
  }

  // ── Load client data ──
  let config, kbChunks, offerings;

  if (clientId === 'demo') {
    config    = DEMO_CONFIG;
    offerings = DEMO_OFFERINGS;
    kbChunks  = [DEMO_KB_TEXT]; // demo KB is small — use it in full
  } else {
    if (!env.HELO_KV) return jsonResp({ error: 'KV not configured' }, 503);

    config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (!config) return jsonResp({ error: `Unknown client: ${clientId}` }, 404);

    // ── Status gate — always block suspended/cancelled, regardless of plan ──
    if (config.status === 'cancelled') {
      console.log(`[chat] Blocked: ${clientId} cancelled`);
      return jsonResp({ error: 'This chatbot service has been cancelled.', suspended: true }, 403);
    }
    if (config.status === 'suspended') {
      console.log(`[chat] Blocked: ${clientId} suspended`);
      return jsonResp({ error: 'This chatbot is temporarily suspended.', suspended: true }, 402);
    }
    // For paid clients also enforce payment_failed and non-active states
    if (config.plan) {
      if (config.status === 'payment_failed') {
        console.log(`[chat] Blocked: ${clientId} payment_failed`);
        return jsonResp({ error: 'This chatbot is temporarily suspended due to a payment issue.', suspended: true }, 402);
      }
      if (config.status !== 'active') {
        console.log(`[chat] Blocked: ${clientId} status=${config.status}`);
        return jsonResp({ error: 'This chatbot is not yet active.', pending: true }, 503);
      }
    }
    // ──────────────────────────────────────────────────────────────────────

    // ── Conversation-based usage enforcement ──────────────────────────────
    // A "conversation" = a unique visitor session (one sessionId = one conversation).
    // 10 messages in one chat session still counts as 1 conversation, not 10.
    if (config.plan && config.status === 'active') {
      const LIMITS    = { explorer: 150, season: 500, lodge: 2000 };
      const limit     = config.planLimits?.messagesPerMonth ?? LIMITS[config.plan] ?? 150;
      const monthKey  = `client:${clientId}:usage:${new Date().toISOString().slice(0, 7)}`;
      const usage     = await env.HELO_KV.get(monthKey, 'json') ?? { conversations: 0, leads: 0 };

      if (usage.conversations >= limit) {
        console.log(`[chat] Conversation limit reached for ${clientId}: ${usage.conversations}/${limit}`);
        return jsonResp({
          error:        'Monthly conversation limit reached.',
          limitReached: true,
          limit,
          used:         usage.conversations,
        }, 429);
      }

      // Count this sessionId as a conversation only once per month.
      // The sessionId key expires after 45 days so KV doesn't accumulate stale keys.
      if (sessionId) {
        const sessKey = `client:${clientId}:sess:${sessionId}`;
        const already = await env.HELO_KV.get(sessKey, 'text');
        if (!already) {
          await env.HELO_KV.put(sessKey, '1', { expirationTtl: 60 * 60 * 24 * 45 }); // 45d TTL
          const updated = { conversations: (usage.conversations ?? 0) + 1, leads: usage.leads ?? 0 };
          await env.HELO_KV.put(monthKey, JSON.stringify(updated));
          console.log(`[chat] New conversation counted for ${clientId}: ${updated.conversations}/${limit}`);
        }
      }
    }
    // ──────────────────────────────────────────────────────────────────────

    offerings = await env.HELO_KV.get(`client:${clientId}:offerings`, 'json') ?? [];

    // Load KB index and retrieve relevant chunks via vector or keyword search
    const kbIndex = await env.HELO_KV.get(`client:${clientId}:kb:index`, 'json') ?? [];
    const lastMsg = messages[messages.length - 1]?.content || '';
    kbChunks = kbIndex.length > 0
      ? await retrieveChunks(lastMsg, clientId, kbIndex, env)
      : [];
  }

  // ── Build prompt + call AI ──
  const systemPrompt = buildSystemPrompt(config, kbChunks, offerings);

  try {
    const text = await callAI(env, systemPrompt, messages);
    return jsonResp({ text, sessionId });
  } catch (err) {
    console.error('[chat] AI error:', err.message);
    return jsonResp({ error: 'AI service unavailable. Please try again.' }, 502);
  }
}

// CORS preflight for OPTIONS
export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
