/**
 * Helo — /api/scan
 *
 * Crawls a client's website, builds their text knowledge base (KB),
 * and AI-extracts their offerings list. All stored in Cloudflare KV.
 *
 * POST /api/scan
 * Body: { clientId, url, adminKey }
 *
 * Bindings required (wrangler.toml):
 *   - HELO_KV      → KV namespace
 *   - ADMIN_SECRET → env var (string)
 *   - AI           → Workers AI binding (free, no key needed)
 * Optional:
 *   - GROQ_API_KEY → Groq fallback for offerings extraction
 */

// ─── Config ────────────────────────────────────────────────────────────────

const MAX_PAGES      = 12;    // crawl at most this many pages
const CHUNK_SIZE     = 450;   // tokens (~words) per KB chunk
const MAX_OFFERINGS  = 50;    // cap total offerings across all pages

// Priority nav slugs — crawl these first if found in <a href>
const PRIORITY_SLUGS = [
  'tours', 'tour', 'activities', 'services', 'packages', 'rooms',
  'menu', 'shop', 'products', 'faq', 'pricing', 'price', 'about',
  'contact', 'accommodation', 'safaris', 'safari', 'experiences',
];

// ─── Main handler ──────────────────────────────────────────────────────────

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const { clientId, url, adminKey } = body;

    // Auth check
    if (!adminKey || adminKey !== env.ADMIN_SECRET) {
      return json({ error: 'Unauthorized' }, 401);
    }

    if (!clientId || !url) {
      return json({ error: 'clientId and url are required' }, 400);
    }

    // Validate client exists
    const config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (!config) {
      return json({ error: `Client not found: ${clientId}` }, 404);
    }

    console.log(`[scan] Starting scan for ${clientId} → ${url}`);

    // ── Crawl ──
    const pages = await crawlSite(url, MAX_PAGES);
    console.log(`[scan] Crawled ${pages.length} pages`);

    // ── Process each page ──
    let allChunks    = [];
    let allOfferings = [];

    for (const page of pages) {
      const chunks    = chunkText(page.text, page.url);
      const offerings = await extractOfferings(page.text, page.url, env);

      allChunks    = allChunks.concat(chunks);
      allOfferings = allOfferings.concat(offerings);
    }

    // Deduplicate offerings by name (case-insensitive)
    const seen        = new Set();
    const dedupedOffs = [];
    for (const o of allOfferings) {
      const key = o.name.toLowerCase().trim();
      if (!seen.has(key)) {
        seen.add(key);
        dedupedOffs.push(o);
      }
    }
    const finalOfferings = dedupedOffs.slice(0, MAX_OFFERINGS);

    // ── Store KB chunks in KV ──
    const chunkIndex = [];
    for (let i = 0; i < allChunks.length; i++) {
      const chunkKey = `client:${clientId}:kb:chunk:${i}`;
      await env.HELO_KV.put(chunkKey, allChunks[i].text, {
        metadata: { url: allChunks[i].url, index: i },
      });
      chunkIndex.push({
        key: chunkKey,
        preview: allChunks[i].text.slice(0, 100) + '...',
        url: allChunks[i].url,
      });
    }

    // Store KB index
    await env.HELO_KV.put(`client:${clientId}:kb:index`, JSON.stringify(chunkIndex));

    // Store offerings
    await env.HELO_KV.put(`client:${clientId}:offerings`, JSON.stringify(finalOfferings));

    // Update config with scan timestamp
    const updatedConfig = {
      ...config,
      kbLastUpdated: new Date().toISOString(),
      kbChunkCount: allChunks.length,
      kbPageCount: pages.length,
    };
    await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify(updatedConfig));

    console.log(`[scan] Done: ${allChunks.length} chunks, ${finalOfferings.length} offerings`);

    return json({
      success: true,
      clientId,
      pagesScanned:  pages.length,
      chunksCreated: allChunks.length,
      offeringsFound: finalOfferings.length,
      offerings: finalOfferings,   // return for manual review
    });

  } catch (err) {
    console.error('[scan] Error:', err);
    return json({ error: err.message }, 500);
  }
}

// ─── Crawler ───────────────────────────────────────────────────────────────

async function crawlSite(startUrl, maxPages) {
  const base    = new URL(startUrl);
  const visited = new Set();
  const pages   = [];
  const queue   = [startUrl];

  while (queue.length > 0 && pages.length < maxPages) {
    const url = queue.shift();
    const normalized = normalizeUrl(url, base);

    if (!normalized || visited.has(normalized)) continue;
    visited.add(normalized);

    try {
      const result = await fetchPage(normalized);
      if (!result) continue;

      pages.push({ url: normalized, text: result.text });

      // Collect internal links and prioritize
      const links = extractLinks(result.html, base, normalized);
      const prioritized = sortByPriority(links, PRIORITY_SLUGS);

      for (const link of prioritized) {
        if (!visited.has(link) && pages.length + queue.length < maxPages * 2) {
          queue.push(link);
        }
      }
    } catch (err) {
      console.warn(`[scan] Failed to fetch ${normalized}:`, err.message);
    }
  }

  return pages;
}

async function fetchPage(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'HeloBot/1.0 (AI chatbot setup; heloo.online)',
      'Accept': 'text/html',
    },
    cf: { timeout: 8000 },
  });

  if (!res.ok) return null;

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) return null;

  const html = await res.text();
  const text = stripHtml(html);

  // Skip pages with very little content
  if (text.length < 100) return null;

  return { html, text };
}

function extractLinks(html, base, currentUrl) {
  const links = [];
  const regex = /href=["']([^"']+)["']/gi;
  let match;

  while ((match = regex.exec(html)) !== null) {
    const href = match[1];
    try {
      const resolved = new URL(href, currentUrl).href;
      const norm     = normalizeUrl(resolved, base);
      if (norm) links.push(norm);
    } catch {}
  }

  return [...new Set(links)];
}

