/**
 * Helo - /api/stripe/webhook
 */

const PLAN_LIMITS = {
  explorer: 150,
  season:   500,
  lodge:    2000,
};

// Escape untrusted values before embedding them in notification email HTML.
const esc = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

async function verifyStripeSignature(rawBody, sigHeader, secret) {
  if (!sigHeader || !secret) return false;
  const parts = {};
  sigHeader.split(',').forEach(part => {
    const eq = part.indexOf('=');
    if (eq > -1) parts[part.slice(0, eq)] = part.slice(eq + 1);
  });
  const timestamp = parts.t;
  const v1sig     = parts.v1;
  if (!timestamp || !v1sig) return false;
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - parseInt(timestamp, 10)) > 300) {
    console.warn('[webhook] Signature timestamp too old');
    return false;
  }
  const signedPayload = `${timestamp}.${rawBody}`;
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const sigBytes = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedPayload));
  const computed = Array.from(new Uint8Array(sigBytes)).map(b => b.toString(16).padStart(2, '0')).join('');
  if (computed.length !== v1sig.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) diff |= computed.charCodeAt(i) ^ v1sig.charCodeAt(i);
  return diff === 0;
}

async function sendAdminNotification(env, data) {
  if (!env.RESEND_API_KEY) return;
  const fromEmail  = env.FROM_EMAIL  || 'team@heloo.online';
  const adminEmail = env.ADMIN_EMAIL || 'wajahathaider0@gmail.com';
  const raw = data;
  // Escape all attacker-controllable fields (originate from Stripe checkout metadata).
  const clientId       = esc(raw.clientId);
  const plan           = String(raw.plan || '');
  const businessName   = esc(raw.businessName);
  const email          = esc(raw.email);
  const websiteUrl     = esc(raw.websiteUrl);
  const businessType   = esc(raw.businessType);
  const whatsappNumber = esc(raw.whatsappNumber);
  const bookingUrl     = esc(raw.bookingUrl);
  const embedCode = '&lt;script src="https://heloo.online/assets/widget.js" data-client-id="' + clientId + '"&gt;&lt;/script&gt;';
  const planCap = plan ? plan.charAt(0).toUpperCase() + plan.slice(1) : '';
  const siteLink = websiteUrl ? '<a href="' + websiteUrl + '">' + websiteUrl + '</a>' : 'none';
  const bookLink = bookingUrl ? '<a href="' + bookingUrl + '">' + bookingUrl + '</a>' : 'none';
  const html = '<div style="font-family:sans-serif;max-width:600px">'
    + '<h2 style="color:#3ef0a8">New client payment</h2>'
    + '<table style="border-collapse:collapse;width:100%">'
    + '<tr><td style="padding:8px;background:#f5f5f5;font-weight:600;width:160px">Client ID</td><td style="padding:8px"><code>' + clientId + '</code></td></tr>'
    + '<tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Plan</td><td style="padding:8px">' + planCap + '</td></tr>'
    + '<tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Business</td><td style="padding:8px">' + businessName + '</td></tr>'
    + '<tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Type</td><td style="padding:8px">' + (businessType || 'none') + '</td></tr>'
    + '<tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Email</td><td style="padding:8px"><a href="mailto:' + email + '">' + email + '</a></td></tr>'
    + '<tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Website</td><td style="padding:8px">' + siteLink + '</td></tr>'
    + '<tr><td style="padding:8px;background:#f5f5f5;font-weight:600">WhatsApp</td><td style="padding:8px">' + (whatsappNumber || 'none') + '</td></tr>'
    + '<tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Booking URL</td><td style="padding:8px">' + bookLink + '</td></tr>'
    + '<tr><td style="padding:8px;background:#f5f5f5;font-weight:600">Conv limit</td><td style="padding:8px">' + (PLAN_LIMITS[plan] || 150) + ' / month</td></tr>'
    + '</table>'
    + '<div style="margin-top:16px;padding:14px;background:#f8f8f8;border-radius:6px;font-family:monospace;font-size:13px">' + embedCode + '</div>'
    + '</div>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + env.RESEND_API_KEY },
      body: JSON.stringify({ from: 'Helo Payments <' + fromEmail + '>', to: [adminEmail], subject: 'New client: ' + businessName + ' (' + plan + ')', html }),
    });
    if (!res.ok) { const e = await res.text(); console.error('[webhook] Admin email error:', res.status, e); }
    else console.log('[webhook] Admin email sent to', adminEmail);
  } catch (e) { console.error('[webhook] Admin email failed:', e && e.message); }
}

