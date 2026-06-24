/**
 * Helo — /api/config
 *
 * Returns public client config for the embed widget.
 * Safe subset only — no private keys, no leads data.
 *
 * GET /api/config?clientId=rovaniemi-safari
 *
 * Bindings required (wrangler.toml):
 *   - HELO_KV → KV namespace
 */

export async function onRequestGet({ request, env }) {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Cache-Control': 'public, max-age=60', // cache 60s — config rarely changes
  };

  const url      = new URL(request.url);
  const clientId = url.searchParams.get('clientId');

  if (!clientId) {
    return new Response(JSON.stringify({ error: 'clientId required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', ...cors },
    });
  }

  if (!env.HELO_KV) {
    return new Response(JSON.stringify({ error: 'KV not configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', ...cors },
    });
  }

  // Demo mode — return built-in config, no KV needed
  if (clientId === 'demo') {
    return new Response(JSON.stringify({
      clientId:     'demo',
      businessName: 'Aurora Safaris',
      botName:      'Aurora',
      greeting:     "Hi! I'm Aurora, your Lapland adventure guide. Ask me anything about our tours!",
      primaryColor: '#1a472a',
      language:     'en',
      logoUrl:      null,
    }), {
      headers: { 'Content-Type': 'application/json', ...cors },
    });
  }

  const config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');

  if (!config) {
    return new Response(JSON.stringify({ error: `Client not found: ${clientId}` }), {
      status: 404,
      headers: { 'Content-Type': 'application/json', ...cors },
    });
  }

  // Block suspended or cancelled clients — widget.js will catch the non-2xx and not render
  if (config.status === 'suspended' || config.status === 'cancelled') {
    return new Response(JSON.stringify({ error: 'Widget suspended' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json', ...cors },
    });
  }

  // Return ONLY the fields safe to expose publicly
  const publicConfig = {
    clientId:          config.clientId,
    businessName:      config.businessName,
    botName:           config.botName,
    greeting:          config.greeting,
    primaryColor:      config.primaryColor,
    language:          config.language,
    logoUrl:           config.logoUrl           ?? null,
    headerPhoto:       config.widget?.headerPhoto ?? null,
    style:             config.widget?.style      ?? 'branded',
    contactPreference: config.contactPreference  ?? 'email',
    whatsappNumber:    config.whatsappNumber     ?? null,
  };

  return new Response(JSON.stringify(publicConfig), {
    headers: { 'Content-Type': 'application/json', ...cors },
  });
}

// CORS preflight
export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
