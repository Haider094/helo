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

async function sendAdminNotification(env, { clientId, plan, businessName, email, websiteUrl, businessType, whatsappNumber, bookingUrl }) {
  if (!env.RESEND_API_KEY) return;
  const fromEmail  = env.FROM_EMAIL  || 'team@heloo.online';
  const adminEmail = env.ADMIN_EMAIL || 'wajahathaider0@gmail.com';

  const embedCode = `&lt;script src="https://heloo.online/assets/widget.js" data-client-id="${clientId}"&gt;&lt;/script&gt;`;

  const emailBody = {
    from:    `Helo Payments <${fromEmail}>`,
    to:      [adminEmail],
    subject: `💰 New client: ${businessName} (${plan})`,
    html: `
      <div style="font-family:sans-serif;max-width:600px">
        <h2 style="color:#3ef0a8">New client payment — website scan started automatically</h2>
        <table style="border-collapse:collapse;width:100%">
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600;width:160px">Client ID</td><td style="padding:8px"><code>${clientId}</code></td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Plan</td><td style="padding:8px">${plan.charAt(0).toUpperCase() + plan.slice(1)}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Business</td><td style="padding:8px">${businessName}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Type</td><td style="padding:8px">${businessType || '—'}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Email</td><td style="padding:8px"><a href="mailto:${email}">${email}</a></td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Website</td><td style="padding:8px">${websiteUrl ? `<a href="${websiteUrl}">${websiteUrl}</a>` : '—'}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">WhatsApp</td><td style="padding:8px">${whatsappNumber || '—'}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Booking URL</td><td style="padding:8px">${bookingUrl ? `<a href="${bookingUrl}">${bookingUrl}</a>` : '—'}</td></tr>
          <tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Conv limit</td><td style="padding:8px">${PLAN_LIMITS[plan] || '?'} / month</td></tr>
        </table>
        <div style="margin-top:24px;padding:16px;background:#f0fff8;border-left:4px solid #3ef0a8;border-radius:4px">
          <strong>✅ Automated:</strong> website scan triggered, client auto-activates on completion.<br><br>
          <strong>Your only step:</strong> once scan is done, copy the embed code below and send to <a href="mailto:${email}">${email}</a>
        </div>
        <div style="margin-top:16px;padding:14px;background:#f8f8f8;border-radius:6px;font-family:monospace;font-size:13px;word-break:break-all">
          ${embedCode}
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

// ── Notify client (renewal reminder / payment failed / restored) ─────────

async function sendClientEmail(env, toEmail, businessName, type, data = {}) {
  if (!env.RESEND_API_KEY || !toEmail) return;
  const fromEmail = env.FROM_EMAIL || 'team@heloo.online';

  const configs = {
    renewal_reminder: {
      subject: `📅 Your Helo chatbot renews on ${data.renewalDate}`,
      html: `
        <div style="font-family:sans-serif;max-width:600px">
          <h2>Your subscription renews soon</h2>
          <p>Hi ${businessName},</p>
          <p>Just a heads-up — your Helo chatbot subscription will automatically renew on
          <strong>${data.renewalDate}</strong> for <strong>${data.amount}</strong>.</p>
          <p>No action needed. Your chatbot will keep running without interruption.</p>
          <p>Questions? Reply to this email and we'll help.</p>
          <p style="color:#888;font-size:12px">
            You're on the ${data.plan ? data.plan.charAt(0).toUpperCase() + data.plan.slice(1) : ''} plan.
          </p>
        </div>`,
    },
    payment_failed: {
      subject: `⚠️ Action required: payment failed for your Helo chatbot`,
      html: `
        <div style="font-family:sans-serif;max-width:600px">
          <h2 style="color:#e53e3e">⚠️ Payment failed</h2>
          <p>Hi ${businessName},</p>
          <p>We were unable to process your Helo subscription payment.
          <strong>Your chatbot has been temporarily suspended.</strong></p>
          <p>Stripe will automatically retry the payment${data.nextAttemptDate ? ` on <strong>${data.nextAttemptDate}</strong>` : ' shortly'}.
          If payment succeeds, your chatbot will resume automatically — no action needed on your end.</p>
          <p>To update your payment method or for any help, just reply to this email.</p>
        </div>`,
    },
    payment_restored: {
      subject: `✅ Payment confirmed — your Helo chatbot is back online`,
      html: `
        <div style="font-family:sans-serif;max-width:600px">
          <h2 style="color:#38a169">✅ You're back online</h2>
          <p>Hi ${businessName},</p>
          <p>Your payment was processed successfully and your Helo chatbot is now active again.</p>
          <p>Thanks for staying with us!</p>
        </div>`,
    },
    payment_confirmed: {
      subject: `✅ Welcome to Helo — your AI chatbot is being set up`,
      html: `
        <div style="font-family:sans-serif;max-width:580px;color:#1a1a1a">
          <div style="background:#04060d;padding:22px 32px;border-radius:12px 12px 0 0;text-align:center">
            <span style="font-family:monospace;font-size:1.3rem;font-weight:700;color:#3ef0a8;letter-spacing:.08em">HELO</span>
          </div>
          <div style="background:#f9fafb;padding:32px;border-radius:0 0 12px 12px;border:1px solid #e5e7eb;border-top:none">
            <h2 style="margin:0 0 6px;color:#04060d;font-size:1.3rem">✅ Payment confirmed</h2>
            <p style="color:#6b7280;margin:0 0 28px;font-size:.95rem">Hi ${businessName}, you're all set!</p>

            <div style="background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:18px 20px;margin-bottom:28px">
              <div style="font-size:.75rem;color:#9ca3af;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px">Your plan</div>
              <div style="font-size:1.05rem;font-weight:600;color:#04060d">
                ${data.plan ? data.plan.charAt(0).toUpperCase() + data.plan.slice(1) : 'Explorer'} &mdash;
                ${data.billingCycle === 'annual' ? 'annual billing' : 'monthly billing'}
              </div>
            </div>

            <p style="font-weight:600;color:#111;margin:0 0 10px;font-size:.95rem">What happens next:</p>
            <ol style="margin:0 0 28px;padding-left:22px;color:#4b5563;line-height:2;font-size:.92rem">
              <li>${data.websiteUrl ? `We're scanning <strong>${data.websiteUrl}</strong> and training your chatbot right now.` : `We're starting your chatbot setup right now.`}</li>
              <li>Within <strong>24 hours</strong> you'll receive your embed code and step-by-step install guide.</li>
              <li>Paste one line of HTML into your site — your Helo assistant goes live instantly.</li>
            </ol>

            <p style="color:#6b7280;font-size:.88rem;margin:0 0 28px">Questions? Just reply to this email — we read everything.</p>

            <div style="border-top:1px solid #e5e7eb;padding-top:18px;font-size:.8rem;color:#9ca3af">
              <strong style="color:#6b7280">Helo</strong> · AI guest assistant for tourism &amp; hospitality<br>
              <a href="https://heloo.online" style="color:#3ef0a8;text-decoration:none">heloo.online</a>
            </div>
          </div>
        </div>`,
    },
  };

  const cfg = configs[type];
  if (!cfg) return;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${env.RESEND_API_KEY}` },
      body:    JSON.stringify({ from: `Helo <${fromEmail}>`, to: [toEmail], subject: cfg.subject, html: cfg.html }),
    });
    if (!res.ok) {
      const err = await res.text();
      console.error(`[webhook] sendClientEmail(${type}) error:`, res.status, err);
    } else {
      console.log(`[webhook] Client email (${type}) sent to ${toEmail}`);
    }
  } catch (err) {
    console.error(`[webhook] sendClientEmail(${type}) failed:`, err?.message);
  }
}