async function sendClientEmail(env, toEmail, businessNameRaw, type, data) {
  if (!env.RESEND_API_KEY || !toEmail) return;
  data = data || {};
  const fromEmail = env.FROM_EMAIL || 'team@heloo.online';
  // Escape attacker-controllable fields before embedding in HTML.
  const businessName = esc(businessNameRaw);
  if (data.websiteUrl) data = { ...data, websiteUrl: esc(data.websiteUrl) };
  let subject = '', html = '';

  if (type === 'payment_confirmed') {
    const planName = data.plan ? (data.plan.charAt(0).toUpperCase() + data.plan.slice(1)) : 'Explorer';
    const billing  = data.billingCycle === 'annual' ? 'annual billing' : 'monthly billing';
    const scanning = data.websiteUrl
      ? 'We are scanning <strong>' + data.websiteUrl + '</strong> and training your chatbot right now.'
      : 'We are starting your chatbot setup right now.';
    subject = 'Welcome to Helo - your AI chatbot is being set up';
    html = '<div style="font-family:sans-serif;max-width:580px;color:#1a1a1a">'
      + '<div style="background:#04060d;padding:22px 32px;border-radius:12px 12px 0 0;text-align:center">'
      + '<span style="font-family:monospace;font-size:1.3rem;font-weight:700;color:#3ef0a8">HELO</span></div>'
      + '<div style="background:#f9fafb;padding:32px;border-radius:0 0 12px 12px;border:1px solid #e5e7eb">'
      + '<h2 style="margin:0 0 6px;color:#04060d">Payment confirmed</h2>'
      + '<p style="color:#6b7280;margin:0 0 28px">Hi ' + businessName + ', you are all set!</p>'
      + '<div style="background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:18px;margin-bottom:28px">'
      + '<div style="font-size:.75rem;color:#9ca3af;text-transform:uppercase;margin-bottom:6px">Your plan</div>'
      + '<div style="font-size:1.05rem;font-weight:600">' + planName + ' - ' + billing + '</div></div>'
      + '<p style="font-weight:600;margin:0 0 10px">What happens next:</p>'
      + '<ol style="margin:0 0 28px;padding-left:22px;color:#4b5563;line-height:2">'
      + '<li>' + scanning + '</li>'
      + '<li>Within <strong>24 hours</strong> you will receive your embed code and install guide.</li>'
      + '<li>Paste one line of HTML into your site - your Helo assistant goes live instantly.</li>'
      + '</ol>'
      + '<p style="color:#6b7280;font-size:.88rem">Questions? Reply to this email - we read everything.</p>'
      + '<div style="border-top:1px solid #e5e7eb;padding-top:18px;font-size:.8rem;color:#9ca3af">'
      + '<strong>Helo</strong> - AI guest assistant for tourism and hospitality<br>'
      + '<a href="https://heloo.online" style="color:#3ef0a8;text-decoration:none">heloo.online</a>'
      + '</div></div></div>';

  } else if (type === 'renewal_reminder') {
    subject = 'Your Helo chatbot renews on ' + data.renewalDate;
    html = '<div style="font-family:sans-serif;max-width:600px">'
      + '<h2>Your subscription renews soon</h2>'
      + '<p>Hi ' + businessName + ',</p>'
      + '<p>Your Helo chatbot subscription will automatically renew on <strong>' + data.renewalDate + '</strong> for <strong>' + data.amount + '</strong>.</p>'
      + '<p>No action needed. Questions? Reply to this email.</p></div>';

  } else if (type === 'payment_failed') {
    const retry = data.nextAttemptDate ? ' on <strong>' + data.nextAttemptDate + '</strong>' : ' shortly';
    subject = 'Action required: payment failed for your Helo chatbot';
    html = '<div style="font-family:sans-serif;max-width:600px">'
      + '<h2 style="color:#e53e3e">Payment failed</h2>'
      + '<p>Hi ' + businessName + ',</p>'
      + '<p>We could not process your payment. <strong>Your chatbot is temporarily suspended.</strong></p>'
      + '<p>Stripe will retry automatically' + retry + '. If it succeeds, your chatbot resumes automatically.</p>'
      + '<p>To update your payment method, reply to this email.</p></div>';

  } else if (type === 'payment_restored') {
    subject = 'Payment confirmed - your Helo chatbot is back online';
    html = '<div style="font-family:sans-serif;max-width:600px">'
      + '<h2 style="color:#38a169">You are back online</h2>'
      + '<p>Hi ' + businessName + ',</p>'
      + '<p>Your payment was processed and your Helo chatbot is active again. Thanks for staying with us!</p></div>';
  } else { return; }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + env.RESEND_API_KEY },
      body: JSON.stringify({ from: 'Helo <' + fromEmail + '>', to: [toEmail], subject, html }),
    });
    if (!res.ok) { const e = await res.text(); console.error('[webhook] Client email error (' + type + '):', res.status, e); }
    else console.log('[webhook] Client email (' + type + ') sent to', toEmail);
  } catch (e) { console.error('[webhook] Client email failed (' + type + '):', e && e.message); }
}