function normalizeUrl(url, base) {
  try {
    const u = new URL(url);
    // Only same-origin
    if (u.hostname !== base.hostname) return null;
    // Skip non-HTML resources
    if (/\.(pdf|jpg|jpeg|png|gif|svg|ico|css|js|woff|ttf|zip|xml|json)$/i.test(u.pathname)) return null;
    // Skip fragment-only and common utility pages
    if (/\/(wp-admin|wp-login|cart|checkout|login|register|account|auth)/i.test(u.pathname)) return null;
    // Remove fragment and trailing slash normalize
    u.hash   = '';
    u.search = '';
    const href = u.href.replace(/\/$/, '');
    return href;
  } catch {
    return null;
  }
}

function sortByPriority(links, prioritySlugs) {
  return links.sort((a, b) => {
    const aScore = prioritySlugs.findIndex(s => a.toLowerCase().includes(s));
    const bScore = prioritySlugs.findIndex(s => b.toLowerCase().includes(s));
    const aRank  = aScore === -1 ? 999 : aScore;
    const bRank  = bScore === -1 ? 999 : bScore;
    return aRank - bRank;
  });
}

// ─── HTML → Text ───────────────────────────────────────────────────────────

function stripHtml(html) {
  let text = html;

  // Remove script, style, nav, footer, head blocks entirely
  text = text.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  text = text.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  text = text.replace(/<nav[\s\S]*?<\/nav>/gi, ' ');
  text = text.replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  text = text.replace(/<head[\s\S]*?<\/head>/gi, ' ');
  text = text.replace(/<header[\s\S]*?<\/header>/gi, ' ');

  // Replace block elements with newlines for readability
  text = text.replace(/<(br|p|div|h[1-6]|li|tr|section|article)[^>]*>/gi, '\n');

  // Strip remaining tags
  text = text.replace(/<[^>]+>/g, ' ');

  // Decode common HTML entities
  text = text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&euro;/g, '€')
    .replace(/&copy;/g, '©');

  // Collapse whitespace
  text = text.replace(/\s+/g, ' ').trim();

  return text;
}

// ─── Text chunker ──────────────────────────────────────────────────────────

function chunkText(text, url) {
  // Split on sentence boundaries approximately
  const words  = text.split(/\s+/);
  const chunks = [];
  let current  = [];

  for (const word of words) {
    current.push(word);
    if (current.length >= CHUNK_SIZE) {
      chunks.push({ text: current.join(' '), url });
      current = [];
    }
  }

  // Don't lose the tail
  if (current.length > 20) {
    chunks.push({ text: current.join(' '), url });
  }

  return chunks;
}

// ─── Offerings extractor (AI) ──────────────────────────────────────────────

const OFFERINGS_PROMPT = `Extract all bookable or purchasable items/services from this page content.
For each item return:
- name: string (the service or product name)
- price: string|null (exact price text, e.g. "€69 per person", or null)
- description: string (1-2 sentence summary)
- bookingUrl: string|null (direct booking/reservation link URL, or null)
- contactToBook: boolean (true only if page explicitly says "contact us to book" or similar)

Return ONLY a valid JSON array. If no bookable items exist, return [].
Do not wrap in markdown code fences. Do not add explanations.`;

async function extractOfferings(text, pageUrl, env) {
  // Trim to ~3000 words to keep prompt manageable
  const trimmed = text.split(/\s+/).slice(0, 3000).join(' ');

  const prompt = `${OFFERINGS_PROMPT}\n\nPage URL: ${pageUrl}\n\nPage content:\n${trimmed}`;

  let rawText = null;

  // ── Primary: Cloudflare Workers AI ──
  if (env.AI) {
    try {
      const res = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
        messages: [
          { role: 'system', content: 'You are a data extraction assistant. Return only valid JSON arrays, no markdown.' },
          { role: 'user',   content: prompt },
        ],
        max_tokens: 1500,
        temperature: 0.1,
      });
      rawText = res?.response ?? null;
    } catch (err) {
      console.warn(`[scan] Workers AI failed for ${pageUrl}, trying Groq:`, err.message);
    }
  }

  // ── Fallback: Groq ──
  if (!rawText && env.GROQ_API_KEY) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.GROQ_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [
            { role: 'system', content: 'You are a data extraction assistant. Return only valid JSON arrays, no markdown.' },
            { role: 'user',   content: prompt },
          ],
          max_tokens: 1500,
          temperature: 0.1,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        rawText = data?.choices?.[0]?.message?.content ?? null;
      }
    } catch (err) {
      console.warn(`[scan] Groq failed for ${pageUrl}:`, err.message);
    }
  }

  if (!rawText) {
    console.warn(`[scan] No AI provider available for ${pageUrl} — skipping offerings`);
    return [];
  }

  try {
    // Strip any accidental markdown fences
    const cleaned = rawText.replace(/```json\s*/i, '').replace(/```\s*/g, '').trim();
    const offerings = JSON.parse(cleaned);
    if (!Array.isArray(offerings)) return [];

    return offerings.map(o => ({
      name:          String(o.name || '').trim(),
      price:         o.price ? String(o.price).trim() : null,
      description:   String(o.description || '').trim(),
      bookingUrl:    o.bookingUrl ? String(o.bookingUrl).trim() : null,
      contactToBook: Boolean(o.contactToBook),
      _sourcePage:   pageUrl,
    })).filter(o => o.name.length > 0);

  } catch (err) {
    console.warn(`[scan] Offerings JSON parse failed for ${pageUrl}:`, err.message);
    return [];
  }
}

// ─── Utils ─────────────────────────────────────────────────────────────────

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