// ── Auto-scan a client's website in the background ───────────────────────
// Called with ctx.waitUntil() so it runs after 200 is returned to Stripe.

async function triggerAutoScan(env, clientId, websiteUrl) {
  try {
    // Mark scan as in progress
    const cfg = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (cfg) {
      cfg.scanStatus    = 'scanning';
      cfg.scanStartedAt = new Date().toISOString();
      await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(cfg));
    }

    const res = await fetch('https://heloo.online/api/scan', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ adminKey: env.ADMIN_SECRET, clientId, url: websiteUrl }),
    });

    if (res.ok) {
      console.log(`[webhook] Auto-scan done for ${clientId}`);
      // scan.js already writes KB data — we just activate the client
      const updated = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
      if (updated && updated.status === 'paid_pending_setup') {
        updated.status      = 'active';
        updated.scanStatus  = 'done';
        updated.activatedAt = new Date().toISOString();
        await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(updated));
        console.log(`[webhook] Auto-activated ${clientId}`);
      }
    } else {
      const errText = await res.text().catch(() => '');
      console.error(`[webhook] Auto-scan failed for ${clientId}: HTTP ${res.status}`, errText);
      const failed = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
      if (failed) {
        failed.scanStatus = 'failed';
        failed.scanError  = `HTTP ${res.status}`;
        await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(failed));
      }
    }
  } catch (err) {
    console.error(`[webhook] Auto-scan error for ${clientId}:`, err?.message);
    try {
      const failing = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
      if (failing) {
        failing.scanStatus = 'failed';
        failing.scanError  = err?.message ?? 'unknown';
        await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(failing));
      }
    } catch {}
  }
}

// ── Main handler ─────────────────────────────────────────────────────────

