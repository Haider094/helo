/**
 * Helo — Stripe Test Mode Setup
 *
 * Creates all products and prices in Stripe TEST mode.
 * Run once with your test secret key:
 *
 *   node scripts/setup-stripe-test.js sk_test_XXXXXXXXXXXXXXXX
 *
 * Outputs all price IDs — paste them into Cloudflare env vars for testing.
 */

const STRIPE_KEY = process.argv[2];

if (!STRIPE_KEY || !STRIPE_KEY.startsWith('sk_test_')) {
  console.error('\n❌  Pass your Stripe TEST secret key as an argument:');
  console.error('   node scripts/setup-stripe-test.js sk_test_XXXXXXXXXXXXXXXX\n');
  process.exit(1);
}

async function stripe(path, body) {
  const res = await fetch(`https://api.stripe.com/v1${path}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${STRIPE_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(body).toString(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Stripe error on ${path}: ${data?.error?.message}`);
  return data;
}

const PLANS = [
  {
    key:      'EXPLORER',
    name:     'Helo Explorer',
    setup:    { name: 'Explorer Setup Fee', amount: 29000 },   // €290 in cents
    monthly:  { amount: 3900,  interval: 'month' },            // €39/month
    annual:   { amount: 34800, interval: 'year' },             // €348/year
  },
  {
    key:      'SEASON',
    name:     'Helo Season',
    setup:    { name: 'Season Setup Fee', amount: 49000 },     // €490
    monthly:  { amount: 6900,  interval: 'month' },            // €69/month
    annual:   { amount: 70800, interval: 'year' },             // €708/year
  },
  {
    key:      'LODGE',
    name:     'Helo Lodge',
    setup:    { name: 'Lodge Setup Fee', amount: 79000 },      // €790
    monthly:  { amount: 11900, interval: 'month' },            // €119/month
    annual:   { amount: 118800, interval: 'year' },            // €1188/year
  },
];

async function main() {
  console.log('\n🔧  Creating Stripe TEST mode products and prices...\n');

  const ids = {};

  for (const plan of PLANS) {
    console.log(`📦  ${plan.name}`);

    // Create recurring subscription product
    const subProduct = await stripe('/products', {
      name: plan.name,
      description: `Helo AI chatbot — ${plan.key.toLowerCase()} plan`,
    });
    console.log(`    ✓ Subscription product: ${subProduct.id}`);

    // Monthly price
    const monthlyPrice = await stripe('/prices', {
      product:               subProduct.id,
      currency:              'eur',
      unit_amount:           plan.monthly.amount,
      'recurring[interval]': plan.monthly.interval,
      nickname:              `${plan.key} Monthly`,
    });
    ids[`STRIPE_PRICE_${plan.key}_MONTHLY`] = monthlyPrice.id;
    console.log(`    ✓ Monthly price: ${monthlyPrice.id}`);

    // Annual price
    const annualPrice = await stripe('/prices', {
      product:               subProduct.id,
      currency:              'eur',
      unit_amount:           plan.annual.amount,
      'recurring[interval]': plan.annual.interval,
      nickname:              `${plan.key} Annual`,
    });
    ids[`STRIPE_PRICE_${plan.key}_ANNUAL`] = annualPrice.id;
    console.log(`    ✓ Annual price:   ${annualPrice.id}`);

    // Create one-time setup fee product
    const setupProduct = await stripe('/products', {
      name: plan.setup.name,
      description: `One-time setup fee for ${plan.name}`,
    });

    // Setup fee price (one-time)
    const setupPrice = await stripe('/prices', {
      product:     setupProduct.id,
      currency:    'eur',
      unit_amount: plan.setup.amount,
      nickname:    `${plan.key} Setup`,
    });
    ids[`STRIPE_PRICE_${plan.key}_SETUP`] = setupPrice.id;
    console.log(`    ✓ Setup fee:      ${setupPrice.id}`);
    console.log('');
  }

  console.log('─'.repeat(60));
  console.log('\n✅  All done! Add these to Cloudflare Pages env vars:\n');

  for (const [key, value] of Object.entries(ids)) {
    console.log(`   ${key} = ${value}`);
  }

  console.log('\n─'.repeat(60));
  console.log('\n📋  wrangler.toml format (replace existing vars):\n');
  for (const [key, value] of Object.entries(ids)) {
    console.log(`${key.padEnd(36)} = "${value}"`);
  }

  console.log('\n⚠️   Remember to also set STRIPE_SECRET_KEY to your sk_test_... key in Cloudflare!');
  console.log('    Register webhook in Stripe TEST mode → Developers → Webhooks\n');
}

main().catch(err => {
  console.error('\n❌  Error:', err.message);
  process.exit(1);
});
