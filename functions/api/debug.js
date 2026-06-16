/**
 * Helo — /api/debug
 * Temporary endpoint to check what bindings are live after deploy.
 * DELETE this file after confirming Workers AI works.
 */
export async function onRequestGet({ env }) {
  return new Response(JSON.stringify({
    hasAI:          !!env.AI,
    hasKV:          !!env.HELO_KV,
    hasGroqKey:     !!env.GROQ_API_KEY,
    hasAdminSecret: !!env.ADMIN_SECRET,
    hasFromEmail:   !!env.FROM_EMAIL,
    hasResend:      !!env.RESEND_API_KEY,
    aiType:         env.AI ? typeof env.AI : 'undefined',
  }, null, 2), {
    headers: { 'Content-Type': 'application/json' },
  });
}
