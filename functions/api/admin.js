/**
 * Helo — /api/admin
 *
 * Internal client management API. All routes require ADMIN_SECRET.
 *
 * GET  /api/admin?action=...&adminKey=...&clientId=...
 * POST /api/admin  { adminKey, action, ...payload }
 *
 * GET actions:
 *   list-clients          — array of all clients with brief stats
 *   get-client            — full config for one client (clientId required)
 *   get-offerings         — offerings array for one client
 *   get-usage             — last 6 months of usage for one client
 *
 * POST actions:
 *   create-client         — create new client (config object required)
 *   update-client         — update client config fields
 *   update-offerings      — replace offerings array
 *   delete-client         — remove client from KV + Vectorize
 *
 * Bindings required:
 *   HELO_KV      — KV namespace
 *   ADMIN_SECRET — env var
 *
 * Optional:
 *   VECTORIZE    — deletes client vectors on delete-client
 */

// Admin API is same-origin (served from heloo.online/admin.html). Lock CORS to
// our own origin instead of wildcard so it can't be called cross-site.
const CORS = {
  'Access-Control-Allow-Origin': 'https://heloo.online',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  });

const auth = (key, env) => key && key === env.ADMIN_SECRET;

// Prefer the admin key from the Authorization header (not logged in URLs);
// fall back to the legacy query-param / body value for backward compatibility.
const keyFromHeader = (request) => {
  const h = request.headers.get('Authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
};

export async function onRequestOptions() {
  return new Response(null, { headers: CORS });
}

// ── GET ───────────────────────────────────────────────────────────────────────

export async function onRequestGet({ request, env }) {
  const url      = new URL(request.url);
  const adminKey = keyFromHeader(request) ?? url.searchParams.get('adminKey');
  const action   = url.searchParams.get('action');
  const clientId = url.searchParams.get('clientId');

  if (!auth(adminKey, env)) return json({ error: 'Unauthorized' }, 401);
  if (!env.HELO_KV)         return json({ error: 'KV not configured' }, 503);

  // ── list-clients ───────────────────────────────────────────────────────────
  if (action === 'list-clients') {
    const index = await env.HELO_KV.get('clients:index', 'json') ?? [];
    const month = new Date().toISOString().slice(0, 7);

    const clients = (await Promise.all(index.map(async id => {
      const config = await env.HELO_KV.get(`client:${id}:config`, 'json');
      if (!config) return null;
      const usage = await env.HELO_KV.get(`client:${id}:usage:${month}`, 'json') ?? { conversations: 0, leads: 0 };
      return {
        clientId:                 id,
        businessName:             config.businessName,
        businessType:             config.businessType ?? 'tourism',
        contactEmail:             config.contactEmail  ?? '',
        websiteUrl:               config.websiteUrl    ?? '',
        kbLastUpdated:            config.kbLastUpdated ?? null,
        kbChunkCount:             config.kbChunkCount  ?? 0,
        kbPageCount:              config.kbPageCount   ?? 0,
        vectorized:               config.vectorized    ?? false,
        conversationsThisMonth:   usage.conversations ?? usage.messages ?? 0,
        leadsThisMonth:           usage.leads ?? 0,
        createdAt:                config.createdAt ?? null,
        // Contact extras
        whatsappNumber:           config.whatsappNumber    ?? '',
        bookingUrl:               config.bookingUrl        ?? config.generalBookingUrl ?? '',
        // Status & billing
        status:                   config.status            ?? 'active',
        scanStatus:               config.scanStatus        ?? null,
        plan:                     config.plan              ?? null,
        billingCycle:             config.billingCycle      ?? null,
        paidAt:                   config.paidAt            ?? null,
        planLimits:               config.planLimits        ?? null,
        stripeCustomerId:         config.stripeCustomerId      ?? null,
        stripeSubscriptionId:     config.stripeSubscriptionId  ?? null,
      };
    }))).filter(Boolean);

    return json({ clients });
  }

  // ── get-client ─────────────────────────────────────────────────────────────
  if (action === 'get-client') {
    if (!clientId) return json({ error: 'clientId required' }, 400);
    const config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (!config) return json({ error: `Client not found: ${clientId}` }, 404);
    return json({ config });
  }

  // ── get-offerings ──────────────────────────────────────────────────────────
  if (action === 'get-offerings') {
    if (!clientId) return json({ error: 'clientId required' }, 400);
    const offerings = await env.HELO_KV.get(`client:${clientId}:offerings`, 'json') ?? [];
    return json({ offerings });
  }

  // ── get-usage ──────────────────────────────────────────────────────────────
  if (action === 'get-usage') {
    if (!clientId) return json({ error: 'clientId required' }, 400);
    const months = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      months.push(d.toISOString().slice(0, 7));
    }
    const usage = await Promise.all(months.map(async m => {
      const u = await env.HELO_KV.get(`client:${clientId}:usage:${m}`, 'json') ?? { messages: 0, leads: 0 };
      return { month: m, ...u };
    }));
    return json({ usage });
  }

  return json({ error: `Unknown action: ${action}` }, 400);
}

// ── POST ──────────────────────────────────────────────────────────────────────

