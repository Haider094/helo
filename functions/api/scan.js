/**
 * Helo — /api/scan
 *
 * Crawls a client's website using a hybrid approach:
 *   1. Plain fetch (fast, covers SSR/SSG: WordPress, Webflow, Shopify, Next.js SSR)
 *   2. Jina.ai Reader API fallback for JS-rendered SPAs (React, Vue, Angular)
 *      → Free at r.jina.ai — no paid plan needed
 *      → Optional: set JINA_API_KEY env var for higher rate limits
 *
 * POST /api/scan
 * Body: { clientId, url, adminKey }
 *
 * Bindings required:
 *   HELO_KV      — KV namespace
 *   ADMIN_SECRET — env var (protects this endpoint)
 *   AI           — Workers AI (embeddings + offerings extraction)
 *
 * Optional:
 *   JINA_API_KEY — Free API key from jina.ai (10M free tokens, higher rate limits)
 *   VECTORIZE    — Vectorize index "helo-kb" (384-dim cosine)
 *   GROQ_API_KEY — Groq fallback for offerings extraction
 */

const MAX_PAGES       = 12;
const CHUNK_WORDS     = 400;
const MAX_OFFERINGS   = 50;
const EMBED_BATCH     = 8;
const MIN_WORDS_PLAIN = 150; // below this, use Jina for full JS-rendered content

const PRIORITY_SLUGS = [
  'tours', 'tour', 'activities', 'services', 'packages', 'rooms',
  'menu', 'shop', 'products', 'faq', 'pricing', 'price', 'about',
  'contact', 'accommodation', 'safaris', 'safari', 'experiences',
];

// ── Main handler ──────────────────────────────────────────────────────────────

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const { clientId, url, adminKey } = body;

    if (!adminKey || adminKey !== env.ADMIN_SECRET) {
      return json({ error: 'Unauthorized' }, 401);
    }
    if (!clientId || !url) {
      return json({ error: 'clientId and url are required' }, 400);
    }

    const config = await env.HELO_KV.get(`client:${clientId}:config`, 'json');
    if (!config) return json({ error: `Client not found: ${clientId}` }, 404);

    console.log(`[scan] Starting for ${clientId} → ${url}`);

    // ── 1. Delete old vectors if re-scanning ─────────────────────────────────
    if (env.VECTORIZE) {
      const oldIndex = await env.HELO_KV.get(`client:${clientId}:kb:index`, 'json') ?? [];
      if (oldIndex.length > 0) {
        try {
          await env.VECTORIZE.deleteByIds(oldIndex.map(e => e.key));
          console.log(`[scan] Deleted ${oldIndex.length} old vectors`);
        } catch (err) {
          console.warn('[scan] Vector delete failed (non-fatal):', err.message);
        }
      }
    }

    // ── 2. Crawl website ──────────────────────────────────────────────────────
    const pages = await crawlSite(url, MAX_PAGES, env);
    console.log(`[scan] Crawled ${pages.length} pages`);

    // ── 3. Chunk text + extract offerings from each page ─────────────────────
    let allChunks    = [];
    let allOfferings = [];

    for (const page of pages) {
      allChunks    = allChunks.concat(chunkText(page.text, page.url));
      allOfferings = allOfferings.concat(await extractOfferings(page.text, page.url, env));
    }

    // Deduplicate offerings by name
    const seen  = new Set();
    const dedup = [];
    for (const o of allOfferings) {
      const k = o.name.toLowerCase().trim();
      if (!seen.has(k)) { seen.add(k); dedup.push(o); }
    }
    const finalOfferings = dedup.slice(0, MAX_OFFERINGS);

    // ── 4. Store chunks in KV ─────────────────────────────────────────────────
    const chunkIndex = [];
    for (let i = 0; i < allChunks.length; i++) {
      const chunkKey = `client:${clientId}:kb:chunk:${i}`;
      await env.HELO_KV.put(chunkKey, allChunks[i].text, {
        metadata: { url: allChunks[i].url, index: i },
      });
      chunkIndex.push({
        key:     chunkKey,
        preview: allChunks[i].text.slice(0, 150),
        url:     allChunks[i].url,
      });
    }

    // ── 5. Generate embeddings + upsert into Vectorize ────────────────────────
    let vectorsInserted = 0;
    if (env.VECTORIZE && env.AI && allChunks.length > 0) {
      try {
        const vectors = [];
        for (let i = 0; i < allChunks.length; i += EMBED_BATCH) {
          const batch = allChunks.slice(i, i + EMBED_BATCH);
          const texts = batch.map(c => c.text.slice(0, 1500));
          const res   = await env.AI.run('@cf/baai/bge-small-en-v1.5', { text: texts });
          const embeddings = res?.data ?? [];
          for (let j = 0; j < embeddings.length; j++) {
            if (embeddings[j]?.length) {
              vectors.push({
                id:       `client:${clientId}:kb:chunk:${i + j}`,
                values:   embeddings[j],
                metadata: { clientId },
              });
            }
          }
        }
        if (vectors.length > 0) {
          await env.VECTORIZE.upsert(vectors);
          vectorsInserted = vectors.length;
          console.log(`[scan] Inserted ${vectorsInserted} vectors into Vectorize`);
        }
      } catch (err) {
        console.warn('[scan] Vectorize upsert failed (non-fatal, keyword fallback will work):', err.message);
      }
    }

    // ── 6. Persist index, offerings, updated config ───────────────────────────
    await env.HELO_KV.put(`client:${clientId}:kb:index`,  JSON.stringify(chunkIndex));
    await env.HELO_KV.put(`client:${clientId}:offerings`, JSON.stringify(finalOfferings));
    await env.HELO_KV.put(`client:${clientId}:config`, JSON.stringify({
      ...config,
      kbLastUpdated: new Date().toISOString(),
      kbChunkCount:  allChunks.length,
      kbPageCount:   pages.length,
      vectorized:    vectorsInserted > 0,
    }));

    console.log(`[scan] Done: ${pages.length} pages, ${allChunks.length} chunks, ${finalOfferings.length} offerings, ${vectorsInserted} vectors`);

    return json({
      success:        true,
      clientId,
      pagesScanned:   pages.length,
      chunksCreated:  allChunks.length,
      offeringsFound: finalOfferings.length,
      vectorsInserted,
      offerings:      finalOfferings,
    });

  } catch (err) {
    console.error('[scan] Error:', err);
    return json({ error: err.message }, 500);
  }
}