export async function onRequestPost({ request, env, ctx }) {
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

    const clientId      = metadata.clientId;
    const plan          = metadata.plan          || 'explorer';
    const businessName  = metadata.businessName  || '';
    const email         = metadata.contactEmail  || session.customer_email || '';
    const websiteUrl    = metadata.websiteUrl    || '';
    const billingCycle  = metadata.billingCycle  || 'monthly';
    const businessType  = metadata.businessType  || 'tourism';
    const whatsappNumber = metadata.whatsappNumber || '';
    const bookingUrl    = metadata.bookingUrl    || '';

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
      businessName:    existing.businessName  || businessName,
      contactEmail:    existing.contactEmail   || email,
      websiteUrl:      existing.websiteUrl     || websiteUrl,
      businessType:    existing.businessType   || businessType,
      whatsappNumber:  existing.whatsappNumber || whatsappNumber,
      bookingUrl:         existing.bookingUrl         || bookingUrl,
      generalBookingUrl:  existing.generalBookingUrl  || bookingUrl, // alias used by chat.js
      // Payment & plan data
      plan,
      billingCycle,
      status:               'paid_pending_setup', // auto-updated to 'active' after scan completes
      scanStatus:           websiteUrl ? 'pending' : 'skipped',
      stripeCustomerId:     session.customer,
      stripeSubscriptionId: session.subscription,
      planLimits: {
        messagesPerMonth: PLAN_LIMITS[plan] ?? 150,
      },
      paidAt: new Date().toISOString(),
      // Chatbot defaults (admin can override in panel)
      botName:      existing.botName      || businessName.split(' ')[0] || 'Assistant',
      greeting:     existing.greeting     || `Hi! I'm the ${businessName} assistant. How can I help?`,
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

    // Reverse index: subscriptionId → clientId (needed for all invoice events)
    if (session.subscription) {
      await env.HELO_KV.put(`stripe:sub:${session.subscription}`, clientId);
    }

    console.log(`[webhook] Client created/updated: ${clientId} (${plan})`);

    // Auto-scan the client's website in the background (non-blocking)
    // Returns 200 to Stripe immediately; scan runs after response is sent
    if (websiteUrl && env.ADMIN_SECRET) {
      ctx.waitUntil(triggerAutoScan(env, clientId, websiteUrl));
    } else if (websiteUrl) {
      console.warn('[webhook] ADMIN_SECRET not set — auto-scan skipped. Add ADMIN_SECRET to Cloudflare Pages env vars → Settings → Environment variables.');
    }

    // Notify Haider
    await sendAdminNotification(env, { clientId, plan, businessName, email, websiteUrl, businessType, whatsappNumber, bookingUrl });

    // Confirm payment to client
    await sendClientEmail(env, email, businessName, 'payment_confirmed', {
      plan,
      billingCycle,
      websiteUrl,
    });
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
  // Suspends the widget immediately. Stripe retries automatically.
  // If retries all fail, Stripe fires customer.subscription.deleted → status='cancelled'.
  else if (event.type === 'invoice.payment_failed') {
    const invoice  = event.data.object;
    const subId    = invoice.subscription;
    if (!subId) return ok();

    const clientId = await env.HELO_KV.get(`stripe:sub:${subId}`, 'text');
    if (!clientId) { console.warn('[webhook] payment_failed: no clientId for sub', subId); return ok(); }

    const config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (config) {
      config.status          = 'payment_failed';
      config.paymentFailedAt = new Date().toISOString();
      await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(config));
      console.log(`[webhook] Suspended ${clientId} — payment failure`);

      const nextTs   = invoice.next_payment_attempt;
      const nextDate = nextTs
        ? new Date(nextTs * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
        : null;

      await sendClientEmail(env, config.contactEmail, config.businessName, 'payment_failed', {
        nextAttemptDate: nextDate,
      });
    }
  }

  // ── invoice.payment_succeeded ──────────────────────────────────────────
  // Restores widget if it was suspended due to a previous failed payment.
  else if (event.type === 'invoice.payment_succeeded') {
    const invoice  = event.data.object;
    const subId    = invoice.subscription;
    if (!subId) return ok();

    const clientId = await env.HELO_KV.get(`stripe:sub:${subId}`, 'text');
    if (!clientId) return ok();

    const config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (config && config.status === 'payment_failed') {
      config.status            = 'active';
      config.paymentRestoredAt = new Date().toISOString();
      await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(config));
      console.log(`[webhook] Restored ${clientId} after successful payment`);

      await sendClientEmail(env, config.contactEmail, config.businessName, 'payment_restored', {});
    }
  }

  // ── invoice.upcoming ───────────────────────────────────────────────────
  // Stripe fires this ~3 days before the next billing date.
  // We use it to send the client a renewal reminder.
  else if (event.type === 'invoice.upcoming') {
    const invoice  = event.data.object;
    const subId    = invoice.subscription;
    if (!subId) return ok();

    const clientId = await env.HELO_KV.get(`stripe:sub:${subId}`, 'text');
    if (!clientId) return ok();

    const config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (config && config.status === 'active') {
      const periodEnd   = invoice.lines?.data?.[0]?.period?.end;
      const renewalDate = periodEnd
        ? new Date(periodEnd * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
        : 'soon';
      const amount = invoice.amount_due
        ? `$${(invoice.amount_due / 100).toFixed(2)}`
        : 'your subscription fee';

      await sendClientEmail(env, config.contactEmail, config.businessName, 'renewal_reminder', {
        renewalDate,
        amount,
        plan: config.plan,
      });
      console.log(`[webhook] Renewal reminder sent for ${clientId} — renews ${renewalDate}`);
    }
  }

  return ok();
}
