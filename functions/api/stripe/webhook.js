/**
 * Helo — /api/stripe/webhook
 *
 * Receives Stripe webhook events and updates client state in KV.
 *
 * Events handled:
 *   checkout.session.completed   → create/activate client record in KV, send Haider an email
 *   customer.subscription.deleted → suspend client account
 *   invoice.payment_failed        → log warning (grace period handled by Stripe)
 *
 * Secrets required:
 *   STRIPE_WEBHOOK_SECRET   (from Stripe dashboard → Webhooks → Signing secret)
 *   STRIPE_SECRET_KEY       (to fetch full session data)
 *   RESEND_API_KEY          (to email Haider on new signup)
 *   FROM_EMAIL              (e.g. team@heloo.online)
 *   ADMIN_EMAIL             (where to send new client notifications — e.g. wajahathaider0@gmail.com)
 */

const PLAN_LIMITS = {
  explorer: 150,
  season:   500,
  lodge:    2000,
};

// ── Stripe signature verification using WebCrypto (no SDK needed) ─────────

async function verifyStripeSignature(rawBody, sigHeader, secret) {
  if (!sigHeader || !secret) return false;

  const parts = {};
  sigHeader.split(',').forEach(part => {
    const eq = part.indexOf('=');
    if (eq > -1) parts[part.slice(0, eq)] = part.slice(eq + 1);
  });

  const timestamp  = parts.t;
  const v1sig      = parts.v1;
  if (!timestamp || !v1sig) return false;

  // Reject events older than 5 minutes (replay attack protection)
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - parseInt(timestamp, 10)) > 300) {
    console.warn('[webhook] Signature timestamp too old');
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBytes  = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedPayload));
  const computed  = Array.from(new Uint8Array(sigBytes))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

  // Timing-safe comparison
  if (computed.length !== v1sig.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) {
    diff |= computed.charCodeAt(i) ^ v1sig.charCodeAt(i);
  }
  return diff === 0;
}

// ── Notify Haider of new signup ───────────────────────────────────────────

async function sendAdminNotification(env, { clientId, plan, businessName, email, websiteUrl }) {
  if (!env.RESEND_API_KEY || !env.ADMIN_EMAIL) return;

  const fromEmail  = env.FROM_EMAIL  || 'team@heloo.online';
  const adminEmail = env.ADMIN_EMAIL || 'wajahathaider0@gmail.com';

  const emailBody = {
    from:    `Helo Payments <${fromEmail}>`,
    to:      [adminEmail],
    subject: `💰 New Helo client paid: ${businessName} (${plan})`,
    html: `
      <div style="font-family:sans-serif;max-width:600px">
        <h2 style="color:#3ef0a8">New client payment received!</h2>
        <table style="border-collapse:collapse;width:100%">
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600;width:160px">Client ID</td><td style="padding:8px"><code>${clientId}</code></td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Plan</td><td style="padding:8px">${plan.charAt(0).toUpperCase() + plan.slice(1)}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Business</td><td style="padding:8px">${businessName}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Email</td><td style="padding:8px"><a href="mailto:${email}">${email}</a></td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Website</td><td style="padding:8px">${websiteUrl ? `<a href="${websiteUrl}">${websiteUrl}</a>` : '—'}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Msg limit</td><td style="padding:8px">${PLAN_LIMITS[plan] || '?'} / month</td></tr>
        </table>
        <div style="margin-top:24px;padding:16px;background:#f0fff8;border-left:4px solid #3ef0a8;border-radius:4px">
          <strong>Next steps:</strong><br>
          1. Go to admin → find client <code>${clientId}</code><br>
          2. Scan their website: <code>${websiteUrl || '(ask client)'}</code><br>
          3. Set status to <strong>active</strong> once chatbot is ready<br>
          4. Send embed code to <a href="mailto:${email}">${email}</a>
        </div>
      </div>
    `,
  };

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method:  'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
      },
      body: JSON.stringify(emailBody),
    });
    if (!res.ok) {
      const err = await res.text();
      console.error('[webhook] Resend error:', res.status, err);
    } else {
      console.log('[webhook] Admin notification sent to', adminEmail);
    }
  } catch (err) {
    console.error('[webhook] Resend fetch failed:', err?.message);
  }
}