// ── Crawler ───────────────────────────────────────────────────────────────────

async function crawlSite(startUrl, maxPages, env) {
  const base    = new URL(startUrl);
  const visited = new Set();
  const pages   = [];
  const queue   = [startUrl];

  while (queue.length > 0 && pages.length < maxPages) {
    const url        = queue.shift();
    const normalized = normalizeUrl(url, base);
    if (!normalized || visited.has(normalized)) continue;
    visited.add(normalized);

    try {
      const result = await fetchPage(normalized, env);
      if (!result) continue;
      pages.push({ url: normalized, text: result.text });

      // Extract links from raw HTML (always available from plain fetch)
      if (result.html) {
        const links       = extractLinks(result.html, base, normalized);
        const prioritized = sortByPriority(links, PRIORITY_SLUGS);
        for (const link of prioritized) {
          if (!visited.has(link) && pages.length + queue.length < maxPages * 2) {
            queue.push(link);
          }
        }
      }
    } catch (err) {
      console.warn(`[scan] Failed to fetch ${normalized}:`, err.message);
    }
  }

  return pages;
}

// Fetch one page — plain fetch first, Jina.ai fallback for JS-rendered pages
async function fetchPage(url, env) {
  let html = null;
  let text = null;

  // ── Step 1: Plain fetch (fast, zero cost) ────────────────────────────────
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'HeloBot/1.0 (AI guest assistant setup; heloo.online)',
        'Accept': 'text/html',
      },
      cf: { timeout: 8000 },
    });
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('text/html')) {
        html = await res.text();
        text = stripHtml(html);
      }
    }
  } catch (err) {
    console.warn(`[scan] Plain fetch failed for ${url}:`, err.message);
  }

  // If we got enough content, plain fetch is sufficient
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  if (wordCount >= MIN_WORDS_PLAIN) {
    return { html, text };
  }

  // ── Step 2: Jina.ai Reader API — handles JS-rendered pages, free ─────────
  console.log(`[scan] ${url} → ${wordCount} words from plain fetch, trying Jina.ai reader`);
  try {
    const jinaHeaders = {
      'Accept': 'text/plain',
      'X-Return-Format': 'text',
    };
    if (env.JINA_API_KEY) {
      jinaHeaders['Authorization'] = `Bearer ${env.JINA_API_KEY}`;
    }

    const jinaRes = await fetch(`https://r.jina.ai/${url}`, {
      headers: jinaHeaders,
      cf: { timeout: 20000 },
    });

    if (jinaRes.ok) {
      const jinaText = await jinaRes.text();
      const jinaWords = jinaText.split(/\s+/).filter(Boolean).length;
      console.log(`[scan] Jina got ${jinaWords} words for ${url}`);

      if (jinaText.length >= 80) {
        // Use Jina text for content, keep plain fetch html for link extraction
        return { html: html ?? '', text: jinaText };
      }
    }
  } catch (err) {
    console.warn(`[scan] Jina.ai failed for ${url}:`, err.message);
  }

  // Fall back to whatever plain fetch gave us
  return (text && text.length >= 80) ? { html, text } : null;
}

function extractLinks(html, base, currentUrl) {
  const links = [];
  const regex = /href=["']([^"'#?]+)["']/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    try {
      const resolved = new URL(match[1], currentUrl).href;
      const norm     = normalizeUrl(resolved, base);
      if (norm) links.push(norm);
    } catch {}
  }
  return [...new Set(links)];
}

