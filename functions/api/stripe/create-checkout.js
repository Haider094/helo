/**
 * Helo — /api/stripe/create-checkout
 *
 * Creates a Stripe Checkout session (subscription + one-time setup fee).
 * Called from checkout.html. Redirects client to Stripe's hosted checkout.
 *
 * POST /api/stripe/create-checkout
 * Body: { plan, businessName, websiteUrl, email, billingCycle }
 *   plan         : 'explorer' | 'season' | 'lodge'
 *   billingCycle : 'monthly' | 'annual'
 *
 * Secrets required (set via CF dashboard → Pages project → Settings → Env vars):
 *   STRIPE_SECRET_KEY
 *   STRIPE_PRICE_EXPLORER_SETUP    (one-time €290)
 *   STRIPE_PRICE_EXPLORER_MONTHLY  (recurring €39/mo)
 *   STRIPE_PRICE_EXPLORER_ANNUAL   (recurring €29/mo, billed annually)
 *   STRIPE_PRICE_SEASON_SETUP      (one-time €490)
 *   STRIPE_PRICE_SEASON_MONTHLY    (recurring €69/mo)
 *   STRIPE_PRICE_SEASON_ANNUAL     (recurring €59/mo)
 *   STRIPE_PRICE_LODGE_SETUP       (one-time €790)
 *   STRIPE_PRICE_LODGE_MONTHLY     (recurring €119/mo)
 *   STRIPE_PRICE_LODGE_ANNUAL      (recurring €99/mo)
 */

const PLAN_LIMITS = {
  explorer: 150,
  season:   500,
  lodge:    2000,
};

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
    return json({ error: 'Stripe not configured — add STRIPE_SECRET_KEY to Cloudflare env vars' }, 503);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const { plan, businessName, websiteUrl, email, billingCycle = 'monthly' } = body;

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
    console.error(`[create-checkout] Missing Stripe price IDs for ${planKey}/${cycleKey}`);
    return json({ error: 'Plan price IDs not configured. Contact support.' }, 503);
  }

  // Generate a clientId from business name — used to link KV record to subscription
  const clientId = slugify(businessName) + '-' + randomSuffix();

  const origin = new URL(request.url).origin;

  // Build Stripe Checkout session via REST API (no SDK needed)
  // Mode: subscription — monthly price is recurring, setup fee added as invoice item on first invoice
  const params = new URLSearchParams({
    mode:                'subscription',
    customer_email:      email,
    success_url:         `${origin}/payment-success.html?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:          `${origin}/pricing.html`,
    // Monthly/annual recurring price
    'line_items[0][price]':    monthlyPriceId,
    'line_items[0][quantity]': '1',
    // Setup fee — added to the FIRST invoice as a one-time item
    'subscription_data[add_invoice_items][0][price]':    setupPriceId,
    'subscription_data[add_invoice_items][0][quantity]': '1',
    // Metadata passed through to webhook
    'metadata[clientId]':     clientId,
    'metadata[plan]':         plan,
    'metadata[billingCycle]': billingCycle,
    'metadata[businessName]': businessName,
    'metadata[contactEmail]': email,
    'metadata[websiteUrl]':   websiteUrl || '',
    // Also embed in subscription metadata (accessible on invoice events)
    'subscription_data[metadata][clientId]':     clientId,
    'subscription_data[metadata][plan]':         plan,
    'subscription_data[metadata][billingCycle]': billingCycle,
    'subscription_data[metadata][businessName]': businessName,
    'subscription_data[metadata][contactEmail]': email,
    'subscription_data[metadata][websiteUrl]':   websiteUrl || '',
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
    return json({ error: session?.error?.message || 'Stripe error' }, 502);
  }

  return json({ url: session.url, clientId });

  } catch (err) {
    console.error('[create-checkout] Uncaught error:', err?.message, err?.stack);
    return json({ error: 'Internal error: ' + (err?.message || String(err)) }, 500);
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
