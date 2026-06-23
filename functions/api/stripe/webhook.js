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
  if (event.type === 'checkout.session.comp