function normalizeUrl(url, base) {
  try {
    const u = new URL(url);
    if (u.hostname !== base.hostname) return null;
    if (/\.(pdf|jpg|jpeg|png|gif|svg|ico|css|js|woff|ttf|zip|xml|json)$/i.test(u.pathname)) return null;
    if (/\/(wp-admin|wp-login|cart|checkout|login|register|account|auth)\b/i.test(u.pathname)) return null;
    u.hash = ''; u.search = '';
    return u.href.replace(/\/$/, '');
  } catch { return null; }
}

function sortByPriority(links, slugs) {
  return links.sort((a, b) => {
    const aR = slugs.findIndex(s => a.toLowerCase().includes(s));
    const bR = slugs.findIndex(s => b.toLowerCase().includes(s));
    return (aR === -1 ? 999 : aR) - (bR === -1 ? 999 : bR);
  });
}

// ── HTML → clean text ─────────────────────────────────────────────────────────

function stripHtml(html) {
  let t = html;
  t = t.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  t = t.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  t = t.replace(/<nav[\s\S]*?<\/nav>/gi, ' ');
  t = t.replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
  t = t.replace(/<head[\s\S]*?<\/head>/gi, ' ');
  t = t.replace(/<header[\s\S]*?<\/header>/gi, ' ');
  t = t.replace(/<\/(p|div|h[1-6]|li|td|section|article)>/gi, '\n');
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<[^>]+>/g, ' ');
  t = t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  t = t.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
  t = t.replace(/&euro;/g, '€').replace(/&copy;/g, '©').replace(/&mdash;/g, ' ');
  t = t.replace(/[ \t]+/g, ' ');
  t = t.replace(/\n{3,}/g, '\n\n');
  return t.trim();
}

// ── Sentence-aware text chunker ───────────────────────────────────────────────

function chunkText(text, url) {
  const rawSentences = text
    .split(/(?<=[.!?])\s+|\n\n+/)
    .map(s => s.trim())
    .filter(s => s.length > 10);

  const chunks   = [];
  let current    = [];
  let wordCount  = 0;

  for (const sentence of rawSentences) {
    const words = sentence.split(/\s+/).length;
    if (wordCount + words > CHUNK_WORDS && current.length > 0) {
      chunks.push({ text: current.join(' '), url });
      current   = [current[current.length - 1]].filter(Boolean);
      wordCount = current.join(' ').split(/\s+/).length;
    }
    current.push(sentence);
    wordCount += words;
  }
  if (wordCount > 15 && current.length > 0) {
    chunks.push({ text: current.join(' '), url });
  }
  return chunks;
}

// ── AI-powered offerings extractor ────────────────────────────────────────────

const OFFERINGS_PROMPT = `Extract all bookable or purchasable services/products from this page content.
Return a JSON array. Each object must have:
- name: string (service or product name)
- price: string|null (exact price as written, e.g. "€89/person", or null if not shown)
- description: string (1–2 sentence summary of what it is)
- bookingUrl: string|null (direct booking/reservation URL if one is visible on the page, else null)
- contactToBook: boolean (true only when the page explicitly says to contact to book)

Rules:
- Return ONLY valid JSON array. Empty array [] if nothing bookable exists.
- No markdown code fences. No explanation. Just the JSON array.`;

async function extractOfferings(text, pageUrl, env) {
  const trimmed = text.split(/\s+/).slice(0, 3000).join(' ');
  const userMsg = `URL: ${pageUrl}\n\nPage content:\n${trimmed}`;
  let rawText   = null;

  if (env.AI) {
    try {
      const res = await env.AI.run('@cf/meta/llama-3.1-8b-instruct-fast', {
        messages: [
          { role: 'system', content: OFFERINGS_PROMPT },
          { role: 'user',   content: userMsg },
        ],
        max_tokens: 1500,
        temperature: 0.1,
      });
      // Workers AI sometimes returns a non-string (object/array) for JSON-mode prompts.
      // Only accept it if it's actually a string; otherwise fall through to Groq.
      const resp = res?.response;
      rawText = typeof resp === 'string' && resp.length > 0 ? resp : null;
    } catch (err) {
      console.warn(`[scan] Workers AI offerings failed for ${pageUrl}:`, err.message);
    }
  }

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
            { role: 'system', content: OFFERINGS_PROMPT },
            { role: 'user',   content: userMsg },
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
      console.warn(`[scan] Groq offerings failed for ${pageUrl}:`, err.message);
    }
  }

  if (!rawText) return [];

  try {
    const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const start   = cleaned.indexOf('[');
    if (start === -1) return [];
    const parsed  = JSON.parse(cleaned.slice(start));
    if (!Array.isArray(parsed)) return [];
    return parsed.map(o => ({
      name:          String(o.name || '').trim(),
      price:         o.price  ? String(o.price).trim()  : null,
      description:   String(o.description || '').trim(),
      bookingUrl:    o.bookingUrl ? String(o.bookingUrl).trim() : null,
      contactToBook: Boolean(o.contactToBook),
      _sourcePage:   pageUrl,
    })).filter(o => o.name.length > 1);
  } catch (err) {
    console.warn(`[scan] Offerings JSON parse failed for ${pageUrl}:`, err.message);
    return [];
  }
}

// ── Util ──────────────────────────────────────────────────────────────────────

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}