async function triggerAutoScan(env, clientId, websiteUrl) {
  try {
    const cfg = await env.HELO_KV.get('client:' + clientId + ':config', 'json');
    if (cfg) {
      cfg.scanStatus = 'scanning';
      cfg.scanStartedAt = new Date().toISOString();
      await env.HELO_KV.put('client:' + clientId + ':config', JSON.stringify(cfg));
    }
    const res = await fetch('https://heloo.online/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminKey: env.ADMIN_SECRET, clientId, url: websiteUrl }),
    });
    if (res.ok) {
      console.log('[webhook] Auto-scan done for', clientId);
      const updated = await env.HELO_KV.get('client:' + clientId + ':config', 'json');
      if (updated && updated.status === 'paid_pending_setup') {
        updated.status = 'active';
        updated.scanStatus = 'done';
        updated.activatedAt = new Date().toISOString();
        await env.HELO_KV.put('client:' + clientId + ':config', JSON.stringify(updated));
        console.log('[webhook] Auto-activated', clientId);
      }
    } else {
      const errText = await res.text().catch(function() { return ''; });
      console.error('[webhook] Auto-scan HTTP ' + res.status + ' for', clientId, errText);
      const failed = await env.HELO_KV.get('client:' + clientId + ':config', 'json');
      if (failed) { failed.scanStatus = 'failed'; failed.scanError = 'HTTP ' + res.status; await env.HELO_KV.put('client:' + clientId + ':config', JSON.stringify(failed)); }
    }
  } catch (e) {
    console.error('[webhook] Auto-scan error for', clientId, ':', e && e.message);
    try {
      const failing = await env.HELO_KV.get('client:' + clientId + ':config', 'json');
      if (failing) { failing.scanStatus = 'failed'; failing.scanError = (e && e.message) || 'unknown'; await env.HELO_KV.put('client:' + clientId + ':config', JSON.stringify(failing)); }
    } catch (_) {}
  }
}