// ── Main handler ─────────────────────────────────────────────────────────

export async function onRequestPost({ request, env }) {
  const rawBody = await request.text();
  const sigHeader = request.headers.get('stripe-signature');

  // Verify Stripe signature
  const valid = await verifyStripeSignature(rawBody, sigHeader, env.STRIPE_WEBHOOK_SECRET);
  if (!valid) {
    console.warn('[webhook] Invalid Stripe signature');
    return new Response(JSON.stringify({ error: 'Invalid signature' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let event;
  try { event = JSON.parse(rawBody); } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  console.log(`[webhook] Event: ${event.type}`);

  const ok = () => new Response(JSON.stringify({ received: true }), {
    headers: { 'Content-Type': 'application/json' },
  });

  if (!env.HELO_KV) {
    console.error('[webhook] HELO_KV not configured');
    return ok(); // Return 200 so Stripe doesn't retry indefinitely
  }

  // ── checkout.session.completed ─────────────────────────────────────────
  if (event.type === 'checkout.session.completed') {
    const session  = event.data.object;
    const metadata = session.metadata || {};

    const clientId    = metadata.clientId;
    const plan        = metadata.plan        || 'explorer';
    const businessName = metadata.businessName || '';
    const email       = metadata.contactEmail  || session.customer_email || '';
    const websiteUrl  = metadata.websiteUrl    || '';
    const billingCycle = metadata.billingCycle || 'monthly';

    if (!clientId) {
      console.error('[webhook] checkout.session.completed missing clientId in metadata');
      return ok();
    }

    // Build or update client config in KV
    // Preserve existing config if client was already set up manually in admin
    const existing = await env.HELO_KV.get(`client:${clientId}:config`, 'json') ?? {};

    const config = {
      ...existing,
      clientId,
      businessName:      existing.businessName || businessName,
      contactEmail:      existing.contactEmail  || email,
      websiteUrl:        existing.websiteUrl     || websiteUrl,
      // Payment & plan data
      plan,
      billingCycle,
      status:            'paid_pending_setup', // Haider activates manually after setup
      stripeCustomerId:  session.customer,
      stripeSubscriptionId: session.subscription,
      planLimits: {
        messagesPerMonth: PLAN_LIMITS[plan] ?? 150,
      },
      paidAt: new Date().toISOString(),
      // Defaults for chatbot (Haider fills these in admin)
      botName:      existing.botName      || 'Assistant',
      greeting:     existing.greeting     || '',
      primaryColor: existing.primaryColor || '#3ef0a8',
      language:     existing.language     || 'en',
    };

    await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(config));

    // Keep global index in sync so admin panel can list all clients
    const index = await env.HELO_KV.get('clients:index', 'json') ?? [];
    if (!index.includes(clientId)) {
      index.push(clientId);
      await env.HELO_KV.put('clients:index', JSON.stringify(index));
    }

    console.log(`[webhook] Client created/updated: ${clientId} (${plan})`);

    // Notify Haider
    await sendAdminNotification(env, { clientId, plan, businessName, email, websiteUrl });
  }

  // ── customer.subscription.deleted ─────────────────────────────────────
  else if (event.type === 'customer.subscription.deleted') {
    const sub      = event.data.object;
    const metadata = sub.metadata || {};
    const clientId = metadata.clientId;

    if (clientId) {
      const config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
      if (config) {
        config.status = 'cancelled';
        config.cancelledAt = new Date().toISOString();
        await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(config));
        console.log(`[webhook] Client suspended (subscription cancelled): ${clientId}`);
      }
    }
  }

  // ── invoice.payment_failed ─────────────────────────────────────────────
  else if (event.type === 'invoice.payment_failed') {
    const invoice  = event.data.object;
    const subId    = invoice.subscription;
    console.warn(`[webhook] Payment failed for subscription ${subId}. Stripe handles retries automatically.`);
    // Stripe will retry and eventually cancel the subscription if payment keeps failing.
    // That triggers customer.subscription.deleted above, which suspends the account.
  }

  return ok();
}
