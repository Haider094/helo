/**
 * Helo — /api/stripe/create-checkout
 *
 * Creates a Stripe Checkout session (subscription + one-time setup fee).
 * Called from checkout.html. Redirects client to Stripe's hosted checkout.
 *
 * POST /api/stripe/create-checkout
 * Body: { plan, businessName, websiteUrl, email, billingCycle }
 *
 * NOTE: Do NOT return 502/503/504 — Cloudflare intercepts those and replaces
 * the response with its own HTML error page, breaking the client's JSON parse.
 * Use 422 for upstream errors, 400 for validation.
 */

function slugify(str) {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

function randomSuffix() {
  return Math.random().toString(36).slice(2, 6);
}

export async function onRequestPost({ request, env }) {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
  };
  const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: cors });

  try {

  if (!env.STRIPE_SECRET_KEY) {
    return json({ error: 'Stripe not configured — add STRIPE_SECRET_KEY to Cloudflare env vars' }, 400);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const { plan, businessName, websiteUrl, email, billingCycle = 'monthly',
          businessType = 'tourism', whatsappNumber = '', bookingUrl = '' } = body;

  if (!plan || !businessName || !email) {
    return json({ error: 'plan, businessName, and email are required' }, 400);
  }

  if (!['explorer', 'season', 'lodge'].includes(plan)) {
    return json({ error: 'Invalid plan' }, 400);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json({ error: 'Invalid email address' }, 400);
  }

  // Resolve Stripe Price IDs from env vars
  const planKey  = plan.toUpperCase();
  const cycleKey = billingCycle === 'annual' ? 'ANNUAL' : 'MONTHLY';

  const setupPriceId   = env[`STRIPE_PRICE_${planKey}_SETUP`];
  const monthlyPriceId = env[`STRIPE_PRICE_${planKey}_${cycleKey}`];

  if (!setupPriceId || !monthlyPriceId) {
    console.error(`[create-checkout] Missing price IDs for ${planKey}/${cycleKey}`);
    return json({ error: 'Plan price IDs not configured. Contact support.' }, 400);
  }

  // Generate a clientId from business name — used to link KV record to subscription
  const clientId = slugify(businessName) + '-' + randomSuffix();

  const origin = new URL(request.url).origin;

  // Build Stripe Checkout session via REST API (no SDK needed)
  const params = new URLSearchParams({
    mode:           'subscription',
    customer_email: email,
    success_url:    `${origin}/payment-success.html?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:     `${origin}/pricing.html`,
    // Recurring subscription price
    'line_items[0][price]':    monthlyPriceId,
    'line_items[0][quantity]': '1',
    // One-time setup fee — added as a second line item; Stripe bills it on the first invoice
    'line_items[1][price]':    setupPriceId,
    'line_items[1][quantity]': '1',
    // Metadata on the checkout session
    'metadata[clientId]':       clientId,
    'metadata[plan]':           plan,
    'metadata[billingCycle]':   billingCycle,
    'metadata[businessName]':   businessName,
    'metadata[contactEmail]':   email,
    'metadata[websiteUrl]':     websiteUrl      || '',
    'metadata[businessType]':   businessType    || 'tourism',
    'metadata[whatsappNumber]': whatsappNumber  || '',
    'metadata[bookingUrl]':     bookingUrl      || '',
    // Metadata on the subscription itself (accessible on invoice/payment events)
    'subscription_data[metadata][clientId]':       clientId,
    'subscription_data[metadata][plan]':           plan,
    'subscription_data[metadata][billingCycle]':   billingCycle,
    'subscription_data[metadata][businessName]':   businessName,
    'subscription_data[metadata][contactEmail]':   email,
    'subscription_data[metadata][websiteUrl]':     websiteUrl      || '',
    'subscription_data[metadata][businessType]':   businessType    || 'tourism',
    'subscription_data[metadata][whatsappNumber]': whatsappNumber  || '',
    'subscription_data[metadata][bookingUrl]':     bookingUrl      || '',
  });

  const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method:  'POST',
    headers: {
      'Authorization': `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type':  'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  const session = await stripeRes.json();

  if (!stripeRes.ok) {
    console.error('[create-checkout] Stripe error:', JSON.stringify(session));
    // Use 422 — NOT 502/503 (Cloudflare intercepts those and returns its own HTML page)
    return json({ error: session?.error?.message || 'Stripe error' }, 422);
  }

  return json({ url: session.url, clientId });

  } catch (err) {
    console.error('[create-checkout] Uncaught error:', err?.message, err?.stack);
    return json({ error: 'Something went wrong creating your checkout. Please try again.' }, 500);
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin':  '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