export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const { action } = body;
  const adminKey = keyFromHeader(request) ?? body.adminKey;
  if (!auth(adminKey, env)) return json({ error: 'Unauthorized' }, 401);
  if (!env.HELO_KV)         return json({ error: 'KV not configured' }, 503);

  // ── create-client ──────────────────────────────────────────────────────────
  if (action === 'create-client') {
    const cfg = body.config ?? {};
    const { clientId } = cfg;

    if (!clientId || !/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(clientId)) {
      return json({ error: 'clientId must be 3–50 lowercase alphanumeric characters or hyphens' }, 400);
    }
    if (!cfg.businessName) return json({ error: 'businessName is required' }, 400);
    if (!cfg.contactEmail) return json({ error: 'contactEmail is required' }, 400);

    const existing = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (existing) return json({ error: `Client already exists: ${clientId}` }, 409);

    const full = {
      clientId,
      businessName:      cfg.businessName.trim(),
      businessType:      cfg.businessType ?? 'tourism',
      botName:           (cfg.botName || cfg.businessName.split(' ')[0]).trim(),
      greeting:          (cfg.greeting  || `Hi! I'm the ${cfg.businessName} assistant. How can I help you today?`).trim(),
      primaryColor:      cfg.primaryColor      ?? '#3ef0a8',
      language:          cfg.language          ?? 'en',
      contactEmail:      cfg.contactEmail.trim(),
      whatsappNumber:    cfg.whatsappNumber    ?? '',
      contactPreference: cfg.contactPreference ?? 'email',
      websiteUrl:        cfg.websiteUrl        ?? '',
      generalBookingUrl: cfg.generalBookingUrl ?? '',
      createdAt:         new Date().toISOString(),
    };

    await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(full));

    // Maintain global index
    const index = await env.HELO_KV.get('clients:index', 'json') ?? [];
    if (!index.includes(clientId)) {
      index.push(clientId);
      await env.HELO_KV.put('clients:index', JSON.stringify(index));
    }

    return json({ success: true, clientId, config: full });
  }

  // ── update-client ──────────────────────────────────────────────────────────
  if (action === 'update-client') {
    const { clientId, config: updates } = body;
    if (!clientId) return json({ error: 'clientId required' }, 400);

    const existing = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (!existing) return json({ error: `Client not found: ${clientId}` }, 404);

    // Prevent clientId from being changed via update
    const merged = { ...existing, ...updates, clientId, updatedAt: new Date().toISOString() };
    await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(merged));
    return json({ success: true, config: merged });
  }

  // ── set-status ─────────────────────────────────────────────────────────────
  // Activate, suspend, or manually override a client's widget status.
  if (action === 'set-status') {
    const { clientId, status } = body;
    if (!clientId) return json({ error: 'clientId required' }, 400);
    const allowed = ['active', 'suspended', 'paid_pending_setup', 'cancelled'];
    if (!allowed.includes(status)) {
      return json({ error: `status must be one of: ${allowed.join(', ')}` }, 400);
    }

    const existing = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (!existing) return json({ error: `Client not found: ${clientId}` }, 404);

    existing.status          = status;
    existing.statusUpdatedAt = new Date().toISOString();
    await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(existing));
    console.log(`[admin] Status for ${clientId} set to ${status}`);
    return json({ success: true, clientId, status });
  }

  // ── update-offerings ───────────────────────────────────────────────────────
  if (action === 'update-offerings') {
    const { clientId, offerings } = body;
    if (!clientId)              return json({ error: 'clientId required' }, 400);
    if (!Array.isArray(offerings)) return json({ error: 'offerings must be an array' }, 400);

    await env.HELO_KV.put(`client:${clientId}:offerings`, JSON.stringify(offerings));
    return json({ success: true, count: offerings.length });
  }

  // ── delete-client ──────────────────────────────────────────────────────────
  if (action === 'delete-client') {
    const { clientId } = body;
    if (!clientId) return json({ error: 'clientId required' }, 400);

    const kbIndex = await env.HELO_KV.get(`client:${clientId}:kb:index`, 'json') ?? [];

    // Delete KV keys (config, offerings, KB index, all KB chunks)
    await Promise.all([
      env.HELO_KV.delete(`client:${clientId}:config`),
      env.HELO_KV.delete(`client:${clientId}:offerings`),
      env.HELO_KV.delete(`client:${clientId}:kb:index`),
      ...kbIndex.map(e => env.HELO_KV.delete(e.key)),
    ]);

    // Remove from global index
    const index   = await env.HELO_KV.get('clients:index', 'json') ?? [];
    const updated = index.filter(id => id !== clientId);
    await env.HELO_KV.put('clients:index', JSON.stringify(updated));

    // Delete vectors from Vectorize
    if (env.VECTORIZE && kbIndex.length > 0) {
      try {
        await env.VECTORIZE.deleteByIds(kbIndex.map(e => e.key));
      } catch (err) {
        console.warn('[admin] Vectorize delete failed (non-fatal):', err.message);
      }
    }

    return json({ success: true, deleted: clientId });
  }

  return json({ error: `Unknown action: ${action}` }, 400);
}