export async function onRequestPost({ request, env, waitUntil }) {
  let rawBody;
  try { rawBody = await request.text(); }
  catch (e) { return new Response(JSON.stringify({ error: 'Bad body' }), { status: 400, headers: { 'Content-Type': 'application/json' } }); }

  const sigHeader = request.headers.get('stripe-signature');
  const valid = await verifyStripeSignature(rawBody, sigHeader, env.STRIPE_WEBHOOK_SECRET);
  if (!valid) {
    console.warn('[webhook] Invalid signature');
    return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }

  let event;
  try { event = JSON.parse(rawBody); }
  catch (_) { return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400, headers: { 'Content-Type': 'application/json' } }); }

  console.log('[webhook] Event:', event.type);

  const ok = function() { return new Response(JSON.stringify({ received: true }), { headers: { 'Content-Type': 'application/json' } }); };

  if (!env.HELO_KV) { console.error('[webhook] HELO_KV not bound'); return ok(); }

  try {
    if (event.type === 'checkout.session.completed') {
      const session  = event.data.object;
      const meta     = session.metadata || {};
      const clientId = meta.clientId;
      if (!clientId) { console.error('[webhook] Missing clientId in metadata'); return ok(); }

      const plan           = meta.plan           || 'explorer';
      const businessName   = meta.businessName   || '';
      const email          = meta.contactEmail   || session.customer_email || '';
      const websiteUrl     = meta.websiteUrl     || '';
      const billingCycle   = meta.billingCycle   || 'monthly';
      const businessType   = meta.businessType   || 'tourism';
      const whatsappNumber = meta.whatsappNumber || '';
      const bookingUrl     = meta.bookingUrl     || '';

      const existing = await env.HELO_KV.get('client:' + clientId + ':config', 'json') || {};
      const config = Object.assign({}, existing, {
        clientId,
        businessName:      existing.businessName  || businessName,
        contactEmail:      existing.contactEmail  || email,
        websiteUrl:        existing.websiteUrl    || websiteUrl,
        businessType:      existing.businessType  || businessType,
        whatsappNumber:    existing.whatsappNumber || whatsappNumber,
        bookingUrl:        existing.bookingUrl    || bookingUrl,
        generalBookingUrl: existing.generalBookingUrl || bookingUrl,
        plan, billingCycle,
        status:               'paid_pending_setup',
        scanStatus:           websiteUrl ? 'pending' : 'skipped',
        stripeCustomerId:     session.customer,
        stripeSubscriptionId: session.subscription,
        planLimits:           { messagesPerMonth: PLAN_LIMITS[plan] || 150 },
        paidAt:       new Date().toISOString(),
        botName:      existing.botName      || (businessName.split(' ')[0] || 'Assistant'),
        greeting:     existing.greeting     || ('Hi! I am the ' + businessName + ' assistant. How can I help?'),
        primaryColor: existing.primaryColor || '#3ef0a8',
        language:     existing.language     || 'en',
      });
      await env.HELO_KV.put('client:' + clientId + ':config', JSON.stringify(config));

      const index = await env.HELO_KV.get('clients:index', 'json') || [];
      if (!index.includes(clientId)) { index.push(clientId); await env.HELO_KV.put('clients:index', JSON.stringify(index)); }
      if (session.subscription) await env.HELO_KV.put('stripe:sub:' + session.subscription, clientId);

      console.log('[webhook] Client saved:', clientId, '(' + plan + ')');

      // Emails first — scan failure must never block them
      await sendAdminNotification(env, { clientId, plan, businessName, email, websiteUrl, businessType, whatsappNumber, bookingUrl });
      await sendClientEmail(env, email, businessName, 'payment_confirmed', { plan, billingCycle, websiteUrl });

      // Fire auto-scan in background — waitUntil keeps the function alive until scan completes
      if (websiteUrl && env.ADMIN_SECRET) {
        waitUntil(triggerAutoScan(env, clientId, websiteUrl));
      } else if (websiteUrl) {
        console.warn('[webhook] ADMIN_SECRET not set - auto-scan skipped');
      }

    } else if (event.type === 'customer.subscription.deleted') {
      const meta = (event.data.object.metadata || {});
      const clientId = meta.clientId;
      if (clientId) {
        const cfg = await env.HELO_KV.get('client:' + clientId + ':config', 'json');
        if (cfg) { cfg.status = 'cancelled'; cfg.cancelledAt = new Date().toISOString(); await env.HELO_KV.put('client:' + clientId + ':config', JSON.stringify(cfg)); console.log('[webhook] Cancelled', clientId); }
      }

    } else if (event.type === 'invoice.payment_failed') {
      const invoice  = event.data.object;
      const subId    = invoice.subscription;
      if (!subId) return ok();
      const clientId = await env.HELO_KV.get('stripe:sub:' + subId, 'text');
      if (!clientId) { console.warn('[webhook] payment_failed: unknown sub', subId); return ok(); }
      const cfg = await env.HELO_KV.get('client:' + clientId + ':config', 'json');
      if (cfg) {
        cfg.status = 'payment_failed'; cfg.paymentFailedAt = new Date().toISOString();
        await env.HELO_KV.put('client:' + clientId + ':config', JSON.stringify(cfg));
        console.log('[webhook] Suspended', clientId);
        const nextTs   = invoice.next_payment_attempt;
        const nextDate = nextTs ? new Date(nextTs * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : null;
        await sendClientEmail(env, cfg.contactEmail, cfg.businessName, 'payment_failed', { nextAttemptDate: nextDate });
      }

    } else if (event.type === 'invoice.payment_succeeded') {
      const invoice  = event.data.object;
      const subId    = invoice.subscription;
      if (!subId) return ok();
      const clientId = await env.HELO_KV.get('stripe:sub:' + subId, 'text');
      if (!clientId) return ok();
      const cfg = await env.HELO_KV.get('client:' + clientId + ':config', 'json');
      if (cfg && cfg.status === 'payment_failed') {
        cfg.status = 'active'; cfg.paymentRestoredAt = new Date().toISOString();
        await env.HELO_KV.put('client:' + clientId + ':config', JSON.stringify(cfg));
        console.log('[webhook] Restored', clientId);
        await sendClientEmail(env, cfg.contactEmail, cfg.businessName, 'payment_restored', {});
      }

    } else if (event.type === 'invoice.upcoming') {
      const invoice  = event.data.object;
      const subId    = invoice.subscription;
      if (!subId) return ok();
      const clientId = await env.HELO_KV.get('stripe:sub:' + subId, 'text');
      if (!clientId) return ok();
      const cfg = await env.HELO_KV.get('client:' + clientId + ':config', 'json');
      if (cfg && cfg.status === 'active') {
        const periodEnd   = invoice.lines && invoice.lines.data && invoice.lines.data[0] && invoice.lines.data[0].period && invoice.lines.data[0].period.end;
        const renewalDate = periodEnd ? new Date(periodEnd * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : 'soon';
        const amount      = invoice.amount_due ? '$' + (invoice.amount_due / 100).toFixed(2) : 'your subscription fee';
        await sendClientEmail(env, cfg.contactEmail, cfg.businessName, 'renewal_reminder', { renewalDate, amount, plan: cfg.plan });
        console.log('[webhook] Renewal reminder sent for', clientId);
      }
    }

  } catch (err) {
    console.error('[webhook] Unhandled error on', event.type, ':', err && err.message);
  }

  return ok();
}
